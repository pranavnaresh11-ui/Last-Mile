// A-010: model checks, runGate, compose loop and the model-dependent must-fail cases of BUILD_SPEC 11.6 (8 and 9).
// The LLM is a scripted fake keyed by call name. TEST-ONLY Vietnamese fixture (see gate.rules.test.ts).
import { describe, expect, it } from "vitest";
import type { AlertFacts, Glossary, LanguageConfig } from "@/contracts";
import {
  composeFromTemplate,
  composeLoop,
  MODEL_FAILED_REASON,
  MODEL_RATE_LIMITED_REASON,
  composerLimit,
  factNegation,
  factTime,
  runGate,
  templateSlots,
  type ContentBundle,
  type GateDeps,
  type GateInput,
} from "@/core/gate";
import { LlmError, type CallJsonArgs, type LlmClient } from "@/core/llm";

const SRC = "FCC template";
const VI: LanguageConfig = {
  code: "vi",
  name: "Vietnamese",
  nativeName: "Tiếng Việt",
  script: "Latin",
  ttsLang: "vi-VN",
  fccTemplateLanguage: true,
  negationMarkers: [
    { text: "không", source: SRC },
    { text: "đừng", source: SRC },
  ],
  directionPairs: [{ id: "higher_lower", a: { en: ["higher", "higher ground"], target: ["cao"] }, b: { en: ["lower", "lower ground"], target: ["thấp"] }, source: SRC }],
  amPm: { am: ["sáng", "SA"], pm: ["tối", "chiều", "CH"], source: SRC },
  nativeDigits: null,
};
const GLOSSARY: Glossary = {
  code: "vi",
  entries: [{ key: "flash_flood", category: "hazard", en: ["flash flood"], target: "lũ quét", variants: [], source: SRC, status: "sourced" }],
};
const CONTENT: ContentBundle = { language: VI, glossary: GLOSSARY, mustPreserve: null };

const SOURCE = "Flash Flood Warning for Queens County until 11:45 PM EDT. Move to higher ground now. Do not drive through flooded roads.";
const CLEAN = "CẢNH BÁO LŨ QUÉT tại Queens County cho đến 11:45 tối EDT. Hãy di chuyển lên vùng đất cao ngay. Không lái xe qua đường bị ngập lụt.";
const NO_NEG = "CẢNH BÁO LŨ QUÉT tại Queens County cho đến 11:45 tối EDT. Hãy di chuyển lên vùng đất cao ngay. Lái xe qua đường bị ngập lụt.";

const FACTS: AlertFacts = {
  hazard: "flash flood",
  locations: ["Queens County"],
  actions: [
    { verb: "move", object: "higher ground", negated: false },
    { verb: "drive", object: "through flooded roads", negated: true },
  ],
  directions: ["higher ground"],
  times: ["until 11:45 PM EDT"],
  numbers: ["11:45"],
};
const GOOD_BACK = "FLASH FLOOD WARNING in Queens County until 11:45 PM EDT. Move to higher ground now. Do not drive through flooded roads.";

const item = (match: boolean, reason = match ? "Same meaning." : "Different meaning.") => ({ match, reason });
const ALL_MATCH = {
  protective_action: item(true),
  direction: item(true),
  location: item(true),
  hazard: item(true),
  no_added_instruction: { ...item(true), added: [] as string[] },
};

type Handler = (args: CallJsonArgs<unknown>) => unknown;
function fakeLlm(handlers: Record<string, Handler | unknown>): LlmClient & { calls: CallJsonArgs<unknown>[] } {
  const calls: CallJsonArgs<unknown>[] = [];
  const callJsonDetailed = async <T,>(args: CallJsonArgs<T>) => {
    calls.push(args as CallJsonArgs<unknown>);
    const h = handlers[args.toolName];
    if (h === undefined) throw new LlmError("api", `no fake for ${args.toolName}`);
    const v = typeof h === "function" ? (h as Handler)(args as CallJsonArgs<unknown>) : h;
    if (v instanceof Error) throw v;
    return { value: args.schema.parse(v), cached: false, model: args.model };
  };
  return {
    generatorModel: "fake-gen",
    verifierModel: "fake-ver",
    calls,
    callJsonDetailed,
    callJson: async (a) => (await callJsonDetailed(a)).value,
  };
}

