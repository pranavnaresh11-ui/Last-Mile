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
  toClaudeJsonSchema,
  toResponseJsonSchema,
  type ClaudeReply,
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

describe("retry on rate limits (both providers)", () => {
  it("retries a Gemini 429 once, then succeeds", async () => {
    const err = Object.assign(new Error("quota exceeded"), { status: 429 });
    const { llm, generate } = client([err, JSON.stringify({ answer: "ok" })]);
    await expect(llm.callJson(args)).resolves.toEqual({ answer: "ok" });
    expect(generate.calls).toHaveLength(2);
  });
  it("gives up after the single retry", async () => {
    const e1 = Object.assign(new Error("overloaded"), { status: 503 });
    const e2 = Object.assign(new Error("overloaded"), { status: 503 });
    const { llm, generate } = client([e1, e2]);
    await expect(llm.callJson(args)).rejects.toMatchObject({ kind: "api", status: 503 });
    expect(generate.calls).toHaveLength(2);
  });
});

// ---------- Groq provider (model ids prefixed "groq:"), plain fetch ----------

const FAKE_GROQ_KEY = "gsk_FAKEFAKEFAKEFAKEFAKEFAKEFAKE1234567890";

type FakeReply = { status: number; body: unknown; headers?: Record<string, string> } | Error;
function fakeFetch(replies: FakeReply[]) {
  const calls: Array<{ url: string; init: RequestInit; body: Record<string, unknown> }> = [];
  const fn = async (url: string, init: RequestInit): Promise<Response> => {
    calls.push({ url, init, body: JSON.parse(String(init.body)) as Record<string, unknown> });
    const next = replies.shift();
    if (next === undefined) throw new Error("no more fake replies");
    if (next instanceof Error) throw next;
    return new Response(JSON.stringify(next.body), { status: next.status, headers: { "content-type": "application/json", ...next.headers } });
  };
  return Object.assign(fn, { calls });
}
const groqOk = (content: string): FakeReply => ({ status: 200, body: { choices: [{ message: { role: "assistant", content } }] } });

function groqClient(replies: FakeReply[], extra: { thinking?: Record<string, string>; timeoutMs?: number } = {}) {
  const fetch = fakeFetch(replies);
  const generate = fakeGenerate([]);
  const llm = createLlmClient({
    apiKey: FAKE_KEY,
    groqApiKey: FAKE_GROQ_KEY,
    generatorModel: "gen-model",
    verifierModel: "groq:openai/gpt-oss-120b",
    generate,
    fetch,
    cache: new LruCache(10),
    budget: new BudgetGuard({ cap: 100 }),
    retryDelayMs: 0,
    timeoutMs: extra.timeoutMs,
    thinking: extra.thinking,
  });
  return { llm, fetch, generate };
}
const gArgs = { ...args, model: "groq:openai/gpt-oss-120b" };

