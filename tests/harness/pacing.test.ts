import { DEFAULT_CLAUDE_VERIFIER_MODEL } from "@/core/llm/client";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  backoffMs,
  claudeCostPerCall,
  DEFAULT_PACE_MS,
  defaultPaceMs,
  estimateLiveRun,
  formatEstimate,
  keyNameFor,
  resolveModels,
  looksLikeDailyCap,
  Pacer,
  pacedLlmClient,
  RetryAfterTap,
  type Clock,
  type EstimateInput,
} from "@/core/harness/pacing";
import { HarnessStoppedError, runCases, type GateRunner, type RanCase } from "@/core/harness/runner";
import type { GeneratedCase } from "@/core/harness/cases";
import { cacheKey, LlmError, LruCache, PROMPT_VERSION, type CallJsonArgs, type CallJsonResult, type LlmClient } from "@/core/llm";

/** Fake clock: sleep advances time instantly and records each wait. */
function fakeClock(): Clock & { t: number; sleeps: number[] } {
  const c = {
    t: 0,
    sleeps: [] as number[],
    now: () => c.t,
    sleep: async (ms: number) => {
      c.sleeps.push(ms);
      c.t += ms;
    },
  };
  return c;
}

const GEN = "gemini-3.5-flash-lite";
const VER = "groq:openai/gpt-oss-120b";

function args(model: string, user: string): CallJsonArgs<{ ok: boolean }> {
  return { model, system: "s", user, schema: z.object({ ok: z.boolean() }), toolName: "t", temperature: 0, maxTokens: 10 };
}

/** Fake Lane A client: answers from `script` (an error or "ok"), records call times. */
function fakeLlm(clock: Clock, script: ("ok" | LlmError)[] = [], cache?: LruCache, verifierModel = VER) {
  const calls: { model: string; at: number }[] = [];
  const llm: LlmClient = {
    generatorModel: GEN,
    verifierModel,
    async callJsonDetailed<T>(a: CallJsonArgs<T>): Promise<CallJsonResult<T>> {
      const key = cacheKey([a.model, PROMPT_VERSION, a.toolName, a.temperature, a.system, a.user]);
      if (cache?.get(key) !== undefined) return { value: cache.get(key) as T, cached: true, model: a.model };
      calls.push({ model: a.model, at: clock.now() });
      const next = script.shift() ?? "ok";
      if (next instanceof LlmError) throw next;
      cache?.set(key, { ok: true });
      return { value: { ok: true } as T, cached: false, model: a.model };
    },
    async callJson<T>(a: CallJsonArgs<T>): Promise<T> {
      return (await this.callJsonDetailed(a)).value;
    },
  };
  return { llm, calls };
}

describe("Pacer (per-role minimum gap, fake clock)", () => {
  it("spaces calls of one role and does not make roles wait for each other", async () => {
    const clock = fakeClock();
    const p = new Pacer({ generator: 4000, verifier: 13000 }, clock);
    expect(await p.wait("verifier")).toBe(0);
    expect(await p.wait("generator")).toBe(0);
    clock.t += 1000;
    expect(await p.wait("verifier")).toBe(12000);
    expect(clock.t).toBe(13000);
    expect(await p.wait("generator")).toBe(0); // 13 s since the last generator call > 4 s
  });
  it("defaults to one verifier call per 15 s (4 per minute)", () => {
    expect(DEFAULT_PACE_MS.verifier).toBe(15_000);
    expect(60_000 / DEFAULT_PACE_MS.verifier).toBe(4);
  });
});

describe("backoffMs", () => {
  it("uses retry-after when given (bounded), else 30 s, 45 s, then 60 s", () => {
    expect(backoffMs(1, 7_500)).toBe(7_500);
    expect(backoffMs(1, 200)).toBe(1_000);
    expect(backoffMs(1, 600_000)).toBe(120_000);
    expect([1, 2, 3, 4, 9].map((n) => backoffMs(n))).toEqual([30_000, 45_000, 60_000, 60_000, 60_000]);
  });
});

