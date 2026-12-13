// Live-run pacing for the B-009 harness (contract v4: Gemini writes, Groq checks).
// Pure logic with an injectable clock so tests never touch the network or real time:
//   - Pacer: a minimum gap between real (uncached) model calls, per role (generator / verifier).
//   - pacedLlmClient: wraps Lane A's LlmClient; cache hits are never paced; a 429/503 that survives
//     Lane A's single retry is waited out (retry-after if Groq sent one, else 30-60 s) and retried.
//   - estimateLiveRun: upfront Gemini / Groq call counts and wall-clock time, plus refusal reasons.
import { cacheKey, isGroqModel, LlmError, PROMPT_VERSION, type CallJsonArgs, type CallJsonResult, type JsonCache, type LlmClient } from "@/core/llm";

export type Role = "generator" | "verifier";
export type Vendor = "gemini" | "groq";

export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

export const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise<void>((r) => setTimeout(r, ms)),
};

export const vendorOf = (model: string): Vendor => (isGroqModel(model) ? "groq" : "gemini");

/** Defaults: 4 verifier calls/min (Groq: 8,000 tokens/min per model; matches Lane A's LLM_MIN_INTERVAL_MS=15000 re-runs),
 *  Gemini flash-lite well under 15/min. */
export const DEFAULT_PACE_MS: Record<Role, number> = { generator: 4_000, verifier: 15_000 };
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
  const stats: PacedStats = { calls: { gemini: 0, groq: 0 }, cached: 0, rateLimitWaits: 0, exhausted: null };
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
        if (looksLikeDailyCap(type, hint)) {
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
  minutes: { expected: number; worst: number };
  /** Non-empty: do not start. */
  refusals: string[];
}

/** Verifier calls per gate run with model checks: back-translation, then the fact comparator. */
export const VERIFIER_CALLS_PER_GATE = 2;
/** Lane A's composeLoop tries at most this many drafts (MAX_COMPOSE_ATTEMPTS). */
export const MAX_COMPOSE_ATTEMPTS_ESTIMATE = 3;
/** Typical latency per call, used when it is longer than the pace (Gemini verifier: 19-61 s measured). */
const LATENCY_MS = { gemini: { generator: 4_000, verifier: 30_000 }, groq: { generator: 2_000, verifier: 2_000 } } as const;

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
    minutes: { expected: minutes(exp), worst: minutes(worst) },
    refusals: [],
  };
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
  return [
    `Live run estimate (generator ${input.generatorModel}, verifier ${input.verifierModel}; pace ${input.paceMs.generator / 1000} s / ${input.paceMs.verifier / 1000} s${floor}):`,
    `  Gemini calls: ${e.gemini.expected} expected, ${e.gemini.worst} worst case`,
    `  Groq calls:   ${e.groq.expected} expected, ${e.groq.worst} worst case`,
    `  Wall clock:   about ${e.minutes.expected} min expected, ${e.minutes.worst} min worst case`,
  ].join("\n");
}
