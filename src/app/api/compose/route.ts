import type { NextRequest } from "next/server";
import { ComposeRequestSchema, ComposeResultSchema } from "@/contracts";
import { composeFromTemplate, composeLoop, extractSourceFacts } from "@/core/gate";
import { fillTemplate, findTemplate, loadFccTemplates } from "@/core/fcc";
import { templateSlots } from "@/core/gate";
import { DEMO_ALERT_ID } from "@/core/geo/resolve";
import {
  BudgetExceededError,
  LIVE_GENERATION_OFF_MESSAGE,
  clientKeyFromHeaders,
  createLlmClientFromEnv,
  liveGenerationEnabled,
  modelChecksEnabled,
} from "@/core/llm";
import { UpstreamError } from "@/core/nws/client";
import { apiError, validatedJson } from "@/core/util/apiResponse";
import { contentFor, finishCompose, loadPrecomputed, resolveSource } from "../_shared/gate-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }
  const parsed = ComposeRequestSchema.safeParse(body);
  if (!parsed.success) return apiError("bad_request", parsed.error.message, 400);
  const req = parsed.data;

  const lang = contentFor(req.languageCode);
  if (!lang) return apiError("bad_request", `Unknown language code "${req.languageCode}".`, 400);

  try {
    const source = await resolveSource(req);
    if (!source) return apiError("not_found", "Alert not found.", 404);
    const clientKey = clientKeyFromHeaders(request.headers);
    const now = () => new Date();
    const input = {
      composeSource: source.composeSource,
      alertTypeKey: source.alertTypeKey,
      alertId: source.alertId,
      alertVersion: source.alertVersion,
      languageCode: req.languageCode,
      format: req.format,
      area: source.area ?? null,
    };

    // FCC template translator (A-017): official text, slots filled, gate once.
    if (req.translator === "fcc_template") {
      const template = source.alertTypeKey ? findTemplate(loadFccTemplates(), source.alertTypeKey, req.languageCode) : null;
      if (!template) return apiError("bad_request", "No FCC template for this alert type and language.", 400);
      const llm = modelChecksEnabled() ? createLlmClientFromEnv() : null;
      const facts = await extractSourceFacts(source.composeSource, llm, clientKey);
      const text = fillTemplate(template.text, templateSlots(source.composeSource, facts, source.senderName));
      const core = await composeFromTemplate(input, text, { llm, content: lang.content, now, clientKey, languageName: lang.languageName }, facts);
      return validatedJson(ComposeResultSchema, finishCompose(core, req.mode));
    }

    // Demo alert in demo mode: precomputed result, rule checks re-run, token re-signed.
    if (req.mode === "demo" && source.alertId === DEMO_ALERT_ID) {
      const pre = loadPrecomputed(req.languageCode, req.format, lang.content, req.mode);
      if (pre) return validatedJson(ComposeResultSchema, pre);
    }

    if (!liveGenerationEnabled()) return apiError("budget_exhausted", LIVE_GENERATION_OFF_MESSAGE, 403);

    const llm = createLlmClientFromEnv();
    const core = await composeLoop(input, { llm, content: lang.content, now, clientKey, languageName: lang.languageName });
    return validatedJson(ComposeResultSchema, finishCompose(core, req.mode));
  } catch (err) {
    if (err instanceof BudgetExceededError && err.code === "rate_limited") return apiError("rate_limited", err.message, 429);
    if (err instanceof UpstreamError) return apiError("upstream_unavailable", "The National Weather Service could not be reached.", 503);
    return apiError("internal", "Compose failed on the server.", 500);
  }
}
