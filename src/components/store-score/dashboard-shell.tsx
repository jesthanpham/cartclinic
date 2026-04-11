"use client";

import Link from "next/link";
import { Loader2, MessageCircle } from "lucide-react";
import { useCallback, useLayoutEffect, useState } from "react";

import { loadPreviousReportClient, loadReportClient } from "@/lib/audit/storage";
import type {
  CartClinicReport,
  FieldMetricsSnapshot,
  SlimLighthouseAudit,
} from "@/lib/audit/schemas";
import {
  fieldMobilePerformanceScore,
  type ScoreDerivationDetail,
} from "@/lib/audit/scoring";
import {
  LIGHTHOUSE_A11Y_AUDIT_IDS,
  LIGHTHOUSE_BP_AUDIT_IDS,
  LIGHTHOUSE_PERF_AUDIT_IDS,
  LIGHTHOUSE_SEO_AUDIT_IDS,
} from "@/lib/audit/pagespeed";
import {
  type CruxMetricRowParts,
  CRUX_LCP_METRIC_KEY,
  cruxMetricRowParts,
  fieldLcpP75IfPresent,
  labCategoryBulletLines,
  merchantAuditBlurb,
  merchantCopy,
  scopeLabel,
  summaryToBullets,
} from "@/lib/audit/merchant-copy";
import { urlsMatch } from "@/lib/audit/url";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import { CartClinicWordmark } from "./cart-clinic-wordmark";
import { AuditChatPanel } from "./audit-chat-panel";
import { LighthouseCompareChart, PillarBarsChart } from "./audit-charts";
import { ReportExportButtons } from "./report-export-buttons";
import { ReportPdfButton } from "./report-pdf-button";
import { ScoreRing } from "./score-ring";

type Props = {
  initialStoreUrl: string;
};

function pillarLabel(pillar: string): string {
  const m: Record<string, string> = {
    performance: "Performance",
    accessibility: "Accessibility",
    seo: "SEO",
    best_practices: "Best practices",
    trust: "Trust",
    general: "General",
  };
  return m[pillar] ?? pillar;
}

type Viewport = CartClinicReport["performanceMetrics"]["mobile"];
type AuditMapKey = "a11yAudits" | "seoAudits" | "bestPracticesAudits";

function categoryAuditRows(
  ids: readonly string[],
  m: Viewport,
  d: Viewport,
  key: AuditMapKey,
) {
  return ids
    .map((id) => {
      const ma = m[key][id];
      const da = d[key][id];
      const empty =
        !ma?.displayValue &&
        !da?.displayValue &&
        ma?.numericValue == null &&
        da?.numericValue == null &&
        ma?.score == null &&
        da?.score == null;
      if (empty) return null;
      return { id, ma, da };
    })
    .filter(Boolean) as {
    id: string;
    ma: NonNullable<Viewport[AuditMapKey][string]>;
    da: NonNullable<Viewport[AuditMapKey][string]>;
  }[];
}

function auditCheckTitle(id: string): string {
  return id
    .split("-")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function formatAuditDetail(raw: string | null | undefined): string {
  if (raw == null) return "—";
  const t = raw.trim();
  if (t === "" || t === "—" || t === "-") return "—";
  return t;
}

function ScorePill({ score }: { score: number | null | undefined }) {
  if (score == null || !Number.isFinite(score)) {
    return (
      <span className="inline-flex w-fit rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
        n/a
      </span>
    );
  }
  const n = Math.round(score * 100);
  const ring =
    n >= 90
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100"
      : n >= 50
        ? "border-amber-500/40 bg-amber-500/12 text-amber-950 dark:text-amber-100"
        : "border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-100";
  return (
    <span
      className={`inline-flex w-fit rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${ring}`}
      title={merchantCopy.scorePillHint}
    >
      {n}
    </span>
  );
}

function ViewportAuditCell({
  audit,
  showScore,
}: {
  audit: SlimLighthouseAudit | undefined;
  showScore: boolean;
}) {
  const detail = formatAuditDetail(audit?.displayValue);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="min-w-0 text-sm leading-snug text-foreground">
        {detail}
      </p>
      {showScore ? <ScorePill score={audit?.score} /> : null}
    </div>
  );
}

