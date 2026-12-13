// Live-run pacing for the B-009 harness (contract v4: Gemini writes; Claude checks when ANTHROPIC_API_KEY is set, else Groq).
// Pure logic with an injectable clock so tests never touch the network or real time:
//   - Pacer: a minimum gap between real (uncached) model calls, per role (generator / verifier).
//   - pacedLlmClient: wraps Lane A's LlmClient; cache hits are never paced; a 429/503 that survives
//     Lane A's single retry is waited out (retry-after if Groq sent one, else 30-60 s) and retried.
//   - resolveModels: the generator / verifier ids, chosen exactly like Lane A's createLlmClientFromEnv.
//   - estimateLiveRun: upfront Gemini / Groq / Claude call counts, wall-clock time, approximate Claude cost,
//     plus refusal reasons.
import {
  cacheKey,
  DEFAULT_CLAUDE_VERIFIER_MODEL,
  DEFAULT_GENERATOR_MODEL,
  DEFAULT_GROQ_VERIFIER_MODEL,
  DEFAULT_VERIFIER_MODEL,
  isClaudeModel,
  isGroqModel,
  LlmError,   PROMPT_VERSION,
  type CallJsonArgs,
  type CallJsonResult,
  type JsonCache,
  type LlmClient,
  type LlmEnv,
} from "@/core/llm";

export type Role = "generator" | "verifier";
export type Vendor = "gemini" | "groq" | "claude";

export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

export const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise<void>((r) => setTimeout(r, ms)),
};

export const vendorOf = (model: string): Vendor => (isClaudeModel(model) ? "claude" : isGroqModel(model) ? "groq" : "gemini");

export const VENDOR_NAME: Record<Vendor, string> = { gemini: "Gemini", groq: "Groq", claude: "Claude" };

/** Defaults: 4 verifier calls/min (Groq: 8,000 tokens/min per model; matches Lane A's LLM_MIN_INTERVAL_MS=15000 re-runs),
 *  Gemini flash-lite well under 15/min. */
export const DEFAULT_PACE_MS: Record<Role, number> = { generator: 4_000, verifier: 15_000 };
/** Verifier pace on the paid Claude API: no free-tier tokens/min limit to stay under, so a short gap. */
export const DEFAULT_CLAUDE_VERIFIER_PACE_MS = 2_000;

/**
 * Default per-role pace for a verifier model. Groq / Gemini: DEFAULT_PACE_MS. Claude: 2 s, or
 * LLM_MIN_INTERVAL_MS when that is set (it already spaces every call inside Lane A's client).
 */
export function defaultPaceMs(verifierModel: string, clientMinIntervalMs = 0): Record<Role, number> {
  if (vendorOf(verifierModel) !== "claude") return { ...DEFAULT_PACE_MS };
  return { generator: DEFAULT_PACE_MS.generator, verifier: clientMinIntervalMs > 0 ? clientMinIntervalMs : DEFAULT_CLAUDE_VERIFIER_PACE_MS };
}

export interface ResolvedModels {
  generator: string;
  verifier: string;
  /** True when no key for the verifier was found and the ids are the planned ones (only for --estimate-only). */
  assumed: boolean;
}

/**
 * Model ids the live run will use, chosen like Lane A's createLlmClientFromEnv (src/core/llm/client.ts):
 * LLM_VERIFIER_MODEL, else Claude when ANTHROPIC_API_KEY is set, else Groq when GROQ_API_KEY is set, else
 * the Gemini verifier. The harness refuses the Gemini verifier unless `allowGeminiVerifier`, so with no
 * verifier key at all (an --estimate-only run on a machine without keys) it plans the Claude default.
 */
