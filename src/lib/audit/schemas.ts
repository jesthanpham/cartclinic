import { z } from "zod";

/**
 * Stored top fix: prose recommendation; `snippet` is kept for schema compatibility (new audits use "").
 */
export const fixLanguageSchema = z.enum([
  "liquid",
  "html",
  "tailwind",
  "css",
  "javascript",
  "json",
  "other",
]);

export const fixPillarSchema = z.enum([
  "performance",
  "accessibility",
  "seo",
  "best_practices",
  "trust",
  "general",
]);

export const topFixSchema = z.object({
  title: z.string().min(4),
  explanation: z.string().min(20),
  language: fixLanguageSchema,
  snippet: z.string().max(8000),
  pillar: fixPillarSchema.optional(),
});

export type TopFix = z.infer<typeof topFixSchema>;
export type FixLanguage = z.infer<typeof fixLanguageSchema>;
export type FixPillar = z.infer<typeof fixPillarSchema>;

/**
 * Loose shape for Anthropic structured output. Their API rejects JSON Schema `minimum`/`maximum` on
 * **integer** types; Zod 4's `.int()` and some array length rules can emit those bounds.
 * Validate/clamp in application code after `generateObject`.
 */
const aiTopFixRowSchema = z.object({
  title: z.string(),
  explanation: z.string(),
  language: fixLanguageSchema,
  // No z.undefined() — JSON Schema for generateObject cannot represent it.
  snippet: z
    .union([z.string(), z.null()])
    .transform((v) => (v == null ? "" : v)),
  pillar: fixPillarSchema.optional(),
});

export const aiAuditOutputSchema = z.object({
  mobileScore: z.number(),
  desktopScore: z.number(),
  executiveSummary: z.string(),
  topFixes: z.array(aiTopFixRowSchema),
});

/** Normalized model output (strict top fixes) after post-processing. */
export type AIAuditOutput = {
  mobileScore: number;
  desktopScore: number;
  executiveSummary: string;
  topFixes: TopFix[];
};

const slimLighthouseAuditSchema = z.object({
  displayValue: z.string().nullable(),
  numericValue: z.number().nullable(),
  score: z.number().nullable(),
});

export const lighthouseViewportSchema = z.object({
  performanceScore: z.number().min(0).max(100).nullable(),
  accessibilityScore: z.number().min(0).max(100).nullable(),
  seoScore: z.number().min(0).max(100).nullable(),
  bestPracticesScore: z.number().min(0).max(100).nullable(),
  lcpDisplay: z.string().nullable(),
  lcpSeconds: z.number().nullable(),
  clsDisplay: z.string().nullable(),
  clsUnitless: z.number().nullable(),
  fcpDisplay: z.string().nullable(),
  perfAudits: z.record(z.string(), slimLighthouseAuditSchema).default({}),
  /** Slim Lighthouse audits (accessibility category). */
  a11yAudits: z.record(z.string(), slimLighthouseAuditSchema).default({}),
  seoAudits: z.record(z.string(), slimLighthouseAuditSchema).default({}),
  bestPracticesAudits: z.record(z.string(), slimLighthouseAuditSchema).default({}),
});

export type LighthouseViewportSnapshot = z.infer<
  typeof lighthouseViewportSchema
>;
export type SlimLighthouseAudit = z.infer<typeof slimLighthouseAuditSchema>;

const cruxMetricSchema = z.object({
  category: z.string().nullable(),
  percentile: z.number().nullable(),
});

export const fieldMetricsSchema = z.object({
  source: z.enum(["url", "origin"]),
  metrics: z.record(z.string(), cruxMetricSchema),
});

export type FieldMetricsSnapshot = z.infer<typeof fieldMetricsSchema>;

export const subscoresSchema = z.object({
  performance: z.number().int().min(0).max(100),
  accessibility: z.number().int().min(0).max(100),
  seo: z.number().int().min(0).max(100),
  bestPractices: z.number().int().min(0).max(100),
  trust: z.number().int().min(0).max(100),
});

export type AuditSubscores = z.infer<typeof subscoresSchema>;

export const cartClinicReportSchema = z.object({
  reportVersion: z.literal(2),
  storeUrl: z.string().url(),
  overallScore: z.number().int(),
  mobileScore: z.number().int(),
  desktopScore: z.number().int(),
  subscores: subscoresSchema,
  performanceMetrics: z.object({
    mobile: lighthouseViewportSchema,
    desktop: lighthouseViewportSchema,
    fetchedAt: z.string(),
    fieldMetrics: fieldMetricsSchema.nullable(),
  }),
  topFixes: z.array(topFixSchema).min(1),
  fullReport: z.record(z.string(), z.unknown()),
});

export type CartClinicReport = z.infer<typeof cartClinicReportSchema>;

/** @deprecated Use LighthouseViewportSnapshot — alias for readability in older call sites */
export type LighthouseMetrics = LighthouseViewportSnapshot;