function LighthouseAuditsTable({
  rows,
  showScores,
}: {
  rows: { id: string; ma?: SlimLighthouseAudit; da?: SlimLighthouseAudit }[];
  showScores: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border/60">
      <table className="w-full min-w-[min(100%,520px)] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border/60 bg-muted/25">
            <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:px-4">
              Check
            </th>
            <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:w-[32%] sm:px-4">
              Phone
            </th>
            <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:w-[32%] sm:px-4">
              Computer
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, ma, da }) => (
            <tr key={id} className="border-b border-border/40 last:border-0">
              <td className="px-3 py-3 align-top font-medium text-foreground sm:px-4">
                {auditCheckTitle(id)}
              </td>
              <td className="px-3 py-3 align-top sm:px-4">
                <ViewportAuditCell audit={ma} showScore={showScores} />
              </td>
              <td className="px-3 py-3 align-top sm:px-4">
                <ViewportAuditCell audit={da} showScore={showScores} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DeltaBlock({
  label,
  before,
  after,
  lowerIsBetter,
  unit = "",
}: {
  label: string;
  before: number | null;
  after: number | null;
  lowerIsBetter?: boolean;
  unit?: "" | "s" | "cls";
}) {
  if (before == null || after == null) return null;
  const raw = after - before;
  if (raw === 0) return null;
  const improved = lowerIsBetter ? raw < 0 : raw > 0;
  const tone = improved
    ? "text-emerald-700 dark:text-emerald-400"
    : "text-red-700 dark:text-red-400";
  const sign = raw > 0 ? "+" : "";
  const display =
    unit === "s"
      ? `${sign}${raw.toFixed(2)}s`
      : unit === "cls"
        ? `${sign}${raw.toFixed(3)}`
        : `${sign}${Math.round(raw)}${unit}`;
  return (
    <p className={`text-sm tabular-nums ${tone}`}>
      <span className="text-muted-foreground">{label}:</span> {display}
    </p>
  );
}

function cruxExperienceBadgeClass(token: CruxMetricRowParts["categoryToken"]): string {
  if (token === "FAST") {
    return "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100";
  }
  if (token === "SLOW") {
    return "border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-100";
  }
  if (token === "AVERAGE") {
    return "border-amber-500/40 bg-amber-500/12 text-amber-950 dark:text-amber-100";
  }
  return "border-border/60 bg-muted/40 text-muted-foreground";
}

function CruxMetricRow({ row }: { row: CruxMetricRowParts }) {
  return (
    <div className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <p className="min-w-0 text-sm font-medium text-foreground">{row.label}</p>
      <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
        <span
          className={`inline-flex w-fit shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold ${cruxExperienceBadgeClass(row.categoryToken)}`}
        >
          {row.experience}
        </span>
        {row.p75Display ? (
          <span className="text-xs tabular-nums text-muted-foreground sm:text-sm" title="75th percentile — typical slower visit">
            {row.p75Display}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function LabLcpValue({ display }: { display: string | null | undefined }) {
  return (
    <span
      title={merchantCopy.labLcpValueTooltip}
      className="cursor-help font-medium tabular-nums underline decoration-dotted decoration-border underline-offset-2 text-foreground"
    >
      {display ?? "—"}
    </span>
  );
}

function PhoneLcpPrimarySlot({
  fm,
  labDisplay,
  size,
}: {
  fm: FieldMetricsSnapshot | null | undefined;
  labDisplay: string | null | undefined;
  size: "compact" | "prominent";
}) {
  const field = fieldLcpP75IfPresent(fm);
  if (field) {
    if (size === "compact") {
      return (
        <div>
          <div className="text-foreground">
            <span className="font-medium">{merchantCopy.phoneLcpPrimaryFieldLead}: </span>
            <span className="font-medium tabular-nums">{field.formatted}</span>
            <span className="text-muted-foreground"> — {field.categoryLabel}</span>
          </div>
          <p className="mt-1 text-xs leading-snug text-muted-foreground sm:text-sm">
            {merchantCopy.phoneLcpLabSecondary}: <LabLcpValue display={labDisplay} />
          </p>
        </div>
      );
    }
    return (
      <div>
        <div>
          <span className="font-medium text-foreground">{merchantCopy.phoneLcpPrimaryFieldLead}: </span>
          <span className="font-heading text-xl font-semibold tabular-nums text-foreground">
            {field.formatted}
          </span>
          <span className="ml-1 text-sm text-muted-foreground">— {field.categoryLabel}</span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {merchantCopy.phoneLcpLabSecondary}:{" "}
          <span
            title={merchantCopy.labLcpValueTooltip}
            className="cursor-help font-semibold tabular-nums text-foreground/90 underline decoration-dotted decoration-border underline-offset-2"
          >
            {labDisplay ?? "—"}
          </span>
        </p>
      </div>
    );
  }
  if (size === "compact") {
    return (
      <div>
        Phone — LCP (main paint): <LabLcpValue display={labDisplay} />
      </div>
    );
  }
  return (
    <div>
      <span className="font-medium text-foreground">Phone — LCP (main paint): </span>
      <span
        title={merchantCopy.labLcpValueTooltip}
        className="cursor-help font-heading text-xl font-semibold tabular-nums text-foreground underline decoration-dotted decoration-border underline-offset-2"
      >
        {labDisplay ?? "—"}
      </span>
    </div>
  );
}

function SubscoreTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0 rounded-xl border border-border/60 bg-muted/10 px-1.5 py-3 text-center sm:px-3">
      <p className="hyphens-auto break-words text-xs font-medium uppercase leading-tight tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-heading text-lg font-semibold tabular-nums sm:text-xl">
        {value}
      </p>
    </div>
  );
}

const CRUX_PRIORITY_KEYS = [
  CRUX_LCP_METRIC_KEY,
  "INTERACTION_TO_NEXT_PAINT_MS",
  "FIRST_INPUT_DELAY_MS",
  "CUMULATIVE_LAYOUT_SHIFT_SCORE",
  "FIRST_CONTENTFUL_PAINT_MS",
] as const;

function pickKeyCruxMetrics(fm: FieldMetricsSnapshot): [string, FieldMetricsSnapshot["metrics"][string]][] {
  const entries = Object.entries(fm.metrics);
  const out: [string, FieldMetricsSnapshot["metrics"][string]][] = [];
  for (const key of CRUX_PRIORITY_KEYS) {
    const hit = entries.find(([k]) => k === key);
    if (hit) out.push(hit);
  }
  for (const e of entries) {
    if (out.length >= 6) break;
    if (!out.some(([k]) => k === e[0])) out.push(e);
  }
  return out.slice(0, 6);
}

function weakScoreAudits(
  rows: { id: string; ma?: SlimLighthouseAudit; da?: SlimLighthouseAudit }[],
): { id: string; scope: "both" | "mobile" | "desktop" }[] {
  const out: { id: string; scope: "both" | "mobile" | "desktop" }[] = [];
  for (const { id, ma, da } of rows) {
    const mFail = ma?.score != null && ma.score < 1;
    const dFail = da?.score != null && da.score < 1;
    if (!mFail && !dFail) continue;
    const scope = mFail && dFail ? "both" : mFail ? "mobile" : "desktop";
    out.push({ id, scope });
  }
  return out;
}

function DeltaInline({
  label,
  before,
  after,
  lowerIsBetter,
  unit = "" as const,
}: {
  label: string;
  before: number | null;
  after: number | null;
  lowerIsBetter?: boolean;
  unit?: "" | "s" | "cls";
}) {
  if (before == null || after == null) return null;
  const raw = after - before;
  if (raw === 0) return null;
  const improved = lowerIsBetter ? raw < 0 : raw > 0;
  const tone = improved ? "text-emerald-600" : "text-red-600";
  const sign = raw > 0 ? "+" : "";
  const display =
    unit === "s"
      ? `${sign}${raw.toFixed(2)}s`
      : unit === "cls"
        ? `${sign}${raw.toFixed(3)}`
        : `${sign}${Math.round(raw)}`;
  return (
    <span className={`text-sm font-medium tabular-nums ${tone}`}>
      <span className="font-normal text-muted-foreground">{label} </span>
      {display}
    </span>
  );
}

function LighthouseAuditsTableDense({
  rows,
  showScores,
}: {
  rows: { id: string; ma?: SlimLighthouseAudit; da?: SlimLighthouseAudit }[];
  showScores: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border/60">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border/60 bg-muted/25">
            <th className="px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Check
            </th>
            <th className="px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Phone
            </th>
            <th className="px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Computer
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, ma, da }) => (
            <tr key={id} className="border-b border-border/40 last:border-0">
              <td className="px-2 py-2 align-top font-medium">{auditCheckTitle(id)}</td>
              <td className="px-2 py-2 align-top">
                <ViewportAuditCell audit={ma} showScore={showScores} />
              </td>
              <td className="px-2 py-2 align-top">
                <ViewportAuditCell audit={da} showScore={showScores} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OverallSpeedScoresBlurb({
  report,
  sd,
  align = "center",
}: {
  report: CartClinicReport;
  sd: ScoreDerivationDetail | undefined;
  align?: "center" | "start";
}) {
  const alignClass = align === "start" ? "text-left" : "text-center";
  const fieldPhone = sd?.mobilePerformanceScoreSource === "crux_field";
  const labM = sd?.mobileLighthousePerformanceScore;
  if (fieldPhone) {
    return (
      <p className={`text-sm text-muted-foreground ${alignClass}`}>
        Speed scores:{" "}
        <span className="font-semibold tabular-nums text-foreground">{report.mobileScore}</span>{" "}
        {merchantCopy.phoneSpeedFieldSuffix} ·{" "}
        <span className="font-semibold tabular-nums text-foreground">{report.desktopScore}</span>{" "}
        {merchantCopy.computerSpeedLabSuffix}
        {labM != null && Number.isFinite(labM) ? (
          <span className="mt-1 block text-xs">
            Google lab mobile (comparison):{" "}
            <span className="font-semibold tabular-nums text-foreground">{Math.round(labM)}</span>
          </span>
        ) : null}
      </p>
    );
  }
  return (
    <p className={`text-sm text-muted-foreground ${alignClass}`}>
      {merchantCopy.labSpeedScores}:{" "}
      <span className="font-semibold tabular-nums text-foreground">{report.mobileScore}</span> phone ·{" "}
      <span className="font-semibold tabular-nums text-foreground">{report.desktopScore}</span> computer
    </p>
  );
}

function formatSpeedTileScore(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return String(Math.round(n));
}

function SpeedByDevicePanel({
  report,
  sd,
}: {
  report: CartClinicReport;
  sd: ScoreDerivationDetail | undefined;
}) {
  const m = report.performanceMetrics.mobile;
  const d = report.performanceMetrics.desktop;
  const fm = report.performanceMetrics.fieldMetrics;
  const phoneLabRaw = sd?.mobileLighthousePerformanceScore ?? m.performanceScore;
  const phoneFieldRaw = fieldMobilePerformanceScore(fm);
  const computerLabRaw =
    d.performanceScore != null && Number.isFinite(d.performanceScore)
      ? d.performanceScore
      : report.desktopScore;
  const computerFieldRaw = phoneFieldRaw;

  const phoneLabTitle =
    sd?.mobilePerformanceScoreSource === "crux_field" &&
    sd.mobileLighthousePerformanceScore != null &&
    Number.isFinite(sd.mobileLighthousePerformanceScore)
      ? `Google lab mobile (comparison): ${Math.round(sd.mobileLighthousePerformanceScore)}`
      : undefined;

  return (
    <div className="w-full min-w-0 space-y-3 self-stretch border-t border-border/50 pt-4">
      <div>
        <p className="text-sm font-semibold text-foreground">{merchantCopy.speedByDeviceTitle}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{merchantCopy.speedByDeviceHint}</p>
      </div>
      <OverallSpeedScoresBlurb report={report} sd={sd} align="start" />
      <div className="grid w-full min-w-0 grid-cols-2 gap-3">
        <div className="min-w-0 rounded-xl border border-border/60 bg-muted/20 px-3 py-3 text-center sm:px-4">
          <p className="text-balance text-sm leading-snug text-muted-foreground">
            {merchantCopy.speedTilePhoneLab}
          </p>
          <p className="font-heading text-xl font-semibold tabular-nums" title={phoneLabTitle}>
            {formatSpeedTileScore(phoneLabRaw)}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-border/60 bg-muted/20 px-3 py-3 text-center sm:px-4">
          <p className="text-balance text-sm leading-snug text-muted-foreground">
            {merchantCopy.speedTilePhoneField}
          </p>
          <p className="font-heading text-xl font-semibold tabular-nums">
            {formatSpeedTileScore(phoneFieldRaw)}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-border/60 bg-muted/20 px-3 py-3 text-center sm:px-4">
          <p className="text-balance text-sm leading-snug text-muted-foreground">
            {merchantCopy.speedTileComputerLab}
          </p>
          <p className="font-heading text-xl font-semibold tabular-nums">
            {formatSpeedTileScore(computerLabRaw)}
          </p>
        </div>
        <div
          className="min-w-0 rounded-xl border border-border/60 bg-muted/20 px-3 py-3 text-center sm:px-4"
          title={merchantCopy.speedByDeviceFieldFootnote}
        >
          <p className="text-balance text-sm leading-snug text-muted-foreground">
            {merchantCopy.speedTileComputerField}
          </p>
          <p className="font-heading text-xl font-semibold tabular-nums">
            {formatSpeedTileScore(computerFieldRaw)}
          </p>
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{merchantCopy.speedByDeviceFieldFootnote}</p>
    </div>
  );
}

/** Shown until sessionStorage is read — avoids a one-frame “No audit” flash after navigation. */
function DashboardReportSkeleton() {
  return (
    <main
      className="mx-auto flex min-h-[min(70vh,720px)] w-full max-w-7xl flex-col px-4 py-12 sm:px-6 lg:max-w-2xl lg:py-10"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="flex flex-col items-center text-center">
        <Loader2 className="size-9 animate-spin text-primary/80" aria-hidden />
        <p className="mt-4 text-sm font-medium text-foreground">Opening your audit…</p>
        <p className="mt-1 max-w-sm text-xs text-muted-foreground">
          Loading the report from this browser session.
        </p>
      </div>
      <div className="mt-12 w-full space-y-4 opacity-50" aria-hidden>
        <div className="h-9 w-2/3 max-w-md animate-pulse rounded-lg bg-muted" />
        <div className="h-28 w-full animate-pulse rounded-xl bg-muted/90" />
        <div className="h-36 w-full animate-pulse rounded-xl bg-muted/90" />
        <div className="h-24 w-full animate-pulse rounded-xl bg-muted/90" />
      </div>
    </main>
  );
}

export function DashboardShell({ initialStoreUrl }: Props) {
  const [report, setReport] = useState<CartClinicReport | null>(null);
  const [stale, setStale] = useState(false);
  /** False until we have read sessionStorage (never show “No audit” before that). */
  const [storageReady, setStorageReady] = useState(false);
  const [auditChatOpen, setAuditChatOpen] = useState(false);
  const [auditChatGreetingKey, setAuditChatGreetingKey] = useState(0);

  const toggleAuditChat = useCallback(() => {
    setAuditChatOpen((open) => {
      const next = !open;
      if (next) setAuditChatGreetingKey((k) => k + 1);
      return next;
    });
  }, []);

  useLayoutEffect(() => {
    const r = loadReportClient();
    if (!r) {
      setReport(null);
      setStale(false);
    } else {
      setReport(r);
      const hasRequested = initialStoreUrl.trim().length > 0;
      setStale(hasRequested && !urlsMatch(r.storeUrl, initialStoreUrl));
    }
    setStorageReady(true);
  }, [initialStoreUrl]);

  if (!storageReady) {
    return <DashboardReportSkeleton />;
  }

  if (!report) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-center text-center">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">No audit loaded</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Run a CartClinic audit from the home page. We keep the latest result in this browser
            session until you clear storage.
          </p>
          {initialStoreUrl ? (
            <p className="mt-2 font-mono text-xs text-muted-foreground">Requested URL: {initialStoreUrl}</p>
          ) : null}
          <Link
            href="/"
            className="mt-8 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Run free audit
          </Link>
        </div>
      </main>
    );
  }

  const summary =
    typeof report.fullReport.executiveSummary === "string" ? report.fullReport.executiveSummary : null;

  const sd = report.fullReport.scoreDerivation as ScoreDerivationDetail | undefined;

  const m = report.performanceMetrics.mobile;
  const d = report.performanceMetrics.desktop;
  const fm = report.performanceMetrics.fieldMetrics;

  const perfAuditRows = LIGHTHOUSE_PERF_AUDIT_IDS.map((id) => {
    const ma = m.perfAudits[id];
    const da = d.perfAudits[id];
    if (!ma?.displayValue && !da?.displayValue && ma?.numericValue == null && da?.numericValue == null) {
      return null;
    }
    return { id, ma, da };
  }).filter(Boolean) as {
    id: string;
    ma: (typeof m.perfAudits)[string];
    da: (typeof d.perfAudits)[string];
  }[];

  const a11yRows = categoryAuditRows(LIGHTHOUSE_A11Y_AUDIT_IDS, m, d, "a11yAudits");
  const seoRows = categoryAuditRows(LIGHTHOUSE_SEO_AUDIT_IDS, m, d, "seoAudits");
  const bpRows = categoryAuditRows(LIGHTHOUSE_BP_AUDIT_IDS, m, d, "bestPracticesAudits");

  const prev = loadPreviousReportClient();
  const showDelta = prev != null && urlsMatch(prev.storeUrl, report.storeUrl);
  const pm = prev?.performanceMetrics.mobile;

  const weakA11y = weakScoreAudits(a11yRows);
  const weakSeo = weakScoreAudits(seoRows);
  const weakBp = weakScoreAudits(bpRows);
  const weakAuditCount = weakA11y.length + weakSeo.length + weakBp.length;
  const cruxPick = fm ? pickKeyCruxMetrics(fm) : [];

  return (
    <>
    <main
      className={cn(
        "mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:max-w-2xl lg:py-6",
        "transition-transform duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform",
        auditChatOpen
          ? "lg:-translate-x-[clamp(72px,14vw,220px)] lg:shadow-[inset_-1px_0_0_var(--border)]"
          : "lg:translate-x-0",
      )}
    >
      {stale ? (
        <div className="mb-6 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:bg-amber-500/15 dark:text-amber-100 lg:mb-3 lg:py-2">
          Showing the last audit in this browser (<span className="font-mono">{report.storeUrl}</span>).{" "}
          <Link href="/" className="font-medium underline-offset-4 hover:underline">
            Run again
          </Link>{" "}
          for <span className="font-mono">{initialStoreUrl}</span>.
        </div>
      ) : null}

      {/* Desktop: one column, top → bottom, merchant-friendly copy */}
      <div className="mb-8 hidden flex-col gap-5 text-base leading-relaxed lg:mb-0 lg:flex">
        <div className="flex flex-col gap-2 border-b border-border/50 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-heading text-xl font-semibold tracking-tight">{merchantCopy.pageTitle}</h1>
            <div className="flex flex-wrap gap-2">
              <ReportExportButtons report={report} />
              <ReportPdfButton report={report} />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="store-score-audit-chat-trigger gap-2 rounded-full"
                aria-pressed={auditChatOpen}
                aria-expanded={auditChatOpen}
                onClick={toggleAuditChat}
              >
                <MessageCircle className="size-4" aria-hidden />
                {auditChatOpen ? "Close chat" : "Ask about audit"}
              </Button>
            </div>
          </div>
          <p className="break-all font-mono text-xs text-muted-foreground">{report.storeUrl}</p>
        </div>

        {summary ? (
          <section>
            <h2 className="text-base font-semibold text-foreground">What we found</h2>
            <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm leading-relaxed text-muted-foreground">
              {summaryToBullets(summary, 5).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {showDelta && prev && pm ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2 text-sm dark:bg-emerald-500/10">
            <span className="font-semibold text-emerald-900 dark:text-emerald-100">
              {merchantCopy.sinceLastCheck}
            </span>
            <DeltaInline label="Overall" before={prev.overallScore} after={report.overallScore} />
            <DeltaInline label="Perf" before={prev.subscores.performance} after={report.subscores.performance} />
            <DeltaInline label="A11y" before={prev.subscores.accessibility} after={report.subscores.accessibility} />
            <DeltaInline label="SEO" before={prev.subscores.seo} after={report.subscores.seo} />
            <DeltaInline label="BP" before={prev.subscores.bestPractices} after={report.subscores.bestPractices} />
            <DeltaInline label="Trust" before={prev.subscores.trust} after={report.subscores.trust} />
            <DeltaInline label="Phone" before={prev.mobileScore} after={report.mobileScore} />
            <DeltaInline label="Computer" before={prev.desktopScore} after={report.desktopScore} />
            <DeltaInline label="LCP" before={pm.lcpSeconds} after={m.lcpSeconds} lowerIsBetter unit="s" />
            <DeltaInline label="CLS" before={pm.clsUnitless} after={m.clsUnitless} lowerIsBetter unit="cls" />
          </div>
        ) : null}

        <section className="border-b border-border/40 pb-3">
          <h2 className="text-base font-semibold text-foreground">{merchantCopy.overallScore}</h2>
          <div className="mt-3 flex flex-col items-center gap-2">
            <ScoreRing score={report.overallScore} compact />
            <p className="max-w-md text-center text-xs leading-relaxed text-muted-foreground">
              {merchantCopy.overallScoreBlendHint}
            </p>
          </div>
        </section>

        <section>
          <h2 className="text-base font-semibold text-foreground">{merchantCopy.headlinePillars}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Each score is 0–100. They roll up into your headline grade.</p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <span className="rounded-md border border-border/50 bg-muted/25 px-2.5 py-1 font-medium tabular-nums">
              Perf {report.subscores.performance}
            </span>
            <span className="rounded-md border border-border/50 bg-muted/25 px-2.5 py-1 font-medium tabular-nums">
              A11y {report.subscores.accessibility}
            </span>
            <span className="rounded-md border border-border/50 bg-muted/25 px-2.5 py-1 font-medium tabular-nums">
              SEO {report.subscores.seo}
            </span>
            <span className="rounded-md border border-border/50 bg-muted/25 px-2.5 py-1 font-medium tabular-nums">
              BP {report.subscores.bestPractices}
            </span>
            <span className="rounded-md border border-border/50 bg-muted/25 px-2.5 py-1 font-medium tabular-nums">
              Trust {report.subscores.trust}
            </span>
          </div>
          <PillarBarsChart subscores={report.subscores} />
          <SpeedByDevicePanel report={report} sd={sd} />
        </section>

        <section className="space-y-3 border-b border-border/40 pb-3 text-sm text-muted-foreground">
          <div>
            <h2 className="text-base font-semibold text-foreground">{merchantCopy.googleLabHomepage}</h2>
            <p className="mt-1 text-sm">{merchantCopy.googleLabHomepageHint}</p>
            <LighthouseCompareChart mobile={m} desktop={d} />
            <p className="mt-3 text-sm font-medium text-foreground">Phone</p>
            <ul className="mt-1 list-inside list-disc space-y-1">
              {labCategoryBulletLines(m).map((line, i) => (
                <li key={`m-${i}`}>{line}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm font-medium text-foreground">Computer</p>
            <ul className="mt-1 list-inside list-disc space-y-1">
              {labCategoryBulletLines(d).map((line, i) => (
                <li key={`d-${i}`}>{line}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">{merchantCopy.speedStabilityLab}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{merchantCopy.speedStabilityLabHint}</p>
            <div className="mt-2 space-y-3 text-sm text-muted-foreground">
              <div>
                <PhoneLcpPrimarySlot fm={fm} labDisplay={m.lcpDisplay} size="compact" />
              </div>
              <div>Phone — CLS (jumping): {m.clsDisplay ?? "—"}</div>
              <div>
                Computer — LCP: <LabLcpValue display={d.lcpDisplay} />
              </div>
              <div>Computer — CLS: {d.clsDisplay ?? "—"}</div>
            </div>
          </div>
          {fm ? (
            <div>
              <h2 className="text-base font-semibold text-foreground">{merchantCopy.realShoppers}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{merchantCopy.realShoppersHint}</p>
              <div className="mt-2 divide-y divide-border/30 rounded-lg border border-border/50 bg-muted/5 px-3">
                {cruxPick.map(([k, v]) => (
                  <CruxMetricRow key={k} row={cruxMetricRowParts(k, v.category, v.percentile)} />
                ))}
              </div>
            </div>
          ) : null}
        </section>

        {weakAuditCount > 0 ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-3 py-2.5 text-sm dark:bg-amber-500/10">
            <span className="font-semibold text-amber-950 dark:text-amber-100">{merchantCopy.thingsFlagged}</span>
            <p className="mt-1 text-sm text-amber-900/90 dark:text-amber-100/90">
              {weakAuditCount} item{weakAuditCount === 1 ? "" : "s"} scored below 100 on Google’s checks.
            </p>
            <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-amber-950/95 dark:text-amber-50/95">
              {weakA11y.map((w) => (
                <li key={`a11y-${w.id}`}>
                  {merchantAuditBlurb(w.id) || auditCheckTitle(w.id)}
                  {scopeLabel(w.scope)}
                </li>
              ))}
              {weakSeo.map((w) => (
                <li key={`seo-${w.id}`}>
                  {merchantAuditBlurb(w.id) || auditCheckTitle(w.id)}
                  {scopeLabel(w.scope)}
                </li>
              ))}
              {weakBp.map((w) => (
                <li key={`bp-${w.id}`}>
                  {merchantAuditBlurb(w.id) || auditCheckTitle(w.id)}
                  {scopeLabel(w.scope)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <section>
          <h2 className="text-base font-semibold text-foreground">{merchantCopy.topFixes}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{merchantCopy.topFixesHint}</p>
          <div className="mt-3 flex flex-col gap-4">
            {report.topFixes.map((fix, i) => (
              <div
                key={`${fix.title}-${i}`}
                className="rounded-lg border border-border/50 bg-muted/10 px-3 py-3"
              >
                <p className="text-xs text-muted-foreground">
                  {fix.language}
                  {fix.pillar ? ` · ${pillarLabel(fix.pillar)}` : ""}
                </p>
                <h3 className="mt-1 text-base font-semibold leading-snug text-foreground">{fix.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{fix.explanation}</p>
              </div>
            ))}
          </div>
        </section>

        <details className="rounded-lg border border-border/50 bg-muted/10">
          <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-foreground">
            {merchantCopy.lighthouseDetails}
            <span className="ml-1 font-normal text-muted-foreground">
              ({perfAuditRows.length + a11yRows.length + seoRows.length + bpRows.length} rows)
            </span>
          </summary>
          <div className="space-y-3 border-t border-border/40 px-3 py-3">
            {perfAuditRows.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Performance
                </p>
                <LighthouseAuditsTableDense rows={perfAuditRows} showScores={false} />
              </div>
            ) : null}
            {a11yRows.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Accessibility
                </p>
                <LighthouseAuditsTableDense rows={a11yRows} showScores />
              </div>
            ) : null}
            {seoRows.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">SEO</p>
                <LighthouseAuditsTableDense rows={seoRows} showScores />
              </div>
            ) : null}
            {bpRows.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Best practices
                </p>
                <LighthouseAuditsTableDense rows={bpRows} showScores />
              </div>
            ) : null}
            {perfAuditRows.length === 0 &&
            a11yRows.length === 0 &&
            seoRows.length === 0 &&
            bpRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No rows yet—add a Google PageSpeed API key to enable this.</p>
            ) : null}
          </div>
        </details>

        <p className="text-center text-sm text-muted-foreground">
          <Link href="/" className="font-medium text-foreground underline-offset-2 hover:underline">
            {merchantCopy.newAudit}
          </Link>
        </p>
      </div>

      <div className="lg:hidden">
      <div className="mb-8 flex flex-col gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <CartClinicWordmark className="uppercase" />
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">{merchantCopy.pageTitle}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Store: <span className="font-mono text-foreground/90 break-all">{report.storeUrl}</span>
          </p>
        </div>
        <div className="flex max-w-full flex-wrap gap-2">
          <ReportExportButtons report={report} />
          <ReportPdfButton report={report} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="store-score-audit-chat-trigger gap-2 rounded-full"
            aria-pressed={auditChatOpen}
            aria-expanded={auditChatOpen}
            onClick={toggleAuditChat}
          >
            <MessageCircle className="size-4" aria-hidden />
            {auditChatOpen ? "Close chat" : "Ask about audit"}
          </Button>
        </div>
        {summary ? (
          <div className="max-w-2xl">
            <h2 className="text-base font-semibold text-foreground">What we found</h2>
            <ul className="mt-2 list-inside list-disc space-y-1.5 text-base leading-relaxed text-muted-foreground">
              {summaryToBullets(summary, 5).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {showDelta && prev && pm ? (
        <Card className="mb-6 border-border/80 border-emerald-500/20 bg-emerald-500/[0.06] shadow-sm dark:bg-emerald-500/10">
          <CardHeader className="pb-2">
            <CardTitle className="font-heading text-lg">{merchantCopy.sinceLastCheck}</CardTitle>
            <CardDescription>Same store as your last audit in this browser tab.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Headline and pillars</p>
              <div className="mt-2 space-y-1">
                <DeltaBlock label="Overall" before={prev.overallScore} after={report.overallScore} />
                <DeltaBlock label="Performance" before={prev.subscores.performance} after={report.subscores.performance} />
                <DeltaBlock label="Accessibility" before={prev.subscores.accessibility} after={report.subscores.accessibility} />
                <DeltaBlock label="SEO" before={prev.subscores.seo} after={report.subscores.seo} />
                <DeltaBlock
                  label="Best practices"
                  before={prev.subscores.bestPractices}
                  after={report.subscores.bestPractices}
                />
                <DeltaBlock label="Trust" before={prev.subscores.trust} after={report.subscores.trust} />
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Phone & computer headline scores</p>
              <div className="mt-2 space-y-1">
                <DeltaBlock label="Phone" before={prev.mobileScore} after={report.mobileScore} />
                <DeltaBlock label="Computer" before={prev.desktopScore} after={report.desktopScore} />
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Key lab metrics (mobile)</p>
              <div className="mt-2 space-y-1">
                <DeltaBlock
                  label="LCP (s)"
                  before={pm.lcpSeconds}
                  after={m.lcpSeconds}
                  lowerIsBetter
                  unit="s"
                />
                <DeltaBlock
                  label="CLS"
                  before={pm.clsUnitless}
                  after={m.clsUnitless}
                  lowerIsBetter
                  unit="cls"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-2 2xl:grid-cols-3">
        <Card className="min-w-0 border-border/80 shadow-sm">
          <CardHeader>
            <CardTitle className="font-heading text-lg">{merchantCopy.overallScore}</CardTitle>
            <CardDescription className="text-sm">
              {merchantCopy.headlinePillars} — each 0–100, combined into your headline grade.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col items-center gap-6 pb-8">
            <ScoreRing score={report.overallScore} />
            <p className="max-w-md text-center text-xs leading-relaxed text-muted-foreground">
              {merchantCopy.overallScoreBlendHint}
            </p>
            <div className="grid w-full min-w-0 grid-cols-2 gap-2 min-[480px]:grid-cols-3 2xl:grid-cols-5">
              <SubscoreTile label="Performance" value={report.subscores.performance} />
              <SubscoreTile label="Accessibility" value={report.subscores.accessibility} />
              <SubscoreTile label="SEO" value={report.subscores.seo} />
              <SubscoreTile label="Best practices" value={report.subscores.bestPractices} />
              <SubscoreTile label="Trust" value={report.subscores.trust} />
            </div>
            <PillarBarsChart subscores={report.subscores} />
            <SpeedByDevicePanel report={report} sd={sd} />
            {sd ? (
              <p className="text-center text-xs text-muted-foreground">
                Lab performance source: {sd.performanceViewportMode.replace(/_/g, " ")}.
                {sd.inputsPresent.fieldData ? " Includes Chrome UX Report field data below." : ""}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card className="min-w-0 border-border/80 shadow-sm">
          <CardHeader>
            <CardTitle className="font-heading text-lg">{merchantCopy.googleLabHomepage}</CardTitle>
            <CardDescription>{merchantCopy.googleLabHomepageHint}</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto space-y-4">
            <table className="w-full min-w-[280px] text-sm">
              <thead>
                <tr className="border-b border-border/60 text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-3 font-medium">Category</th>
                  <th className="pb-2 pr-3 font-medium">Phone</th>
                  <th className="pb-2 font-medium">Computer</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                <tr className="border-b border-border/40">
                  <td className="py-2 pr-3">Performance</td>
                  <td className="py-2 pr-3">{m.performanceScore ?? "—"}</td>
                  <td className="py-2">{d.performanceScore ?? "—"}</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 pr-3">Accessibility</td>
                  <td className="py-2 pr-3">{m.accessibilityScore ?? "—"}</td>
                  <td className="py-2">{d.accessibilityScore ?? "—"}</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 pr-3">SEO</td>
                  <td className="py-2 pr-3">{m.seoScore ?? "—"}</td>
                  <td className="py-2">{d.seoScore ?? "—"}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3">Best practices</td>
                  <td className="py-2 pr-3">{m.bestPracticesScore ?? "—"}</td>
                  <td className="py-2">{d.bestPracticesScore ?? "—"}</td>
                </tr>
              </tbody>
            </table>
            <LighthouseCompareChart mobile={m} desktop={d} />
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-sm font-medium text-foreground">Phone</p>
                <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-muted-foreground">
                  {labCategoryBulletLines(m).map((line, i) => (
                    <li key={`ml-${i}`}>{line}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-sm font-medium text-foreground">Computer</p>
                <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-muted-foreground">
                  {labCategoryBulletLines(d).map((line, i) => (
                    <li key={`dl-${i}`}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 border-border/80 shadow-sm">
          <CardHeader>
            <CardTitle className="font-heading text-lg">{merchantCopy.speedStabilityLab}</CardTitle>
            <CardDescription className="text-pretty leading-relaxed">
              {merchantCopy.speedStabilityLabHint}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4 text-sm text-muted-foreground">
              <div>
                <PhoneLcpPrimarySlot fm={fm} labDisplay={m.lcpDisplay} size="prominent" />
              </div>
              <div>
                <span className="font-medium text-foreground">Phone — CLS (jumping): </span>
                <span className="font-heading text-xl font-semibold tabular-nums text-foreground">
                  {m.clsDisplay ?? "—"}
                </span>
              </div>
              <div>
                <span className="font-medium text-foreground">Computer — LCP: </span>
                <span
                  title={merchantCopy.labLcpValueTooltip}
                  className="cursor-help font-heading text-xl font-semibold tabular-nums text-foreground underline decoration-dotted decoration-border underline-offset-2"
                >
                  {d.lcpDisplay ?? "—"}
                </span>
              </div>
              <div>
                <span className="font-medium text-foreground">Computer — CLS: </span>
                <span className="font-heading text-xl font-semibold tabular-nums text-foreground">
                  {d.clsDisplay ?? "—"}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {fm ? (
          <Card className="min-w-0 border-border/80 shadow-sm xl:col-span-2 2xl:col-span-3">
            <CardHeader>
              <CardTitle className="font-heading text-lg">{merchantCopy.realShoppers}</CardTitle>
              <CardDescription className="text-pretty leading-relaxed">
                {merchantCopy.realShoppersHint}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="divide-y divide-border/30 rounded-lg border border-border/50 bg-muted/5 px-3">
                {cruxPick.map(([k, v]) => (
                  <CruxMetricRow key={k} row={cruxMetricRowParts(k, v.category, v.percentile)} />
                ))}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {perfAuditRows.length > 0 ? (
          <Card className="min-w-0 border-border/80 shadow-sm xl:col-span-2 2xl:col-span-3">
            <CardHeader>
              <CardTitle className="font-heading text-lg">Speed opportunities (Google lab)</CardTitle>
              <CardDescription>Detailed checks—phone vs computer columns.</CardDescription>
            </CardHeader>
            <CardContent>
              <LighthouseAuditsTable rows={perfAuditRows} showScores={false} />
            </CardContent>
          </Card>
        ) : null}

        {a11yRows.length > 0 ? (
          <Card className="min-w-0 border-border/80 shadow-sm xl:col-span-2 2xl:col-span-3">
            <CardHeader>
              <CardTitle className="font-heading text-lg">Accessibility (Google lab)</CardTitle>
              <CardDescription>
                {merchantCopy.scorePillHint} The line is Google’s short summary.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LighthouseAuditsTable rows={a11yRows} showScores />
            </CardContent>
          </Card>
        ) : null}

        {seoRows.length > 0 ? (
          <Card className="min-w-0 border-border/80 shadow-sm xl:col-span-2 2xl:col-span-3">
            <CardHeader>
              <CardTitle className="font-heading text-lg">Search visibility (Google lab)</CardTitle>
              <CardDescription>
                {merchantCopy.scorePillHint} The line is Google’s short summary.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LighthouseAuditsTable rows={seoRows} showScores />
            </CardContent>
          </Card>
        ) : null}

        {bpRows.length > 0 ? (
          <Card className="min-w-0 border-border/80 shadow-sm xl:col-span-2 2xl:col-span-3">
            <CardHeader>
              <CardTitle className="font-heading text-lg">Site health habits (Google lab)</CardTitle>
              <CardDescription>
                {merchantCopy.scorePillHint} The line is Google’s short summary.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LighthouseAuditsTable rows={bpRows} showScores />
            </CardContent>
          </Card>
        ) : null}

        <Card className="min-w-0 border-border/80 shadow-sm xl:col-span-2 2xl:col-span-3">
          <CardHeader>
            <CardTitle className="font-heading text-lg">{merchantCopy.topFixes}</CardTitle>
            <CardDescription>{merchantCopy.topFixesHint}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-8">
            {report.topFixes.map((fix, i) => (
              <div key={`${fix.title}-${i}`} className="flex flex-col gap-2">
                <p className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
                  Fix {i + 1} · {fix.language}
                  {fix.pillar ? ` · ${pillarLabel(fix.pillar)}` : ""}
                </p>
                <h3 className="text-lg font-semibold text-foreground">{fix.title}</h3>
                <p className="text-base leading-relaxed text-muted-foreground">{fix.explanation}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <p className="mt-10 text-center text-sm text-muted-foreground">
        Back to{" "}
        <Link href="/" className="font-medium text-foreground underline-offset-4 hover:underline">
          run another audit
        </Link>
        .
      </p>
      </div>
    </main>
    <AuditChatPanel
      report={report}
      open={auditChatOpen}
      greetingReplayKey={auditChatGreetingKey}
      onClose={() => setAuditChatOpen(false)}
    />
    </>
  );
}