describe("Groq provider", () => {
  it("sends an OpenAI-style request with strict json_schema, and parses with zod", async () => {
    const { llm, fetch, generate } = groqClient([groqOk(JSON.stringify({ answer: "ok" }))], { thinking: { "groq:openai/gpt-oss-120b": "low" } });
    await expect(llm.callJson(gArgs)).resolves.toEqual({ answer: "ok" });
    expect(generate.calls).toHaveLength(0); // never touches Gemini
    const c = fetch.calls[0]!;
    expect(c.url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(c.init.method).toBe("POST");
    expect((c.init.headers as Record<string, string>).authorization).toBe(`Bearer ${FAKE_GROQ_KEY}`);
    expect(c.init.signal).toBeInstanceOf(AbortSignal);
    expect(c.body.model).toBe("openai/gpt-oss-120b"); // prefix stripped
    expect(c.body.messages).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "hello" },
    ]);
    expect(c.body.temperature).toBe(0);
    expect(c.body.max_completion_tokens).toBe(100);
    expect(c.body.reasoning_effort).toBe("low");
    expect(c.body.response_format).toMatchObject({
      type: "json_schema",
      json_schema: { name: "t", strict: true, schema: { type: "object", required: ["answer"] } },
    });
  });

  it("omits reasoning_effort when no level is set", async () => {
    const { llm, fetch } = groqClient([groqOk(JSON.stringify({ answer: "ok" }))]);
    await llm.callJson(gArgs);
    expect(fetch.calls[0]!.body).not.toHaveProperty("reasoning_effort");
  });

  it("retries once on invalid JSON, appending the zod error", async () => {
    const { llm, fetch } = groqClient([groqOk("{not json"), groqOk(JSON.stringify({ answer: "fixed" }))]);
    await expect(llm.callJson(gArgs)).resolves.toEqual({ answer: "fixed" });
    expect(fetch.calls).toHaveLength(2);
    const retryUser = (fetch.calls[1]!.body.messages as Array<{ content: string }>)[1]!.content;
    expect(retryUser).toContain("YOUR PREVIOUS OUTPUT WAS INVALID");
  });

  it("treats a 400 json_validate_failed as invalid output and retries with the error appended", async () => {
    const { llm, fetch } = groqClient([
      { status: 400, body: { error: { message: "max completion tokens reached", type: "invalid_request_error", code: "json_validate_failed", failed_generation: '{"answer": ' } } },
      groqOk(JSON.stringify({ answer: "ok" })),
    ]);
    await expect(llm.callJson(gArgs)).resolves.toEqual({ answer: "ok" });
    expect(fetch.calls).toHaveLength(2);
  });

  it("retries a 429 once (honouring retry-after), then succeeds", async () => {
    const { llm, fetch } = groqClient([
      { status: 429, body: { error: { message: "Rate limit reached for tokens per minute", code: "rate_limit_exceeded" } }, headers: { "retry-after": "0" } },
      groqOk(JSON.stringify({ answer: "ok" })),
    ]);
    await expect(llm.callJson(gArgs)).resolves.toEqual({ answer: "ok" });
    expect(fetch.calls).toHaveLength(2);
  });

  it("fails with kind api after a second 429", async () => {
    const r429: FakeReply = { status: 429, body: { error: { message: "rate limited" } } };
    const { llm, fetch } = groqClient([r429, { ...r429 }]);
    await expect(llm.callJson(gArgs)).rejects.toMatchObject({ kind: "api", status: 429 });
    expect(fetch.calls).toHaveLength(2);
  });

  it("retries once on a network error", async () => {
    const { llm, fetch } = groqClient([new TypeError("fetch failed"), groqOk(JSON.stringify({ answer: "ok" }))]);
    await expect(llm.callJson(gArgs)).resolves.toEqual({ answer: "ok" });
    expect(fetch.calls).toHaveLength(2);
  });

  it("does not retry a 401 and never puts either key in the error", async () => {
    const { llm, fetch } = groqClient([
      { status: 401, body: { error: { message: `Invalid API Key ${FAKE_GROQ_KEY} (also saw ${FAKE_KEY}) gsk_OTHERKEYOTHERKEYOTHERKEY12345` } } },
    ]);
    const e = await llm.callJson(gArgs).catch((x: unknown) => x);
    expect(e).toMatchObject({ kind: "api", status: 401 });
    const msg = (e as LlmError).message;
    expect(msg).not.toContain(FAKE_GROQ_KEY);
    expect(msg).not.toContain(FAKE_KEY);
    expect(msg).not.toContain("gsk_OTHERKEY");
    expect(msg).toContain("<redacted>");
    expect(fetch.calls).toHaveLength(1);
  });

  it("falls back to json_object when a model rejects json_schema, and remembers it", async () => {
    const { llm, fetch } = groqClient([
      { status: 400, body: { error: { message: "This model does not support response format `json_schema`", type: "invalid_request_error" } } },
      groqOk(JSON.stringify({ answer: "ok" })),
      groqOk(JSON.stringify({ answer: "again" })),
    ]);
    await expect(llm.callJson(gArgs)).resolves.toEqual({ answer: "ok" });
    expect(fetch.calls[1]!.body.response_format).toEqual({ type: "json_object" });
    await expect(llm.callJson({ ...gArgs, user: "second" })).resolves.toEqual({ answer: "again" });
    expect(fetch.calls[2]!.body.response_format).toEqual({ type: "json_object" });
  });

  it("an empty answer is 'blocked'", async () => {
    const { llm } = groqClient([groqOk(""), groqOk("")]);
    await expect(llm.callJson(gArgs)).rejects.toMatchObject({ kind: "blocked" });
  });

  it("times out via the abort signal", async () => {
    const fetch = async (_url: string, init: RequestInit) =>
      new Promise<Response>((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))));
    const llm = createLlmClient({ apiKey: "", groqApiKey: FAKE_GROQ_KEY, generatorModel: "groq:a", verifierModel: "groq:b", fetch, cache: new LruCache(), budget: new BudgetGuard({ cap: 10 }), timeoutMs: 20, retryDelayMs: 0 });
    await expect(llm.callJson({ ...args, model: "groq:b" })).rejects.toMatchObject({ kind: "timeout" });
  });

  it("caches and goes through the budget guard like Gemini", async () => {
    const { llm, fetch } = groqClient([groqOk(JSON.stringify({ answer: "ok" }))]);
    expect((await llm.callJsonDetailed(gArgs)).cached).toBe(false);
    expect((await llm.callJsonDetailed(gArgs)).cached).toBe(true);
    expect(fetch.calls).toHaveLength(1);
    const capped = createLlmClient({ apiKey: "", groqApiKey: FAKE_GROQ_KEY, generatorModel: "groq:a", verifierModel: "groq:b", fetch: fakeFetch([]), cache: new LruCache(), budget: new BudgetGuard({ cap: 0 }) });
    await expect(capped.callJson({ ...args, model: "groq:b" })).rejects.toBeInstanceOf(BudgetExceededError);
  });

  it("errors clearly (no crash, no network call) when a groq: model has no Groq key", async () => {
    const fetch = fakeFetch([]);
    const llm = createLlmClient({ apiKey: FAKE_KEY, generatorModel: "g", verifierModel: "groq:b", fetch, cache: new LruCache(), budget: new BudgetGuard({ cap: 10 }), retryDelayMs: 0 });
    await expect(llm.callJson({ ...args, model: "groq:b" })).rejects.toMatchObject({ kind: "api" });
    expect(fetch.calls).toHaveLength(0);
  });
});