describe("pacedLlmClient", () => {
  it("paces real verifier calls, but not cache hits", async () => {
    const clock = fakeClock();
    const cache = new LruCache();
    const { llm, calls } = fakeLlm(clock, [], cache);
    const paced = pacedLlmClient(llm, { pacer: new Pacer({ generator: 4000, verifier: 13000 }, clock), clock, cache });
    await paced.callJsonDetailed(args(VER, "a"));
    await paced.callJsonDetailed(args(VER, "b"));
    await paced.callJsonDetailed(args(VER, "a")); // cached: no wait
    await paced.callJsonDetailed(args(GEN, "c"));
    expect(calls.map((c) => c.at)).toEqual([0, 13000, 13000]);
    expect(paced.stats.calls).toEqual({ gemini: 1, groq: 2, claude: 0 });
    expect(paced.stats.cached).toBe(1);
  });

  it("waits out a 429 that survived Lane A's retry (30 s, then retry-after) and resumes", async () => {
    const clock = fakeClock();
    const rl = () => new LlmError("api", "t: rate limited", 429);
    const { llm, calls } = fakeLlm(clock, [rl(), rl(), "ok"]);
    const hints = [undefined, 9_000];
    const lines: string[] = [];
    const paced = pacedLlmClient(llm, { pacer: new Pacer({ generator: 0, verifier: 13000 }, clock), clock, retryAfter: () => hints.shift(), log: (l) => lines.push(l) });
    const r = await paced.callJsonDetailed(args(VER, "x"));
    expect(r.value).toEqual({ ok: true });
    expect(clock.sleeps).toEqual([30_000, 9_000, 4_000]); // backoff, backoff (hint), then the pace remainder
    expect(calls).toHaveLength(3);
    expect(paced.stats.rateLimitWaits).toBe(2);
    expect(paced.stats.exhausted).toBeNull();
    expect(lines[0]).toMatch(/waiting 30 s and resuming/);
  });

  it("gives up after maxWaits and marks the run as stopped; other errors pass through untouched", async () => {
    const clock = fakeClock();
    const rl = () => new LlmError("api", "t: rate limited", 429);
    const { llm } = fakeLlm(clock, [rl(), rl(), rl(), new LlmError("timeout", "t: slow")]);
    const paced = pacedLlmClient(llm, { pacer: new Pacer({ generator: 0, verifier: 0 }, clock), clock, maxWaits: 2 });
    await expect(paced.callJsonDetailed(args(VER, "x"))).rejects.toThrow(/rate limited/);
    expect(paced.stats.exhausted).toMatch(/still rate-limited after 2 waits/);
    const fresh = pacedLlmClient(llm, { pacer: new Pacer({ generator: 0, verifier: 0 }, clock), clock });
    await expect(fresh.callJsonDetailed(args(VER, "y"))).rejects.toThrow(/slow/);
    expect(fresh.stats.rateLimitWaits).toBe(0);
  });
});

describe("daily token cap (Groq 429 type tokens, long retry-after)", () => {
  it("looksLikeDailyCap needs type tokens and retry-after over 90 s", () => {
    expect(looksLikeDailyCap("tokens", 105_000)).toBe(true);
    expect(looksLikeDailyCap("tokens", 90_000)).toBe(false);
    expect(looksLikeDailyCap("tokens", 9_000)).toBe(false);
    expect(looksLikeDailyCap("requests", 105_000)).toBe(false);
    expect(looksLikeDailyCap(undefined, 105_000)).toBe(false);
    expect(looksLikeDailyCap("tokens", undefined)).toBe(false);
  });

  it("stops at once with a clear message instead of waiting and looping", async () => {
    const clock = fakeClock();
    const rl = () => new LlmError("api", "t: rate limited", 429);
    const { llm, calls } = fakeLlm(clock, [rl(), rl(), rl()]);
    const lines: string[] = [];
    const paced = pacedLlmClient(llm, {
      pacer: new Pacer({ generator: 0, verifier: 15000 }, clock),
      clock,
      retryAfter: () => 105_000,
      limitType: () => "tokens",
      log: (l) => lines.push(l),
    });
    await expect(paced.callJsonDetailed(args(VER, "x"))).rejects.toThrow(/rate limited/);
    expect(calls).toHaveLength(1);
    expect(clock.sleeps).toEqual([]);
    expect(paced.stats.rateLimitWaits).toBe(0);
    expect(paced.stats.exhausted).toMatch(/daily cap likely reached/);
    expect(paced.stats.exhausted).toMatch(/retry-after 105 s/);
    expect(lines).toEqual([]);
  });

  it("a per-minute tokens 429 (short retry-after) is still waited out", async () => {
    const clock = fakeClock();
    const { llm } = fakeLlm(clock, [new LlmError("api", "t: rate limited", 429), "ok"]);
    const paced = pacedLlmClient(llm, { pacer: new Pacer({ generator: 0, verifier: 0 }, clock), clock, retryAfter: () => 8_000, limitType: () => "tokens" });
    await expect(paced.callJsonDetailed(args(VER, "x"))).resolves.toMatchObject({ value: { ok: true } });
    expect(paced.stats.exhausted).toBeNull();
    expect(clock.sleeps).toEqual([8_000]);
  });

  it("the stop message for the daily cap says finished cases are saved and how to resume", async () => {
    const stopped = new HarnessStoppedError("daily cap likely reached: x.", 3);
    expect(stopped.message).toMatch(/^Stopped: daily cap likely reached: x\. Finished cases are saved; re-run the same command to resume\.$/);
  });
});

