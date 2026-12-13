// P1 (R-B-28): ADVISORY second back-translation by a third model family (Groq gpt-oss-120b).
// Advisory only: it never feeds the gate verdict, blockedBy, export gating or the signed token.
import type { NextRequest } from "next/server";
import { getLanguageConfig, listLanguageInfos } from "@/core/languages";
import {
  BudgetExceededError,
  DEFAULT_GROQ_VERIFIER_MODEL,
  GROQ_PREFIX,
  backTranslate,
  clientKeyFromHeaders,
  createLlmClient,
  modelChecksEnabled,
} from "@/core/llm";
import { SECOND_READING_NOTE, SecondReadingRequestSchema } from "@/features/second-reading/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SECOND_READING_MODEL = DEFAULT_GROQ_VERIFIER_MODEL;
const modelId = SECOND_READING_MODEL.slice(GROQ_PREFIX.length);

function unavailable(reason: string) {
  return Response.json({ available: false, advisory: true, model: modelId, reason, note: SECOND_READING_NOTE }, { status: 200 });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "bad_request", message: "Invalid JSON body." } }, { status: 400 });
  }
  const parsed = SecondReadingRequestSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: { code: "bad_request", message: parsed.error.message } }, { status: 400 });
  const { text, languageCode } = parsed.data;

  const info = listLanguageInfos().find((l) => l.code === languageCode);
  const config = getLanguageConfig(languageCode);
  if (!info && !config) return Response.json({ error: { code: "bad_request", message: `Unknown language code "${languageCode}".` } }, { status: 400 });
  const languageName = config?.name ?? info?.name ?? languageCode;

  if (!modelChecksEnabled()) return unavailable("Model checks are turned off on this server.");
  const groqApiKey = process.env.GROQ_API_KEY?.trim() ?? "";
  if (!groqApiKey) return unavailable("No Groq API key is configured on this server.");

  try {
    const llm = createLlmClient({
      apiKey: "",
      groqApiKey,
      generatorModel: SECOND_READING_MODEL,
      verifierModel: SECOND_READING_MODEL,
      thinking: { [SECOND_READING_MODEL]: "medium" },
    });
    const r = await backTranslate(llm, languageName, text, { clientKey: clientKeyFromHeaders(request.headers) });
    return Response.json({
      available: true,
      advisory: true,
      model: r.model.startsWith(GROQ_PREFIX) ? r.model.slice(GROQ_PREFIX.length) : r.model,
      backTranslation: r.value.back_translation,
      languageOk: r.value.language_ok,
      uncertainties: r.value.uncertainties,
      note: SECOND_READING_NOTE,
    });
  } catch (err) {
    if (err instanceof BudgetExceededError) return unavailable(err.message);
    return unavailable("The second reader could not be reached. Try again later.");
  }
}