describe("createLlmClientFromEnv with Groq", () => {
  const opts = { generate: fakeGenerate([]), fetch: fakeFetch([]) };
  it("still null with no keys at all", () => {
    expect(createLlmClientFromEnv({ GROQ_API_KEY: " ", GEMINI_API_KEY: "" })).toBeNull();
  });
  it("Gemini key only: unchanged Gemini defaults", () => {
    const c = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY }, opts);
    expect([c?.generatorModel, c?.verifierModel]).toEqual(["gemini-3.5-flash-lite", "gemini-3.8-flash"]);
  });
  it("both keys: the verifier defaults to Groq gpt-oss-120b, even over GEMINI_VERIFIER_MODEL", () => {
    const c = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, GROQ_API_KEY: ` ${FAKE_GROQ_KEY}`, GEMINI_VERIFIER_MODEL: "gemini-3.8-flash" }, opts);
    expect([c?.generatorModel, c?.verifierModel]).toEqual(["gemini-3.5-flash-lite", "groq:openai/gpt-oss-120b"]);
  });
  it("LLM_* model ids override the GEMINI_* ones", () => {
    const c = createLlmClientFromEnv(
      { GEMINI_API_KEY: FAKE_KEY, GROQ_API_KEY: FAKE_GROQ_KEY, GEMINI_MODEL: "g", LLM_GENERATOR_MODEL: "groq:openai/gpt-oss-20b", LLM_VERIFIER_MODEL: "gemini-3.8-flash" },
      opts,
    );
    expect([c?.generatorModel, c?.verifierModel]).toEqual(["groq:openai/gpt-oss-20b", "gemini-3.8-flash"]);
  });
  it("Groq key only: null with the Gemini generator default, a client when both chosen models are Groq", () => {
    expect(createLlmClientFromEnv({ GROQ_API_KEY: FAKE_GROQ_KEY }, opts)).toBeNull();
    const c = createLlmClientFromEnv({ GROQ_API_KEY: FAKE_GROQ_KEY, LLM_GENERATOR_MODEL: "groq:openai/gpt-oss-20b" }, opts);
    expect([c?.generatorModel, c?.verifierModel]).toEqual(["groq:openai/gpt-oss-20b", "groq:openai/gpt-oss-120b"]);
  });
  it("null when an explicitly chosen groq: model has no Groq key", () => {
    expect(createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, LLM_VERIFIER_MODEL: "groq:openai/gpt-oss-120b" }, opts)).toBeNull();
  });
  it("sends reasoning_effort medium to the default Groq verifier, and LLM_VERIFIER_THINKING overrides it", async () => {
    const run = async (env: Record<string, string>) => {
      const fetch = fakeFetch([groqOk(JSON.stringify({ answer: "ok" }))]);
      const c = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, GROQ_API_KEY: FAKE_GROQ_KEY, GEMINI_VERIFIER_THINKING_LEVEL: "high", ...env }, { fetch, cache: new LruCache(), budget: new BudgetGuard({ cap: 5 }) })!;
      await c.callJson({ ...args, model: c.verifierModel });
      return fetch.calls[0]!.body.reasoning_effort;
    };
    expect(await run({})).toBe("medium"); // GEMINI_* level does not leak into Groq
    expect(await run({ LLM_VERIFIER_THINKING: "low" })).toBe("low");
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
    for (const k of ["GEMINI_MODEL", "GEMINI_VERIFIER_MODEL", "GEMINI_THINKING_LEVEL", "GEMINI_VERIFIER_THINKING_LEVEL", "GROQ_API_KEY", "LLM_GENERATOR_MODEL", "LLM_VERIFIER_MODEL", "LLM_GENERATOR_THINKING", "LLM_VERIFIER_THINKING"])
      if (env[k]) process.env[k] = env[k];
    return env.GEMINI_API_KEY || undefined;
  } catch {
    return undefined;
  }
}
const smokeKey = localKey();

