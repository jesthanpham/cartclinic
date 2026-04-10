"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

const STEPS = [
  "Initializing headless browser...",
  "Scraping mobile and desktop DOMs...",
  "Fetching Lighthouse performance metrics...",
  "Claude is analyzing conversion gaps...",
  "Prioritizing top fixes…",
] as const;

type AuditLoadingOverlayProps = {
  open: boolean;
};

/**
 * While the audit POST runs, we advance steps on a rhythm so the checklist feels alive
 * (the API does not stream fine-grained progress).
 */
export function AuditLoadingOverlay({ open }: AuditLoadingOverlayProps) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!open) return;

    const tick = window.setInterval(() => {
      setPhase((p) => Math.min(p + 1, STEPS.length - 1));
    }, 2200);

    return () => window.clearInterval(tick);
  }, [open]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-background/75 backdrop-blur-md"
          role="alertdialog"
          aria-modal="true"
          aria-busy="true"
          aria-labelledby="audit-loading-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="mx-4 w-full max-w-md rounded-2xl border border-border/80 bg-card p-6 shadow-lg ring-1 ring-foreground/[0.06]"
          >
            <div className="mb-6 flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Loader2 className="size-5 animate-spin" aria-hidden />
              </div>
              <div>
                <h2
                  id="audit-loading-title"
                  className="font-heading text-base font-semibold tracking-tight"
                >
                  Running CartClinic audit
                </h2>
                <p className="text-xs text-muted-foreground">
                  This usually takes under a minute.
                </p>
              </div>
            </div>

            <ul className="flex flex-col gap-3">
              {STEPS.map((label, i) => {
                const done = i < phase;
                const active = i === phase;
                return (
                  <motion.li
                    key={label}
                    className="flex items-start gap-3 rounded-lg border border-transparent px-2 py-1.5 text-sm"
                    initial={false}
                    animate={{
                      borderColor: active
                        ? "oklch(0.708 0 0 / 0.35)"
                        : "oklch(0.708 0 0 / 0)",
                      backgroundColor: active
                        ? "oklch(0.97 0 0 / 0.5)"
                        : "oklch(0.97 0 0 / 0)",
                    }}
                    transition={{ duration: 0.2 }}
                  >
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
                      {done ? (
                        <Check
                          className="size-4 text-primary"
                          strokeWidth={2.5}
                          aria-hidden
                        />
                      ) : active ? (
                        <Loader2
                          className="size-4 animate-spin text-muted-foreground"
                          aria-hidden
                        />
                      ) : (
                        <span className="size-1.5 rounded-full bg-muted-foreground/30" />
                      )}
                    </span>
                    <span
                      className={
                        active || done
                          ? "text-foreground"
                          : "text-muted-foreground"
                      }
                    >
                      {label}
                    </span>
                  </motion.li>
                );
              })}
            </ul>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
