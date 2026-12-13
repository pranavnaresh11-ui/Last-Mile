/**
 * Spec 12.1 model client, on the Gemini API (TEAM.md O-1) instead of Anthropic.
 * Server-side only by use (never imported from client components); no `server-only` import so
 * Lane B's harness can run it under tsx. Never logs prompts or the key; errors are scrubbed.
 */
import { GoogleGenAI, type ThinkingLevel } from "@google/genai";
import type { z } from "zod";
import { BudgetExceededError, type BudgetGuard, sharedBudget } from "./budget";
import { cacheKey, type JsonCache, sharedLlmCache } from "./cache";
import { PROMPT_VERSION } from "./prompts";
import { toResponseJsonSchema } from "./schemas";

export interface CallJsonArgs<T> {
  model: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  /** Names the output in logs, errors and the cache key (spec's "tool name"). */
  toolName: string;
  temperature: number;
  maxTokens: number;
  /** Caller IP for the per-IP limit (x-forwarded-for). null/undefined for scripts. */
  clientKey?: string | null;
  /** Skip the cache read (still writes). */
  noCache?: boolean;
}

export interface CallJsonResult<T> {
  value: T;
  cached: boolean;
  model: string;
}

export interface LlmClient {
  generatorModel: string;
  verifierModel: string;
  /** Structured JSON output that matches the zod schema. Retries once on invalid output or network error. */
  callJson<T>(args: CallJsonArgs<T>): Promise<T>;
  /** Same as callJson, plus whether the result came from the cache. */
  callJsonDetailed<T>(args: CallJsonArgs<T>): Promise<CallJsonResult<T>>;
}

export type LlmErrorKind = "timeout" | "network" | "api" | "invalid_output" | "blocked";

