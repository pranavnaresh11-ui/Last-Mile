/**
 * Spec 12.1 model client, on the Gemini API (TEAM.md O-1) instead of Anthropic, plus Groq
 * (OpenAI-compatible chat completions, plain fetch) for model ids prefixed `groq:`, plus the Claude API
 * (@anthropic-ai/sdk, beta Messages with server-side refusal fallback) for model ids prefixed `claude:`.
 * Server-side only by use (never imported from client components); no `server-only` import so
 * Lane B's harness can run it under tsx. Never logs prompts or keys; errors are scrubbed.
 */
import Anthropic from "@anthropic-ai/sdk";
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
  /** The model that currently answers calls sent to `model`: its fallback while `model` is out of quota, else `model`. */
  servingModel?(model: string): string;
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

/** Reply fields we read from a Claude Messages call. */
export interface ClaudeReply {
  stop_reason?: string | null;
  content?: Array<{ type: string; text?: string }>;
}
/** The one Anthropic SDK method we use (beta messages.create, non-streaming). Tests pass a fake. */
export type ClaudeCreateFn = (params: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<ClaudeReply>;

/** The fetch used for Groq calls. Tests pass a fake. */
export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export interface LlmClientOptions {
  /** Gemini API key. May be "" when every model is a `groq:` model. */
  apiKey: string;
  /** Groq API key, needed only for `groq:` model ids. */
  groqApiKey?: string;
  /** Anthropic API key, needed only for `claude:` model ids. */
  anthropicApiKey?: string;
  generatorModel: string;
  verifierModel: string;
  generate?: GenerateContentFn;
  fetch?: FetchFn;
  claudeCreate?: ClaudeCreateFn;
  budget?: BudgetGuard;
  cache?: JsonCache;
  timeoutMs?: number;
  /** Wait before the single retry after a 429/5xx/network error (ms). Default 4000. */
  retryDelayMs?: number;
  /** Minimum gap between real model calls from this client (ms). Default 0. For offline batches (precompute,
   *  harness) under Groq's tokens-per-minute limit; set with LLM_MIN_INTERVAL_MS. Cache hits do not wait. */
  minIntervalMs?: number;
  /**
   * Reasoning level per model id ("low", "medium", "high"); unset = model default.
   * Sent as Gemini `thinkingLevel`, as Groq `reasoning_effort`, or as Claude `output_config.effort`.
   */
  thinking?: Record<string, string | undefined>;
  /**
   * TEAM.md O-1 quota fallback: primary model id -> fallback model id. When a call to the primary gets HTTP 429
   * (rate or daily quota), it is answered by the fallback at once, and the primary is skipped for
   * `fallbackHoldMs`. Results report the model that answered. A pinned model has no entry here.
   */
  fallbacks?: Record<string, string>;
  /** How long a primary that returned 429 is skipped (ms). Default 10 minutes. */
  fallbackHoldMs?: number;
}

export const DEFAULT_TIMEOUT_MS = 40_000;
export const GROQ_PREFIX = "groq:";
export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
export const CLAUDE_PREFIX = "claude:";
/** Output budget for Claude calls: thinking counts against max_tokens. */
const CLAUDE_MIN_MAX_TOKENS = 16_000;
/** Upper bound for honouring a 429 retry-after header before the single retry. */
const MAX_RETRY_WAIT_MS = 20_000;

export function isGroqModel(model: string): boolean {
  return model.startsWith(GROQ_PREFIX);
}

export function isClaudeModel(model: string): boolean {
  return model.startsWith(CLAUDE_PREFIX);
}

/** JSON Schema keywords Claude structured outputs reject; zod still enforces them client-side. */
const CLAUDE_UNSUPPORTED_KEYS = new Set(["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength", "maxItems", "uniqueItems"]);

/** Strip unsupported keywords and close every object (`additionalProperties: false` is required). */
export function toClaudeJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toClaudeJsonSchema);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (CLAUDE_UNSUPPORTED_KEYS.has(k)) continue;
    if (k === "minItems" && typeof v === "number" && v > 1) continue;
    // Property maps hold names, not schema keywords: recurse into each value only.
    if ((k === "properties" || k === "$defs" || k === "definitions") && v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([n, sub]) => [n, toClaudeJsonSchema(sub)]));
      continue;
    }
    out[k] = toClaudeJsonSchema(v);
  }
  if (out.type === "object" || (Array.isArray(out.type) && out.type.includes("object")) || "properties" in out) out.additionalProperties = false;
  return out;
}

