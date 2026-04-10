import { anthropic } from "@ai-sdk/anthropic";
import { convertToModelMessages, streamText, type UIMessage } from "ai";

import { AUDIT_CHAT_SYSTEM_PROMPT } from "@/lib/audit/audit-chat-system-prompt";
import { anthropicAuditModelId } from "@/lib/audit/anthropic-model";
import { reportToMarkdown } from "@/lib/audit/report-markdown";
import { cartClinicReportSchema } from "@/lib/audit/schemas";

export const maxDuration = 60;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { messages, report: rawReport } = body as {
    messages?: UIMessage[];
    report?: unknown;
  };

  if (!messages || !Array.isArray(messages)) {
    return new Response(JSON.stringify({ error: "Missing messages" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsed = cartClinicReportSchema.safeParse(rawReport);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: "Invalid report" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    return new Response(
      JSON.stringify({ error: "ANTHROPIC_API_KEY is not configured" }),
      {
        status: 503,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  const system = `${AUDIT_CHAT_SYSTEM_PROMPT}\n\n## Audit data\n\n${reportToMarkdown(parsed.data)}`;

  try {
    const result = streamText({
      model: anthropic(anthropicAuditModelId()),
      system,
      messages: await convertToModelMessages(messages),
    });
    return result.toUIMessageStreamResponse();
  } catch (err) {
    console.error("[audit-chat]", err);
    const raw = err instanceof Error ? err.message : "Chat failed";
    const message =
      raw.includes("not_found") || /^model:\s*claude-/i.test(raw)
        ? "Anthropic returned model not found. Adjust ANTHROPIC_AUDIT_MODEL or remove it to use the default."
        : raw;
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
