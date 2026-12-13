/**
 * The four model calls of spec 12.2-12.5. Each is a separate call with its own context:
 * the back-translation call never receives the source text or source facts.
 */
import { AlertFactsSchema, type AlertFacts } from "@/contracts/facts";
import { LlmError, TEMPERATURE, type CallJsonResult, type LlmClient } from "./client";
import {
  COMPARATOR_SYSTEM,
  EXTRACTOR_SYSTEM,
  backTranslationSystem,
  backTranslationUser,
  comparatorUser,
  composerSystem,
  composerUser,
  extractorUser,
  type ComposerPromptInput,
  type ComposerRetry,
} from "./prompts";
import {
  BackTranslationSchema,
  ComparatorSchema,
  ComposerOutputSchema,
  type BackTranslation,
  type ComparatorOutput,
  type ComposerOutput,
} from "./schemas";

export interface CallContext {
  clientKey?: string | null;
}

/** 12.2, verifier model. */
export async function extractFacts(llm: LlmClient, sourceText: string, ctx: CallContext = {}): Promise<CallJsonResult<AlertFacts>> {
  if (!sourceText.trim()) throw new LlmError("invalid_output", "extract_facts: source text is empty.");
  return llm.callJsonDetailed({
    model: llm.verifierModel,
    system: EXTRACTOR_SYSTEM,
    user: extractorUser(sourceText),
    schema: AlertFactsSchema,
    toolName: "extract_facts",
    temperature: TEMPERATURE.extraction,
    maxTokens: 2048,
    clientKey: ctx.clientKey,
  });
}

/** 12.3, generator model. */
export function composeDraft(
  llm: LlmClient,
  prompt: ComposerPromptInput,
  composeSource: string,
  sourceFacts: AlertFacts,
  retry?: ComposerRetry,
  ctx: CallContext = {},
): Promise<CallJsonResult<ComposerOutput>> {
  return llm.callJsonDetailed({
    model: llm.generatorModel,
    system: composerSystem(prompt),
    user: composerUser(composeSource, sourceFacts, retry),
    schema: ComposerOutputSchema,
    toolName: "compose_message",
    temperature: TEMPERATURE.composer,
    maxTokens: 4096,
    clientKey: ctx.clientKey,
  });
}

/** 12.4, verifier model. Takes ONLY the candidate text and language name. */
export function backTranslate(
  llm: LlmClient,
  languageName: string,
  candidateText: string,
  ctx: CallContext = {},
): Promise<CallJsonResult<BackTranslation>> {
  return llm.callJsonDetailed({
    model: llm.verifierModel,
    system: backTranslationSystem(languageName),
    user: backTranslationUser(languageName, candidateText),
    schema: BackTranslationSchema,
    toolName: "back_translate",
    temperature: TEMPERATURE.backTranslation,
    maxTokens: 3072,
    clientKey: ctx.clientKey,
  });
}

/** 12.5, verifier model, fresh context: fact records only. */
export function compareFacts(
  llm: LlmClient,
  sourceFacts: AlertFacts,
  backFacts: AlertFacts,
  ctx: CallContext = {},
): Promise<CallJsonResult<ComparatorOutput>> {
  return llm.callJsonDetailed({
    model: llm.verifierModel,
    system: COMPARATOR_SYSTEM,
    user: comparatorUser(sourceFacts, backFacts),
    schema: ComparatorSchema,
    toolName: "compare_facts",
    temperature: TEMPERATURE.comparator,
    maxTokens: 2048,
    clientKey: ctx.clientKey,
  });
}