function scrub(text: string, keys: Array<string | undefined>): string {
  let out = text;
  for (const k of keys) if (k) out = out.split(k).join("<redacted>");
  out = out.replace(/AIza[0-9A-Za-z_-]{20,}/g, "<redacted>").replace(/gsk_[0-9A-Za-z]{20,}/g, "<redacted>")
    .replace(/sk-ant-[0-9A-Za-z_-]{20,}/g, "<redacted>");
  return out.slice(0, 300);
}

/** Non-2xx HTTP answer from Groq; `status` drives the transient/permanent split like SDK errors. */
class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

interface GroqError {
  message?: string;
  code?: string;
  failed_generation?: string;
}
interface GroqChatResponse {
  choices?: Array<{ message?: { content?: string | null } }>;
  error?: GroqError;
}

function statusOf(err: unknown): number | undefined {
  const s = (err as { status?: unknown } | null)?.status;
  return typeof s === "number" ? s : undefined;
}

/** retry-after (ms) on an SDK error's response headers, when present. */
function sdkRetryAfterMs(err: unknown): number | undefined {
  const h = (err as { headers?: unknown } | null)?.headers;
  const raw = h && typeof (h as Headers).get === "function" ? (h as Headers).get("retry-after") : undefined;
  const secs = Number.parseFloat(raw ?? "");
  return Number.isFinite(secs) ? secs * 1000 : undefined;
}

function isTransient(err: unknown): boolean {
  if (err instanceof LlmError) {
    if (err.kind === "timeout" || err.kind === "network") return true;
    // once() wraps HTTP errors as kind "api" with the status: 429 and 5xx clear after a wait.
    return err.kind === "api" && err.status !== undefined && (err.status === 429 || err.status >= 500);
  }
  const s = statusOf(err);
  if (s === undefined) return true; // fetch failures have no status
  return s === 429 || s >= 500;
}

