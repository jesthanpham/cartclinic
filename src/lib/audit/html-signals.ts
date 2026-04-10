/**
 * Deterministic HTML heuristics for trust/SEO context. Does not replace Lighthouse SEO scores;
 * used for trust pillar and dashboard copy. Avoids new DOM/parser dependencies.
 */

export type HtmlAuditSignals = {
  titlePresent: boolean;
  titleLength: number;
  metaDescriptionPresent: boolean;
  metaDescriptionLength: number;
  canonicalPresent: boolean;
  ogTitlePresent: boolean;
  ogDescriptionPresent: boolean;
  h1Count: number;
  jsonLdTypes: string[];
  httpsStoreUrl: boolean;
  hasPolicyOrContactHeuristic: boolean;
  cookieBannerHeuristic: boolean;
  /** Rule-based 0–100; feeds composite trust pillar alongside Lighthouse categories. */
  trustScore: number;
};

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractTitle(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? stripTags(m[1]) : "";
}

function metaContent(html: string, attr: "name" | "property", key: string): string {
  const re = new RegExp(
    `<meta[^>]+${attr}=["']${key}["'][^>]*>`,
    "i",
  );
  const tag = html.match(re)?.[0];
  if (!tag) return "";
  const c = tag.match(/\bcontent=["']([^"']*)["']/i);
  return c ? c[1].trim() : "";
}

function countH1(html: string): number {
  const m = html.match(/<h1\b[^>]*>/gi);
  return m ? m.length : 0;
}

function hasCanonical(html: string): boolean {
  return /<link[^>]+rel=["']canonical["'][^>]*>/i.test(html);
}

function collectJsonLdTypes(html: string): string[] {
  const types = new Set<string>();
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    try {
      const data = JSON.parse(m[1].trim()) as unknown;
      const visit = (node: unknown) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
          node.forEach(visit);
          return;
        }
        const o = node as Record<string, unknown>;
        const t = o["@type"];
        if (typeof t === "string") types.add(t);
        else if (Array.isArray(t)) {
          for (const x of t) {
            if (typeof x === "string") types.add(x);
          }
        }
        if ("@graph" in o && Array.isArray(o["@graph"])) {
          visit(o["@graph"]);
        }
      };
      visit(data);
    } catch {
      /* invalid JSON-LD */
    }
  }
  return [...types];
}

function policyOrContactHeuristic(html: string): boolean {
  const lower = html.toLowerCase();
  return (
    /privacy|policy|contact|support|help|refund|returns|shipping/i.test(lower) &&
    /href=["'][^"']*(policy|contact|privacy|support|help)[^"']*["']/i.test(lower)
  );
}

function cookieBannerHeuristic(html: string): boolean {
  const lower = html.toLowerCase();
  return (
    /cookie|consent|gdpr|ccpa|onetrust|cookiebot|trustarc/i.test(lower) &&
    /(banner|consent|modal|popup)/i.test(lower)
  );
}

function computeTrustFromSignals(s: Omit<HtmlAuditSignals, "trustScore">): number {
  let score = 100;
  if (!s.titlePresent) score -= 20;
  else if (s.titleLength < 10 || s.titleLength > 70) score -= 8;
  if (!s.metaDescriptionPresent) score -= 12;
  else if (s.metaDescriptionLength < 50 || s.metaDescriptionLength > 200) score -= 4;
  if (s.h1Count === 0) score -= 18;
  else if (s.h1Count > 1) score -= 6;
  if (!s.canonicalPresent) score -= 5;
  if (!s.ogTitlePresent) score -= 4;
  if (!s.ogDescriptionPresent) score -= 3;
  if (!s.httpsStoreUrl) score -= 30;
  if (!s.hasPolicyOrContactHeuristic) score -= 8;
  if (s.jsonLdTypes.length === 0) score -= 6;
  if (!s.cookieBannerHeuristic && s.jsonLdTypes.length > 0) score -= 3;
  return clampScore(score);
}

function looksLikeHtml(html: string): boolean {
  const head = html.slice(0, 8000);
  return /<(html|head|body|!doctype)\b/i.test(head);
}

/**
 * When scrape is markdown-only or HTML is unusable, return conservative defaults so composite still works.
 */
export function emptyHtmlSignals(httpsStoreUrl: boolean): HtmlAuditSignals {
  const base: Omit<HtmlAuditSignals, "trustScore"> = {
    titlePresent: false,
    titleLength: 0,
    metaDescriptionPresent: false,
    metaDescriptionLength: 0,
    canonicalPresent: false,
    ogTitlePresent: false,
    ogDescriptionPresent: false,
    h1Count: 0,
    jsonLdTypes: [],
    httpsStoreUrl,
    hasPolicyOrContactHeuristic: false,
    cookieBannerHeuristic: false,
  };
  return {
    ...base,
    trustScore: clampScore(httpsStoreUrl ? 68 : 45),
  };
}

export function analyzeHtmlSignals(
  html: string,
  storeUrl: string,
): HtmlAuditSignals {
  const httpsStoreUrl = /^https:\/\//i.test(storeUrl.trim());
  if (!html || html.length < 80 || !looksLikeHtml(html)) {
    return emptyHtmlSignals(httpsStoreUrl);
  }

  const slice = html.slice(0, 400_000);
  const title = extractTitle(slice);
  const metaDesc = metaContent(slice, "name", "description");
  const ogTitle = metaContent(slice, "property", "og:title");
  const ogDesc = metaContent(slice, "property", "og:description");

  const base: Omit<HtmlAuditSignals, "trustScore"> = {
    titlePresent: title.length > 0,
    titleLength: title.length,
    metaDescriptionPresent: metaDesc.length > 0,
    metaDescriptionLength: metaDesc.length,
    canonicalPresent: hasCanonical(slice),
    ogTitlePresent: ogTitle.length > 0,
    ogDescriptionPresent: ogDesc.length > 0,
    h1Count: countH1(slice),
    jsonLdTypes: collectJsonLdTypes(slice),
    httpsStoreUrl,
    hasPolicyOrContactHeuristic: policyOrContactHeuristic(slice),
    cookieBannerHeuristic: cookieBannerHeuristic(slice),
  };

  return {
    ...base,
    trustScore: computeTrustFromSignals(base),
  };
}
