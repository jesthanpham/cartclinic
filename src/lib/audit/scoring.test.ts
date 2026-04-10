import { describe, expect, it } from "vitest";

import { emptyViewport } from "./pagespeed";
import {
  aggregateViewportCategory,
  anchorPerformanceScores,
  buildSubscores,
  fieldMobilePerformanceScore,
  weightedOverallScore,
} from "./scoring";

describe("aggregateViewportCategory", () => {
  it("averages when both present", () => {
    expect(aggregateViewportCategory(80, 90)).toBe(85);
  });
  it("returns single when one null", () => {
    expect(aggregateViewportCategory(72, null)).toBe(72);
    expect(aggregateViewportCategory(null, 66)).toBe(66);
  });
  it("returns null when both null", () => {
    expect(aggregateViewportCategory(null, null)).toBeNull();
  });
});

describe("anchorPerformanceScores", () => {
  it("prefers Lighthouse over model when no usable field mobile score", () => {
    const m = { ...emptyViewport(), performanceScore: 88 };
    const d = { ...emptyViewport(), performanceScore: 92 };
    const r = anchorPerformanceScores(m, d, 10, 20, null);
    expect(r.mobileScore).toBe(88);
    expect(r.desktopScore).toBe(92);
    expect(r.mobilePerformanceScoreSource).toBe("lighthouse_lab");
    expect(r.mobileLighthousePerformanceScore).toBe(88);
  });
  it("falls back to model", () => {
    const m = emptyViewport();
    const d = emptyViewport();
    const r = anchorPerformanceScores(m, d, 55, 65, null);
    expect(r).toMatchObject({
      mobileScore: 55,
      desktopScore: 65,
      mobilePerformanceScoreSource: "lighthouse_lab",
      mobileLighthousePerformanceScore: null,
    });
  });
  it("uses CrUX field composite for phone when LCP bucket exists", () => {
    const m = { ...emptyViewport(), performanceScore: 67 };
    const d = { ...emptyViewport(), performanceScore: 97 };
    const fm = {
      source: "origin" as const,
      metrics: {
        LARGEST_CONTENTFUL_PAINT_MS: { category: "FAST", percentile: 1200 },
        INTERACTION_TO_NEXT_PAINT_MS: { category: "AVERAGE", percentile: 200 },
      },
    };
    const r = anchorPerformanceScores(m, d, 10, 20, fm);
    expect(r.mobilePerformanceScoreSource).toBe("crux_field");
    expect(r.mobileLighthousePerformanceScore).toBe(67);
    expect(r.mobileScore).toBe(83);
    expect(r.desktopScore).toBe(97);
  });
});

describe("fieldMobilePerformanceScore", () => {
  it("returns null without LCP bucket", () => {
    expect(fieldMobilePerformanceScore(null)).toBeNull();
    expect(
      fieldMobilePerformanceScore({
        source: "url",
        metrics: {
          LARGEST_CONTENTFUL_PAINT_MS: { category: "NONE", percentile: null },
        },
      }),
    ).toBeNull();
  });
  it("averages LCP with INP when both buckets exist", () => {
    const s = fieldMobilePerformanceScore({
      source: "url",
      metrics: {
        LARGEST_CONTENTFUL_PAINT_MS: { category: "FAST", percentile: 1 },
        INTERACTION_TO_NEXT_PAINT_MS: { category: "SLOW", percentile: 1 },
      },
    });
    expect(s).toBe(68);
  });
});

describe("buildSubscores and weightedOverallScore", () => {
  it("computes weighted headline from subscores", () => {
    const sub = {
      performance: 100,
      accessibility: 100,
      seo: 100,
      bestPractices: 100,
      trust: 100,
    };
    expect(weightedOverallScore(sub)).toBe(100);
  });

  it("imputes missing categories from anchored perf mean", () => {
    const mobile = {
      ...emptyViewport(),
      performanceScore: 80,
      accessibilityScore: null,
      seoScore: null,
      bestPracticesScore: null,
    };
    const desktop = {
      ...emptyViewport(),
      performanceScore: 90,
      accessibilityScore: null,
      seoScore: null,
      bestPracticesScore: null,
    };
    const { subscores, imputed } = buildSubscores(mobile, desktop, 70, 85);
    expect(imputed.accessibility).toBe(true);
    expect(subscores.performance).toBe(85);
    expect(subscores.accessibility).toBe(85);
    expect(subscores.trust).toBe(70);
    expect(weightedOverallScore(subscores)).toBeGreaterThan(0);
  });

  it("uses mobile performance override for pillar when provided", () => {
    const mobile = {
      ...emptyViewport(),
      performanceScore: 40,
      accessibilityScore: 80,
      seoScore: 80,
      bestPracticesScore: 80,
    };
    const desktop = {
      ...emptyViewport(),
      performanceScore: 100,
      accessibilityScore: 80,
      seoScore: 80,
      bestPracticesScore: 80,
    };
    const { subscores } = buildSubscores(mobile, desktop, 70, 70, {
      mobilePerformanceScoreOverride: 90,
    });
    expect(subscores.performance).toBe(95);
  });
});