export function resolveModels(env: LlmEnv, opts: { allowGeminiVerifier?: boolean } = {}): ResolvedModels {
  const generator = env.LLM_GENERATOR_MODEL?.trim() || env.GEMINI_MODEL?.trim() || DEFAULT_GENERATOR_MODEL;
  const explicit = env.LLM_VERIFIER_MODEL?.trim();
  if (explicit) return { generator, verifier: explicit, assumed: false };
  if (env.ANTHROPIC_API_KEY?.trim()) return { generator, verifier: DEFAULT_CLAUDE_VERIFIER_MODEL, assumed: false };
  if (env.GROQ_API_KEY?.trim()) return { generator, verifier: DEFAULT_GROQ_VERIFIER_MODEL, assumed: false };
  if (opts.allowGeminiVerifier) return { generator, verifier: env.GEMINI_VERIFIER_MODEL?.trim() || DEFAULT_VERIFIER_MODEL, assumed: false };
  return { generator, verifier: DEFAULT_CLAUDE_VERIFIER_MODEL, assumed: true };
}

/** The key a model id needs, named as in .env.local. */
export function keyNameFor(model: string): "ANTHROPIC_API_KEY" | "GROQ_API_KEY" | "GEMINI_API_KEY" {
  const v = vendorOf(model);
  return v === "claude" ? "ANTHROPIC_API_KEY" : v === "groq" ? "GROQ_API_KEY" : "GEMINI_API_KEY";
}
/** Groq requests/day on this key is 1,000; refuse a run whose worst case exceeds this. */
export const GROQ_DAILY_REQUEST_LIMIT = 900;
/** Rate-limit waits after Lane A's own retry gave up: give up (and stop the run, resumable) after this many. */
export const MAX_RATE_LIMIT_WAITS = 6;
/**
 * A Groq 429 of type "tokens" whose retry-after is longer than this is the free tier's daily token cap,
 * not the per-minute limit (A-to-B 04:51: retry-after ~105 s with a full per-minute budget). Waiting it
 * out only loops, so the run stops cleanly instead (progress is kept for a resume).
 */
export const DAILY_CAP_RETRY_AFTER_MS = 90_000;

/** True when a 429 looks like the daily token cap rather than a per-minute limit. */
export function looksLikeDailyCap(limitType: string | undefined, retryAfterMs: number | undefined): boolean {
  return limitType === "tokens" && retryAfterMs !== undefined && retryAfterMs > DAILY_CAP_RETRY_AFTER_MS;
}

/** Minimum gap between the starts of two real calls of the same role. */
export class Pacer {
  private readonly last: Partial<Record<Role, number>> = {};
  constructor(
    readonly paceMs: Record<Role, number>,
    private readonly clock: Clock,
  ) {}

  /** Waits (if needed) and marks the call as started. Returns the time waited. */
  async wait(role: Role): Promise<number> {
    const prev = this.last[role];
    const gap = prev === undefined ? 0 : prev + this.paceMs[role] - this.clock.now();
    if (gap > 0) await this.clock.sleep(gap);
    this.last[role] = this.clock.now();
    return Math.max(gap, 0);
  }
}

/**
 * Wait before retrying a call that is still rate-limited after Lane A's retry. `attempt` starts at 1.
 * A retry-after hint is used when present (at least 1 s, at most 120 s); otherwise 30 s, 45 s, then 60 s.
 */
export function backoffMs(attempt: number, retryAfterMs?: number): number {
  if (retryAfterMs !== undefined && Number.isFinite(retryAfterMs) && retryAfterMs > 0) return Math.min(Math.max(retryAfterMs, 1_000), 120_000);
  return Math.min(30_000 + 15_000 * (attempt - 1), 60_000);
}

export const isRateLimited = (err: unknown): boolean => err instanceof LlmError && err.kind === "api" && (err.status === 429 || err.status === 503);

/**
 * Records the retry-after header and the error type ("tokens", "requests", ...) of Groq 429s (Lane A's
 * client keeps both private). Pass `tap.fetch` as the client's fetch. The body is read from a clone, so
 * Lane A's client still sees the original response.
 */
export class RetryAfterTap {
  private hint: number | undefined;
  private type: string | undefined;
  constructor(private readonly inner: (url: string, init: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)) {}
  readonly fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const res = await this.inner(url, init);
    if (res.status === 429) {
      const s = Number.parseFloat(res.headers.get("retry-after") ?? "");
      this.hint = Number.isFinite(s) ? s * 1000 : undefined;
      this.type = undefined;
      try {
        const body = (await res.clone().json()) as { error?: { type?: unknown } } | null;
        if (typeof body?.error?.type === "string") this.type = body.error.type;
      } catch {
        // Not JSON: no type.
      }
    }
    return res;
  };
  /** The last retry-after hint (ms), cleared once read. */
  take(): number | undefined {
    const h = this.hint;
    this.hint = undefined;
    return h;
  }
  /** The last 429 error type, cleared once read. */
  takeType(): string | undefined {
    const t = this.type;
    this.type = undefined;
    return t;
  }
}

