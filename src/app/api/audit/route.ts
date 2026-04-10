import { NextResponse } from "next/server";

import { analyzeWithClaude } from "@/lib/audit/analyze";
import { assembleCartClinicReport, loadAuditContext } from "@/lib/audit/pipeline";
import { normalizeStoreUrl } from "@/lib/audit/url";

export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { storeUrl?: string };
    const storeUrl = normalizeStoreUrl(body.storeUrl ?? "");

    const ctx = await loadAuditContext(storeUrl);

    const ai = await analyzeWithClaude({
      storeUrl: ctx.storeUrl,
      scrapedContent: ctx.scrapedContent,
      scrapeMode: ctx.scrapeMode,
      mobile: ctx.mobile,
      desktop: ctx.desktop,
      fieldMetrics: ctx.fieldMetrics,
      htmlSignalsSummary: {
        trustScore: ctx.htmlSignals.trustScore,
        titlePresent: ctx.htmlSignals.titlePresent,
        metaDescriptionPresent: ctx.htmlSignals.metaDescriptionPresent,
        h1Count: ctx.htmlSignals.h1Count,
        jsonLdTypes: ctx.htmlSignals.jsonLdTypes,
        httpsStoreUrl: ctx.htmlSignals.httpsStoreUrl,
      },
    });

    const report = assembleCartClinicReport({
      ctx,
      modelMobileScore: ai.mobileScore,
      modelDesktopScore: ai.desktopScore,
      executiveSummary: ai.executiveSummary,
      topFixes: ai.topFixes,
    });

    return NextResponse.json({ ok: true as const, report });
  } catch (err) {
    const raw =
      err instanceof Error ? err.message : "Audit failed unexpectedly";
    const message =
      raw.includes("not_found") || /^model:\s*claude-/i.test(raw)
        ? "Anthropic returned model not found. Remove ANTHROPIC_AUDIT_MODEL from .env.local to use the default, or set it to an ID your org supports (e.g. claude-sonnet-4-5)."
        : raw;
    console.error("[audit]", err);
    return NextResponse.json(
      { ok: false as const, error: message },
      { status: 500 },
    );
  }
}
