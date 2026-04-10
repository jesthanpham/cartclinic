import type {
  AuditSubscores,
  FieldMetricsSnapshot,
  LighthouseViewportSnapshot,
} from "./schemas";

/**
 * Tunable composite weights (must sum to 1).
 * Headline phone speed uses Chrome UX Report field buckets when LCP has FAST/AVERAGE/SLOW;
 * otherwise Lighthouse lab mobile. Desktop headline speed stays lab.
 */
export const SCORE_WEIGHTS = {
  performance: 0.35,
  accessibility: 0.15,
  seo: 0.15,
  bestPractices: 0.1,
  trust: 0.25,
} as const;

export type ScoreWeights = typeof SCORE_WEIGHTS;

export type ScoreDerivationDetail = {
  headlineMode: "weighted_composite";
  performanceViewportMode:
    | "lighthouse_both"
    | "lighthouse_partial"
    | "model_estimates";
  weights: ScoreWeights;
  inputsPresent: {
    pageSpeed: boolean;
    trustHeuristic: boolean;
    fieldData: boolean;
  };
  /** Phone speed number: CrUX field composite when LCP bucket exists; else Lighthouse lab. */
  mobilePerformanceScoreSource: "crux_field" | "lighthouse_lab";
  /** Lab mobile performance 0–100 when PSI returned it; used when source is crux_field for transparency. */
  mobileLighthousePerformanceScore: number | null;
  /** When Lighthouse category missing for both viewports, value was imputed from performance subscore. */
  imputedFromPerformance: {
    accessibility: boolean;
    seo: boolean;
    bestPractices: boolean;
  };
};