export interface PacedStats {
  calls: Record<Vendor, number>;
  cached: number;
  rateLimitWaits: number;
  /** Set when a call stayed rate-limited after MAX_RATE_LIMIT_WAITS: the run must stop (and resume later). */
  exhausted: string | null;
}

export interface PacedClient extends LlmClient {
  stats: PacedStats;
}

/**
 * Lane A's client with per-role pacing and rate-limit waits. `cache` must be the cache the inner client
 * uses: a key that is already there means no network call, so no pacing (same key formula as Lane A's client).
 */
export function pacedLlmClient(
  inner: LlmClient,
  opts: {
    pacer: Pacer;
    clock: Clock;
    cache?: JsonCache;
    retryAfter?: () => number | undefined;
    /** Error type of the last 429 ("tokens" = token limit); with a long retry-after it means the daily cap. */
    limitType?: () => string | undefined;
    maxWaits?: number;
    log?: (line: string) => void;
  },
): PacedClient {
  const maxWaits = opts.maxWaits ?? MAX_RATE_LIMIT_WAITS;
  const stats: PacedStats = { calls: { gemini: 0, groq: 0, claude: 0 }, cached: 0, rateLimitWaits: 0, exhausted: null };
  const roleOf = (model: string): Role => (model === inner.verifierModel ? "verifier" : "generator");

  async function callJsonDetailed<T>(args: CallJsonArgs<T>): Promise<CallJsonResult<T>> {
    const key = cacheKey([args.model, PROMPT_VERSION, args.toolName, args.temperature, args.system, args.user]);
    const likelyCached = !args.noCache && opts.cache?.get(key) !== undefined;
    for (let wait = 0; ; wait++) {
      if (!likelyCached || wait > 0) await opts.pacer.wait(roleOf(args.model));
      try {
        const r = await inner.callJsonDetailed(args);
        if (r.cached) stats.cached++;
        else stats.calls[vendorOf(args.model)]++;
        return r;
      } catch (err) {
        if (!isRateLimited(err)) throw err;
        stats.calls[vendorOf(args.model)]++;
        const hint = opts.retryAfter?.();
        const type = opts.limitType?.();
        // The daily-cap stop is Groq-specific (free tier); Claude and Gemini 429s are waited out.
        if (vendorOf(args.model) === "groq" && looksLikeDailyCap(type, hint)) {
          stats.exhausted =
            `daily cap likely reached: ${vendorOf(args.model)} answered 429 (type "${type}") with retry-after ${Math.round((hint ?? 0) / 1000)} s for ${args.toolName} on ${args.model}. ` +
            "This is the provider's daily token limit, not the per-minute one, so waiting will not help today. Re-run the same command after the limit resets, or after a paid tier / another verifier model is chosen.";
          throw err;
        }
        if (wait >= maxWaits) {
          stats.exhausted = `${args.toolName} on ${args.model} was still rate-limited after ${maxWaits} waits.`;
          throw err;
        }
        const ms = backoffMs(wait + 1, hint);
        stats.rateLimitWaits++;
        opts.log?.(`  rate-limited (${vendorOf(args.model)}, ${args.toolName}); waiting ${Math.round(ms / 1000)} s and resuming`);
        await opts.clock.sleep(ms);
      }
    }
  }

  return {
    generatorModel: inner.generatorModel,
    verifierModel: inner.verifierModel,
    stats,
    callJsonDetailed,
    callJson: async (args) => (await callJsonDetailed(args)).value,
  };
}

// ---------- upfront estimate ----------

export interface LanguagePlan {
  code: string;
  /** "fcc": clean texts are FCC human translations; "composed": the generator writes them first. */
  kind: "fcc" | "composed";
  /** fcc: clean items; composed: English sources to compose. */
  items: number;
  /** Applied corruptions kept (the --limit), or fewer when the language has fewer. */
  corrupted: number;
  /** Cases (clean + corrupted) already finished in an earlier run. */
  completedCases: number;
  /** Composed set already saved by an earlier run. */
  composeDone: boolean;
}

