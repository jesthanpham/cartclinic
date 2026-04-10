"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { AuditSubscores, LighthouseViewportSnapshot } from "@/lib/audit/schemas";

const PSI_EMPTY = "No Google lab category scores yet—add a PageSpeed API key to enable this.";

type PillarRow = { name: string; value: number };

export function PillarBarsChart({ subscores }: { subscores: AuditSubscores }) {
  const data: PillarRow[] = [
    { name: "Performance", value: subscores.performance },
    { name: "Accessibility", value: subscores.accessibility },
    { name: "SEO", value: subscores.seo },
    { name: "Best practices", value: subscores.bestPractices },
    { name: "Trust", value: subscores.trust },
  ];

  return (
    <div className="mt-3 w-full" style={{ minHeight: 200 }}>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart layout="vertical" data={data} margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
          <YAxis
            type="category"
            dataKey="name"
            width={108}
            tick={{ fontSize: 11 }}
            stroke="var(--muted-foreground)"
          />
          <Tooltip
            contentStyle={{
              borderRadius: "0.5rem",
              border: "1px solid var(--border)",
              background: "var(--card)",
            }}
            formatter={(value) => [`${value ?? ""}`, "0–100"]}
          />
          <Bar
            dataKey="value"
            name="Score"
            fill="var(--primary)"
            radius={[0, 6, 6, 0]}
            barSize={14}
            background={{ fill: "var(--muted)" }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

type LabRow = {
  category: string;
  phone: number | null;
  desktop: number | null;
};

function lighthouseRows(m: LighthouseViewportSnapshot, d: LighthouseViewportSnapshot): LabRow[] {
  return [
    { category: "Performance", phone: m.performanceScore, desktop: d.performanceScore },
    { category: "Accessibility", phone: m.accessibilityScore, desktop: d.accessibilityScore },
    { category: "SEO", phone: m.seoScore, desktop: d.seoScore },
    { category: "Best practices", phone: m.bestPracticesScore, desktop: d.bestPracticesScore },
  ];
}

function hasAnyLighthouseCategory(m: LighthouseViewportSnapshot, d: LighthouseViewportSnapshot): boolean {
  return lighthouseRows(m, d).some((r) => r.phone != null || r.desktop != null);
}

function formatLabTooltip(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return String(Math.round(value));
}

export function LighthouseCompareChart({
  mobile,
  desktop,
}: {
  mobile: LighthouseViewportSnapshot;
  desktop: LighthouseViewportSnapshot;
}) {
  if (!hasAnyLighthouseCategory(mobile, desktop)) {
    return (
      <p className="mt-3 text-sm text-muted-foreground" role="status">
        {PSI_EMPTY}
      </p>
    );
  }

  const data = lighthouseRows(mobile, desktop).map((r) => ({
    category: r.category,
    phone: r.phone ?? null,
    desktop: r.desktop ?? null,
  }));

  return (
    <div className="mt-3 w-full" style={{ minHeight: 220 }}>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis dataKey="category" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" interval={0} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" width={36} />
          <Tooltip
            contentStyle={{
              borderRadius: "0.5rem",
              border: "1px solid var(--border)",
              background: "var(--card)",
            }}
            formatter={(value) => formatLabTooltip(typeof value === "number" ? value : null)}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="phone" name="Phone" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="desktop" name="Computer" fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

