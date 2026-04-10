"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";

import { persistReportClient } from "@/lib/audit/storage";
import type { CartClinicReport } from "@/lib/audit/schemas";
import { normalizeStoreUrl } from "@/lib/audit/url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { AuditLoadingOverlay } from "./audit-loading-overlay";

export function LandingHero() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overlayKey, setOverlayKey] = useState(0);

  async function runAudit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let storeUrl: string;
    try {
      storeUrl = normalizeStoreUrl(url.trim());
    } catch {
      setError("Enter a valid store URL (e.g. https://your-store.myshopify.com).");
      return;
    }

    setOverlayKey((k) => k + 1);
    setLoading(true);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeUrl }),
      });
      const data = (await res.json()) as
        | { ok: true; report: CartClinicReport }
        | { ok: false; error: string };

      if (!res.ok || !data.ok) {
        throw new Error(
          !data.ok ? data.error : `HTTP ${res.status}`,
        );
      }

      persistReportClient(data.report);
      router.push(`/dashboard?store=${encodeURIComponent(data.report.storeUrl)}`);
      // Keep `loading` true until this route unmounts: `router.push` returns before
      // the dashboard RSC is ready; closing the overlay here flashes the home page.
      return;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audit failed.");
      setLoading(false);
    }
  }

  return (
    <>
      <AuditLoadingOverlay key={overlayKey} open={loading} />
      <section className="relative flex flex-col items-center px-4 pb-24 pt-16 sm:px-6 sm:pt-24 md:pt-32">
        <p className="mb-4 text-center text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          CartClinic · Shopify conversion audits
        </p>
        <h1 className="max-w-3xl text-center font-heading text-4xl font-semibold tracking-tight text-foreground sm:text-5xl md:text-6xl">
          Score your storefront. Ship the fixes.
        </h1>
        <p className="mt-5 max-w-xl text-center text-base leading-relaxed text-muted-foreground sm:text-lg">
          CartClinic runs Lighthouse (performance, accessibility, SEO, best practices), trust heuristics,
          and a merchandising pass—then summarizes what to fix first and why it matters for shoppers.
        </p>
        <form onSubmit={runAudit} className="mt-12 w-full max-w-2xl">
          <div className="relative flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-2 shadow-sm ring-1 ring-foreground/[0.04] sm:flex-row sm:items-center sm:p-2">
            <Input
              type="text"
              inputMode="url"
              name="storeUrl"
              autoComplete="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://your-store.myshopify.com"
              className="h-12 flex-1 border-0 bg-transparent px-4 text-base shadow-none focus-visible:ring-0 md:text-base"
              aria-label="Shopify store URL"
              disabled={loading}
            />
            <Button
              type="submit"
              size="lg"
              className="h-12 shrink-0 gap-2 rounded-xl px-6 sm:h-11"
              disabled={loading}
            >
              Run free audit
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>
          {error ? (
            <p className="mt-3 text-center text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </section>
    </>
  );
}
