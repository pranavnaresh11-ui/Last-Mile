import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  BudgetExceededError,
  BudgetGuard,
  ComparatorSchema,
  ComposerOutputSchema,
  LlmError,
  LruCache,
  backTranslate,
  backTranslationSystem,
  backTranslationUser,
  cacheKey,
  clientKeyFromHeaders,
  composerSystem,
  createLlmClient,
  createLlmClientFromEnv,
  extractFacts,
  liveGenerationEnabled,
  modelChecksEnabled,
  dailyCap,
  toResponseJsonSchema,
  type GenerateContentFn,
} from "@/core/llm";

const FAKE_KEY = "AIzaFAKEFAKEFAKEFAKEFAKEFAKE123456";
const Out = z.object({ answer: z.string() });

function fakeGenerate(responses: Array<string | Error>): GenerateContentFn & { calls: Parameters<GenerateContentFn>[0][] } {
  const calls: Parameters<GenerateContentFn>[0][] = [];
  const fn = (async (params) => {
    calls.push(params);
    const next = responses.shift();
    if (next === undefined) throw new Error("no more fake responses");
    if (next instanceof Error) throw next;
    return { text: next };
  }) as GenerateContentFn & { calls: typeof calls };
  fn.calls = calls;
  return fn;
}

function client(responses: Array<string | Error>, extra: { budget?: BudgetGuard; timeoutMs?: number } = {}) {
  const generate = fakeGenerate(responses);
  const llm = createLlmClient({
    apiKey: FAKE_KEY,
    generatorModel: "gen-model",
    verifierModel: "ver-model",
    generate,
    cache: new LruCache(10),
    budget: extra.budget ?? new BudgetGuard({ cap: 100 }),
    timeoutMs: extra.timeoutMs,
    retryDelayMs: 0,
  });
  return { llm, generate };
}

const args = { model: "gen-model", system: "sys", user: "hello", schema: Out, toolName: "t", temperature: 0, maxTokens: 100 };

describe("createLlmClientFromEnv", () => {
  it("returns null without a key and never throws", () => {
    expect(createLlmClientFromEnv({})).toBeNull();
    expect(createLlmClientFromEnv({ GEMINI_API_KEY: "   " })).toBeNull();
  });
  it("uses env model ids, with defaults that differ from each other", () => {
    const a = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY }, { generate: fakeGenerate([]) });
    expect(a?.generatorModel).not.toBe(a?.verifierModel);
    const b = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, GEMINI_MODEL: "g", GEMINI_VERIFIER_MODEL: "v" }, { generate: fakeGenerate([]) });
    expect([b?.generatorModel, b?.verifierModel]).toEqual(["g", "v"]);
  });
});

