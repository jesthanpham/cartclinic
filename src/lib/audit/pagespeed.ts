import type {
  FieldMetricsSnapshot,
  LighthouseViewportSnapshot,
  SlimLighthouseAudit,
} from "./schemas";

/** Performance audits we persist (slim fields only; no `details` blobs). */
export const LIGHTHOUSE_PERF_AUDIT_IDS = [
  "total-blocking-time",
  "speed-index",
  "interactive",
  "unused-javascript",
  "unused-css-rules",
  "render-blocking-resources",
  "uses-optimized-images",
  "modern-image-formats",
  "offscreen-images",
  "third-party-summary",
  "largest-contentful-paint-element",
  "layout-shift-elements",
  "network-requests",
  "total-byte-weight",
  "interaction-to-next-paint",
] as const;

/** High-signal accessibility audits from Lighthouse (PSI JSON). */
export const LIGHTHOUSE_A11Y_AUDIT_IDS = [
  "color-contrast",
  "image-alt",
  "link-name",
  "button-name",
  "html-has-lang",
  "heading-order",
  "label",
  "document-title",
] as const;

/** High-signal SEO audits from Lighthouse (PSI JSON). */
export const LIGHTHOUSE_SEO_AUDIT_IDS = [
  "document-title",
  "meta-description",
  "canonical",
  "is-crawlable",
  "robots-txt",
  "hreflang",
  "structured-data",
  "link-text",
] as const;

/** High-signal best-practices audits from Lighthouse (PSI JSON). */
export const LIGHTHOUSE_BP_AUDIT_IDS = [
  "is-on-https",
  "geolocation-on-start",
  "notification-on-start",
  "image-aspect-ratio",
  "deprecations",
  "third-party-cookies",
  "charset",
  "doctype",
] as const;

const PSI_CATEGORIES = [
  "performance",
  "accessibility",
  "seo",
  "best-practices",
] as const;

type PageSpeedAudit = {
  displayValue?: string;
  numericValue?: number;
  score?: number | null;
};

type LoadingExperienceMetrics = Record<
  string,
  | {
      category?: string;
      percentile?: number;
    }
  | undefined
>;

export type PageSpeedResponse = {
  lighthouseResult?: {
    categories?: Record<
      string,
      { score?: number | null } | undefined
    >;
    audits?: Record<string, PageSpeedAudit | undefined>;
  };
  loadingExperience?: {
    metrics?: LoadingExperienceMetrics;
  };
  originLoadingExperience?: {
    metrics?: LoadingExperienceMetrics;
  };
};

export type PageSpeedRunResult = {
  viewport: LighthouseViewportSnapshot;
  field: FieldMetricsSnapshot | null;
};

function pickNumeric(display: string | undefined): number | null {
  if (!display) return null;
  const m = display.match(/[\d.]+/);
  if (!m) return null;
  return Number.parseFloat(m[0]);
}

function categoryScore(
  categories:
    | Record<string, { score?: number | null } | undefined>
    | undefined,
  key: string,
): number | null {
  if (!categories || typeof categories !== "object") return null;
  const raw = categories[key]?.score;
  return typeof raw === "number" ? Math.round(raw * 100) : null;
}

function slimAuditsFor(
  audits: Record<string, PageSpeedAudit | undefined> | undefined,
  ids: readonly string[],
): Record<string, SlimLighthouseAudit> {
  const out: Record<string, SlimLighthouseAudit> = {};
  if (!audits) return out;
  for (const id of ids) {
    const a = audits[id];
    if (!a) continue;
    out[id] = {
      displayValue: a.displayValue ?? null,
      numericValue:
        typeof a.numericValue === "number" && Number.isFinite(a.numericValue)
          ? a.numericValue
          : null,
      score:
        typeof a.score === "number" && Number.isFinite(a.score) ? a.score : null,
    };
  }
  return out;
}

function parseFieldMetrics(data: PageSpeedResponse): FieldMetricsSnapshot | null {
  const urlExp = data.loadingExperience;
  const originExp = data.originLoadingExperience;
  const pick =
    urlExp?.metrics && Object.keys(urlExp.metrics).length > 0
      ? { source: "url" as const, metrics: urlExp.metrics }
      : originExp?.metrics && Object.keys(originExp.metrics).length > 0
        ? { source: "origin" as const, metrics: originExp.metrics }
        : null;
  if (!pick) return null;
  const metrics: FieldMetricsSnapshot["metrics"] = {};
  for (const [k, v] of Object.entries(pick.metrics)) {
    if (!v || typeof v !== "object") continue;
    metrics[k] = {
      category: typeof v.category === "string" ? v.category : null,
      percentile:
        typeof v.percentile === "number" && Number.isFinite(v.percentile)
          ? v.percentile
          : null,
    };
  }
  if (Object.keys(metrics).length === 0) return null;
  return { source: pick.source, metrics };
}

