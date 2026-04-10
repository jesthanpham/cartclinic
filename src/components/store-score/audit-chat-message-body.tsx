"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { ChatStatus } from "ai";

import type { FixLanguage } from "@/lib/audit/schemas";

import { HighlightedCode } from "./highlighted-code";

function fenceLangToFixLanguage(lang: string): FixLanguage {
  const l = lang.trim().toLowerCase();
  const map: Record<string, FixLanguage> = {
    liquid: "liquid",
    html: "html",
    css: "css",
    javascript: "javascript",
    js: "javascript",
    json: "json",
    tailwind: "tailwind",
  };
  return map[l] ?? "other";
}

/** Split assistant prose into visual paragraphs (blank lines + common single-newline section breaks). */
function splitProseParagraphs(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trimEnd();
  if (!normalized) return [];

  const coarse = normalized
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (coarse.length > 1) return coarse;

  const single = coarse[0] ?? normalized;
  if (single.length < 200) return [single];

  // e.g. "In order of impact:\nAdd a meta…" or "…(5 min).\nRemove unused…"
  const subs = single
    .split(/(?<=[.:!?])\n(?=[A-Z0-9"'(])/g)
    .map((s) => s.trim())
    .filter(Boolean);
  return subs.length > 1 ? subs : [single];
}

function renderPlainChatProse(text: string, keyBase: string): ReactNode[] {
  const paras = splitProseParagraphs(text);
  if (paras.length === 0) return [];
  return [
    <div key={keyBase} className="space-y-3">
      {paras.map((p, i) => (
        <p
          key={`${keyBase}-${i}`}
          className="m-0 text-pretty text-sm leading-relaxed whitespace-pre-wrap first:mt-0"
        >
          {p}
        </p>
      ))}
    </div>,
  ];
}

/** Fenced code only; prose is plain text (no inline `code` styling). */
function renderChatPlainWithFences(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const fence = /```(\w*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  let blockIdx = 0;
  while ((m = fence.exec(text)) !== null) {
    const before = text.slice(lastIndex, m.index);
    if (before.trim()) {
      out.push(
        ...renderPlainChatProse(before, `p-${blockIdx}`),
      );
    }
    const lang = m[1] ?? "";
    const code = m[2].trimEnd();
    out.push(
      <div key={`f-${blockIdx}`} className="my-2">
        <HighlightedCode code={code} language={fenceLangToFixLanguage(lang)} />
      </div>,
    );
    lastIndex = m.index + m[0].length;
    blockIdx += 1;
  }

  const tail = text.slice(lastIndex);
  const fenceStart = tail.indexOf("```");
  if (fenceStart !== -1) {
    const beforeFence = tail.slice(0, fenceStart);
    if (beforeFence.trim()) {
      out.push(...renderPlainChatProse(beforeFence, `pt-${blockIdx}`));
    }
    const partial = tail.slice(fenceStart);
    out.push(
      <pre
        key="partial-fence"
        className="my-2 max-h-52 overflow-auto rounded-lg border border-border/80 bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground"
      >
        {partial}
      </pre>,
    );
    return out;
  }

  if (tail) {
    out.push(...renderPlainChatProse(tail, `pe-${blockIdx}`));
  }
  return out;
}

type Props = {
  fullText: string;
  status: ChatStatus;
  isLatestAssistant: boolean;
  /** Called when the typewriter/streaming slice changes so the parent can scroll. */
  onDisplayUpdate?: () => void;
};

export function AuditChatMessageBody({
  fullText,
  status,
  isLatestAssistant,
  onDisplayUpdate,
}: Props) {
  const [visible, setVisible] = useState(0);

  const awaitingTokens =
    status === "submitted" || status === "streaming";

  /** While the model is still responding — slightly slower tick; post-stream uses faster tick, still 1 char/step. */
  const streamingPhase = isLatestAssistant && awaitingTokens;

  /**
   * First paint for this bubble: if the reply is already done (e.g. chat panel was closed and reopened),
   * do not run the typewriter — only animate for an assistant row that was live streaming on mount.
   */
  const skipTypewriterRef = useRef<boolean | null>(null);
  if (skipTypewriterRef.current === null) {
    skipTypewriterRef.current =
      isLatestAssistant && !awaitingTokens && fullText.length > 0;
  }
  const skipTypewriter = skipTypewriterRef.current === true;

  const fullTextRef = useRef(fullText);
  fullTextRef.current = fullText;

  /** Single interval; read latest length from ref so chunks do not reset the timer (smooth streaming). */
  useEffect(() => {
    if (!isLatestAssistant) return;
    if (skipTypewriter) return;

    const delayMs = streamingPhase ? 13 : 4;
    const t = window.setInterval(() => {
      setVisible((v) => {
        const len = fullTextRef.current.length;
        if (len === 0) return 0;
        if (v >= len) return v;
        return Math.min(len, v + 1);
      });
    }, delayMs);

    return () => window.clearInterval(t);
  }, [isLatestAssistant, streamingPhase, skipTypewriter]);

  const shownLen = !isLatestAssistant
    ? fullText.length
    : skipTypewriter
      ? fullText.length
      : Math.min(visible, fullText.length);

  const slice = useMemo(
    () => fullText.slice(0, shownLen),
    [fullText, shownLen],
  );

  const nodes = useMemo(() => renderChatPlainWithFences(slice), [slice]);

  useLayoutEffect(() => {
    if (!isLatestAssistant) return;
    onDisplayUpdate?.();
  }, [isLatestAssistant, shownLen, slice, onDisplayUpdate]);

  return <div className="space-y-3 text-foreground">{nodes}</div>;
}