export interface EstimateInput {
  languages: LanguagePlan[];
  /** Distinct English source texts whose facts are not saved yet (one verifier call each). */
  sourcesToExtract: number;
  generatorModel: string;
  verifierModel: string;
  paceMs: Record<Role, number>;
  dailyCap: number;
  /** Lane A's LLM_MIN_INTERVAL_MS: a gap between ALL real calls of the client (both roles). Default 0. */
  clientMinIntervalMs?: number;
}

export interface CallCount {
  generator: number;
  verifier: number;
}

export interface Estimate {
  expected: CallCount;
  worst: CallCount;
  /** Calls per vendor, expected and worst case. */
  gemini: { expected: number; worst: number };
  groq: { expected: number; worst: number };
  claude: { expected: number; worst: number };
  /** Approximate Claude cost in USD (null when no Claude calls, or no price figure for the model). */
  claudeCostUsd: { expected: number; worst: number } | null;
  minutes: { expected: number; worst: number };
  /** Non-empty: do not start. */
  refusals: string[];
}

/** Verifier calls per gate run with model checks: back-translation, then the fact comparator. */
export const VERIFIER_CALLS_PER_GATE = 2;
/** Lane A's composeLoop tries at most this many drafts (MAX_COMPOSE_ATTEMPTS). */
export const MAX_COMPOSE_ATTEMPTS_ESTIMATE = 3;
/** Typical latency per call, used when it is longer than the pace (Gemini verifier: 19-61 s measured). */
const LATENCY_MS = {
  gemini: { generator: 4_000, verifier: 30_000 },
  groq: { generator: 2_000, verifier: 2_000 },
  // Not measured yet (Lane A A-009 follow-up 2: no key on the build machine); thinking is always on, so assume ~15 s.
  claude: { generator: 15_000, verifier: 15_000 },
} as const;

/** USD per million tokens, from Lane A's decision log (A-009 follow-up 2): Opus 5.5 $4 / $20, Sonnet 5.5 half. */
export const CLAUDE_PRICE_PER_MTOK: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
};
/**
 * Rough tokens per checker call (prompt + text in; JSON + always-on thinking out). Chosen so 1,500 Opus calls
 * come to ~$60, Lane A's own estimate. An estimate, not a measurement.
 */
export const CLAUDE_TOKENS_PER_CALL = { input: 2_000, output: 1_600 };

/** Approximate USD per call for a `claude:` model id, or null when we have no price figure for it. */
export function claudeCostPerCall(model: string): number | null {
  const price = CLAUDE_PRICE_PER_MTOK[model.replace(/^claude:/, "")];
  if (!price) return null;
  return (CLAUDE_TOKENS_PER_CALL.input * price.input + CLAUDE_TOKENS_PER_CALL.output * price.output) / 1_000_000;
}

