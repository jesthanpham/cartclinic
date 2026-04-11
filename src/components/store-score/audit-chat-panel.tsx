"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { AnimatePresence, motion } from "framer-motion";
import { MessageCircle, SendHorizontal, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

import type { CartClinicReport } from "@/lib/audit/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { AuditChatMessageBody } from "./audit-chat-message-body";

function portalTarget(): HTMLElement | null {
  return typeof document !== "undefined" ? document.body : null;
}

function usePortalContainer(): HTMLElement | null {
  return useSyncExternalStore(
    () => () => {},
    portalTarget,
    () => null,
  );
}

function textFromMessage(m: UIMessage): string {
  return m.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("");
}

/** Strip Markdown bold markers (asterisks / underscores) outside fenced code blocks. */
function stripProseEmphasisAsterisks(text: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("```", i)) {
      const close = text.indexOf("```", i + 3);
      if (close === -1) {
        out.push(text.slice(i));
        break;
      }
      const end = close + 3;
      out.push(text.slice(i, end));
      i = end;
      continue;
    }
    const nextFence = text.indexOf("```", i);
    const chunkEnd = nextFence === -1 ? text.length : nextFence;
    out.push(stripBoldMarkers(text.slice(i, chunkEnd)));
    i = chunkEnd;
  }
  return out.join("");
}

function stripBoldMarkers(s: string): string {
  let t = s;
  for (let i = 0; i < 4; i++) {
    const next = t
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1");
    if (next === t) break;
    t = next;
  }
  return t;
}