function clampInt(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Map CrUX FAST/AVERAGE/SLOW to a 0–100-style point value for compositing. */
function cruxCategoryToPerfPoints(category: string | null | undefined): number | null {
  if (category == null || category === "") return null;
  const u = category.toUpperCase();
  if (u === "FAST") return 100;
  if (u === "AVERAGE") return 65;
  if (u === "SLOW") return 35;
  if (u === "NONE") return null;
  return null;
}

/**
 * Single mobile “performance” number from Chrome UX Report when data is sufficient.
 * Requires LCP with a real bucket (FAST/AVERAGE/SLOW); averages with INP/FID and CLS when present.
 */
export function fieldMobilePerformanceScore(
  fm: FieldMetricsSnapshot | null | undefined,
): number | null {
  if (!fm?.metrics) return null;
  const lcpPts = cruxCategoryToPerfPoints(fm.metrics.LARGEST_CONTENTFUL_PAINT_MS?.category);
  if (lcpPts == null) return null;

  const parts = [lcpPts];
  const inp =
    fm.metrics.INTERACTION_TO_NEXT_PAINT_MS ?? fm.metrics.FIRST_INPUT_DELAY_MS;
  const inpPts = cruxCategoryToPerfPoints(inp?.category);
  if (inpPts != null) parts.push(inpPts);
  const clsPts = cruxCategoryToPerfPoints(fm.metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE?.category);
  if (clsPts != null) parts.push(clsPts);

  return clampInt(parts.reduce((a, b) => a + b, 0) / parts.length);
}

export function aggregateViewportCategory(
  mobile: number | null,
  desktop: number | null,
): number | null {
  if (mobile != null && desktop != null) {
    return clampInt((mobile + desktop) / 2);
  }
  if (mobile != null) return clampInt(mobile);
  if (desktop != null) return clampInt(desktop);
  return null;
}

/**
 * Build pillar subscores. Missing Lighthouse categories impute from lab performance mean (documented in derivation).
 * @param anchoredPerfMean Integer mean of viewport performance scores after Lighthouse/model merge (used when PSI perf category is null).
 */
export function buildSubscores(
  mobile: LighthouseViewportSnapshot,
  desktop: LighthouseViewportSnapshot,
  trustScore: number,
  anchoredPerfMean: number,
  opts?: { mobilePerformanceScoreOverride?: number },
): { subscores: AuditSubscores; imputed: ScoreDerivationDetail["imputedFromPerformance"] } {
  const mobilePerf =
    opts?.mobilePerformanceScoreOverride != null &&
    Number.isFinite(opts.mobilePerformanceScoreOverride)
      ? clampInt(opts.mobilePerformanceScoreOverride)
      : mobile.performanceScore;
  const perf = aggregateViewportCategory(mobilePerf, desktop.performanceScore);

  let a11y = aggregateViewportCategory(
    mobile.accessibilityScore,
    desktop.accessibilityScore,
  );
  let seo = aggregateViewportCategory(mobile.seoScore, desktop.seoScore);
  let bp = aggregateViewportCategory(
    mobile.bestPracticesScore,
    desktop.bestPracticesScore,
  );

  const imputed = {
    accessibility: false,
    seo: false,
    bestPractices: false,
  };

  const perfFallback = clampInt(anchoredPerfMean);

  if (a11y == null) {
    a11y = perfFallback;
    imputed.accessibility = true;
  }
  if (seo == null) {
    seo = perfFallback;
    imputed.seo = true;
  }
  if (bp == null) {
    bp = perfFallback;
    imputed.bestPractices = true;
  }

  const performance = perf ?? perfFallback;

  return {
    subscores: {
      performance: clampInt(performance),
      accessibility: clampInt(a11y),
      seo: clampInt(seo),
      bestPractices: clampInt(bp),
      trust: clampInt(trustScore),
    },
    imputed,
  };
}

export function weightedOverallScore(sub: AuditSubscores): number {
  const w = SCORE_WEIGHTS;
  const raw =
    sub.performance * w.performance +
    sub.accessibility * w.accessibility +
    sub.seo * w.seo +
    sub.bestPractices * w.bestPractices +
    sub.trust * w.trust;
  return clampInt(raw);
}

export function performanceViewportMode(
  mobile: LighthouseViewportSnapshot,
  desktop: LighthouseViewportSnapshot,
): ScoreDerivationDetail["performanceViewportMode"] {
  const m = mobile.performanceScore;
  const d = desktop.performanceScore;
  if (m != null && d != null) return "lighthouse_both";
  if (m != null || d != null) return "lighthouse_partial";
  return "model_estimates";
}

export function anchorPerformanceScores(
  mobile: LighthouseViewportSnapshot,
  desktop: LighthouseViewportSnapshot,
  modelMobile: number,
  modelDesktop: number,
  fieldMetrics: FieldMetricsSnapshot | null,
): {
  mobileScore: number;
  desktopScore: number;
  mobilePerformanceScoreSource: ScoreDerivationDetail["mobilePerformanceScoreSource"];
  mobileLighthousePerformanceScore: number | null;
} {
  const labMobile =
    mobile.performanceScore != null ? clampInt(mobile.performanceScore) : null;
  const fieldMobile = fieldMobilePerformanceScore(fieldMetrics);

  let mobileScore: number;
  let mobilePerformanceScoreSource: ScoreDerivationDetail["mobilePerformanceScoreSource"];

  if (fieldMobile != null) {
    mobileScore = fieldMobile;
    mobilePerformanceScoreSource = "crux_field";
  } else {
    mobileScore = clampInt(labMobile ?? modelMobile);
    mobilePerformanceScoreSource = "lighthouse_lab";
  }

  const desktopScore = clampInt(desktop.performanceScore ?? modelDesktop);

  return {
    mobileScore,
    desktopScore,
    mobilePerformanceScoreSource,
    mobileLighthousePerformanceScore: labMobile,
  };
}

export function buildScoreDerivation(params: {
  mobile: LighthouseViewportSnapshot;
  desktop: LighthouseViewportSnapshot;
  trustHeuristic: boolean;
  fieldData: boolean;
  pageSpeed: boolean;
  imputed: ScoreDerivationDetail["imputedFromPerformance"];
  mobilePerformanceScoreSource: ScoreDerivationDetail["mobilePerformanceScoreSource"];
  mobileLighthousePerformanceScore: number | null;
}): ScoreDerivationDetail {
  return {
    headlineMode: "weighted_composite",
    performanceViewportMode: performanceViewportMode(
      params.mobile,
      params.desktop,
    ),
    weights: SCORE_WEIGHTS,
    inputsPresent: {
      pageSpeed: params.pageSpeed,
      trustHeuristic: params.trustHeuristic,
      fieldData: params.fieldData,
    },
    mobilePerformanceScoreSource: params.mobilePerformanceScoreSource,
    mobileLighthousePerformanceScore: params.mobileLighthousePerformanceScore,
    imputedFromPerformance: params.imputed,
  };
}
