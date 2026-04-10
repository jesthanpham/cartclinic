"use client";

import { useMemo } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import {
  oneLight,
} from "react-syntax-highlighter/dist/esm/styles/prism";

import type { FixLanguage } from "@/lib/audit/schemas";

function prismLanguage(lang: FixLanguage): string {
  switch (lang) {
    case "liquid":
      return "markup";
    case "html":
      return "markup";
    case "tailwind":
      return "css";
    case "css":
      return "css";
    case "javascript":
      return "javascript";
    case "json":
      return "json";
    default:
      return "typescript";
  }
}

export function HighlightedCode({
  code,
  language,
}: {
  code: string;
  language: FixLanguage;
}) {
  const prismLang = useMemo(() => prismLanguage(language), [language]);

  return (
    <div className="max-h-52 overflow-auto rounded-lg border border-border/80 ring-1 ring-foreground/[0.04]">
      <SyntaxHighlighter
        language={prismLang}
        style={oneLight}
        customStyle={{
          margin: 0,
          padding: "1rem",
          fontSize: "0.75rem",
          lineHeight: 1.55,
          background: "oklch(0.985 0 0)",
          borderRadius: "0.5rem",
        }}
        codeTagProps={{
          className: "font-mono",
        }}
        showLineNumbers={code.split("\n").length > 6}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}
