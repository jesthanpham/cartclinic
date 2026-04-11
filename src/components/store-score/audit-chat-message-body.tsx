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

/**
 * Split assistant prose into paragraphs: blank lines, then single newlines after
 * sentence end before a new sentence (common LLM shape).
 */
function splitProseParagraphs(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trimEnd();
  if (!normalized) return [];

  const coarse = normalized
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks = coarse.length > 1 ? coarse : [normalized.trim()].filter(Boolean);

  const out: string[] = [];
  for (const chunk of chunks) {
    const subs = chunk
      .split(/(?<=[.:!?])\n(?=[A-Z0-9"'(])/g)
      .map((s) => s.trim())
      .filter(Boolean);
    out.push(...(subs.length > 1 ? subs : [chunk]));
  }
  return out;
}

function renderPlainChatProse(
  text: string,
  keyBase: string,
  streaming: boolean,
): ReactNode[] {
  const paras = splitProseParagraphs(text);
  if (paras.length === 0) return [];

  const pClass = [
    "m-0 min-w-0 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
    streaming ? "" : "text-pretty",
  ]
    .filter(Boolean)
    .join(" ");

  return [
    <div key={keyBase} className="flex min-w-0 flex-col gap-5">
      {paras.map((p, i) => (
        <p key={`${keyBase}-${i}`} className={pClass}>
          {p}
        </p>
      ))}
    </div>,
  ];
}

/** Fenced code only; prose is plain text (no inline `code` styling). */
function renderChatPlainWithFences(text: string, streaming: boolean): ReactNode[] {
  const out: ReactNode[] = [];
  const fence = /```(\w*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  let blockIdx = 0;
  while ((m = fence.exec(text)) !== null) {
    const before = text.slice(lastIndex, m.index);
    if (before.trim()) {
      out.push(...renderPlainChatProse(before, `p-${blockIdx}`, streaming));
    }
    const lang = m[1] ?? "";
    const code = m[2].trimEnd();
    out.push(
      <div key={`f-${blockIdx}`} className="my-2 min-w-0">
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
      out.push(...renderPlainChatProse(beforeFence, `pt-${blockIdx}`, streaming));
    }
    const partial = tail.slice(fenceStart);
    out.push(
      <pre
        key="partial-fence"
        className="my-2 max-h-52 min-w-0 overflow-auto rounded-lg border border-border/80 bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground [overflow-wrap:anywhere] whitespace-pre-wrap break-words"
      >
        {partial}
      </pre>,
    );
    return out;
  }

  if (tail) {
    out.push(...renderPlainChatProse(tail, `pe-${blockIdx}`, streaming));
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

  const streamingPhase = isLatestAssistant && awaitingTokens;

  const skipTypewriterRef = useRef<boolean | null>(null);
  if (skipTypewriterRef.current === null) {
    skipTypewriterRef.current =
      isLatestAssistant && !awaitingTokens && fullText.length > 0;
  }
  const skipTypewriter = skipTypewriterRef.current === true;

  const fullTextRef = useRef(fullText);
  fullTextRef.current = fullText;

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

  /** Hide trailing `#` runs while tokens are still arriving (avoids flashing `##` before a heading completes). */
  const displaySlice = useMemo(() => {
    if (!streamingPhase) return slice;
    return slice.replace(/#{1,6}$/, "");
  }, [slice, streamingPhase]);

  const nodes = useMemo(
    () => renderChatPlainWithFences(displaySlice, streamingPhase),
    [displaySlice, streamingPhase],
  );

  useLayoutEffect(() => {
    if (!isLatestAssistant) return;
    onDisplayUpdate?.();
  }, [isLatestAssistant, shownLen, displaySlice, onDisplayUpdate]);

  return (
    <div className="min-w-0 w-full space-y-3 text-foreground [overflow-wrap:anywhere]">
      {nodes}
    </div>
  );
}