const backOf = (text: string, facts: AlertFacts = FACTS, extra: Partial<{ language_ok: boolean; uncertainties: string[] }> = {}) => ({
  language_ok: true,
  back_translation: text,
  facts,
  uncertainties: [],
  ...extra,
});

function input(candidateText: string, over: Partial<GateInput> = {}): GateInput {
  return {
    candidateText,
    languageCode: "vi",
    format: "wea360",
    source: { text: SOURCE, facts: FACTS, alertTypeKey: "flash_flood_warning", factsModelId: "fake-ver" },
    alertId: null,
    alertVersion: null,
    runModelChecks: true,
    generatorModelId: null,
    ...over,
  };
}
const deps = (llm: LlmClient | null): GateDeps => ({ llm, content: CONTENT, now: () => new Date("2026-12-13T07:00:00Z") });
const statusOf = (r: { checks: { id: string; status: string }[] }, id: string) => r.checks.find((c) => c.id === id)?.status;

describe("runGate with model checks", () => {
  it("passes a clean candidate when every model check passes", async () => {
    const llm = fakeLlm({ back_translate: backOf(GOOD_BACK), compare_facts: ALL_MATCH });
    const r = await runGate(input(CLEAN), deps(llm));
    expect(r.checks.filter((c) => c.status === "fail")).toEqual([]);
    expect(r.status).toBe("passed_automated");
    expect(r.modelIds).toEqual({ generator: null, verifier: "fake-ver", extractor: "fake-ver" });
    expect(r.backTranslation).toBe(GOOD_BACK);
  });

  it("must-fail 8: with llm null, a perfect candidate is needs_human, never passed", async () => {
    const r = await runGate(input(CLEAN), deps(null));
    expect(r.status).toBe("needs_human");
    expect(r.rulesOnlyStatus).toBe("passed_automated");
    expect(r.checks.filter((c) => c.layer === "model").every((c) => c.status === "skip" && c.reason === "model check unavailable (no API key)")).toBe(true);
  });

  it("must-fail 9: comparator says an instruction was added -> failed", async () => {
    const llm = fakeLlm({
      back_translate: backOf(GOOD_BACK),
      compare_facts: { ...ALL_MATCH, no_added_instruction: { match: false, reason: "The message adds 'stay indoors', which the original does not say.", added: ["stay indoors"] } },
    });
    const r = await runGate(input(CLEAN), deps(llm));
    expect(statusOf(r, "no_added_instruction")).toBe("fail");
    expect(r.status).toBe("failed");
  });

  it("the back-translation call never sees the source; the comparator sees only facts", async () => {
    const llm = fakeLlm({ back_translate: backOf(GOOD_BACK), compare_facts: ALL_MATCH });
    await runGate(input(CLEAN), deps(llm));
    const bt = llm.calls.find((c) => c.toolName === "back_translate")!;
    expect(bt.model).toBe("fake-ver");
    expect(bt.system + bt.user).not.toContain("Queens County until 11:45 PM");
    expect(bt.system + bt.user).not.toContain("Do not drive through flooded roads");
    expect(bt.user).toContain(CLEAN);
    const cmp = llm.calls.find((c) => c.toolName === "compare_facts")!;
    expect(cmp.user).not.toContain(CLEAN);
    expect(cmp.user).not.toContain(SOURCE);
    expect(cmp.user).toContain("SOURCE FACTS");
  });

  it("a dropped negation in the back-translation fails fact_negation", async () => {
    const backFacts = { ...FACTS, actions: [FACTS.actions[0]!, { verb: "drive", object: "through flooded roads", negated: false }] };
    const llm = fakeLlm({ back_translate: backOf(GOOD_BACK.replace("Do not drive", "Drive"), backFacts), compare_facts: ALL_MATCH });
    const r = await runGate(input(NO_NEG), deps(llm));
    expect(statusOf(r, "fact_negation")).toBe("fail");
    expect(r.checks.find((c) => c.id === "fact_negation")!.reason).toBe('In the back-translation, the instruction "drive through flooded roads" is no longer negated.');
    expect(r.status).toBe("failed");
  });

  it("language_ok false fails back_translation", async () => {
    const llm = fakeLlm({ back_translate: backOf("unreadable", FACTS, { language_ok: false }) });
    const r = await runGate(input(CLEAN), deps(llm));
    expect(statusOf(r, "back_translation")).toBe("fail");
    expect(r.status).toBe("failed");
  });

  it("uncertainties make back_translation a warn without blocking", async () => {
    const llm = fakeLlm({ back_translate: backOf(GOOD_BACK, FACTS, { uncertainties: ["vùng đất"] }), compare_facts: ALL_MATCH });
    const r = await runGate(input(CLEAN), deps(llm));
    expect(statusOf(r, "back_translation")).toBe("warn");
    expect(r.status).toBe("passed_automated");
  });

  it("a model call that fails skips the model rows and blocks a pass", async () => {
    const llm = fakeLlm({ back_translate: new LlmError("network", "down") });
    const r = await runGate(input(CLEAN), deps(llm));
    expect(r.checks.filter((c) => c.layer === "model").every((c) => c.status === "skip" && c.reason === MODEL_FAILED_REASON)).toBe(true);
    expect(r.status).toBe("needs_human");
    expect(r.modelIds.verifier).toBeNull();
  });

  it("no source facts -> model rows skipped, needs_human", async () => {
    const llm = fakeLlm({});
    const r = await runGate(input(CLEAN, { source: { text: SOURCE, facts: null, alertTypeKey: null } }), deps(llm));
    expect(r.status).toBe("needs_human");
    expect(llm.calls).toHaveLength(0);
  });
});