export class LlmError extends Error {
  constructor(
    readonly kind: LlmErrorKind,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** The one SDK method we use. Tests pass a fake. */
export interface GenerateContentFn {
  (params: {
    model: string;
    contents: Array<{ role: "user"; parts: Array<{ text: string }> }>;
    config: Record<string, unknown>;
  }): Promise<{ text?: string | undefined }>;
}

export interface LlmClientOptions {
  apiKey: string;
  generatorModel: string;
  verifierModel: string;
  generate?: GenerateContentFn;
  budget?: BudgetGuard;
  cache?: JsonCache;
  timeoutMs?: number;
  /** Wait before the single retry after a 429/5xx/network error (ms). Default 4000. */
  retryDelayMs?: number;
  /** Gemini thinking level per model id ("low", "medium", "high"); unset = model default. */
  thinking?: Record<string, string | undefined>;
}

export const DEFAULT_TIMEOUT_MS = 40_000;

function scrub(text: string, apiKey: string): string {
  let out = apiKey ? text.split(apiKey).join("<redacted>") : text;
  out = out.replace(/AIza[0-9A-Za-z_-]{20,}/g, "<redacted>");
  return out.slice(0, 300);
}

function statusOf(err: unknown): number | undefined {
  const s = (err as { status?: unknown } | null)?.status;
  return typeof s === "number" ? s : undefined;
}

function isTransient(err: unknown): boolean {
  if (err instanceof LlmError) return err.kind === "timeout" || err.kind === "network";
  const s = statusOf(err);
  if (s === undefined) return true; // fetch failures have no status
  return s === 429 || s >= 500;
}

export function createLlmClient(opts: LlmClientOptions): LlmClient {
  const generate: GenerateContentFn =
    opts.generate ??
    (() => {
      const ai = new GoogleGenAI({ apiKey: opts.apiKey });
      return (params) => ai.models.generateContent(params);
    })();
  const budget = opts.budget ?? sharedBudget();
  const cache = opts.cache ?? sharedLlmCache;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retryDelayMs = opts.retryDelayMs ?? 4000;

  async function once<T>(args: CallJsonArgs<T>, user: string): Promise<{ raw: string }> {
    budget.consume(args.clientKey ?? null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const level = opts.thinking?.[args.model];
    try {
      const res = await generate({
        model: args.model,
        contents: [{ role: "user", parts: [{ text: user }] }],
        config: {
          systemInstruction: args.system,
          temperature: args.temperature,
          maxOutputTokens: args.maxTokens,
          responseMimeType: "application/json",
          responseJsonSchema: toResponseJsonSchema(args.schema),
          abortSignal: controller.signal,
          ...(level ? { thinkingConfig: { thinkingLevel: level.toUpperCase() as ThinkingLevel } } : {}),
        },
      });
      const raw = res.text;
      if (!raw) throw new LlmError("blocked", `${args.toolName}: the model returned no text (blocked or empty).`);
      return { raw };
    } catch (err) {
      if (err instanceof LlmError) throw err;
      if (controller.signal.aborted) throw new LlmError("timeout", `${args.toolName}: model call timed out after ${timeoutMs} ms.`);
      const status = statusOf(err);
      const msg = scrub(err instanceof Error ? err.message : String(err), opts.apiKey);
      throw new LlmError(status === undefined ? "network" : "api", `${args.toolName}: ${msg}`, status);
    } finally {
      clearTimeout(timer);
    }
  }

  function parse<T>(schema: z.ZodType<T>, raw: string): { ok: true; value: T } | { ok: false; error: string } {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch (e) {
      return { ok: false, error: `not valid JSON (${(e as Error).message})` };
    }
    const r = schema.safeParse(json);
    return r.success ? { ok: true, value: r.data } : { ok: false, error: r.error.message.slice(0, 1500) };
  }

  async function callJsonDetailed<T>(args: CallJsonArgs<T>): Promise<CallJsonResult<T>> {
    const key = cacheKey([args.model, PROMPT_VERSION, args.toolName, args.temperature, args.system, args.user]);
    if (!args.noCache) {
      const hit = cache.get(key);
      if (hit !== undefined) {
        const r = args.schema.safeParse(hit);
        if (r.success) return { value: r.data, cached: true, model: args.model };
      }
    }

    let user = args.user;
    for (let attempt = 1; attempt <= 2; attempt++) {
      let raw: string;
      try {
        raw = (await once(args, user)).raw;
      } catch (err) {
        if (err instanceof BudgetExceededError) throw err;
        if (attempt === 1 && isTransient(err)) {
          // Rate limits (429) and overload (503) clear after a few seconds; an instant retry fails again.
          if (retryDelayMs > 0) await new Promise((r) => setTimeout(r, retryDelayMs));
          continue;
        }
        throw err;
      }
      const p = parse(args.schema, raw);
      if (p.ok) {
        cache.set(key, p.value);
        return { value: p.value, cached: false, model: args.model };
      }
      if (attempt === 2) throw new LlmError("invalid_output", `${args.toolName}: output did not match the schema: ${p.error.slice(0, 200)}`);
      user = `${args.user}\n\nYOUR PREVIOUS OUTPUT WAS INVALID. Fix this and return only the JSON object:\n${p.error}`;
    }
    throw new LlmError("invalid_output", `${args.toolName}: no valid output.`);
  }

  return {
    generatorModel: opts.generatorModel,
    verifierModel: opts.verifierModel,
    callJsonDetailed,
    callJson: async (args) => (await callJsonDetailed(args)).value,
  };
}

export interface LlmEnv {
  [key: string]: string | undefined;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_VERIFIER_MODEL?: string;
  GEMINI_THINKING_LEVEL?: string;
  GEMINI_VERIFIER_THINKING_LEVEL?: string;
  LLM_TIMEOUT_MS?: string;
}

/** Chosen from the real ListModels output on 2026-12-13 (docs/decisions/A.md, A-009). */
export const DEFAULT_GENERATOR_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_VERIFIER_MODEL = "gemini-3.8-flash";

/** null when GEMINI_API_KEY is missing: callers show "model check unavailable (no API key)". */
export function createLlmClientFromEnv(env: LlmEnv = process.env, overrides: Partial<LlmClientOptions> = {}): LlmClient | null {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const generatorModel = env.GEMINI_MODEL?.trim() || DEFAULT_GENERATOR_MODEL;
  const verifierModel = env.GEMINI_VERIFIER_MODEL?.trim() || DEFAULT_VERIFIER_MODEL;
  const timeout = Number.parseInt(env.LLM_TIMEOUT_MS ?? "", 10);
  // Thinking level per role; flash-lite rejects thinking settings, so the generator default is none.
  const genLevel = env.GEMINI_THINKING_LEVEL?.trim() || undefined;
  const verLevel = env.GEMINI_VERIFIER_THINKING_LEVEL?.trim() || (verifierModel === DEFAULT_VERIFIER_MODEL ? "low" : undefined);
  const thinking: Record<string, string | undefined> = { [generatorModel]: genLevel, [verifierModel]: verLevel };
  return createLlmClient({
    apiKey,
    generatorModel,
    verifierModel,
    thinking,
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
    ...overrides,
  });
}

/** Spec 12.1 temperatures. */
export const TEMPERATURE = { extraction: 0, backTranslation: 0, comparator: 0, composer: 0.2 } as const;
