import {
  cruxCategoryPlain,
  cruxMetricFriendlyName,
  fieldLcpP75IfPresent,
  formatCruxP75Value,
  speedScoresLinePlain,
} from "./merchant-copy";
import type { CartClinicReport } from "./schemas";
import type { SiteDiagnostics } from "./site-diagnostics";

function h1(s: string) {
  return `# ${s}\n\n`;
}
function h2(s: string) {
  return `## ${s}\n\n`;
}

function bullet(line: string) {
  return `- ${line}\n`;
}

/** Plain-text / Markdown snapshot of the audit for copy or archival. */
export function reportToMarkdown(report: CartClinicReport): string {
  const m = report.performanceMetrics.mobile;
  const d = report.performanceMetrics.desktop;
  const fm = report.performanceMetrics.fieldMetrics;
  const sd = report.fullReport.siteDiagnostics as SiteDiagnostics | undefined;

  let out = "";
  out += h1("CartClinic audit");
  out += bullet(`Store: ${report.storeUrl}`);
  out += bullet(`Generated: ${report.performanceMetrics.fetchedAt}`);
  out += "\n";
  out += h2("Scores");
  out += bullet(`Overall (weighted): ${report.overallScore}`);
  out += bullet(
    `Pillars — Performance ${report.subscores.performance}, Accessibility ${report.subscores.accessibility}, SEO ${report.subscores.seo}, Best practices ${report.subscores.bestPractices}, Trust ${report.subscores.trust}`,
  );
  out += bullet(speedScoresLinePlain(report));
  out += "\n";

  const summary =
    typeof report.fullReport.executiveSummary === "string"
      ? report.fullReport.executiveSummary
      : "";
  if (summary) {
    out += h2("Executive summary");
    out += `${summary}\n\n`;
  }

  out += h2("Lighthouse categories (lab)");
  out += bullet(
    `Mobile — Perf ${m.performanceScore ?? "—"}, A11y ${m.accessibilityScore ?? "—"}, SEO ${m.seoScore ?? "—"}, BP ${m.bestPracticesScore ?? "—"}`,
  );
  out += bullet(
    `Desktop — Perf ${d.performanceScore ?? "—"}, A11y ${d.accessibilityScore ?? "—"}, SEO ${d.seoScore ?? "—"}, BP ${d.bestPracticesScore ?? "—"}`,
  );
  out += "\n";

  out += h2("Core Web Vitals (lab)");
  const mobileFieldLcp = fieldLcpP75IfPresent(fm);
  out += bullet(
    mobileFieldLcp
      ? `Mobile — real Chrome users, main content ${mobileFieldLcp.formatted} (${mobileFieldLcp.categoryLabel}); lab LCP ${m.lcpDisplay ?? "—"} · CLS ${m.clsDisplay ?? "—"} · FCP ${m.fcpDisplay ?? "—"}`
      : `Mobile LCP ${m.lcpDisplay ?? "—"} · CLS ${m.clsDisplay ?? "—"} · FCP ${m.fcpDisplay ?? "—"}`,
  );
  out += bullet(`Desktop LCP ${d.lcpDisplay ?? "—"} · CLS ${d.clsDisplay ?? "—"} · FCP ${d.fcpDisplay ?? "—"}`);
  out += "\n";

  if (fm) {
    out += h2("Chrome UX Report (field)");
    for (const [k, v] of Object.entries(fm.metrics)) {
      const label = cruxMetricFriendlyName(k);
      const cat = cruxCategoryPlain(v.category);
      const p75 =
        v.percentile != null && Number.isFinite(v.percentile)
          ? formatCruxP75Value(k, v.percentile)
          : null;
      out += bullet(`${label}: ${cat}${p75 ? ` · ${p75}` : ""}`);
    }
    out += "\n";
  }

  if (sd) {
    out += h2("Cart / checkout probes");
    for (const key of ["cart", "checkout"] as const) {
      const p = sd.checkoutPaths[key];
      out += bullet(
        `${p.path} — status ${p.status ?? "—"}, redirects ${p.redirectCount}, final ${p.finalUrl}${p.error ? ` (${p.error})` : ""}`,
      );
    }
    out += "\n";
    out += h2("Robots & sitemap");
    const r = sd.robotsSitemap.robots;
    out += bullet(
      `robots.txt — ${r.fetched ? `HTTP ${r.status}` : "not fetched"}${r.disallowRootLikely ? " · possible Disallow: /" : ""}${r.sitemapUrls.length ? ` · sitemap hints: ${r.sitemapUrls.join(", ")}` : ""}${r.error ? ` · ${r.error}` : ""}`,
    );
    const sm = sd.robotsSitemap.sitemap;
    out += bullet(
      `Sitemap (${sm.url}) — ${sm.fetched ? `HTTP ${sm.status}` : "not fetched"}${sm.error ? ` · ${sm.error}` : ""}`,
    );
    out += "\n";
  }

  out += h2("Top fixes");
  report.topFixes.forEach((fix, i) => {
    out += `### ${i + 1}. ${fix.title}\n\n`;
    out += `- Language: ${fix.language}${fix.pillar ? ` · Pillar: ${fix.pillar}` : ""}\n\n`;
    out += `${fix.explanation}\n\n`;
  });

  return out.trim() + "\n";
}