describe("deterministic fact comparisons", () => {
  it("fact_time catches AM/PM flips and missing times", () => {
    expect(factTime(SOURCE, GOOD_BACK).status).toBe("pass");
    expect(factTime(SOURCE, GOOD_BACK.replace("11:45 PM", "11:45 AM")).status).toBe("fail");
    expect(factTime(SOURCE, GOOD_BACK.replace("11:45 PM", "10:45 PM")).status).toBe("fail");
    expect(factTime(SOURCE, GOOD_BACK.replace("11:45 PM", "23:45")).status).toBe("pass");
    expect(factTime("Until 1130 PM EDT. Move to higher ground.", "until 11:30 PM EDT. Go higher.").status).toBe("pass");
  });
  it("fact_negation passes when the source has none", () => {
    const f = { ...FACTS, actions: [FACTS.actions[0]!] };
    expect(factNegation(f, f).status).toBe("pass");
  });
});

describe("compose loop (12.6)", () => {
  const composeInput = { composeSource: SOURCE, alertTypeKey: "flash_flood_warning", alertId: null, alertVersion: null, languageCode: "vi", format: "wea360" as const, sourceFacts: FACTS };
  const draft = (text: string, extra: Partial<{ cannot_fit: boolean; reason: string | null }> = {}) => ({ text, cannot_fit: false, reason: null, kept: ["protective_action", "hazard"], dropped: [], ...extra });

  it("retries with the failed-check reasons and stops at the first pass", async () => {
    const drafts = [draft(NO_NEG), draft(CLEAN)];
    const llm = fakeLlm({
      compose_message: () => drafts.shift(),
      back_translate: (a: CallJsonArgs<unknown>) =>
        a.user.includes(NO_NEG)
          ? backOf(GOOD_BACK.replace("Do not drive", "Drive"), { ...FACTS, actions: [FACTS.actions[0]!, { verb: "drive", object: "through flooded roads", negated: false }] })
          : backOf(GOOD_BACK),
      compare_facts: ALL_MATCH,
    });
    const r = await composeLoop(composeInput, deps(llm));
    expect(r.attempts).toHaveLength(2);
    expect(r.attempts[0]!.gate.status).toBe("failed");
    expect(r.attempts[1]!.feedbackGiven.length).toBeGreaterThan(0);
    const retryPrompt = llm.calls.filter((c) => c.toolName === "compose_message")[1]!.user;
    expect(retryPrompt).toContain("YOUR PREVIOUS DRAFT FAILED THESE CHECKS");
    expect(retryPrompt).toContain(NO_NEG);
    expect(r.status).toBe("passed_automated");
    expect(r.final.modelIds.generator).toBe("fake-gen");
  });

  it("stops after 3 attempts and reports the last honest status", async () => {
    const llm = fakeLlm({
      compose_message: draft(NO_NEG),
      back_translate: backOf(GOOD_BACK.replace("Do not drive", "Drive"), { ...FACTS, actions: [FACTS.actions[0]!] }),
      compare_facts: ALL_MATCH,
    });
    const r = await composeLoop(composeInput, deps(llm));
    expect(r.attempts).toHaveLength(3);
    expect(r.status).toBe("failed");
  });

  it("cannot_fit stops with needs_human and the reason as note", async () => {
    const llm = fakeLlm({ compose_message: draft("", { cannot_fit: true, reason: "Action and hazard need 120 characters." }), back_translate: backOf(""), compare_facts: ALL_MATCH });
    const r = await composeLoop({ ...composeInput, format: "wea90" }, deps(llm));
    expect(r.status).toBe("needs_human");
    expect(r.note).toBe("Action and hazard need 120 characters.");
  });

  it("a source with no instruction is needs_human with no generation", async () => {
    const llm = fakeLlm({});
    const r = await composeLoop({ ...composeInput, composeSource: "A flash flood warning is in effect for Queens County.", sourceFacts: { ...FACTS, actions: [] } }, deps(llm));
    expect(r.status).toBe("needs_human");
    expect(r.attempts).toHaveLength(0);
    expect(llm.calls).toHaveLength(0);
    expect(r.final.checks.find((c) => c.id === "char_limit")?.status).toBe("pass");
  });

  it("without a model client it returns needs_human and makes no draft", async () => {
    const r = await composeLoop(composeInput, deps(null));
    expect(r.status).toBe("needs_human");
    expect(r.final.candidateText).toBe("");
  });

  it("stops early when model checks are unavailable (needs_human)", async () => {
    const llm = fakeLlm({ compose_message: draft(CLEAN), back_translate: new LlmError("network", "down") });
    const r = await composeLoop(composeInput, deps(llm));
    expect(r.attempts).toHaveLength(1);
    expect(r.status).toBe("needs_human");
  });
});

