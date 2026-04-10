import Firecrawl from "@mendable/firecrawl-js";

/**
 * Primary scrape path: Firecrawl headless browser + structured markdown.
 */
export async function scrapeStorefront(
  url: string,
): Promise<{ markdown: string; title?: string }> {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey?.trim()) {
    throw new Error("FIRECRAWL_API_KEY is not configured");
  }

  const app = new Firecrawl({ apiKey });
  const doc = await app.scrape(url, {
    formats: ["markdown"],
    onlyMainContent: true,
  });

  const markdown =
    typeof doc.markdown === "string" && doc.markdown.length > 0
      ? doc.markdown
      : "";

  return {
    markdown,
    title: doc.metadata?.title,
  };
}

/**
 * Fallback when Firecrawl is unavailable — best-effort HTML; Claude still gets context.
 */
export async function scrapeWithFetch(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "CartClinicAudit/1.0 (+https://cartclinic.app)",
      Accept: "text/html,application/xhtml+xml",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Fetch scrape failed: HTTP ${res.status}`);
  }
  const html = await res.text();
  return html.slice(0, 120_000);
}

/**
 * Lightweight HTML fetch for deterministic signals (SEO/trust heuristics). Bounded size.
 */
export async function fetchHtmlForSignals(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "CartClinicAudit/1.0 (+https://cartclinic.app)",
      Accept: "text/html,application/xhtml+xml",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    return "";
  }
  const html = await res.text();
  return html.slice(0, 400_000);
}
