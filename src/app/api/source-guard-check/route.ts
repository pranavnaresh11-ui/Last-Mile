// P4 (R-B-28): ADVISORY model check of the English source alert (consistency / completeness).
// Advisory only: it never feeds the gate verdict, blockedBy, export gating or the signed token.
import type { NextRequest } from "next/server";
import { BudgetExceededError, CLAUDE_PREFIX, GROQ_PREFIX, clientKeyFromHeaders, createLlmClientFromEnv, modelChecksEnabled } from "@/core/llm";
import {
  SOURCE_GUARD_CHECK_NOTE,
  SOURCE_GUARD_CHECK_SYSTEM,
  SourceGuardCheckRequestSchema,
  SourceGuardModelOutputSchema,
  sourceGuardCheckUser,
} from "@/features/source-guard-check/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function unavailable(reason: string) {
  return Response.json({ available: false, advisory: true, reason, note: SOURCE_GUARD_CHECK_NOTE }, { status: 200 });
}

function displayModel(model: string): string {
  for (const p of [GROQ_PREFIX, CLAUDE_PREFIX]) if (model.startsWith(p)) return model.slice(p.length);
  return model;
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "bad_request", message: "Invalid JSON body." } }, { status: 400 });
  }
  const parsed = SourceGuardCheckRequestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: { code: "bad_request", message: parsed.error.message } }, { status: 400 });

  if (!modelChecksEnabled()) return unavailable("Model checks are turned off on this server.");
  const llm = createLlmClientFromEnv();
  if (!llm) return unavailable("No model API key is configured on this server.");

  try {
    const r = await llm.callJsonDetailed({
      model: llm.verifierModel,
      system: SOURCE_GUARD_CHECK_SYSTEM,
      user: sourceGuardCheckUser(parsed.data.sourceText),
      schema: SourceGuardModelOutputSchema,
      toolName: "source_guard_check",
      temperature: 0,
      maxTokens: 1024,
      clientKey: clientKeyFromHeaders(request.headers),
    });
    return Response.json({
      available: true,
      advisory: true,
      model: displayModel(r.model),
      findings: r.value.findings,
      note: SOURCE_GUARD_CHECK_NOTE,
    });
  } catch (err) {
    if (err instanceof BudgetExceededError) return unavailable(err.message);
    return unavailable("The model check could not be reached. Try again later.");
  }
}
