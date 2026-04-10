import type { HtmlAuditSignals } from "./html-signals";
import { analyzeHtmlSignals } from "./html-signals";
import {
  fetchHtmlForSignals,
  scrapeStorefront,
  scrapeWithFetch,
} from "./firecrawl";
import {
  emptyViewport,
  runPageSpeed,
  type PageSpeedRunResult,
} from "./pagespeed";
import type { CartClinicReport, LighthouseViewportSnapshot } from "./schemas";
import {
  anchorPerformanceScores,
  buildScoreDerivation,
  buildSubscores,
  weightedOverallScore,
} from "./scoring";
import { auditModelId } from "./analyze";
import { fetchSiteDiagnostics, type SiteDiagnostics } from "./site-diagnostics";

export type AuditContext = {
  storeUrl: string;
  mobile: LighthouseViewportSnapshot;
  desktop: LighthouseViewportSnapshot;
  fieldMetrics: CartClinicReport["performanceMetrics"]["fieldMetrics"];
  scrapeMode: "firecrawl-markdown" | "fetch-html";
  scrapedContent: string;
  scrapeTitle: string | undefined;
  htmlForSignals: string;
  htmlSignals: HtmlAuditSignals;
  psiKeyPresent: boolean;
  siteDiagnostics: SiteDiagnostics;
};

async function runScrape(url: string): Promise<{
  scrapeMode: AuditContext["scrapeMode"];
  scrapedContent: string;
  scrapeTitle: string | undefined;
}> {
  try {
    const fc = await scrapeStorefront(url);
    return {
      scrapeMode: "firecrawl-markdown",
      scrapedContent:
        fc.markdown.length > 0
          ? fc.markdown
          : "(empty markdown — theme may block bots)",
      scrapeTitle: fc.title,
    };
  } catch (fireErr) {
    console.warn("[audit] Firecrawl failed, using fetch fallback:", fireErr);
    const html = await scrapeWithFetch(url);
    return {
      scrapeMode: "fetch-html",
      scrapedContent: html,
      scrapeTitle: undefined,
    };
  }
}

/**
 * PageSpeed + scrape + HTML signals (no LLM). Used by POST /api/audit.
 */
export async function loadAuditContext(storeUrl: string): Promise<AuditContext> {
  const psiKey = process.env.GOOGLE_PAGESPEED_API_KEY?.trim();

  const emptyRun = (): PageSpeedRunResult => ({
    viewport: emptyViewport(),
    field: null,
  });

  const [[mobileRun, desktopRun], scraped, siteDiagnostics] = await Promise.all([
    psiKey
      ? Promise.all([
          runPageSpeed(storeUrl, "mobile", psiKey),
          runPageSpeed(storeUrl, "desktop", psiKey),
        ])
      : Promise.resolve([emptyRun(), emptyRun()]),
    runScrape(storeUrl),
    fetchSiteDiagnostics(storeUrl),
  ]);

  const mobile = mobileRun.viewport;
  const desktop = desktopRun.viewport;
  const fieldMetrics = mobileRun.field ?? desktopRun.field;

  const htmlForSignals =
    scraped.scrapeMode === "fetch-html"
      ? scraped.scrapedContent
      : await fetchHtmlForSignals(storeUrl);

  const htmlSignals = analyzeHtmlSignals(htmlForSignals, storeUrl);

  return {
    storeUrl,
    mobile,
    desktop,
    fieldMetrics,
    scrapeMode: scraped.scrapeMode,
    scrapedContent: scraped.scrapedContent,
    scrapeTitle: scraped.scrapeTitle,
    htmlForSignals,
    htmlSignals,
    psiKeyPresent: Boolean(psiKey),
    siteDiagnostics,
  };
}

export function trustHeuristicFromHtml(htmlForSignals: string): boolean {
  return (
    htmlForSignals.length >= 80 &&
    /<(html|head|body)\b/i.test(htmlForSignals.slice(0, 8000))
  );
}

/**
 * Build scores + fullReport shell; merge AI narrative and fixes in later steps.
 */
export function assembleCartClinicReport(params: {
  ctx: AuditContext;
  /** Lighthouse viewport anchors use these when lab perf is null */
  modelMobileScore: number;
  modelDesktopScore: number;
  executiveSummary: string;
  topFixes: CartClinicReport["topFixes"];
}): CartClinicReport {
  const { ctx, modelMobileScore, modelDesktopScore, executiveSummary, topFixes } =
    params;

  const {
    mobileScore,
    desktopScore,
    mobilePerformanceScoreSource,
    mobileLighthousePerformanceScore,
  } = anchorPerformanceScores(
    ctx.mobile,
    ctx.desktop,
    modelMobileScore,
    modelDesktopScore,
    ctx.fieldMetrics,
  );
  const anchoredPerfMean = Math.round((mobileScore + desktopScore) / 2);
  const { subscores, imputed } = buildSubscores(
    ctx.mobile,
    ctx.desktop,
    ctx.htmlSignals.trustScore,
    anchoredPerfMean,
    mobilePerformanceScoreSource === "crux_field"
      ? { mobilePerformanceScoreOverride: mobileScore }
      : undefined,
  );
  const overallScore = weightedOverallScore(subscores);

  const scoreDerivation = buildScoreDerivation({
    mobile: ctx.mobile,
    desktop: ctx.desktop,
    trustHeuristic: trustHeuristicFromHtml(ctx.htmlForSignals),
    fieldData: ctx.fieldMetrics != null,
    pageSpeed: ctx.psiKeyPresent,
    imputed,
    mobilePerformanceScoreSource,
    mobileLighthousePerformanceScore,
  });

  const fetchedAt = new Date().toISOString();

  const performanceMetrics: CartClinicReport["performanceMetrics"] = {
    mobile: ctx.mobile,
    desktop: ctx.desktop,
    fetchedAt,
    fieldMetrics: ctx.fieldMetrics,
  };

  const fullReport: CartClinicReport["fullReport"] = {
    executiveSummary,
    generatedAt: fetchedAt,
    scrapeMode: ctx.scrapeMode,
    scrapeTitle: ctx.scrapeTitle ?? null,
    scrapeChars: ctx.scrapedContent.length,
    auditModel: auditModelId(),
    scoreDerivation,
    lighthouse: {
      mobile: ctx.mobile,
      desktop: ctx.desktop,
    },
    htmlSignals: ctx.htmlSignals,
    subscores,
    siteDiagnostics: ctx.siteDiagnostics,
  };

  return {
    reportVersion: 2,
    storeUrl: ctx.storeUrl,
    overallScore,
    mobileScore,
    desktopScore,
    subscores,
    performanceMetrics,
    topFixes,
    fullReport,
  };
}
