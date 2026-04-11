import type { CartClinicReport, FieldMetricsSnapshot, LighthouseViewportSnapshot } from "./schemas";
import type { ScoreDerivationDetail } from "./scoring";

/** Short labels for dashboard sections (Shopify merchant audience). */
export const merchantCopy = {
  pageTitle: "Your store audit",
  overallScore: "Your store’s overall score",
  /** Under the overall ring: clarify that speed lines are not extra inputs. */
  overallScoreBlendHint:
    "Overall mixes only the five pillar scores below (weighted). Phone and computer speed are a Performance breakdown — they don’t stack on top as extra points.",
  speedByDeviceTitle: "Speed by device",
  speedByDeviceHint:
    "Compare phone vs computer. These feed into your Performance score above — they are not added again into overall.",
  speedTilePhoneLab: "Phone (Google lab)",
  speedTilePhoneField: "Phone (Chrome users)",
  speedTileComputerLab: "Computer (Google lab)",
  speedTileComputerField: "Computer (Chrome users)",
  speedByDeviceFieldFootnote:
    "Chrome user numbers use Google’s URL-level data in PageSpeed. Phone and computer field tiles show the same composite when present—Google does not expose separate desktop field scores in this report.",
  headlinePillars: "Scores that feed your headline grade",
  labSpeedScores: "Speed scores (Google’s lab test)",
  /** Suffix after headline phone score when sourced from Chrome UX Report field data. */
  phoneSpeedFieldSuffix: "phone (Chrome user experience)",
  /** Suffix after headline computer score (always lab). */
  computerSpeedLabSuffix: "computer (Google PageSpeed lab)",
  googleLabHomepage: "Google’s lab test (homepage)",
  googleLabHomepageHint:
    "Google runs an automated check on this page—not a full store crawl. Scores are 0–100.",
  speedStabilityLab: "Speed & stability (lab)",
  speedStabilityLabHint:
    "LCP (Largest Contentful Paint) is roughly when the main content shows. CLS (Cumulative Layout Shift) is how much the page jumps while loading. When Chrome field data exists, we show real-user signals alongside lab scores in Speed by device; the Google lab number (simulated slower mobile network and CPU on phone) stays useful for comparisons and finding bottlenecks.",
  phoneLcpPrimaryFieldLead: "Real Chrome users (main content)",
  phoneLcpLabSecondary: "Google lab (simulated mobile)",
  /** Native tooltip on lab LCP values (phone + computer). */
  labLcpValueTooltip:
    "Google PageSpeed lab: simulated network and device. Your personal phone on a fast connection may load much faster. Use this to spot issues, not as an exact stopwatch for every visitor.",
  realShoppers: "Real shoppers (Chrome data)",
  realShoppersHint:
    "From Google’s public Chrome experience data for your site or domain—not blended into your headline score. “Usually fast,” “Mixed,” and “Often slow” are Google’s buckets for real users. When a number appears, it’s the 75th percentile for that metric (a typical slower visit), not a “percentile rank vs other sites.”",
  cartCheckoutFiles: "Cart, checkout & Google’s files",
  cartCheckoutHint:
    "Quick checks that your cart and checkout URLs respond, and that robots.txt / sitemap look reachable.",
  homepageBasics: "Homepage basics we checked",
  homepageBasicsHint: "Simple HTML checks on the page we fetched—useful alongside Google’s SEO checks.",
  thingsFlagged: "Things Google flagged (worth fixing)",
  topFixes: "Top fixes to ship",
  topFixesHint:
    "Practical recommendations you can act on in your theme or storefront settings—prioritized by impact.",
  lighthouseDetails: "All Google check rows (technical)",
  sinceLastCheck: "Since your last check",
  newAudit: "Run a new audit",
  scorePillHint: "100 means Google marked this check as passing.",
} as const;

const CRUX_FRIENDLY: Record<string, string> = {
  LARGEST_CONTENTFUL_PAINT_MS: "Main content load time",
  INTERACTION_TO_NEXT_PAINT_MS: "Interaction delay (INP)",
  FIRST_INPUT_DELAY_MS: "First tap/click delay",
  CUMULATIVE_LAYOUT_SHIFT_SCORE: "Layout shift (jumpiness)",
  FIRST_CONTENTFUL_PAINT_MS: "First paint on screen",
  EXPERIMENTAL_TIME_TO_FIRST_BYTE_MS: "Time to first byte (experimental)",
};

