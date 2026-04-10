import { anthropic } from "@ai-sdk/anthropic";
import { generateObject } from "ai";
import { z } from "zod";

import type {
  AIAuditOutput,
  FieldMetricsSnapshot,
  LighthouseViewportSnapshot,
  TopFix,
} from "./schemas";
import { anthropicAuditModelId } from "./anthropic-model";
import {
  aiAuditOutputSchema,
  fixLanguageSchema,
  fixPillarSchema,
  topFixSchema,
} from "./schemas";

type RawAudit = z.infer<typeof aiAuditOutputSchema>;

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeExecutiveSummary(text: string): string {
  const t = (text ?? "").trim();
  if (t.length >= 40) return t;
  return `${t} Prioritize clearer merchandising, faster perceived performance, accessibility, SEO, and stronger trust at checkout.`.trim();
}

function coerceTopFix(
  row: RawAudit["topFixes"][number],
  index: number,
): TopFix {
  const lang = fixLanguageSchema.safeParse(row.language);
  const language = lang.success ? lang.data : "other";

  const pillarParsed = fixPillarSchema.safeParse(row.pillar);
  const pillar = pillarParsed.success ? pillarParsed.data : undefined;

  const titleBase = (row.title ?? "").trim() || `Priority fix ${index + 1}`;
  let explanation = (row.explanation ?? "").trim();
  if (explanation.length < 20) {
    explanation =
      `${explanation} Improve this area to reduce friction and lift conversion.`.trim();
  }
  const snippet = "";

  const candidate = { title: titleBase, explanation, language, snippet, pillar };
  const parsed = topFixSchema.safeParse(candidate);
  if (parsed.success) return parsed.data;

  return topFixSchema.parse({
    title: titleBase.slice(0, 200).padEnd(4, "·"),
    explanation: explanation.slice(0, 2000).padEnd(20, "."),
    language,
    snippet: "",
    pillar,
  });
}

function normalizeModelOutput(raw: RawAudit): AIAuditOutput {
  const fixes = raw.topFixes ?? [];
  if (fixes.length < 3) {
    throw new Error(
      `Model returned ${fixes.length} top fixes; exactly 3 are required.`,
    );
  }

  return {
    mobileScore: clampScore(raw.mobileScore),
    desktopScore: clampScore(raw.desktopScore),
    executiveSummary: normalizeExecutiveSummary(raw.executiveSummary),
    topFixes: fixes.slice(0, 3).map(coerceTopFix),
  };
}

export type MetricsBundleForPrompt = {
  storeUrl: string;
  scrapeMode: "firecrawl-markdown" | "fetch-html";
  mobile: LighthouseViewportSnapshot;
  desktop: LighthouseViewportSnapshot;
  htmlSignalsSummary: {
    trustScore: number;
    titlePresent: boolean;
    metaDescriptionPresent: boolean;
    h1Count: number;
    jsonLdTypes: string[];
    httpsStoreUrl: boolean;
  };
};

/**
 * Single `generateObject` pass: summary + three prose top fixes (snippets not used; coerced to "").
 */