describe("RetryAfterTap", () => {
  it("records the 429 error type from the body without consuming the response", async () => {
    const body = JSON.stringify({ error: { message: "Rate limit reached ... tokens per day", type: "tokens", code: "rate_limit_exceeded" } });
    const tap = new RetryAfterTap(async () => new Response(body, { status: 429, headers: { "retry-after": "105" } }));
    const res = await tap.fetch("https://example.invalid", {});
    expect(tap.take()).toBe(105_000);
    expect(tap.takeType()).toBe("tokens");
    expect(tap.takeType()).toBeUndefined();
    expect(((await res.json()) as { error: { type: string } }).error.type).toBe("tokens");
  });

  it("records the retry-after seconds of a 429 and clears it once read", async () => {
    const tap = new RetryAfterTap(async () => new Response("{}", { status: 429, headers: { "retry-after": "7.5" } }));
    await tap.fetch("https://example.invalid", {});
    expect(tap.take()).toBe(7_500);
    expect(tap.take()).toBeUndefined();
  });
});

describe("estimateLiveRun", () => {
  const base: EstimateInput = {
    languages: [
      { code: "vi", kind: "fcc", items: 18, corrupted: 80, completedCases: 0, composeDone: false },
      { code: "bn", kind: "composed", items: 19, corrupted: 80, completedCases: 0, composeDone: false },
    ],
    sourcesToExtract: 19,
    generatorModel: GEN,
    verifierModel: VER,
    paceMs: DEFAULT_PACE_MS,
    dailyCap: 900,
  };

  it("counts Gemini (generator) and Groq (verifier) calls and minutes for vi,bn limit 80", () => {
    const e = estimateLiveRun(base);
    // Groq: 19 extractions + bn compose 19x2 + vi gates 98x2 + bn corrupted 80x2 (bn clean gates are cache hits).
    expect(e.gemini).toEqual({ expected: 19, worst: 57 });
    expect(e.groq).toEqual({ expected: 19 + 38 + 196 + 160, worst: 19 + 114 + 196 + 198 });
    expect(e.minutes.expected).toBe(Math.ceil((19 * 4_000 + 413 * 15_000) / 60_000));
    expect(e.refusals).toEqual([]);
  });

  it("LLM_MIN_INTERVAL_MS=15000 also spaces generator calls (one client for both roles)", () => {
    const e = estimateLiveRun({ ...base, clientMinIntervalMs: 15_000 });
    expect(e.minutes.expected).toBe(Math.ceil((19 + 413) * 15_000 / 60_000));
    expect(e.minutes.worst).toBe(Math.ceil((57 + 527) * 15_000 / 60_000));
    expect(e.groq.expected).toBe(413);
  });

  it("the documented B-009 command fits DAILY_MODEL_CALL_CAP=650", () => {
    const e = estimateLiveRun({ ...base, dailyCap: 650, clientMinIntervalMs: 15_000 });
    expect(e.expected.generator + e.expected.verifier).toBe(432);
    expect(e.worst.generator + e.worst.verifier).toBe(584);
    expect(e.refusals).toEqual([]);
  });

  it("refuses over DAILY_MODEL_CALL_CAP or over 900 Groq requests", () => {
    expect(estimateLiveRun({ ...base, dailyCap: 300 }).refusals[0]).toMatch(/DAILY_MODEL_CALL_CAP is 300/);
    const big = estimateLiveRun({ ...base, dailyCap: 5000, languages: [{ code: "vi", kind: "fcc", items: 18, corrupted: 500, completedCases: 0, composeDone: false }] });
    expect(big.refusals.join(" ")).toMatch(/over the 900/);
  });

  it("subtracts work saved by an earlier run (resume)", () => {
    const e = estimateLiveRun({
      ...base,
      sourcesToExtract: 0,
      languages: [
        { code: "vi", kind: "fcc", items: 18, corrupted: 80, completedCases: 98, composeDone: false },
        { code: "bn", kind: "composed", items: 19, corrupted: 80, completedCases: 40, composeDone: true },
      ],
    });
    expect(e.gemini.expected).toBe(0);
    expect(e.groq.expected).toBe((99 - 40) * 2);
  });

  it("with the Gemini verifier fallback, every call is a Gemini call and time uses Gemini's latency", () => {
    const e = estimateLiveRun({ ...base, verifierModel: "gemini-3.8-flash" });
    expect(e.groq.expected).toBe(0);
    expect(e.gemini.expected).toBe(19 + 413);
    expect(e.minutes.expected).toBeGreaterThan(estimateLiveRun(base).minutes.expected);
  });
});