describe("callJson", () => {
  it("sends structured-output config and parses with zod", async () => {
    const { llm, generate } = client([JSON.stringify({ answer: "ok" })]);
    await expect(llm.callJson(args)).resolves.toEqual({ answer: "ok" });
    const cfg = generate.calls[0]!.config;
    expect(cfg.responseMimeType).toBe("application/json");
    expect(cfg.systemInstruction).toBe("sys");
    expect(cfg.temperature).toBe(0);
    expect(cfg.responseJsonSchema).toMatchObject({ type: "object", required: ["answer"] });
  });

  it("retries once on invalid output, appending the zod error", async () => {
    const { llm, generate } = client([JSON.stringify({ wrong: 1 }), JSON.stringify({ answer: "fixed" })]);
    await expect(llm.callJson(args)).resolves.toEqual({ answer: "fixed" });
    expect(generate.calls).toHaveLength(2);
    const retryText = generate.calls[1]!.contents[0]!.parts[0]!.text;
    expect(retryText).toContain("hello");
    expect(retryText).toContain("YOUR PREVIOUS OUTPUT WAS INVALID");
    expect(retryText).toContain("answer");
  });

  it("retries once on non-JSON, then fails with invalid_output", async () => {
    const { llm, generate } = client(["not json", "still not json"]);
    await expect(llm.callJson(args)).rejects.toMatchObject({ kind: "invalid_output" });
    expect(generate.calls).toHaveLength(2);
  });

  it("retries once on a network error", async () => {
    const { llm, generate } = client([new TypeError("fetch failed"), JSON.stringify({ answer: "ok" })]);
    await expect(llm.callJson(args)).resolves.toEqual({ answer: "ok" });
    expect(generate.calls).toHaveLength(2);
  });

  it("does not retry a 400 and never puts the key in the error", async () => {
    const err = Object.assign(new Error(`bad request for key ${FAKE_KEY}`), { status: 400 });
    const { llm, generate } = client([err]);
    const e = await llm.callJson(args).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(LlmError);
    expect((e as LlmError).message).not.toContain(FAKE_KEY);
    expect(generate.calls).toHaveLength(1);
  });

  it("times out", async () => {
    const generate: GenerateContentFn = (p) =>
      new Promise((_, reject) => (p.config.abortSignal as AbortSignal).addEventListener("abort", () => reject(new Error("aborted"))));
    const llm = createLlmClient({ apiKey: FAKE_KEY, generatorModel: "g", verifierModel: "v", generate, cache: new LruCache(), budget: new BudgetGuard({ cap: 10 }), timeoutMs: 20, retryDelayMs: 0 });
    await expect(llm.callJson({ ...args, model: "g" })).rejects.toMatchObject({ kind: "timeout" });
  });

  it("caches: the second identical call makes no model call", async () => {
    const { llm, generate } = client([JSON.stringify({ answer: "ok" })]);
    expect((await llm.callJsonDetailed(args)).cached).toBe(false);
    expect((await llm.callJsonDetailed(args)).cached).toBe(true);
    expect(generate.calls).toHaveLength(1);
  });

  it("goes through the budget guard", async () => {
    const { llm } = client([JSON.stringify({ answer: "ok" })], { budget: new BudgetGuard({ cap: 0 }) });
    await expect(llm.callJson(args)).rejects.toBeInstanceOf(BudgetExceededError);
  });
});