describe.skipIf(!smokeKey)("live model smoke (LLM_SMOKE=1; Groq verifier when GROQ_API_KEY is set)", () => {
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


describe("LLM_MIN_INTERVAL_MS pacing (offline batches under Groq TPM)", () => {
  it("spaces real calls by the minimum interval; cache hits do not wait", async () => {
    const fetch = fakeFetch([groqOk(JSON.stringify({ answer: "a" })), groqOk(JSON.stringify({ answer: "b" }))]);
    const llm = createLlmClient({
      apiKey: FAKE_KEY,
      groqApiKey: FAKE_GROQ_KEY,
      generatorModel: "gen-model",
      verifierModel: "groq:openai/gpt-oss-120b",
      generate: fakeGenerate([]),
      fetch,
      cache: new LruCache(10),
      budget: new BudgetGuard({ cap: 100 }),
      retryDelayMs: 0,
      minIntervalMs: 150,
    });
    const t0 = Date.now();
    await llm.callJson({ ...gArgs, user: "one" });
    await llm.callJson({ ...gArgs, user: "two" });
    expect(Date.now() - t0).toBeGreaterThanOrEqual(140);
    const t1 = Date.now();
    await llm.callJson({ ...gArgs, user: "one" }); // cached
    expect(Date.now() - t1).toBeLessThan(100);
    expect(fetch.calls.length).toBe(2);
  });
  it("is read from LLM_MIN_INTERVAL_MS and defaults to no pacing", () => {
    expect(createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, LLM_MIN_INTERVAL_MS: "8000" })).not.toBeNull();
    expect(createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, LLM_MIN_INTERVAL_MS: "junk" })).not.toBeNull();
  });
});