/** Strip Markdown prose decorations; preserves ``` fenced ``` blocks for code highlighting. */
function stripAuditChatMarkdown(text: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("```", i)) {
      const close = text.indexOf("```", i + 3);
      if (close === -1) {
        out.push(text.slice(i));
        break;
      }
      out.push(text.slice(i, close + 3));
      i = close + 3;
      continue;
    }
    const nextFence = text.indexOf("```", i);
    const chunkEnd = nextFence === -1 ? text.length : nextFence;
    let chunk = text.slice(i, chunkEnd);
    chunk = chunk
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/^#{1,6}$/gm, "")
      .replace(/^\s*[-*+]\s+(?=\S)/gm, "")
      .replace(/^\s*\d+\.\s+(?=\S)/gm, "")
      .replace(/^>\s?/gm, "")
      .replace(/^\s*(?:[-*_]\s*){3,}\s*$/gm, "");
    chunk = stripBoldMarkers(chunk);
    chunk = chunk.replace(/\*([^*\n]+)\*/g, "$1");
    chunk = chunk.replace(/`([^`\n]+)`/g, "$1");
    out.push(chunk);
    i = chunkEnd;
  }
  return out.join("");
}

const AUDIT_CHAT_EMPTY_GREETING =
  "I can walk you through what we found—your scores, what they mean for shoppers, and the suggested fixes. What would you like to know first?";

const GREETING_ROW_ID = "audit-chat-greeting-local";

function isNearBottom(el: HTMLElement, px = 80): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= px;
}

/** Animal Crossing–style crawl (2 chars / ~13ms). Remount with `key` to replay. */
function AuditChatOpeningGreetingBubble({
  onScrollTick,
}: {
  onScrollTick?: () => void;
}) {
  const [visible, setVisible] = useState(0);
  const intervalRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    onScrollTick?.();
  }, [visible, onScrollTick]);

  useEffect(() => {
    const text = AUDIT_CHAT_EMPTY_GREETING;
    if (text.length === 0) return;

    intervalRef.current = window.setInterval(() => {
      setVisible((v) => {
        if (v >= text.length) {
          if (intervalRef.current != null) {
            window.clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          return v;
        }
        return Math.min(text.length, v + 2);
      });
    }, 13);

    return () => {
      if (intervalRef.current != null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, []);

  const slice = AUDIT_CHAT_EMPTY_GREETING.slice(0, visible);

  return (
    <div className="mr-auto max-w-[88%] rounded-2xl rounded-bl-md border border-border/50 bg-background px-3.5 py-2.5 text-sm leading-relaxed text-foreground shadow-sm">
      <p className="min-h-[1.25rem] whitespace-pre-wrap">{slice}</p>
    </div>
  );
}

function StaticGreetingBubble() {
  return (
    <div className="mr-auto max-w-[88%] rounded-2xl rounded-bl-md border border-border/50 bg-background px-3.5 py-2.5 text-sm leading-relaxed text-foreground shadow-sm">
      <p className="whitespace-pre-wrap">{AUDIT_CHAT_EMPTY_GREETING}</p>
    </div>
  );
}

type Props = {
  report: CartClinicReport;
  open: boolean;
  /** Increments each time the panel is opened; restarts the empty-state greeting typewriter. */
  greetingReplayKey: number;
  onClose: () => void;
};

export function AuditChatPanel({ report, open, greetingReplayKey, onClose }: Props) {
  const portalEl = usePortalContainer();

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/audit-chat",
        body: { report },
      }),
    [report],
  );

  const { messages, sendMessage, status, error, stop, clearError } = useChat({
    id: `audit-chat-${encodeURIComponent(report.storeUrl)}`,
    transport,
  });

  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  /** Inner column whose block size tracks scrollable content — RO on the scroll viewport misses scrollHeight growth. */
  const scrollContentRef = useRef<HTMLDivElement>(null);
  const savedScrollTopRef = useRef(0);
  /** 0..1 — survives reopen when scrollHeight is not yet measurable (maxScroll 0). */
  const savedScrollRatioRef = useRef(1);
  const pendingScrollRestoreRef = useRef(false);
  /** After reopening at (near) bottom, follow height growth until user scrolls away. */
  const stickOpenToBottomRef = useRef(false);
  const scrollAfterUserSendRef = useRef(false);
  /** True from render when `open` flips false→true, so child layout/onScroll cannot clobber ratio before parent restore runs. */
  const wasOpenRef = useRef(false);
  if (open) {
    if (!wasOpenRef.current) pendingScrollRestoreRef.current = true;
    wasOpenRef.current = true;
  } else {
    wasOpenRef.current = false;
  }

  const captureScrollMetrics = useCallback((el: HTMLElement, force = false) => {
    if (pendingScrollRestoreRef.current && !force) return;
    const max = el.scrollHeight - el.clientHeight;
    savedScrollTopRef.current = el.scrollTop;
    savedScrollRatioRef.current = max > 0 ? el.scrollTop / max : 1;
  }, []);

  const scrollOpeningGreetingWithTypewriter = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !open) return;
    el.scrollTop = el.scrollHeight;
    captureScrollMetrics(el);
  }, [open, captureScrollMetrics]);

  const scrollIfFollowingAssistant = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !open) return;
    if (pendingScrollRestoreRef.current) return;
    if (isNearBottom(el, 120)) {
      el.scrollTop = el.scrollHeight;
      captureScrollMetrics(el);
    }
  }, [open, captureScrollMetrics]);

  const handleScroll = useCallback(() => {
    if (!open) return;
    if (pendingScrollRestoreRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    if (stickOpenToBottomRef.current && !isNearBottom(el, 100)) {
      stickOpenToBottomRef.current = false;
    }
    captureScrollMetrics(el);
  }, [open, captureScrollMetrics]);

  useLayoutEffect(() => {
    if (!open) {
      pendingScrollRestoreRef.current = false;
      stickOpenToBottomRef.current = false;
      const el = scrollRef.current;
      if (el) captureScrollMetrics(el);
      return;
    }
    const el = scrollRef.current;
    if (!el) return;

    pendingScrollRestoreRef.current = true;
    stickOpenToBottomRef.current = false;

    const tryApplyPendingRestore = () => {
      if (!pendingScrollRestoreRef.current || scrollRef.current !== el) return;
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 0) return;
      const ratio = savedScrollRatioRef.current;
      const target = Math.min(Math.max(0, ratio * max), max);
      el.scrollTop = target;
      const h = el.scrollHeight;
      requestAnimationFrame(() => {
        if (!pendingScrollRestoreRef.current || scrollRef.current !== el) return;
        if (el.scrollHeight === h) {
          pendingScrollRestoreRef.current = false;
          if (ratio >= 0.98) {
            stickOpenToBottomRef.current = true;
          }
        } else {
          tryApplyPendingRestore();
        }
      });
    };

    const onResize = () => {
      if (pendingScrollRestoreRef.current) {
        tryApplyPendingRestore();
      } else if (stickOpenToBottomRef.current && scrollRef.current === el) {
        const m = el.scrollHeight - el.clientHeight;
        if (m > 0) el.scrollTop = m;
      }
    };

    tryApplyPendingRestore();
    const ro = new ResizeObserver(onResize);
    const content = scrollContentRef.current;
    if (content) ro.observe(content);
    else ro.observe(el);
    const safety = window.setTimeout(() => {
      pendingScrollRestoreRef.current = false;
    }, 3000);
    return () => {
      window.clearTimeout(safety);
      ro.disconnect();
    };
  }, [open, captureScrollMetrics]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !open) return;

    if (scrollAfterUserSendRef.current) {
      scrollAfterUserSendRef.current = false;
      requestAnimationFrame(() => {
        const s = scrollRef.current;
        if (!s) return;
        s.scrollTop = s.scrollHeight;
        captureScrollMetrics(s);
      });
      return;
    }

    if (status === "submitted" || status === "streaming") {
      if (isNearBottom(el, 80)) {
        el.scrollTop = el.scrollHeight;
        captureScrollMetrics(el);
      }
    }
  }, [messages, status, open, captureScrollMetrics]);

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const lastAssistantId = lastAssistant?.id;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const t = input.trim();
    if (!t || status !== "ready") return;
    setInput("");
    scrollAfterUserSendRef.current = true;
    void sendMessage({ text: t });
  }

  const handleClose = useCallback(() => {
    const el = scrollRef.current;
    if (el) captureScrollMetrics(el, true);
    onClose();
    try {
      stop();
    } catch {
      /* ignore */
    }
  }, [onClose, stop, captureScrollMetrics]);

  useEffect(() => {
    if (open) return;
    try {
      stop();
    } catch {
      /* ignore */
    }
  }, [open, stop]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") handleClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleClose]);

  const panel = (
    <AnimatePresence>
      {open ? (
        <motion.aside
          key="audit-chat-panel"
          role="dialog"
          aria-modal="true"
          aria-label="Ask about this audit"
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "tween", duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
          className="fixed bottom-0 right-0 top-14 z-40 flex w-full max-w-md flex-col border-l-2 border-border bg-background/95 shadow-xl backdrop-blur-md"
        >
          <header className="flex shrink-0 items-start justify-between gap-2 border-b border-border bg-background px-3 py-3 sm:px-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <MessageCircle className="size-4 shrink-0 text-primary" aria-hidden />
                <h2 className="font-heading text-sm font-semibold text-foreground">
                  Ask about this audit
                </h2>
              </div>
              <p className="mt-1 text-xs leading-snug text-muted-foreground">
                Answers use only this CartClinic report—not general topics.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="shrink-0 rounded-full border-border bg-background shadow-sm hover:bg-muted/80"
              onClick={(e) => {
                e.preventDefault();
                handleClose();
              }}
              aria-label="Close chat"
            >
              <X className="size-4" aria-hidden />
            </Button>
          </header>

          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-muted/60 px-3 py-3 sm:px-4"
          >
            <div ref={scrollContentRef} className="flex min-w-0 flex-col gap-2">
            <div key={GREETING_ROW_ID} className="shrink-0">
              {messages.length === 0 ? (
                <AuditChatOpeningGreetingBubble
                  key={greetingReplayKey}
                  onScrollTick={scrollOpeningGreetingWithTypewriter}
                />
              ) : (
                <StaticGreetingBubble />
              )}
            </div>

            {messages.map((m) =>
              m.role === "user" ? (
                <motion.div
                  key={m.id}
                  layout
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 520, damping: 38 }}
                  className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-sm leading-relaxed text-primary-foreground shadow-sm"
                >
                  <p className="whitespace-pre-wrap">{textFromMessage(m)}</p>
                </motion.div>
              ) : (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 480, damping: 36 }}
                  className="mr-auto min-w-0 max-w-[92%] rounded-2xl rounded-bl-md border border-border/40 bg-background px-3.5 py-2.5 text-sm text-foreground shadow-sm"
                >
                  <AuditChatMessageBody
                    fullText={stripAuditChatMarkdown(
                      stripProseEmphasisAsterisks(textFromMessage(m)),
                    )}
                    status={status}
                    isLatestAssistant={m.id === lastAssistantId}
                    onDisplayUpdate={scrollIfFollowingAssistant}
                  />
                </motion.div>
              ),
            )}

            {status === "submitted" &&
            (messages.length === 0 || messages[messages.length - 1]?.role === "user") ? (
              <motion.div
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mr-auto max-w-[88%] rounded-2xl rounded-bl-md border border-border/40 bg-background/90 px-3.5 py-2.5 text-sm italic text-muted-foreground shadow-sm backdrop-blur-sm"
              >
                Reviewing your audit…
              </motion.div>
            ) : null}

            {error ? (
              <div className="mr-auto max-w-[92%] rounded-2xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                <p>{error.message}</p>
                <button
                  type="button"
                  className="mt-2 text-xs font-medium underline"
                  onClick={() => clearError()}
                >
                  Dismiss
                </button>
              </div>
            ) : null}
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 gap-2 border-t border-border bg-background p-3"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your scores or fixes…"
              disabled={status !== "ready"}
              className="min-w-0 flex-1"
              autoComplete="off"
            />
            <Button
              type="submit"
              size="icon"
              disabled={status !== "ready" || !input.trim()}
              aria-label="Send"
            >
              <SendHorizontal className="size-4" />
            </Button>
          </form>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );

  if (!portalEl) return null;

  return createPortal(panel, portalEl);
}