export function cruxMetricFriendlyName(apiKey: string): string {
  return CRUX_FRIENDLY[apiKey] ?? apiKey.replace(/_MS$/i, "").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export function cruxCategoryPlain(category: string | null | undefined): string {
  if (category == null || category === "") return "—";
  const u = category.toUpperCase();
  if (u === "FAST") return "Usually fast";
  if (u === "AVERAGE") return "Mixed / average";
  if (u === "SLOW") return "Often slow";
  if (u === "NONE") return "Not enough data";
  return category;
}

/** Uppercase CrUX category for styling, or null if unknown / empty. */
export function cruxCategoryToken(category: string | null | undefined): "FAST" | "AVERAGE" | "SLOW" | "NONE" | null {
  if (category == null || category === "") return null;
  const u = category.toUpperCase();
  if (u === "FAST" || u === "AVERAGE" || u === "SLOW" || u === "NONE") return u;
  return null;
}

/**
 * CrUX `percentile` is the 75th-percentile **value** of the metric (e.g. LCP in ms), not a 0–100 rank.
 */
export function formatCruxP75Value(metricKey: string, percentile: number): string {
  if (!Number.isFinite(percentile)) return "—";
  const key = metricKey.toUpperCase();

  if (key === "CUMULATIVE_LAYOUT_SHIFT_SCORE") {
    const t = percentile.toFixed(3).replace(/\.?0+$/, "");
    return `~${t} CLS`;
  }

  if (key.endsWith("_MS") || key.includes("_MS_")) {
    const ms = percentile;
    if (ms >= 1000) {
      const s = ms / 1000;
      const dec = s >= 10 ? 1 : 2;
      let t = s.toFixed(dec);
      if (dec === 2) t = t.replace(/(\.\d*[1-9])0+$/, "$1").replace(/\.0+$/, "");
      else t = t.replace(/\.0$/, "");
      return `~${t} s`;
    }
    return `~${Math.round(ms)} ms`;
  }

  const t = Number.isInteger(percentile) ? String(percentile) : percentile.toFixed(2).replace(/\.?0+$/, "");
  return `~${t}`;
}

/** CrUX metric key for URL/origin main-content (LCP) in field data. */
export const CRUX_LCP_METRIC_KEY = "LARGEST_CONTENTFUL_PAINT_MS" as const;

/** When CrUX includes LCP p75, use for primary UI vs lab. */
export function fieldLcpP75IfPresent(
  fm: FieldMetricsSnapshot | null | undefined,
): { formatted: string; categoryLabel: string } | null {
  const row = fm?.metrics[CRUX_LCP_METRIC_KEY];
  if (!row || row.percentile == null || !Number.isFinite(row.percentile)) return null;
  return {
    formatted: formatCruxP75Value(CRUX_LCP_METRIC_KEY, row.percentile),
    categoryLabel: cruxCategoryPlain(row.category),
  };
}

export type CruxMetricRowParts = {
  apiKey: string;
  label: string;
  experience: string;
  categoryToken: ReturnType<typeof cruxCategoryToken>;
  p75Display: string | null;
};

export function cruxMetricRowParts(
  apiKey: string,
  category: string | null | undefined,
  percentile: number | null | undefined,
): CruxMetricRowParts {
  const label = cruxMetricFriendlyName(apiKey);
  const experience = cruxCategoryPlain(category);
  const categoryToken = cruxCategoryToken(category);
  const p75Display =
    percentile != null && Number.isFinite(percentile) ? formatCruxP75Value(apiKey, percentile) : null;
  return { apiKey, label, experience, categoryToken, p75Display };
}

/** Plain one-line summary (e.g. exports); prefer structured `cruxMetricRowParts` in UI. */
export function formatCruxLineForMerchant(
  apiKey: string,
  category: string | null | undefined,
  percentile: number | null | undefined,
): string {
  const { label, experience, p75Display } = cruxMetricRowParts(apiKey, category, percentile);
  const tail = p75Display ? ` · ${p75Display}` : "";
  return `${label}: ${experience}${tail}`;
}

/** Plain-text line for exports when headline phone score is field- vs lab-sourced. */
export function speedScoresLinePlain(report: CartClinicReport): string {
  const sd = report.fullReport.scoreDerivation as ScoreDerivationDetail | undefined;
  const src = sd?.mobilePerformanceScoreSource ?? "lighthouse_lab";
  if (src === "crux_field") {
    const lab = sd?.mobileLighthousePerformanceScore;
    const labPart =
      lab != null && Number.isFinite(lab)
        ? ` Google lab mobile (comparison): ${Math.round(lab)}.`
        : "";
    return `Phone speed ${report.mobileScore} (Chrome user experience / field data) · Computer ${report.desktopScore} (Google PageSpeed lab).${labPart}`;
  }
  return `Lab performance — Mobile: ${report.mobileScore}, Desktop: ${report.desktopScore}`;
}

export function labCategoriesPlainLine(
  viewport: LighthouseViewportSnapshot,
  device: "phone" | "computer",
): string {
  const who = device === "phone" ? "Phone" : "Computer";
  return `${who} test: Performance ${viewport.performanceScore ?? "—"}, Accessibility ${viewport.accessibilityScore ?? "—"}, Search (SEO) ${viewport.seoScore ?? "—"}, Best practices ${viewport.bestPracticesScore ?? "—"}`;
}

/** One line per Lighthouse category for list UIs (phone / computer). */
export function labCategoryBulletLines(viewport: LighthouseViewportSnapshot): string[] {
  return [
    `Performance — ${viewport.performanceScore ?? "—"}`,
    `Accessibility — ${viewport.accessibilityScore ?? "—"}`,
    `Search (SEO) — ${viewport.seoScore ?? "—"}`,
    `Best practices — ${viewport.bestPracticesScore ?? "—"}`,
  ];
}

/**
 * Split executive summary into short bullets without breaking decimals like "2.5s".
 * Splits on ! or ? followed by whitespace, or on ". " only when the period is not between two digits.
 */
export function summaryToBullets(text: string, maxItems = 5): string[] {
  const t = text.trim();
  if (!t) return [];
  const parts = t.split(/(?<=[!?])\s+|(?<=(?<!\d)\.(?!\d))\s+/);
  const chunks = parts.map((s) => s.trim()).filter(Boolean);
  if (chunks.length <= 1) return [t];
  return chunks.slice(0, maxItems);
}

/** One-line plain explanation for allowlisted Lighthouse audit ids (fallback: use title-cased id in UI). */
const AUDIT_MERCHANT: Record<string, string> = {
  "total-blocking-time": "Main thread busy time (delays taps and scroll)",
  "speed-index": "How quickly content shows while loading",
  interactive: "When the page becomes usable (Time to Interactive)",
  "unused-javascript": "JavaScript loaded but not needed (slows the page)",
  "unused-css-rules": "CSS loaded but not used",
  "render-blocking-resources": "Files that delay first paint",
  "uses-optimized-images": "Images could be smaller or better compressed",
  "modern-image-formats": "Using newer image formats (e.g. WebP) could help",
  "offscreen-images": "Images loading before shoppers scroll to them",
  "third-party-summary": "Third-party scripts (apps, tags) and their cost",
  "largest-contentful-paint-element": "Which element is the “main content” for load time",
  "layout-shift-elements": "What moved on screen (layout shift)",
  "network-requests": "How many network requests the page makes",
  "total-byte-weight": "Total download size of the page",
  "interaction-to-next-paint": "Delay after someone interacts (INP-related)",
  "color-contrast": "Text vs background contrast (readability)",
  "image-alt": "Images missing or weak alt text (screen readers & SEO)",
  "link-name": "Links without clear text (where do they go?)",
  "button-name": "Buttons without clear labels",
  "html-has-lang": "Page language not set on <html> (accessibility)",
  "heading-order": "Heading levels out of order (skipping H1→H3, etc.)",
  label: "Form fields missing labels",
  "document-title": "Browser tab / search title for the page",
  "meta-description": "Short description for Google search results",
  canonical: "Canonical URL (avoid duplicate content issues)",
  "is-crawlable": "Whether Googlebot can crawl this page",
  "robots-txt": "robots.txt rules affecting crawlers",
  hreflang: "Language/region tags for international SEO",
  "structured-data": "Structured data (rich results) on the page",
  "link-text": "Generic link text like “click here”",
  "is-on-https": "Site should use HTTPS",
  "geolocation-on-start": "Asking for location as soon as the page loads",
  "notification-on-start": "Push notifications requested immediately",
  "image-aspect-ratio": "Images stretched or squashed (wrong aspect ratio)",
  deprecations: "Using outdated browser APIs",
  "third-party-cookies": "Third-party cookie usage (privacy / future browser limits)",
  charset: "Character encoding declaration",
  doctype: "HTML doctype (standards mode)",
};

export function merchantAuditBlurb(auditId: string): string {
  return AUDIT_MERCHANT[auditId] ?? "";
}

export function scopeLabel(scope: "both" | "mobile" | "desktop"): string {
  if (scope === "both") return "";
  if (scope === "mobile") return " (on phone test)";
  return " (on computer test)";
}