describe("FCC template translator", () => {
  it("fills slots from the source and runs the gate once", async () => {
    const slots = templateSlots(SOURCE, FACTS, "NWS New York NY");
    expect(slots).toEqual({ "SENDING AGENCY": "NWS New York NY", LOCATION: "Queens County", TIME: "11:45 PM EDT" });
    const llm = fakeLlm({ back_translate: backOf(GOOD_BACK), compare_facts: ALL_MATCH });
    const r = await composeFromTemplate(
      { composeSource: SOURCE, alertTypeKey: "flash_flood_warning", alertId: null, alertVersion: null, languageCode: "vi", format: "wea360" },
      CLEAN,
      deps(llm),
      FACTS,
    );
    expect(r.translator).toBe("fcc_template");
    expect(r.attempts).toHaveLength(1);
    expect(llm.calls.some((c) => c.toolName === "compose_message")).toBe(false);
  });
});

describe("composer length rule", () => {
  it("turns segments and seconds into countable units", () => {
    expect(composerLimit("wea360", "Bengali")).toMatchObject({ limit: 360, unit: "characters" });
    expect(composerLimit("sms", "Bengali")).toMatchObject({ limit: 134, unit: "characters" });
    expect(composerLimit("sms", "Latin")).toMatchObject({ limit: 306 });
    expect(composerLimit("radio", "Latin")).toMatchObject({ limit: 75, unit: "words" });
  });
});

describe("fact_negation names the lost prohibition", () => {
  it("matches 'attempt to travel' with 'travel' and reports the other one", () => {
    const src = { ...FACTS, actions: [{ verb: "attempt", object: "to travel", negated: true }, { verb: "drive", object: "into flood water", negated: true }] };
    const back = { ...FACTS, actions: [{ verb: "travel", object: null, negated: true }] };
    expect(factNegation(src, back).reason).toBe('In the back-translation, the instruction "drive into flood water" is no longer negated.');
  });
});

describe("model failure reasons (Lane B 04:50 audit)", () => {
  it("a 429 from the checker gets its own rate-limit reason; other failures say no answer", async () => {
    const limited = await runGate(input(CLEAN), deps(fakeLlm({ back_translate: new LlmError("api", "slow down", 429) })));
    const rows = limited.checks.filter((c) => c.layer === "model");
    expect(rows.every((c) => c.status === "skip" && c.reason === MODEL_RATE_LIMITED_REASON)).toBe(true);
    expect(MODEL_RATE_LIMITED_REASON).toMatch(/HTTP 429.*not counted as a pass/);
    expect(MODEL_FAILED_REASON).toMatch(/not counted as a pass/);
    expect(limited.status).toBe("needs_human");
  });
});
