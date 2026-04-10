import { describe, expect, it } from "vitest";

import { parsePageSpeedResponse } from "./pagespeed";

const SAMPLE = {
  lighthouseResult: {
    categories: {
      performance: { score: 0.87 },
      accessibility: { score: 0.92 },
      seo: { score: 0.75 },
      "best-practices": { score: 0.81 },
    },
    audits: {
      "largest-contentful-paint": {
        displayValue: "1.2 s",
        numericValue: 1200,
      },
      "cumulative-layout-shift": {
        displayValue: "0.05",
        numericValue: 0.05,
      },
      "first-contentful-paint": {
        displayValue: "0.9 s",
        numericValue: 900,
      },
      "total-blocking-time": {
        displayValue: "120 ms",
        numericValue: 120,
        score: 0.9,
      },
    },
  },
  loadingExperience: {
    metrics: {
      FIRST_CONTENTFUL_PAINT_MS: {
        category: "FAST",
        percentile: 1800,
      },
    },
  },
};

describe("parsePageSpeedResponse", () => {
  it("parses categories, CWV, slim audits, and CrUX", () => {
    const { viewport, field } = parsePageSpeedResponse(SAMPLE);

    expect(viewport.performanceScore).toBe(87);
    expect(viewport.accessibilityScore).toBe(92);
    expect(viewport.seoScore).toBe(75);
    expect(viewport.bestPracticesScore).toBe(81);
    expect(viewport.lcpSeconds).toBeCloseTo(1.2, 2);
    expect(viewport.perfAudits["total-blocking-time"]?.numericValue).toBe(120);
    expect(viewport.a11yAudits).toEqual({});
    expect(viewport.seoAudits).toEqual({});
    expect(viewport.bestPracticesAudits).toEqual({});

    expect(field).not.toBeNull();
    expect(field?.source).toBe("url");
    expect(field?.metrics.FIRST_CONTENTFUL_PAINT_MS?.category).toBe("FAST");
  });
});