describe("budget guard", () => {
  it("reads env switches with safe defaults", () => {
    expect(liveGenerationEnabled({})).toBe(false);
    expect(liveGenerationEnabled({ LIVE_GENERATION: "on" })).toBe(true);
    expect(modelChecksEnabled({})).toBe(true);
    expect(modelChecksEnabled({ MODEL_CHECKS: "off" })).toBe(false);
    expect(dailyCap({})).toBe(300);
    expect(dailyCap({ DAILY_MODEL_CALL_CAP: "5" })).toBe(5);
  });

  it("caps per day and resets at UTC midnight", () => {
    let now = Date.UTC(2026, 11, 13, 23, 59);
    const g = new BudgetGuard({ cap: 2, now: () => now });
    g.consume(null);
    g.consume(null);
    expect(g.check(null)).toMatchObject({ ok: false, code: "budget_exhausted" });
    now = Date.UTC(2026, 11, 14, 0, 1);
    expect(g.remainingToday()).toBe(2);
  });

  it("limits 20 calls per 10 minutes per IP", () => {
    let now = 0;
    const g = new BudgetGuard({ cap: 1000, now: () => now });
    for (let i = 0; i < 20; i++) g.consume("1.2.3.4");
    expect(() => g.consume("1.2.3.4")).toThrow(BudgetExceededError);
    expect(() => g.consume("5.6.7.8")).not.toThrow();
    now = 10 * 60 * 1000 + 1;
    expect(() => g.consume("1.2.3.4")).not.toThrow();
  });

  it("takes the first x-forwarded-for address", () => {
    expect(clientKeyFromHeaders(new Headers({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(clientKeyFromHeaders(new Headers())).toBeNull();
  });
});

describe("cache", () => {
  it("evicts least recently used", () => {
    const c = new LruCache(2);
    c.set("a", 1);
    c.set("b", 2);
    c.get("a");
    c.set("c", 3);
    expect(c.get("b")).toBeUndefined();
    expect(c.get("a")).toBe(1);
  });
  it("keys are stable and order-sensitive", () => {
    expect(cacheKey(["m", "p", "x"])).toBe(cacheKey(["m", "p", "x"]));
    expect(cacheKey(["m", "x", "p"])).not.toBe(cacheKey(["m", "p", "x"]));
  });
});

describe("prompts and schemas", () => {
  it("back-translation prompt never contains the source", () => {
    const source = "SEEK HIGHER GROUND NOW";
    const sys = backTranslationSystem("Vietnamese");
    const user = backTranslationUser("Vietnamese", "Hãy lên chỗ cao ngay");
    expect(sys + user).not.toContain(source);
    expect(sys).toContain("You have NOT seen the original English");
  });
  it("composer prompt fills placeholders and empty-list fallbacks", () => {
    const s = composerSystem({ languageName: "Bengali", languageCode: "bn", limit: 360, unit: "characters", formatLabel: "phone alert", glossaryLines: [], mustPreserveLines: [] });
    expect(s).toContain("Bengali (bn)");
    expect(s).toContain("at most 360 characters (phone alert)");
    expect(s).toContain("None sourced yet.");
    expect(s).toContain("None listed.");
    expect(s).not.toMatch(/\{[a-zA-Z]+\}/);
  });
  it("JSON schemas convert for Gemini", () => {
    for (const s of [ComposerOutputSchema, ComparatorSchema]) {
      const j = toResponseJsonSchema(s);
      expect(j.$schema).toBeUndefined();
      expect(j.type).toBe("object");
    }
  });
  it("backTranslate uses the verifier model; extractFacts too", async () => {
    const facts = { hazard: "flash flood", locations: [], actions: [], directions: [], times: [], numbers: [] };
    const { llm, generate } = client([
      JSON.stringify({ language_ok: true, back_translation: "x", facts, uncertainties: [] }),
      JSON.stringify(facts),
    ]);
    await backTranslate(llm, "Vietnamese", "abc");
    await extractFacts(llm, "FLASH FLOOD WARNING");
    expect(generate.calls.map((c) => c.model)).toEqual(["ver-model", "ver-model"]);
  });
});

// ---------- live smoke test: only with LLM_SMOKE=1 and a key in the repo's local env file ----------

function localKey(): string | undefined {
  if (process.env.LLM_SMOKE !== "1") return undefined;
  try {
    const text = fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8");
    const env: Record<string, string> = {};
    for (const line of text.split(/\r?\n/)) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
      if (m) env[m[1]!] = m[2]!.trim().replace(/^["']|["']$/g, "");
    }
    for (const k of ["GEMINI_MODEL", "GEMINI_VERIFIER_MODEL", "GEMINI_THINKING_LEVEL", "GEMINI_VERIFIER_THINKING_LEVEL"]) if (env[k]) process.env[k] = env[k];
    return env.GEMINI_API_KEY || undefined;
  } catch {
    return undefined;
  }
}
const smokeKey = localKey();

describe.skipIf(!smokeKey)("live Gemini smoke (LLM_SMOKE=1)", () => {
  const llm = smokeKey ? createLlmClientFromEnv({ ...process.env, GEMINI_API_KEY: smokeKey }) : null;
  it("extracts facts from the demo alert", { timeout: 120_000 }, async () => {
    const alert = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/demo/alert.json"), "utf8")) as { sourceText: { composeSource: string } };
    const t = Date.now();
    const r = await extractFacts(llm!, alert.sourceText.composeSource, {});
    console.log(`[smoke] extractor ${r.model} ${Date.now() - t}ms`, JSON.stringify(r.value));
    expect(r.value.hazard.toLowerCase()).toContain("flood");
    expect(r.value.actions.some((a) => a.negated)).toBe(true);
  });
  it("back-translates a known-good Vietnamese FCC sentence", { timeout: 120_000 }, async () => {
    const t = Date.now();
    const r = await backTranslate(llm!, "Vietnamese", "Đây là tình huống cực kỳ nguy hiểm và đe dọa tính mạng. Không nên di chuyển trừ khi bạn đang muốn thoát ra khỏi vùng mà có thể bị ngập lụt hoặc có lệnh di tản.");
    console.log(`[smoke] back-translation ${r.model} ${Date.now() - t}ms`, JSON.stringify(r.value));
    expect(r.value.language_ok).toBe(true);
    expect(r.value.back_translation.toLowerCase()).toMatch(/danger|life/);
    expect(r.value.facts.actions.some((a) => a.negated)).toBe(true);
  });
});