describe("runCases resume hooks", () => {
  const mk = (id: string): GeneratedCase => ({ id, cleanId: "c", alertTypeKey: "k", type: "clean", applied: true, description: "d", text: id, sourceText: "s" });
  const runner = (seen: string[]): GateRunner => ({
    mode: "live",
    modelIds: { generator: GEN, verifier: VER },
    run: async (i) => {
      seen.push(i.candidateText);
      return { status: "passed_automated", rulesOnlyStatus: "passed_automated", failedCheckIds: [] };
    },
  });

  it("skips finished cases and saves new ones", async () => {
    const seen: string[] = [];
    const store = new Map<string, RanCase>();
    const first = await runCases([mk("a")], runner(seen), "vi", () => null, { saved: (c, r) => store.set(c.id, r) });
    const out = await runCases([mk("a"), mk("b")], runner(seen), "vi", () => null, { done: (c) => store.get(c.id), saved: (c, r) => store.set(c.id, r) });
    expect(seen).toEqual(["a", "b"]);
    expect(out[0]).toEqual(first[0]);
    expect([...store.keys()]).toEqual(["a", "b"]);
  });

  it("stops without saving the case whose model calls stayed rate-limited", async () => {
    const store = new Map<string, RanCase>();
    let stop: string | null = null;
    const r: GateRunner = { ...runner([]), run: async () => ((stop = "still rate-limited."), { status: "needs_human", rulesOnlyStatus: "passed_automated", failedCheckIds: [] }) };
    await expect(runCases([mk("a")], r, "vi", () => null, { saved: (c, x) => store.set(c.id, x), stopReason: () => stop })).rejects.toBeInstanceOf(HarnessStoppedError);
    expect(store.size).toBe(0);
  });
});

const CLAUDE = DEFAULT_CLAUDE_VERIFIER_MODEL; // follows Lane A's default (Opus or Sonnet 5.5)

