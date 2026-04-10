import { cn } from "@/lib/utils";

/**
 * Brand wordmark: matches “Ask about audit” split border tokens
 * (`--store-score-audit-chat-border-start` / `--store-score-audit-chat-border-end`).
 */
export function CartClinicWordmark({ className }: { className?: string }) {
  return (
    <span className={cn(className)}>
      <span className="text-[color:var(--store-score-audit-chat-border-start)]">Cart</span>
      <span className="text-[color:var(--store-score-audit-chat-border-end)]">Clinic</span>
    </span>
  );
}