export function estimateLiveRun(input: EstimateInput): Estimate {
  const exp: CallCount = { generator: 0, verifier: input.sourcesToExtract };
  const worst: CallCount = { generator: 0, verifier: input.sourcesToExtract };
  for (const l of input.languages) {
    if (l.kind === "composed" && !l.composeDone) {
      exp.generator += l.items;
      exp.verifier += l.items * VERIFIER_CALLS_PER_GATE;
      worst.generator += l.items * MAX_COMPOSE_ATTEMPTS_ESTIMATE;
      worst.verifier += l.items * MAX_COMPOSE_ATTEMPTS_ESTIMATE * VERIFIER_CALLS_PER_GATE;
    }
    const total = l.items + l.corrupted;
    const left = Math.max(total - l.completedCases, 0);
    // Composed clean texts were already gated while composing, so their clean cases are cache hits.
    const cleanLeft = l.kind === "composed" ? Math.max(l.items - l.completedCases, 0) : 0;
    exp.verifier += (left - cleanLeft) * VERIFIER_CALLS_PER_GATE;
    worst.verifier += left * VERIFIER_CALLS_PER_GATE;
  }
  const gv = vendorOf(input.generatorModel);
  const vv = vendorOf(input.verifierModel);
  const per = (c: CallCount, v: Vendor) => (gv === v ? c.generator : 0) + (vv === v ? c.verifier : 0);
  const floor = Math.max(0, input.clientMinIntervalMs ?? 0);
  const ms = (c: CallCount) =>
    c.generator * Math.max(input.paceMs.generator, LATENCY_MS[gv].generator, floor) + c.verifier * Math.max(input.paceMs.verifier, LATENCY_MS[vv].verifier, floor);
  const minutes = (c: CallCount) => Math.ceil(ms(c) / 60_000);

  const est: Estimate = {
    expected: exp,
    worst,
    gemini: { expected: per(exp, "gemini"), worst: per(worst, "gemini") },
    groq: { expected: per(exp, "groq"), worst: per(worst, "groq") },
    claude: { expected: per(exp, "claude"), worst: per(worst, "claude") },
    claudeCostUsd: null,
    minutes: { expected: minutes(exp), worst: minutes(worst) },
    refusals: [],
  };
  if (est.claude.worst > 0) {
    // Generator and verifier may be different Claude models: price each role's calls separately.
    const cost = (c: CallCount) => {
      let usd = 0;
      for (const [role, model] of [["generator", input.generatorModel], ["verifier", input.verifierModel]] as const) {
        if (vendorOf(model) !== "claude" || c[role] === 0) continue;
        const each = claudeCostPerCall(model);
        if (each === null) return null;
        usd += c[role] * each;
      }
      return usd;
    };
    const e = cost(exp);
    const w = cost(worst);
    est.claudeCostUsd = e === null || w === null ? null : { expected: e, worst: w };
  }
  const worstTotal = worst.generator + worst.verifier;
  if (worstTotal > input.dailyCap) {
    est.refusals.push(
      `Worst case is ${worstTotal} model calls but DAILY_MODEL_CALL_CAP is ${input.dailyCap}; calls past the cap would be skipped and turn cases into needs_human. Raise it for this run (e.g. DAILY_MODEL_CALL_CAP=${Math.ceil((worstTotal + 50) / 50) * 50}) or lower --limit.`,
    );
  }
  if (est.groq.worst > GROQ_DAILY_REQUEST_LIMIT) {
    est.refusals.push(`Worst case is ${est.groq.worst} Groq requests, over the ${GROQ_DAILY_REQUEST_LIMIT} we allow per day (the key's limit is 1,000). Lower --limit or run one language at a time.`);
  }
  return est;
}

export function formatEstimate(e: Estimate, input: Pick<EstimateInput, "generatorModel" | "verifierModel" | "paceMs" | "clientMinIntervalMs">): string {
  const floor = input.clientMinIntervalMs ? `; LLM_MIN_INTERVAL_MS ${input.clientMinIntervalMs / 1000} s` : "";
  const lines = [
    `Live run estimate (generator ${input.generatorModel}, verifier ${input.verifierModel}; pace ${input.paceMs.generator / 1000} s / ${input.paceMs.verifier / 1000} s${floor}):`,
  ];
  for (const v of ["gemini", "groq", "claude"] as const) {
    if (v === "gemini" || e[v].worst > 0) lines.push(`  ${`${VENDOR_NAME[v]} calls:`.padEnd(14)}${e[v].expected} expected, ${e[v].worst} worst case`);
  }
  if (e.claude.worst > 0) {
    if (e.claudeCostUsd) {
      lines.push(
        `  Claude cost:  about $${e.claudeCostUsd.expected.toFixed(2)} expected, $${e.claudeCostUsd.worst.toFixed(2)} worst case ` +
          `(ESTIMATE: ~${CLAUDE_TOKENS_PER_CALL.input} input + ~${CLAUDE_TOKENS_PER_CALL.output} output tokens per call assumed, Lane A's prices; not measured)`,
      );
    } else {
      lines.push("  Claude cost:  no price figure for this model; check Anthropic's pricing page");
    }
  }
  lines.push(`  Wall clock:   about ${e.minutes.expected} min expected, ${e.minutes.worst} min worst case`);
  return lines.join("\n");
}
