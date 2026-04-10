/**
 * Lightweight storefront probes (cart/checkout paths, robots.txt, sitemap).
 * Runs server-side during audit; complements single-page Lighthouse.
 */

export type PathProbeResult = {
  path: string;
  requestedUrl: string;
  finalUrl: string;
  status: number | null;
  redirectCount: number;
  ok: boolean;
  error?: string;
};

export type RobotsTxtSummary = {
  fetched: boolean;
  status: number | null;
  /** Heuristic: a `Disallow: /` rule appears (may be scoped by user-agent). */
  disallowRootLikely: boolean;
  sitemapUrls: string[];
  error?: string;
};

export type SitemapSummary = {
  url: string;
  fetched: boolean;
  status: number | null;
  error?: string;
};

export type SiteDiagnostics = {
  checkoutPaths: {
    cart: PathProbeResult;
    checkout: PathProbeResult;
  };
  robotsSitemap: {
    robots: RobotsTxtSummary;
    sitemap: SitemapSummary;
  };
};

const UA = "CartClinic/1.0 (store audit)";

async function drainResponseBody(res: Response): Promise<void> {
  try {
    if (res.body) await res.body.cancel();
  } catch {
    /* ignore */
  }
}

async function fetchWithRedirectTrace(
  startUrl: string,
  signal: AbortSignal,
): Promise<Omit<PathProbeResult, "path">> {
  let current = startUrl;
  let redirectCount = 0;
  const maxRedirects = 12;

  try {
    while (redirectCount < maxRedirects) {
      let res = await fetch(current, {
        method: "HEAD",
        redirect: "manual",
        cache: "no-store",
        signal,
        headers: { "User-Agent": UA },
      });

      if (res.status === 405 || res.status === 501) {
        await drainResponseBody(res);
        res = await fetch(current, {
          method: "GET",
          redirect: "manual",
          cache: "no-store",
          signal,
          headers: {
            "User-Agent": UA,
            Range: "bytes=0-0",
          },
        });
      }

      const st = res.status;
      if (st >= 300 && st < 400) {
        const loc = res.headers.get("location");
        await drainResponseBody(res);
        if (!loc) {
          return {
            requestedUrl: startUrl,
            finalUrl: current,
            status: st,
            redirectCount,
            ok: false,
            error: "Redirect without Location header",
          };
        }
        redirectCount++;
        current = new URL(loc, current).href;
        continue;
      }

      await drainResponseBody(res);
      return {
        requestedUrl: startUrl,
        finalUrl: current,
        status: st,
        redirectCount,
        ok: st >= 200 && st < 400,
      };
    }

    return {
      requestedUrl: startUrl,
      finalUrl: current,
      status: null,
      redirectCount,
      ok: false,
      error: "Too many redirects",
    };
  } catch (e) {
    return {
      requestedUrl: startUrl,
      finalUrl: current,
      status: null,
      redirectCount,
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

async function probePath(
  origin: string,
  path: string,
  signal: AbortSignal,
): Promise<PathProbeResult> {
  const requestedUrl = new URL(path, origin).href;
  const base = await fetchWithRedirectTrace(requestedUrl, signal);
  return { path, ...base };
}

function parseRobotsDisallowRoot(text: string): boolean {
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const m = /^disallow:\s*(.*)$/i.exec(t);
    if (!m) continue;
    const v = m[1].split("#")[0]?.trim() ?? "";
    if (v === "/" || v === "/*") return true;
  }
  return false;
}

function parseRobotsSitemaps(text: string): string[] {
  const out: string[] = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const m = /^sitemap:\s*(.+)$/i.exec(t);
    if (!m) continue;
    const url = m[1].trim().split(/\s+/)[0];
    if (url) out.push(url);
  }
  return out;
}

async function fetchRobotsSummary(
  origin: string,
  signal: AbortSignal,
): Promise<RobotsTxtSummary> {
  const robotsUrl = new URL("/robots.txt", origin).href;
  try {
    const res = await fetch(robotsUrl, {
      cache: "no-store",
      signal,
      headers: { "User-Agent": UA },
    });
    const status = res.status;
    if (!res.ok) {
      await drainResponseBody(res);
      return {
        fetched: true,
        status,
        disallowRootLikely: false,
        sitemapUrls: [],
        error: `HTTP ${status}`,
      };
    }
    const text = await res.text();
    return {
      fetched: true,
      status,
      disallowRootLikely: parseRobotsDisallowRoot(text),
      sitemapUrls: parseRobotsSitemaps(text),
    };
  } catch (e) {
    return {
      fetched: false,
      status: null,
      disallowRootLikely: false,
      sitemapUrls: [],
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

async function fetchSitemapSummary(
  origin: string,
  sitemapUrls: string[],
  signal: AbortSignal,
): Promise<SitemapSummary> {
  const primary =
    sitemapUrls[0] ?? new URL("/sitemap.xml", origin).href;
  try {
    const res = await fetch(primary, {
      method: "HEAD",
      cache: "no-store",
      signal,
      headers: { "User-Agent": UA },
    });
    if (res.status === 405 || res.status === 501) {
      await drainResponseBody(res);
      const resGet = await fetch(primary, {
        method: "GET",
        cache: "no-store",
        signal,
        headers: { "User-Agent": UA, Range: "bytes=0-0" },
      });
      const st = resGet.status;
      await drainResponseBody(resGet);
      return {
        url: primary,
        fetched: true,
        status: st,
        error: resGet.ok ? undefined : `HTTP ${st}`,
      };
    }
    const st = res.status;
    await drainResponseBody(res);
    return {
      url: primary,
      fetched: true,
      status: st,
      error: res.ok ? undefined : `HTTP ${st}`,
    };
  } catch (e) {
    return {
      url: primary,
      fetched: false,
      status: null,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

function abortAfter(ms: number): AbortSignal {
  const ac = new AbortController();
  const id = setTimeout(() => ac.abort(), ms);
  if (typeof id === "object" && "unref" in id) {
    (id as NodeJS.Timeout).unref();
  }
  return ac.signal;
}

/**
 * HEAD/GET probes for `/cart` and `/checkout`, plus robots.txt and one sitemap URL.
 */
export async function fetchSiteDiagnostics(storeUrl: string): Promise<SiteDiagnostics> {
  const origin = new URL(storeUrl).origin;
  const signal = abortAfter(18_000);

  const robotsPromise = fetchRobotsSummary(origin, signal);

  const [cart, checkout, robots] = await Promise.all([
    probePath(origin, "/cart", signal),
    probePath(origin, "/checkout", signal),
    robotsPromise,
  ]);

  const sitemap = await fetchSitemapSummary(origin, robots.sitemapUrls, signal);

  return {
    checkoutPaths: { cart, checkout },
    robotsSitemap: { robots, sitemap },
  };
}
