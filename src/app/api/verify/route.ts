import type { NextRequest } from "next/server";
import { GateResultSchema, VerifyRequestSchema } from "@/contracts";
import { extractSourceFacts, runGate } from "@/core/gate";
import { BudgetExceededError, clientKeyFromHeaders, createLlmClientFromEnv, modelChecksEnabled } from "@/core/llm";
import { UpstreamError } from "@/core/nws/client";
import { apiError, validatedJson } from "@/core/util/apiResponse";
import { contentFor, finishGate, resolveSource } from "../_shared/gate-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }
  const parsed = VerifyRequestSchema.safeParse(body);
  if (!parsed.success) return apiError("bad_request", parsed.error.message, 400);
  const req = parsed.data;

  const lang = contentFor(req.languageCode);
  if (!lang) return apiError("bad_request", `Unknown language code "${req.languageCode}".`, 400);

  try {
    const source = await resolveSource(req);
    if (!source) return apiError("not_found", "Alert not found.", 404);
    const clientKey = clientKeyFromHeaders(request.headers);
    const runModel = req.runModelChecks && modelChecksEnabled();
    const llm = runModel ? createLlmClientFromEnv() : null;
    const facts = runModel ? await extractSourceFacts(source.composeSource, llm, clientKey) : null;
    const core = await runGate(
      {
        candidateText: req.candidateText,
        languageCode: req.languageCode,
        format: req.format,
        source: { text: source.composeSource, facts, alertTypeKey: source.alertTypeKey, factsModelId: facts ? (llm?.verifierModel ?? null) : null, area: source.area ?? null },
        alertId: source.alertId,
        alertVersion: source.alertVersion,
        runModelChecks: runModel,
        generatorModelId: null,
      },
      { llm, content: lang.content, now: () => new Date(), clientKey, languageName: lang.languageName },
    );
    return validatedJson(GateResultSchema, finishGate(core, req.mode));
  } catch (err) {
    if (err instanceof BudgetExceededError && err.code === "rate_limited") return apiError("rate_limited", err.message, 429);
    if (err instanceof UpstreamError) return apiError("upstream_unavailable", "The National Weather Service could not be reached.", 503);
    return apiError("internal", "Verify failed on the server.", 500);
  }
}
