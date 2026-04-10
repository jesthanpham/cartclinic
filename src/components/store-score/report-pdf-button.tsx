"use client";

import { jsPDF } from "jspdf";
import { FileDown } from "lucide-react";

import { fieldLcpP75IfPresent, speedScoresLinePlain } from "@/lib/audit/merchant-copy";
import type { CartClinicReport } from "@/lib/audit/schemas";
import { SCORE_WEIGHTS } from "@/lib/audit/scoring";
import { Button } from "@/components/ui/button";

function addWrappedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const lines = doc.splitTextToSize(text, maxWidth);
  doc.text(lines, x, y);
  return y + lines.length * lineHeight;
}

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

export function ReportPdfButton({ report }: { report: CartClinicReport }) {
  function download() {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 48;
    const pageWidth = doc.internal.pageSize.getWidth();
    const maxW = pageWidth - margin * 2;
    let y = margin;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("CartClinic audit", margin, y);
    y += 28;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    y = addWrappedText(
      doc,
      `Store: ${report.storeUrl}`,
      margin,
      y,
      maxW,
      14,
    );
    y += 8;
    y = addWrappedText(
      doc,
        `Overall (weighted): ${report.overallScore} — Performance ${report.subscores.performance}, Accessibility ${report.subscores.accessibility}, SEO ${report.subscores.seo}, Best practices ${report.subscores.bestPractices}, Trust ${report.subscores.trust}`,
      margin,
      y,
      maxW,
      14,
    );
    y += 6;
    y = addWrappedText(
      doc,
      `Weights: perf ${SCORE_WEIGHTS.performance}, a11y ${SCORE_WEIGHTS.accessibility}, seo ${SCORE_WEIGHTS.seo}, bp ${SCORE_WEIGHTS.bestPractices}, trust ${SCORE_WEIGHTS.trust}`,
      margin,
      y,
      maxW,
      14,
    );
    y += 6;
    y = addWrappedText(
      doc,
      speedScoresLinePlain(report),
      margin,
      y,
      maxW,
      14,
    );
    y += 16;

    const summary =
      typeof report.fullReport.executiveSummary === "string"
        ? report.fullReport.executiveSummary
        : "";
    if (summary) {
      doc.setFont("helvetica", "bold");
      doc.text("Summary", margin, y);
      y += 16;
      doc.setFont("helvetica", "normal");
      y = addWrappedText(doc, summary, margin, y, maxW, 14);
      y += 20;
    }

    const m = report.performanceMetrics.mobile;
    const d = report.performanceMetrics.desktop;
    const fm = report.performanceMetrics.fieldMetrics;
    const mobileFieldLcp = fieldLcpP75IfPresent(fm);
    const mobileLcpCwvLine = mobileFieldLcp
      ? `Mobile — real Chrome users, main content ${mobileFieldLcp.formatted} (${mobileFieldLcp.categoryLabel}); lab LCP ${m.lcpDisplay ?? "n/a"}`
      : `Mobile LCP ${m.lcpDisplay ?? "n/a"}`;
    doc.setFont("helvetica", "bold");
    doc.text("Lighthouse categories (lab)", margin, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    y = addWrappedText(
      doc,
      `Mobile — Perf ${m.performanceScore ?? "n/a"} · A11y ${m.accessibilityScore ?? "n/a"} · SEO ${m.seoScore ?? "n/a"} · BP ${m.bestPracticesScore ?? "n/a"}`,
      margin,
      y,
      maxW,
      14,
    );
    y += 14;
    y = addWrappedText(
      doc,
      `Desktop — Perf ${d.performanceScore ?? "n/a"} · A11y ${d.accessibilityScore ?? "n/a"} · SEO ${d.seoScore ?? "n/a"} · BP ${d.bestPracticesScore ?? "n/a"}`,
      margin,
      y,
      maxW,
      14,
    );
    y += 14;
    y = addWrappedText(
      doc,
      `Core Web Vitals — ${mobileLcpCwvLine} · CLS ${m.clsDisplay ?? "n/a"} · Desktop LCP ${d.lcpDisplay ?? "n/a"} · CLS ${d.clsDisplay ?? "n/a"}`,
      margin,
      y,
      maxW,
      14,
    );
    y += 20;

    if (fm) {
      doc.setFont("helvetica", "bold");
      doc.text("Chrome UX Report (field)", margin, y);
      y += 16;
      doc.setFont("helvetica", "normal");
      const keys = Object.keys(fm.metrics).slice(0, 12);
      for (const k of keys) {
        const v = fm.metrics[k];
        const line = `${k}: ${v?.category ?? ""}${v?.percentile != null ? ` p${v.percentile}` : ""}`;
        y = addWrappedText(doc, line, margin, y, maxW, 13);
        y += 4;
        if (y > doc.internal.pageSize.getHeight() - 72) {
          doc.addPage();
          y = margin;
        }
      }
      y += 12;
    }

    report.topFixes.forEach((fix, i) => {
      if (y > doc.internal.pageSize.getHeight() - 120) {
        doc.addPage();
        y = margin;
      }
      doc.setFont("helvetica", "bold");
      const pillar = fix.pillar ? ` [${pillarLabel(fix.pillar)}]` : "";
      y = addWrappedText(doc, `Fix ${i + 1}: ${fix.title}${pillar}`, margin, y, maxW, 15);
      y += 4;
      doc.setFont("helvetica", "normal");
      y = addWrappedText(
        doc,
        `Type: ${fix.language}`,
        margin,
        y,
        maxW,
        12,
      );
      y += 4;
      y = addWrappedText(doc, fix.explanation, margin, y, maxW, 14);
      y += 12;
    });

    const safeHost = report.storeUrl.replace(/^https?:\/\//i, "").slice(0, 40);
    doc.save(`cartclinic-${safeHost.replace(/[^\w.-]+/g, "_")}.pdf`);
  }

  return (
    <Button type="button" variant="outline" size="sm" className="gap-2" onClick={download}>
      <FileDown className="size-4" aria-hidden />
      Download PDF
    </Button>
  );
}
