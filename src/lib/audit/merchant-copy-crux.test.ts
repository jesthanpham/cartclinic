import { describe, expect, it } from "vitest";

import {
  cruxMetricRowParts,
  fieldLcpP75IfPresent,
  formatCruxLineForMerchant,
  formatCruxP75Value,
} from "./merchant-copy";

describe("formatCruxP75Value", () => {
  it("formats time metrics in ms as seconds when >= 1000", () => {
    expect(formatCruxP75Value("FIRST_CONTENTFUL_PAINT_MS", 1800)).toBe("~1.8 s");
    expect(formatCruxP75Value("LARGEST_CONTENTFUL_PAINT_MS", 2500)).toBe("~2.5 s");
  });

  it("formats sub-second times in ms", () => {
    expect(formatCruxP75Value("FIRST_CONTENTFUL_PAINT_MS", 800)).toBe("~800 ms");
    expect(formatCruxP75Value("FIRST_INPUT_DELAY_MS", 12)).toBe("~12 ms");
  });

  it("formats CLS as a small decimal with CLS suffix", () => {
    expect(formatCruxP75Value("CUMULATIVE_LAYOUT_SHIFT_SCORE", 0.042)).toBe("~0.042 CLS");
    expect(formatCruxP75Value("CUMULATIVE_LAYOUT_SHIFT_SCORE", 0)).toBe("~0 CLS");
  });

  it("returns — for non-finite values", () => {
    expect(formatCruxP75Value("LARGEST_CONTENTFUL_PAINT_MS", NaN)).toBe("—");
  });
});

describe("fieldLcpP75IfPresent", () => {
  it("returns formatted LCP when CrUX row exists", () => {
    const out = fieldLcpP75IfPresent({
      source: "url",
      metrics: {
        LARGEST_CONTENTFUL_PAINT_MS: { category: "FAST", percentile: 1200 },
      },
    });
    expect(out?.formatted).toBe("~1.2 s");
    expect(out?.categoryLabel).toBe("Usually fast");
  });

  it("returns null when field metrics missing or no percentile", () => {
    expect(fieldLcpP75IfPresent(null)).toBeNull();
    expect(
      fieldLcpP75IfPresent({
        source: "origin",
        metrics: { LARGEST_CONTENTFUL_PAINT_MS: { category: "FAST", percentile: null } },
      }),
    ).toBeNull();
  });
});

describe("cruxMetricRowParts & formatCruxLineForMerchant", () => {
  it("does not append intrusive p75 suffix or mislabel as rank vs other sites", () => {
    const line = formatCruxLineForMerchant("LARGEST_CONTENTFUL_PAINT_MS", "FAST", 1200);
    expect(line).not.toMatch(/vs other sites/i);
    expect(line).not.toMatch(/\d{2,}th percentile/i);
    expect(line).toContain("Usually fast");
    expect(line).not.toMatch(/\(p75\)/);
    expect(line).toContain("~1.2 s");
  });

  it("returns structured parts for UI", () => {
    const row = cruxMetricRowParts("INTERACTION_TO_NEXT_PAINT_MS", "AVERAGE", 234);
    expect(row.label).toBe("Interaction delay (INP)");
    expect(row.experience).toBe("Mixed / average");
    expect(row.categoryToken).toBe("AVERAGE");
    expect(row.p75Display).toBe("~234 ms");
  });
});
