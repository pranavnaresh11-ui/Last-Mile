import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  backoffMs,
  DEFAULT_PACE_MS,
  estimateLiveRun,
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
function fakeLlm(clock: Clock, script: ("ok" | LlmError)[] = [], cache?: LruCache) {
  const calls: { model: string; at: number }[] = [];
  const llm: LlmClient = {
    generatorModel: GEN,
    verifierModel: VER,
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
  it("defaults stay under 5 verifier calls per minute", () => {
    expect(60_000 / DEFAULT_PACE_MS.verifier).toBeLessThan(5);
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
    expect(paced.stats.calls).toEqual({ gemini: 1, groq: 2 });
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

describe("RetryAfterTap", () => {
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
    expect(e.minutes.expected).toBe(Math.ceil((19 * 4_000 + 413 * 13_000) / 60_000));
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