export function createLlmClient(opts: LlmClientOptions): LlmClient {
  let sdkGenerate: GenerateContentFn | undefined = opts.generate;
  // Built on first Gemini call, so a Groq-only client never constructs the Gemini SDK.
  const generate: GenerateContentFn = (params) => {
    if (!sdkGenerate) {
      const ai = new GoogleGenAI({ apiKey: opts.apiKey });
      sdkGenerate = (p) => ai.models.generateContent(p);
    }
    return sdkGenerate(params);
  };
  let sdkClaude: ClaudeCreateFn | undefined = opts.claudeCreate;
  // Built on first Claude call. The SDK's own retries are off: callJsonDetailed does the single retry.
  const claudeCreate: ClaudeCreateFn = (params, options) => {
    if (!sdkClaude) {
      const client = new Anthropic({ apiKey: opts.anthropicApiKey, maxRetries: 0 });
      sdkClaude = async (p, o) =>
        (await client.beta.messages.create(p as unknown as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, o)) as unknown as ClaudeReply;
    }
    return sdkClaude(params, options);
  };
  const fetchFn: FetchFn = opts.fetch ?? ((url, init) => fetch(url, init));
  const budget = opts.budget ?? sharedBudget();
  const cache = opts.cache ?? sharedLlmCache;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retryDelayMs = opts.retryDelayMs ?? 4000;
  const minIntervalMs = Math.max(0, opts.minIntervalMs ?? 0);
  let nextCallAt = 0;
  const keys = [opts.apiKey, opts.groqApiKey, opts.anthropicApiKey];
  /** Groq models that rejected `json_schema`; they get `json_object` (the zod parse still applies). */
  const jsonObjectOnly = new Set<string>();
  /** retry-after (ms) from a Groq 429, keyed by the error it produced. */
  const retryAfterMsOf = new WeakMap<LlmError, number>();
  const fallbacks = opts.fallbacks ?? {};
  const fallbackHoldMs = opts.fallbackHoldMs ?? 10 * 60_000;
  /** Primary model id -> time (ms) until which it is treated as out of quota. */
  const quotaOutUntil = new Map<string, number>();

  async function geminiText<T>(args: CallJsonArgs<T>, user: string, level: string | undefined, signal: AbortSignal): Promise<string | undefined> {
    const res = await generate({
      model: args.model,
      contents: [{ role: "user", parts: [{ text: user }] }],
      config: {
        systemInstruction: args.system,
        temperature: args.temperature,
        maxOutputTokens: args.maxTokens,
        responseMimeType: "application/json",
        responseJsonSchema: toResponseJsonSchema(args.schema),
        abortSignal: signal,
        ...(level ? { thinkingConfig: { thinkingLevel: level.toUpperCase() as ThinkingLevel } } : {}),
      },
    });
    return res.text;
  }

  async function groqText<T>(args: CallJsonArgs<T>, user: string, level: string | undefined, signal: AbortSignal): Promise<string | undefined> {
    if (!opts.groqApiKey) throw new LlmError("api", `${args.toolName}: no Groq API key for model ${args.model}.`);
    const model = args.model.slice(GROQ_PREFIX.length);
    for (;;) {
      const plainJson = jsonObjectOnly.has(model);
      const res = await fetchFn(`${GROQ_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${opts.groqApiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: args.system },
            { role: "user", content: user },
          ],
          temperature: args.temperature,
          max_completion_tokens: args.maxTokens,
          response_format: plainJson
            ? { type: "json_object" }
            : { type: "json_schema", json_schema: { name: args.toolName, schema: toResponseJsonSchema(args.schema), strict: true } },
          ...(level ? { reasoning_effort: level } : {}),
        }),
        signal,
      });
      const body = (await res.json().catch(() => null)) as GroqChatResponse | null;
      if (res.ok) return body?.choices?.[0]?.message?.content ?? undefined;
      const e = body?.error;
      // Output did not fit the schema (or was cut off): hand it to the zod parse so the
      // spec's "one retry with the error appended" runs, instead of failing as an API error.
      if (res.status === 400 && e?.code === "json_validate_failed") return e.failed_generation || `(invalid output: ${e.message ?? "json_validate_failed"})`;
      if (res.status === 400 && !plainJson && /json_schema|response_format/i.test(e?.message ?? "")) {
        jsonObjectOnly.add(model);
        budget.consume(args.clientKey ?? null);
        continue;
      }
      const retryAfter = Number.parseFloat(res.headers.get("retry-after") ?? "");
      throw new HttpError(res.status, e?.message ?? `HTTP ${res.status}`, Number.isFinite(retryAfter) ? retryAfter * 1000 : undefined);
    }
  }

  async function claudeText<T>(args: CallJsonArgs<T>, user: string, level: string | undefined, signal: AbortSignal): Promise<string | undefined> {
    if (!opts.anthropicApiKey && !opts.claudeCreate) throw new LlmError("api", `${args.toolName}: no Anthropic API key for model ${args.model}.`);
    // No temperature (sampling params are rejected on the 5.5 models) and no thinking param (always on).
    const res = await claudeCreate(
      {
        model: args.model.slice(CLAUDE_PREFIX.length),
        max_tokens: Math.max(args.maxTokens, CLAUDE_MIN_MAX_TOKENS),
        system: args.system,
        messages: [{ role: "user", content: user }],
        output_config: {
          format: { type: "json_schema", schema: toClaudeJsonSchema(toResponseJsonSchema(args.schema)) },
          ...(level ? { effort: level } : {}),
        },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal },
    );
    if (res.stop_reason === "refusal") throw new LlmError("blocked", `${args.toolName}: the model declined (refusal).`);
    const text = (res.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    // Cut off: hand what came back to the zod parse so the one retry-with-error runs.
    if (res.stop_reason === "max_tokens") return text || "(invalid output: max_tokens reached)";
    return text;
  }

  async function once<T>(args: CallJsonArgs<T>, user: string): Promise<{ raw: string }> {
    if (minIntervalMs > 0) {
      const now = Date.now();
      const wait = nextCallAt - now;
      nextCallAt = Math.max(now, nextCallAt) + minIntervalMs;
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
    budget.consume(args.clientKey ?? null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const level = opts.thinking?.[args.model];
    try {
      const raw = isClaudeModel(args.model)
        ? await claudeText(args, user, level, controller.signal)
        : isGroqModel(args.model)
          ? await groqText(args, user, level, controller.signal)
          : await geminiText(args, user, level, controller.signal);
      if (!raw) throw new LlmError("blocked", `${args.toolName}: the model returned no text (blocked or empty).`);
      return { raw };
    } catch (err) {
      if (err instanceof LlmError) throw err;
      if (controller.signal.aborted) throw new LlmError("timeout", `${args.toolName}: model call timed out after ${timeoutMs} ms.`);
      const status = statusOf(err);
      const msg = scrub(err instanceof Error ? err.message : String(err), keys);
      const llmErr = new LlmError(status === undefined ? "network" : "api", `${args.toolName}: ${msg}`, status);
      const retryAfter = err instanceof HttpError ? err.retryAfterMs : sdkRetryAfterMs(err);
      if (retryAfter !== undefined) retryAfterMsOf.set(llmErr, retryAfter);
      throw llmErr;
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

  function fallbackFor(model: string): string | undefined {
    const fb = fallbacks[model];
    return fb && fb !== model ? fb : undefined;
  }

  function servingModel(model: string): string {
    const fb = fallbackFor(model);
    return fb && (quotaOutUntil.get(model) ?? 0) > Date.now() ? fb : model;
  }

  /** O-1: primary first; on 429 the same call goes to the fallback (no wait), and the primary is held off. */
  async function callJsonDetailed<T>(args: CallJsonArgs<T>): Promise<CallJsonResult<T>> {
    const fb = fallbackFor(args.model);
    if (!fb) return callOnModel(args, false);
    if (servingModel(args.model) === fb) return callOnModel({ ...args, model: fb }, false);
    try {
      return await callOnModel(args, true);
    } catch (err) {
      if (!(err instanceof LlmError) || err.status !== 429) throw err;
      quotaOutUntil.set(args.model, Date.now() + fallbackHoldMs);
      return callOnModel({ ...args, model: fb }, false);
    }
  }

  async function callOnModel<T>(args: CallJsonArgs<T>, failFastOn429: boolean): Promise<CallJsonResult<T>> {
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
        // With a fallback waiting, a 429 goes straight to it instead of waiting out the retry.
        if (failFastOn429 && err instanceof LlmError && err.status === 429) throw err;
        if (attempt === 1 && isTransient(err)) {
          // Rate limits (429) and overload (503) clear after a few seconds; an instant retry fails again.
          // Groq sends retry-after with its per-minute token limit; honour it, within a bound.
          const hinted = err instanceof LlmError ? retryAfterMsOf.get(err) : undefined;
          const wait = retryDelayMs > 0 ? Math.min(Math.max(retryDelayMs, hinted ?? 0), MAX_RETRY_WAIT_MS) : 0;
          if (wait > 0) await new Promise((r) => setTimeout(r, wait));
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
    servingModel,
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
  GROQ_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  /** Provider-neutral overrides: win over GEMINI_MODEL / GEMINI_VERIFIER_MODEL. `groq:<id>` selects Groq, `claude:<id>` Claude. */
  LLM_GENERATOR_MODEL?: string;
  LLM_VERIFIER_MODEL?: string;
  /** Reasoning level per role for any provider; win over the GEMINI_*_THINKING_LEVEL ones. */
  LLM_GENERATOR_THINKING?: string;
  LLM_VERIFIER_THINKING?: string;
  LLM_TIMEOUT_MS?: string;
  LLM_MIN_INTERVAL_MS?: string;
}

/** Chosen from the real ListModels output on 2026-12-13 (docs/decisions/A.md, A-009). */
export const DEFAULT_GENERATOR_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_VERIFIER_MODEL = "gemini-3.8-flash";
/** Verifier when GROQ_API_KEY is set (A-009 follow-up: same catches on the eval set, ~1-2 s vs 20-60 s, no 429 bursts). */
export const DEFAULT_GROQ_VERIFIER_MODEL = "groq:openai/gpt-oss-120b";
/** Checker fallback (TEAM.md O-1) when Groq is out of quota, and the checker when only ANTHROPIC_API_KEY is set.
 *  Sonnet 5.5 by team choice (half the Opus 5.5 price). */
export const DEFAULT_CLAUDE_VERIFIER_MODEL = "claude:claude-sonnet-5-5";
/** Writer fallback (O-1) when Gemini is out of quota: a different Claude model from the checker fallback. */
export const DEFAULT_CLAUDE_GENERATOR_MODEL = "claude:claude-opus-5-5";

/**
 * Model choice (TEAM.md O-1): LLM_*_MODEL pins one model with no fallback. Otherwise the writer is GEMINI_MODEL or
 * the Gemini default, and the checker is Groq when GROQ_API_KEY is set, else Claude Sonnet 5.5 when
 * ANTHROPIC_API_KEY is set, else GEMINI_VERIFIER_MODEL / the Gemini default. With ANTHROPIC_API_KEY, an unpinned
 * Gemini or Groq primary falls back to Claude on 429 (writer: Opus 5.5, checker: Sonnet 5.5).
 * null when a chosen model's key is missing: callers show "model check unavailable (no API key)".
 */
export function createLlmClientFromEnv(env: LlmEnv = process.env, overrides: Partial<LlmClientOptions> = {}): LlmClient | null {
  const apiKey = env.GEMINI_API_KEY?.trim() ?? "";
  const groqApiKey = env.GROQ_API_KEY?.trim() ?? "";
  const anthropicApiKey = env.ANTHROPIC_API_KEY?.trim() ?? "";
  const generatorPin = env.LLM_GENERATOR_MODEL?.trim() || undefined;
  const verifierPin = env.LLM_VERIFIER_MODEL?.trim() || undefined;
  const generatorModel = generatorPin || env.GEMINI_MODEL?.trim() || DEFAULT_GENERATOR_MODEL;
  const verifierModel =
    verifierPin ||
    (groqApiKey ? DEFAULT_GROQ_VERIFIER_MODEL : anthropicApiKey ? DEFAULT_CLAUDE_VERIFIER_MODEL : env.GEMINI_VERIFIER_MODEL?.trim() || DEFAULT_VERIFIER_MODEL);
  const fallbacks: Record<string, string> = {};
  if (anthropicApiKey) {
    if (!generatorPin && !isClaudeModel(generatorModel)) fallbacks[generatorModel] = DEFAULT_CLAUDE_GENERATOR_MODEL;
    if (!verifierPin && !isClaudeModel(verifierModel) && verifierModel !== generatorModel) fallbacks[verifierModel] = DEFAULT_CLAUDE_VERIFIER_MODEL;
  }
  const hasKeyFor = (model: string) => Boolean(isClaudeModel(model) ? anthropicApiKey : isGroqModel(model) ? groqApiKey : apiKey);
  if (!hasKeyFor(generatorModel) || !hasKeyFor(verifierModel)) return null;
  const timeout = Number.parseInt(env.LLM_TIMEOUT_MS ?? "", 10);
  const minInterval = Number.parseInt(env.LLM_MIN_INTERVAL_MS ?? "", 10);
  // Reasoning level per role. flash-lite rejects thinking settings, so the generator default is none.
  // The GEMINI_* levels apply to Gemini models only.
  const genLevel = env.LLM_GENERATOR_THINKING?.trim() || (isGroqModel(generatorModel) || isClaudeModel(generatorModel) ? undefined : env.GEMINI_THINKING_LEVEL?.trim()) || undefined;
  const verLevel =
    env.LLM_VERIFIER_THINKING?.trim() ||
    (isGroqModel(verifierModel) || isClaudeModel(verifierModel) ? undefined : env.GEMINI_VERIFIER_THINKING_LEVEL?.trim()) ||
    // Claude: unset = the API default effort (medium); LLM_VERIFIER_THINKING=low is cheaper and faster.
    // Groq gpt-oss-120b at "low" ignored the 12.2 slogan rule ("Turn around, don't drown" -> {drive, into
    // flood water, negated}) in 2 of 2 probes and caused false alarms; "medium" followed it 2 of 2 (~2 s).
    (verifierModel === DEFAULT_GROQ_VERIFIER_MODEL ? "medium" : verifierModel === DEFAULT_VERIFIER_MODEL ? "low" : undefined);
  const thinking: Record<string, string | undefined> = { [generatorModel]: genLevel, [verifierModel]: verLevel };
  // Claude fallbacks: unset = API default effort; LLM_*_THINKING applies to them too.
  if (fallbacks[verifierModel]) thinking[fallbacks[verifierModel]] = env.LLM_VERIFIER_THINKING?.trim() || undefined;
  if (fallbacks[generatorModel]) thinking[fallbacks[generatorModel]] = env.LLM_GENERATOR_THINKING?.trim() || undefined;
  return createLlmClient({
    apiKey,
    groqApiKey,
    anthropicApiKey,
    generatorModel,
    verifierModel,
    thinking,
    fallbacks,
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
    minIntervalMs: Number.isFinite(minInterval) && minInterval > 0 ? minInterval : 0,
    ...overrides,
  });
}

/** Spec 12.1 temperatures. */
export const TEMPERATURE = { extraction: 0, backTranslation: 0, comparator: 0, composer: 0.2 } as const;