describe("Claude checker (resolveModels, pace, estimate, cost)", () => {
  it("resolves models like Lane A's createLlmClientFromEnv", () => {
    expect(resolveModels({ GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a", GROQ_API_KEY: "q" })).toEqual({ generator: GEN, verifier: CLAUDE, assumed: false });
    expect(resolveModels({ GEMINI_API_KEY: "g", GROQ_API_KEY: "q" })).toEqual({ generator: GEN, verifier: VER, assumed: false });
    expect(resolveModels({ ANTHROPIC_API_KEY: "a", LLM_VERIFIER_MODEL: "claude:claude-sonnet-5-5" }).verifier).toBe("claude:claude-sonnet-5-5");
    expect(resolveModels({ GEMINI_API_KEY: "g" }, { allowGeminiVerifier: true }).verifier).toBe("gemini-3.8-flash");
    // No checker key at all (estimate-only on a machine without keys): plan the Claude default, flagged as assumed.
    expect(resolveModels({})).toEqual({ generator: GEN, verifier: CLAUDE, assumed: true });
    expect(keyNameFor(CLAUDE)).toBe("ANTHROPIC_API_KEY");
    expect(keyNameFor(VER)).toBe("GROQ_API_KEY");
    expect(keyNameFor(GEN)).toBe("GEMINI_API_KEY");
  });

  it("paces the Claude checker at 2 s by default, or at LLM_MIN_INTERVAL_MS when set; Groq keeps 15 s", () => {
    expect(defaultPaceMs(CLAUDE)).toEqual({ generator: 4_000, verifier: 2_000 });
    expect(defaultPaceMs(CLAUDE, 5_000)).toEqual({ generator: 4_000, verifier: 5_000 });
    expect(defaultPaceMs(VER, 5_000)).toEqual(DEFAULT_PACE_MS);
  });

  it("counts verifier calls as Claude calls, with no Groq cap and an approximate cost", () => {
    const input: EstimateInput = {
      languages: [
        { code: "vi", kind: "fcc", items: 18, corrupted: 80, completedCases: 0, composeDone: false },
        { code: "bn", kind: "composed", items: 19, corrupted: 80, completedCases: 0, composeDone: false },
      ],
      sourcesToExtract: 19,
      generatorModel: GEN,
      verifierModel: CLAUDE,
      paceMs: defaultPaceMs(CLAUDE),
      dailyCap: 1600,
    };
    const e = estimateLiveRun(input);
    expect(e.groq).toEqual({ expected: 0, worst: 0 });
    expect(e.claude).toEqual({ expected: 413, worst: 527 });
    expect(e.gemini).toEqual({ expected: 19, worst: 57 });
    expect(e.refusals).toEqual([]);
    // $4/$20 per M at ~2,000 in + ~1,600 out per call = $0.04 per call; Sonnet half.
    expect(claudeCostPerCall("claude:claude-opus-5-5")).toBeCloseTo(0.04, 6);
    expect(claudeCostPerCall("claude:claude-sonnet-5-5")).toBeCloseTo(0.02, 6);
    expect(claudeCostPerCall("claude:claude-unknown")).toBeNull();
    const perCall = claudeCostPerCall(CLAUDE)!;
    expect(e.claudeCostUsd!.expected).toBeCloseTo(413 * perCall, 6);
    expect(e.claudeCostUsd!.worst).toBeCloseTo(527 * perCall, 6);
    const text = formatEstimate(e, input);
    expect(text).toMatch(/Claude calls: +413 expected, 527 worst case/);
    const usd = (n: number) => `\\$${(n * perCall).toFixed(2).replace(".", "\\.")}`;
    expect(text).toMatch(new RegExp(`Claude cost: +about ${usd(413)} expected, ${usd(527)} worst case \\(ESTIMATE`));
    expect(text).not.toMatch(/Groq calls/);
    // DAILY_MODEL_CALL_CAP still applies to Claude runs.
    expect(estimateLiveRun({ ...input, dailyCap: 300 }).refusals[0]).toMatch(/DAILY_MODEL_CALL_CAP is 300/);
    // A model with no price figure: counted, but no made-up cost.
    const unknown = estimateLiveRun({ ...input, verifierModel: "claude:claude-unknown" });
    expect(unknown.claudeCostUsd).toBeNull();
    expect(formatEstimate(unknown, { ...input, verifierModel: "claude:claude-unknown" })).toMatch(/no price figure/);
  });

  it("waits out a Claude 429 even with a long retry-after and type tokens (daily-cap stop is Groq-only)", async () => {
    const clock = fakeClock();
    const { llm, calls } = fakeLlm(clock, [new LlmError("api", "t: rate limited", 429), "ok"], undefined, CLAUDE);
    const paced = pacedLlmClient(llm, { pacer: new Pacer(defaultPaceMs(CLAUDE), clock), clock, retryAfter: () => 105_000, limitType: () => "tokens" });
    await expect(paced.callJsonDetailed(args(CLAUDE, "x"))).resolves.toMatchObject({ value: { ok: true } });
    expect(paced.stats.exhausted).toBeNull();
    expect(clock.sleeps).toEqual([105_000]);
    expect(calls).toHaveLength(2);
    expect(paced.stats.calls).toEqual({ gemini: 0, groq: 0, claude: 2 });
  });

  it("paces Claude verifier calls 2 s apart (fake clock)", async () => {
    const clock = fakeClock();
    const { llm, calls } = fakeLlm(clock, [], undefined, CLAUDE);
    const paced = pacedLlmClient(llm, { pacer: new Pacer(defaultPaceMs(CLAUDE), clock), clock });
    await paced.callJsonDetailed(args(CLAUDE, "a"));
    await paced.callJsonDetailed(args(CLAUDE, "b"));
    expect(calls.map((c) => c.at)).toEqual([0, 2_000]);
  });
});