function toViewport(data: PageSpeedResponse): LighthouseViewportSnapshot {
  const lh = data.lighthouseResult;
  if (!lh) {
    return emptyViewport();
  }

  const cats = lh.categories;
  const performanceScore = categoryScore(cats, "performance");
  const accessibilityScore = categoryScore(cats, "accessibility");
  const seoScore = categoryScore(cats, "seo");
  const bestPracticesScore = categoryScore(cats, "best-practices");

  const lcpAudit = lh.audits?.["largest-contentful-paint"];
  const clsAudit = lh.audits?.["cumulative-layout-shift"];
  const fcpAudit = lh.audits?.["first-contentful-paint"];

  const lcpDisplay = lcpAudit?.displayValue ?? null;
  const clsDisplay = clsAudit?.displayValue ?? null;
  const fcpDisplay = fcpAudit?.displayValue ?? null;

  const lcpSeconds =
    typeof lcpAudit?.numericValue === "number"
      ? lcpAudit.numericValue / 1000
      : pickNumeric(lcpDisplay ?? undefined);

  const clsUnitless =
    typeof clsAudit?.numericValue === "number"
      ? clsAudit.numericValue
      : pickNumeric(clsDisplay ?? undefined);

  return {
    performanceScore,
    accessibilityScore,
    seoScore,
    bestPracticesScore,
    lcpDisplay,
    lcpSeconds: Number.isFinite(lcpSeconds as number) ? lcpSeconds : null,
    clsDisplay,
    clsUnitless: Number.isFinite(clsUnitless as number) ? clsUnitless : null,
    fcpDisplay,
    perfAudits: slimAuditsFor(lh.audits, LIGHTHOUSE_PERF_AUDIT_IDS),
    a11yAudits: slimAuditsFor(lh.audits, LIGHTHOUSE_A11Y_AUDIT_IDS),
    seoAudits: slimAuditsFor(lh.audits, LIGHTHOUSE_SEO_AUDIT_IDS),
    bestPracticesAudits: slimAuditsFor(lh.audits, LIGHTHOUSE_BP_AUDIT_IDS),
  };
}

/**
 * Parse a PageSpeed Insights v5 JSON body (for production and unit tests).
 */
export function parsePageSpeedResponse(json: unknown): PageSpeedRunResult {
  const data = json as PageSpeedResponse;
  return {
    viewport: toViewport(data),
    field: parseFieldMetrics(data),
  };
}

export function emptyViewport(): LighthouseViewportSnapshot {
  return {
    performanceScore: null,
    accessibilityScore: null,
    seoScore: null,
    bestPracticesScore: null,
    lcpDisplay: null,
    lcpSeconds: null,
    clsDisplay: null,
    clsUnitless: null,
    fcpDisplay: null,
    perfAudits: {},
    a11yAudits: {},
    seoAudits: {},
    bestPracticesAudits: {},
  };
}

/** @deprecated Use emptyViewport */
export function emptyMetrics(): LighthouseViewportSnapshot {
  return emptyViewport();
}

/**
 * Google PageSpeed Insights v5 — all four Lighthouse categories + field metrics when present.
 */
export async function runPageSpeed(
  pageUrl: string,
  strategy: "mobile" | "desktop",
  apiKey: string,
): Promise<PageSpeedRunResult> {
  const endpoint = new URL(
    "https://www.googleapis.com/pagespeedonline/v5/runPagespeed",
  );
  endpoint.searchParams.set("url", pageUrl);
  endpoint.searchParams.set("strategy", strategy);
  for (const c of PSI_CATEGORIES) {
    endpoint.searchParams.append("category", c);
  }
  endpoint.searchParams.set("key", apiKey);

  const res = await fetch(endpoint.toString(), {
    cache: "no-store",
    next: { revalidate: 0 },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `PageSpeed API error ${res.status}${text ? `: ${text.slice(0, 200)}` : ""}`,
    );
  }

  const json: unknown = await res.json();
  return parsePageSpeedResponse(json);
}