export async function analyzeWithClaude(params: {
  storeUrl: string;
  scrapedContent: string;
  scrapeMode: "firecrawl-markdown" | "fetch-html";
  mobile: LighthouseViewportSnapshot;
  desktop: LighthouseViewportSnapshot;
  fieldMetrics: FieldMetricsSnapshot | null;
  htmlSignalsSummary: MetricsBundleForPrompt["htmlSignalsSummary"];
}): Promise<AIAuditOutput> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    throw new Error("ANTHROPIC_API_KEY is not configured");
  }

  const model = anthropic(anthropicAuditModelId());
  const clipped = params.scrapedContent.slice(0, 28_000);

  const metricsBundle: MetricsBundleForPrompt = {
    storeUrl: params.storeUrl,
    scrapeMode: params.scrapeMode,
    mobile: params.mobile,
    desktop: params.desktop,
    htmlSignalsSummary: params.htmlSignalsSummary,
  };

  const fieldLcp = params.fieldMetrics?.metrics.LARGEST_CONTENTFUL_PAINT_MS;
  const metricsForModel = {
    ...metricsBundle,
    labContext: {
      mobileLabUsesSimulatedThrottling:
        "Google PageSpeed mobile Lighthouse applies simulated slower network+CPU than many real phones on Wi‑Fi.",
      labLcpIsNotUniversalCustomerExperience:
        "Do not describe lab mobile LCP seconds as what all mobile shoppers experience.",
      percentileInFieldMetricsIsP75Value:
        "When present, field metric percentile is the 75th percentile measurement (typical slower visit), not a 0–100 rank vs other sites.",
    },
    fieldMetricsSummary: params.fieldMetrics
      ? {
          source: params.fieldMetrics.source,
          LARGEST_CONTENTFUL_PAINT_MS: fieldLcp
            ? { category: fieldLcp.category, percentile: fieldLcp.percentile }
            : null,
        }
      : null,
  };

  const { object: raw } = await generateObject({
    model,
    schema: aiAuditOutputSchema,
    temperature: 0,
    prompt: [
      "You are CartClinic, a principal Shopify conversion engineer for DTC brands.",
      "Prioritize: Core Web Vitals and performance, accessibility, technical SEO, trust near checkout,",
      "merchandising (value prop, CTAs, collections/PDP), and third-party/script bloat when visible in evidence.",
      "",
      "Structured metrics (ground truth — do not contradict these numbers in prose):",
      JSON.stringify(metricsForModel),
      "",
      `Store URL: ${params.storeUrl}`,
      `Scrape mode: ${params.scrapeMode} (single pass for qualitative review; lab scores come from PageSpeed above).`,
      "",
      "Storefront content (truncated):",
      clipped,
      "",
      "Rules:",
      "- Be deterministic: the same evidence should lead to the same judgments.",
      "- mobileScore and desktopScore (0–100): ONLY when the structured metrics show performanceScore null for that viewport, estimate from content + timing hints.",
      "  When performanceScore is present in structured metrics for a viewport, output that same integer for that viewport (copy the lab value).",
      "- The app may replace headline phone speed with a Chrome UX Report field composite when field LCP has a real bucket (FAST/AVERAGE/SLOW); lab mobile stays in structured metrics as mobile.performanceScore.",
      "- Do NOT output an overall headline score; the app computes it from Lighthouse + trust heuristics.",
      "- executiveSummary: at least 2 short sentences for a non-technical Shopify store owner. Friendly and direct, not corporate jargon. Spell out acronyms once on first use (e.g. SEO = search engine optimization, LCP = largest contentful paint / main content load). Cover performance, accessibility/search if weak in metrics, trust, and merchandising.",
      "- executiveSummary — LAB vs REAL SHOPPERS (mandatory):",
      "  • The structured mobile.* LCP times and mobile performance score come from Google PageSpeed **Lighthouse lab** with **default simulated slower mobile network and CPU**. They are a standardized stress test, NOT proof that every phone customer waits that many seconds.",
      "  • **Forbidden:** implying lab mobile LCP is what \"mobile shoppers\" or \"customers on phones\" universally experience (e.g. \"shoppers face a 7s LCP\", \"lost sales on phones because of X seconds\" based only on lab LCP).",
      "  • **Required when citing mobile LCP or mobile lab performance:** qualify with language like \"Google's lab test (simulated mobile)\", \"under PageSpeed's throttled mobile test\", or \"in Google's automated mobile check\" — and note that **real phones on fast Wi‑Fi often load faster** when the lab number looks slow.",
      "  • If fieldMetricsSummary.LARGEST_CONTENTFUL_PAINT_MS includes a numeric percentile, **lead** the performance part of executiveSummary with that real-user p75 main-content timing; state lab mobile LCP second and briefly (simulated mobile). Prefer field-first whenever that object is present.",
      "  • Keep performance stakes truthful: do not tie dramatic conversion claims **only** to lab LCP seconds.",
      "- topFixes: exactly 3 items, highest revenue impact first. Spread across pillars when possible (performance, accessibility, seo, best_practices, trust).",
      "- Each fix is a prose recommendation only: title, explanation, language (category of work), optional pillar. No copy-paste code.",
      "- Each topFixes explanation: same audience—say why it matters for shoppers or sales before any technical detail. Frame actions in theme or app settings, not raw code.",
      "- Each fix: pillar (optional but preferred) — one of performance, accessibility, seo, best_practices, trust, general.",
      "- language: best label for the kind of work (liquid, html, tailwind, css, javascript, json, or other)—not a code sample.",
      "- snippet: MUST be exactly an empty string \"\" (the app does not store code snippets).",
    ].join("\n"),
  });

  return normalizeModelOutput(raw);
}

export { anthropicAuditModelId as auditModelId } from "./anthropic-model";
