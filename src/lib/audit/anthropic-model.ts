/** Anthropic retires dated IDs; keep default aligned with supported Sonnet. */
export const DEFAULT_ANTHROPIC_AUDIT_MODEL = "claude-sonnet-4-5";

export function anthropicAuditModelId(): string {
  return process.env.ANTHROPIC_AUDIT_MODEL?.trim() || DEFAULT_ANTHROPIC_AUDIT_MODEL;
}