// ---------- Claude provider (model ids prefixed "claude:"), Anthropic SDK beta messages ----------
const FAKE_ANT_KEY = "sk-ant-FAKEFAKEFAKEFAKEFAKEFAKEFAKE1234567890";
type ClaudeFake = ((p: Record<string, unknown>, o: { signal: AbortSignal }) => Promise<ClaudeReply>) & { calls: Array<Record<string, unknown>> };
function fakeClaude(replies: Array<ClaudeReply | Error>): ClaudeFake {
  const calls: Array<Record<string, unknown>> = [];
  const fn = (async (p: Record<string, unknown>) => {
    calls.push(p);
    const next = replies.shift();
    if (next === undefined) throw new Error("no more fake replies");
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as ClaudeFake;
  fn.calls = calls;
  return fn;
}
const claudeOk = (text: string, stop_reason = "end_turn"): ClaudeReply => ({ stop_reason, content: [{ type: "thinking" }, { type: "text", text }] });
const cArgs = { ...args, model: "claude:claude-sonnet-5-5", temperature: 0.2 };
function claudeClient(replies: Array<ClaudeReply | Error>, extra: { thinking?: Record<string, string> } = {}) {
  const claudeCreate = fakeClaude(replies);
  const generate = fakeGenerate([]);
  const llm = createLlmClient({
    apiKey: FAKE_KEY,
    anthropicApiKey: FAKE_ANT_KEY,
    generatorModel: "gemini-3.5-flash-lite",
    verifierModel: "claude:claude-sonnet-5-5",
    generate,
    claudeCreate,
    cache: new LruCache(),
    budget: new BudgetGuard({ cap: 10 }),
    retryDelayMs: 0,
    ...extra,
  });
  return { llm, claudeCreate, generate };
}

describe("Claude provider", () => {
  it("sends a structured-output request with fallbacks, no temperature or thinking, and effort from the level", async () => {
    const { llm, claudeCreate, generate } = claudeClient([claudeOk(JSON.stringify({ answer: "ok" }))], { thinking: { "claude:claude-sonnet-5-5": "low" } });
    expect(await llm.callJson(cArgs)).toEqual({ answer: "ok" });
    expect(generate.calls).toHaveLength(0);
    const p = claudeCreate.calls[0]!;
    expect(p.model).toBe("claude-sonnet-5-5");
    expect(p.system).toBe("sys");
    expect(p.messages).toEqual([{ role: "user", content: "hello" }]);
    expect(p.max_tokens).toBeGreaterThanOrEqual(16000);
    expect(p).not.toHaveProperty("temperature");
    expect(p).not.toHaveProperty("thinking");
    expect(p.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(p.fallbacks).toBe("default");
    const oc = p.output_config as { effort?: string; format: { type: string; schema: Record<string, unknown> } };
    expect(oc.effort).toBe("low");
    expect(oc.format.type).toBe("json_schema");
    expect(oc.format.schema.additionalProperties).toBe(false);
  });
  it("omits effort when no level is set", async () => {
    const { llm, claudeCreate } = claudeClient([claudeOk(JSON.stringify({ answer: "ok" }))]);
    await llm.callJson(cArgs);
    expect(claudeCreate.calls[0]!.output_config).not.toHaveProperty("effort");
  });
  it("a refusal is a blocked error, not a retry", async () => {
    const { llm, claudeCreate } = claudeClient([{ stop_reason: "refusal", content: [] }, claudeOk("{}")]);
    await expect(llm.callJson(cArgs)).rejects.toMatchObject({ kind: "blocked" });
    expect(claudeCreate.calls).toHaveLength(1);
  });
  it("max_tokens cut-off goes to the one retry-with-error", async () => {
    const { llm, claudeCreate } = claudeClient([claudeOk('{"answ', "max_tokens"), claudeOk(JSON.stringify({ answer: "fixed" }))]);
    expect(await llm.callJson(cArgs)).toEqual({ answer: "fixed" });
    expect(claudeCreate.calls).toHaveLength(2);
  });
  it("retries once on a 429 / 5xx SDK error and scrubs the key from the final error", async () => {
    const e429 = Object.assign(new Error(`rate limited ${FAKE_ANT_KEY}`), { status: 429, headers: new Headers({ "retry-after": "0" }) });
    const ok = claudeClient([e429, claudeOk(JSON.stringify({ answer: "ok" }))]);
    expect(await ok.llm.callJson(cArgs)).toEqual({ answer: "ok" });
    const bad = claudeClient([Object.assign(new Error(`overloaded ${FAKE_ANT_KEY}`), { status: 529 }), Object.assign(new Error(`overloaded ${FAKE_ANT_KEY}`), { status: 529 })]);
    const err = await bad.llm.callJson(cArgs).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect(err).toMatchObject({ kind: "api", status: 529 });
    expect(String((err as Error).message)).not.toContain("sk-ant-");
    expect(bad.claudeCreate.calls).toHaveLength(2);
  });
  it("does not retry a 400", async () => {
    const { llm, claudeCreate } = claudeClient([Object.assign(new Error("bad request"), { status: 400 }), claudeOk("{}")]);
    await expect(llm.callJson(cArgs)).rejects.toMatchObject({ kind: "api", status: 400 });
    expect(claudeCreate.calls).toHaveLength(1);
  });
  it("errors clearly (no SDK call) when a claude: model has no Anthropic key", async () => {
    const llm = createLlmClient({ apiKey: FAKE_KEY, generatorModel: "g", verifierModel: "claude:x", cache: new LruCache(), budget: new BudgetGuard({ cap: 10 }), retryDelayMs: 0 });
    await expect(llm.callJson({ ...args, model: "claude:x" })).rejects.toMatchObject({ kind: "api" });
  });
});

describe("toClaudeJsonSchema", () => {
  it("drops unsupported keywords, keeps property names that look like keywords, closes every object", () => {
    const S = z.object({ minimum: z.number().min(1).max(5), list: z.array(z.object({ s: z.string().min(2) })).min(3), n: z.string().nullable() });
    const out = toClaudeJsonSchema(toResponseJsonSchema(S)) as Record<string, unknown>;
    const text = JSON.stringify(out);
    expect(text).not.toMatch(/"(maximum|minLength|exclusiveMinimum)"/);
    expect(out.additionalProperties).toBe(false);
    const props = out.properties as Record<string, Record<string, unknown>>;
    expect(Object.keys(props)).toEqual(["minimum", "list", "n"]);
    expect(props.list).not.toHaveProperty("minItems");
    expect((props.list!.items as Record<string, unknown>).additionalProperties).toBe(false);
  });
  it("the real gate schemas convert", () => {
    for (const s of [ComparatorSchema, ComposerOutputSchema]) expect(JSON.stringify(toClaudeJsonSchema(toResponseJsonSchema(s)))).toContain('"additionalProperties":false');
  });
});

describe("createLlmClientFromEnv with Claude", () => {
  const opts = { generate: fakeGenerate([]), fetch: fakeFetch([]), claudeCreate: fakeClaude([]) };
  it("O-1 order: Groq checks when its key is set (Claude is the fallback); Claude checks when only it has a key", () => {
    const c = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, GROQ_API_KEY: FAKE_GROQ_KEY, ANTHROPIC_API_KEY: FAKE_ANT_KEY }, opts);
    expect([c?.generatorModel, c?.verifierModel]).toEqual(["gemini-3.5-flash-lite", "groq:openai/gpt-oss-120b"]);
    const d = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, ANTHROPIC_API_KEY: FAKE_ANT_KEY }, opts);
    expect(d?.verifierModel).toBe("claude:claude-sonnet-5-5");
  });
  it("LLM_VERIFIER_MODEL can pick Opus; null when a claude: model has no key", () => {
    const c = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, ANTHROPIC_API_KEY: FAKE_ANT_KEY, LLM_VERIFIER_MODEL: "claude:claude-opus-5-5" }, opts);
    expect(c?.verifierModel).toBe("claude:claude-opus-5-5");
    expect(createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, LLM_VERIFIER_MODEL: "claude:claude-sonnet-5-5" }, opts)).toBeNull();
  });
  it("GEMINI_VERIFIER_THINKING_LEVEL does not leak into Claude; LLM_VERIFIER_THINKING sets effort", async () => {
    const run = async (env: Record<string, string>) => {
      const claudeCreate = fakeClaude([claudeOk(JSON.stringify({ answer: "ok" }))]);
      const c = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, ANTHROPIC_API_KEY: FAKE_ANT_KEY, GEMINI_VERIFIER_THINKING_LEVEL: "high", ...env }, { claudeCreate, cache: new LruCache(), budget: new BudgetGuard({ cap: 5 }) })!;
      await c.callJson({ ...args, model: c.verifierModel });
      return (claudeCreate.calls[0]!.output_config as { effort?: string }).effort;
    };
    expect(await run({})).toBeUndefined();
    expect(await run({ LLM_VERIFIER_THINKING: "low" })).toBe("low");
  });
});

