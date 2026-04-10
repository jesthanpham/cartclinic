"use client";

import { useState } from "react";
import { Check, FileJson, FileText } from "lucide-react";

import type { CartClinicReport } from "@/lib/audit/schemas";
import { reportToMarkdown } from "@/lib/audit/report-markdown";
import { Button } from "@/components/ui/button";

export function ReportExportButtons({ report }: { report: CartClinicReport }) {
  const [copiedMd, setCopiedMd] = useState(false);

  function downloadJson() {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeHost = report.storeUrl.replace(/^https?:\/\//i, "").slice(0, 48);
    a.href = url;
    a.download = `cartclinic-${safeHost.replace(/[^\w.-]+/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyMarkdown() {
    const md = reportToMarkdown(report);
    await navigator.clipboard.writeText(md);
    setCopiedMd(true);
    window.setTimeout(() => setCopiedMd(false), 2000);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={downloadJson}
      >
        <FileJson className="size-4" aria-hidden />
        Download JSON
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => void copyMarkdown()}
      >
        {copiedMd ? (
          <Check className="size-4 text-emerald-600" aria-hidden />
        ) : (
          <FileText className="size-4" aria-hidden />
        )}
        {copiedMd ? "Copied" : "Copy Markdown"}
      </Button>
    </>
  );
}