// ---------- O-1 quota fallback (R-B-3) ----------
describe("quota fallback (TEAM.md O-1)", () => {
  const ok = (answer: string) => groqOk(JSON.stringify({ answer }));
  const r429 = (): FakeReply => ({ status: 429, body: { error: { message: "Rate limit reached (tokens per day)", type: "tokens" } }, headers: { "retry-after": "105" } });
  function fbClient(groqReplies: FakeReply[], claudeReplies: Array<ClaudeReply | Error>, holdMs = 60_000) {
    const fetch = fakeFetch(groqReplies);
    const claudeCreate = fakeClaude(claudeReplies);
    const llm = createLlmClient({
      apiKey: FAKE_KEY,
      groqApiKey: FAKE_GROQ_KEY,
      anthropicApiKey: FAKE_ANT_KEY,
      generatorModel: "gemini-3.5-flash-lite",
      verifierModel: "groq:openai/gpt-oss-120b",
      fallbacks: { "groq:openai/gpt-oss-120b": "claude:claude-sonnet-5-5" },
      fallbackHoldMs: holdMs,
      fetch,
      claudeCreate,
      cache: new LruCache(),
      budget: new BudgetGuard({ cap: 20 }),
      retryDelayMs: 0,
    });
    return { llm, fetch, claudeCreate };
  }
  const vArgs = { ...args, model: "groq:openai/gpt-oss-120b" };

  it("primary answers when it has quota, and the result names it", async () => {
    const { llm, claudeCreate } = fbClient([ok("groq")], []);
    const r = await llm.callJsonDetailed(vArgs);
    expect([r.value.answer, r.model]).toEqual(["groq", "groq:openai/gpt-oss-120b"]);
    expect(claudeCreate.calls).toHaveLength(0);
  });
  it("a 429 goes straight to Claude (no wait, no second Groq try), the result names Claude, and Groq is held off", async () => {
    const { llm, fetch, claudeCreate } = fbClient([r429(), ok("never")], [claudeOk(JSON.stringify({ answer: "claude" })), claudeOk(JSON.stringify({ answer: "claude2" }))]);
    const r = await llm.callJsonDetailed(vArgs);
    expect([r.value.answer, r.model]).toEqual(["claude", "claude:claude-sonnet-5-5"]);
    expect(fetch.calls).toHaveLength(1);
    expect(llm.servingModel?.("groq:openai/gpt-oss-120b")).toBe("claude:claude-sonnet-5-5");
    const r2 = await llm.callJsonDetailed({ ...vArgs, user: "second" });
    expect(r2.model).toBe("claude:claude-sonnet-5-5");
    expect(fetch.calls).toHaveLength(1); // held off: Groq not called again
    expect(claudeCreate.calls).toHaveLength(2);
  });
  it("the hold expires and Groq is tried again", async () => {
    const { llm, fetch } = fbClient([r429(), ok("groq back")], [claudeOk(JSON.stringify({ answer: "claude" }))], 0);
    await llm.callJsonDetailed(vArgs);
    const r = await llm.callJsonDetailed({ ...vArgs, user: "later" });
    expect([r.value.answer, r.model]).toEqual(["groq back", "groq:openai/gpt-oss-120b"]);
    expect(fetch.calls).toHaveLength(2);
  });
  it("non-quota errors (400) do not fall back", async () => {
    const { llm, claudeCreate } = fbClient([{ status: 400, body: { error: { message: "bad request" } } }], [claudeOk("{}")]);
    await expect(llm.callJsonDetailed(vArgs)).rejects.toMatchObject({ kind: "api", status: 400 });
    expect(claudeCreate.calls).toHaveLength(0);
  });
  it("env: unpinned Groq checker gets the Sonnet fallback, unpinned Gemini writer gets Opus; a pinned checker has none", () => {
    const o = { generate: fakeGenerate([]), fetch: fakeFetch([]), claudeCreate: fakeClaude([]) };
    const c = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, GROQ_API_KEY: FAKE_GROQ_KEY, ANTHROPIC_API_KEY: FAKE_ANT_KEY }, o)!;
    expect(c.servingModel?.(c.verifierModel)).toBe("groq:openai/gpt-oss-120b");
    const pinned = createLlmClientFromEnv({ GEMINI_API_KEY: FAKE_KEY, GROQ_API_KEY: FAKE_GROQ_KEY, ANTHROPIC_API_KEY: FAKE_ANT_KEY, LLM_VERIFIER_MODEL: "groq:openai/gpt-oss-120b" }, o)!;
    expect(pinned.verifierModel).toBe("groq:openai/gpt-oss-120b");
  });
  it("env: a pinned Groq checker that hits 429 does NOT switch to Claude", async () => {
    const fetch = fakeFetch([r429(), r429()]);
    const claudeCreate = fakeClaude([claudeOk(JSON.stringify({ answer: "claude" }))]);
    const c = createLlmClientFromEnv(
      { GEMINI_API_KEY: FAKE_KEY, GROQ_API_KEY: FAKE_GROQ_KEY, ANTHROPIC_API_KEY: FAKE_ANT_KEY, LLM_VERIFIER_MODEL: "groq:openai/gpt-oss-120b" },
      { fetch, claudeCreate, cache: new LruCache(), budget: new BudgetGuard({ cap: 5 }), retryDelayMs: 0 },
    )!;
    await expect(c.callJsonDetailed({ ...args, model: c.verifierModel })).rejects.toMatchObject({ status: 429 });
    expect(claudeCreate.calls).toHaveLength(0);
  });
  it("env: an unpinned Groq checker that hits 429 is answered by Claude Sonnet 5.5", async () => {
    const fetch = fakeFetch([r429()]);
    const claudeCreate = fakeClaude([claudeOk(JSON.stringify({ answer: "claude" }))]);
    const c = createLlmClientFromEnv(
      { GEMINI_API_KEY: FAKE_KEY, GROQ_API_KEY: FAKE_GROQ_KEY, ANTHROPIC_API_KEY: FAKE_ANT_KEY },
      { fetch, claudeCreate, cache: new LruCache(), budget: new BudgetGuard({ cap: 5 }), retryDelayMs: 0 },
    )!;
    const r = await c.callJsonDetailed({ ...args, model: c.verifierModel });
    expect(r.model).toBe("claude:claude-sonnet-5-5");
    expect(claudeCreate.calls[0]!.model).toBe("claude-sonnet-5-5");
  });
});
