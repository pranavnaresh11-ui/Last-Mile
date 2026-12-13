// R-B-4 items 1-2: deterministic hazard equivalence and per-fact match status.
// Uses the real sourced Bengali glossary and language config from content/ (read only).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GateResultSchema, GlossarySchema, LanguageConfigSchema, type AlertFacts } from "@/contracts";
import { computeFactMatches, decideHazard, runGate, type ContentBundle, type FactMatchInputs, type GateInput } from "@/core/gate";
import { LlmError, type CallJsonArgs, type LlmClient } from "@/core/llm";
import { DETERMINISTIC_HAZARD } from "@/core/gate/model";

const readJson = (p: string): unknown => JSON.parse(fs.readFileSync(path.join(process.cwd(), p), "utf8"));
const BN: ContentBundle = {
  language: LanguageConfigSchema.parse(readJson("content/languages/bn.json")),
  glossary: GlossarySchema.parse(readJson("content/glossary/bn.json")),
  mustPreserve: null,
};
const NO_GLOSSARY: ContentBundle = { language: BN.language, glossary: null, mustPreserve: null };
// Bengali text using the sourced flash_flood variant "হঠাৎ বন্যা" (content/glossary/bn.json).
const BN_VARIANT_TEXT = "জরুরি সতর্কতা: New York City Metro-এ হঠাৎ বন্যা। অবিলম্বে উঁচু স্থানে যান! 1130 PM EDT পর্যন্ত।";
const BN_NO_TERM_TEXT = "জরুরি সতর্কতা: New York City Metro। অবিলম্বে উঁচু স্থানে যান! 1130 PM EDT পর্যন্ত।";

describe("decideHazard (R-B-4 item 1)", () => {
  it('"flash flood" vs "flash flood" passes as exact', () => {
    expect(decideHazard("flash flood", "flash flood", BN_VARIANT_TEXT, BN)).toMatchObject({ status: "pass", rule: "exact" });
    expect(decideHazard("Flash Flood Emergency", " flash flood emergency ", "", NO_GLOSSARY)).toMatchObject({ status: "pass", rule: "exact" });
  });

  it("two English terms of the same sourced glossary entry pass", () => {
    // bn.json flash_flood.en = ["flash flood", "flash flooding"]
    const d = decideHazard("flash flood", "flash flooding", BN_NO_TERM_TEXT, BN);
    expect(d).toMatchObject({ status: "pass", rule: "same_glossary_entry" });
    expect(d!.reason).toContain("not by the model");
  });

  it('"sudden flood" passes when the text uses a sourced rendering of flash flood (the wea360 / wea90 flip)', () => {
    const d = decideHazard("flash flood", "sudden flood", BN_VARIANT_TEXT, BN);
    expect(d).toMatchObject({ status: "pass", rule: "approved_term_in_text" });
    expect(d!.reason).toContain("হঠাৎ বন্যা");
    // Same decision for every format: it depends on the text and the glossary, not on the model.
    expect(decideHazard("flash flood emergency", "sudden flood emergency", BN_VARIANT_TEXT, BN)).toMatchObject({ status: "pass" });
  });

  it("defers to the model when the data does not settle it", () => {
    expect(decideHazard("flash flood", "sudden flood", BN_NO_TERM_TEXT, BN)).toBeNull(); // no approved term in the text
    expect(decideHazard("flash flood", "sudden flood", BN_VARIANT_TEXT, NO_GLOSSARY)).toBeNull(); // no glossary
    expect(decideHazard("flash flood", "flood", BN_NO_TERM_TEXT, BN)).toBeNull(); // less specific: not settled
    expect(decideHazard("flash flood emergency", "flash flood emergency warning", BN_VARIANT_TEXT, BN)).toBeNull(); // added level
    expect(decideHazard("flash flood", "", BN_VARIANT_TEXT, BN)).toBeNull();
  });

  it("a more specific sourced hazard of the same family passes", () => {
    expect(decideHazard("flood", "flash flood", BN_NO_TERM_TEXT, BN)).toMatchObject({ status: "pass", rule: "family_more_specific" });
  });

  it('"flood warning" vs "flood watch" fails on the alert level', () => {
    const d = decideHazard("flood warning", "flood watch", BN_VARIANT_TEXT, BN);
    expect(d).toMatchObject({ status: "fail", rule: "different_level" });
    expect(d!.reason).toContain("watch");
  });

  it('"flash flood emergency" vs "flash flood" fails: the emergency level is dropped', () => {
    const d = decideHazard("flash flood emergency", "flash flood", BN_VARIANT_TEXT, BN);
    expect(d).toMatchObject({ status: "fail", rule: "different_level" });
    expect(d!.reason).toContain('drops the alert level "emergency"');
    // Even with no glossary at all.
    expect(decideHazard("flash flood emergency", "flash flood", "", NO_GLOSSARY)).toMatchObject({ status: "fail", rule: "different_level" });
  });

  it("two sourced hazards of different families fail (flood vs tornado)", () => {
    expect(decideHazard("flash flood", "tornado", BN_VARIANT_TEXT, BN)).toMatchObject({ status: "fail", rule: "different_hazard" });
    expect(decideHazard("flood warning", "tornado warning", BN_VARIANT_TEXT, BN)).toMatchObject({ status: "fail", rule: "different_hazard" });
    expect(decideHazard("flash flood", "tornado", "", NO_GLOSSARY)).toBeNull(); // unsourced: the model decides
  });
});

const FACTS: AlertFacts = {
  hazard: "flash flood emergency",
  locations: ["New York City Metro"],
  actions: [
    { verb: "move", object: "higher ground", negated: false },
    { verb: "drive", object: "into flood water", negated: true },
  ],
  directions: ["higher ground"],
  times: ["Until 1130 PM EDT"],
  numbers: ["1130"],
};
const item = (match: boolean) => ({ match, reason: match ? "Same meaning." : "Different meaning." });
const ALL_MATCH = {
  protective_action: item(true),
  direction: item(true),
  location: item(true),
  hazard: item(true),
  no_added_instruction: { ...item(true), added: [] as string[] },
};
const base = (over: Partial<FactMatchInputs> = {}): FactMatchInputs => ({
  source: FACTS,
  back: FACTS,
  comparator: ALL_MATCH,
  hazard: null,
  negationOk: true,
  timeOk: true,
  numbersOk: true,
  ...over,
});
const of = (m: ReturnType<typeof computeFactMatches>, category: string) => m.filter((x) => x.category === category);

describe("computeFactMatches (R-B-4 item 2)", () => {
  it('"1130 PM EDT" in source and back-translation is exact, in any clock spelling', () => {
    const same = computeFactMatches(base({ source: { ...FACTS, times: ["1130 PM EDT"] }, back: { ...FACTS, times: ["1130 PM EDT"] } }));
    expect(of(same, "time")).toEqual([{ category: "time", source: "1130 PM EDT", back: "1130 PM EDT", status: "exact" }]);
    const spelled = computeFactMatches(base({ back: { ...FACTS, times: ["until 11:30 PM EDT"], numbers: ["11:30"] } }));
    expect(of(spelled, "time")[0]).toMatchObject({ back: "until 11:30 PM EDT", status: "exact" });
    expect(of(spelled, "number")[0]).toMatchObject({ source: "1130", back: "11:30", status: "exact" });
    // A different meridiem is not exact.
    const am = computeFactMatches(base({ back: { ...FACTS, times: ["until 11:30 AM EDT"] }, timeOk: false }));
    expect(of(am, "time")[0]).toMatchObject({ status: "mismatch", back: null });
  });

  it("lists one entry per source fact in order: hazard, locations, actions, directions, times, numbers", () => {
    const m = computeFactMatches(base());
    expect(m.map((x) => x.category)).toEqual(["hazard", "location", "action", "action", "direction", "time", "number"]);
    expect(m.every((x) => x.status === "exact")).toBe(true);
    expect(m[3]).toMatchObject({ source: "do not drive into flood water", back: "do not drive into flood water" });
  });

  it("accepted_paraphrase needs the category's check to have matched; otherwise mismatch", () => {
    const back: AlertFacts = { ...FACTS, hazard: "sudden flood emergency", locations: ["NYC Metro area"], directions: ["high ground"] };
    const ok = computeFactMatches(base({ back }));
    expect(of(ok, "hazard")[0]).toMatchObject({ back: "sudden flood emergency", status: "accepted_paraphrase" });
    expect(of(ok, "location")[0]).toMatchObject({ back: "NYC Metro area", status: "accepted_paraphrase" });
    expect(of(ok, "direction")[0]).toMatchObject({ back: "high ground", status: "accepted_paraphrase" });

    const noCmp = computeFactMatches(base({ back, comparator: null }));
    expect(of(noCmp, "location")[0]!.status).toBe("mismatch");
    expect(of(noCmp, "hazard")[0]!.status).toBe("mismatch");
  });

  it("the deterministic hazard decision overrides the comparator item", () => {
    const back: AlertFacts = { ...FACTS, hazard: "sudden flood emergency" };
    const accepted = computeFactMatches(base({ back, comparator: { ...ALL_MATCH, hazard: item(false) }, hazard: { status: "pass", rule: "approved_term_in_text", reason: "" } }));
    expect(of(accepted, "hazard")[0]!.status).toBe("accepted_paraphrase");
    const rejected = computeFactMatches(base({ back: { ...FACTS, hazard: "flash flood" }, hazard: { status: "fail", rule: "different_level", reason: "" } }));
    expect(of(rejected, "hazard")[0]!.status).toBe("mismatch");
  });

  it("a negated action is only accepted when fact_negation passed", () => {
    const back: AlertFacts = { ...FACTS, actions: [FACTS.actions[0]!, { verb: "drive", object: "through flood water", negated: true }] };
    expect(of(computeFactMatches(base({ back })), "action")[1]!.status).toBe("accepted_paraphrase");
    expect(of(computeFactMatches(base({ back, negationOk: false })), "action")[1]!.status).toBe("mismatch");
  });
});

// ---------- through runGate ----------

type Handler = (args: CallJsonArgs<unknown>) => unknown;
function fakeLlm(handlers: Record<string, Handler | unknown>): LlmClient {
  const callJsonDetailed = async <T,>(args: CallJsonArgs<T>) => {
    const h = handlers[args.toolName];
    if (h === undefined) throw new LlmError("api", `no fake for ${args.toolName}`);
    const v = typeof h === "function" ? (h as Handler)(args as CallJsonArgs<unknown>) : h;
    return { value: args.schema.parse(v), cached: false, model: args.model };
  };
  return { generatorModel: "fake-gen", verifierModel: "fake-ver", callJsonDetailed, callJson: async (a) => (await callJsonDetailed(a)).value };
}

const SOURCE = "FLASH FLOOD EMERGENCY for New York City Metro until 1130 PM EDT. Move to higher ground now. Do not drive into flood water.";
const BACK = "Flash flood emergency in New York City Metro until 1130 PM EDT. Move to higher ground now. Do not drive into flood water.";
const input = (candidateText: string, facts: AlertFacts = FACTS): GateInput => ({
  candidateText,
  languageCode: "bn",
  format: "wea90",
  source: { text: SOURCE, facts, alertTypeKey: "flash_flood_emergency", factsModelId: "fake-ver" },
  alertId: null,
  alertVersion: null,
  runModelChecks: true,
  generatorModelId: null,
});
const backOf = (facts: AlertFacts) => ({ language_ok: true, back_translation: BACK, facts, uncertainties: [] });
const deps = (llm: LlmClient) => ({ llm, content: BN, now: () => new Date("2026-12-13T07:00:00Z") });

// Runs only while the deterministic hazard verdict is switched on (R-A-5; off to match the B-009 numbers).
describe.skipIf(!DETERMINISTIC_HAZARD)("fact_hazard in runGate", () => {
  it("passes deterministically when the comparator rejects an approved glossary variant", async () => {
    const llm = fakeLlm({ back_translate: backOf({ ...FACTS, hazard: "sudden flood emergency" }), compare_facts: { ...ALL_MATCH, hazard: item(false) } });
    const r = await runGate(input(BN_VARIANT_TEXT), deps(llm));
    const row = r.checks.find((c) => c.id === "fact_hazard")!;
    expect(row.status).toBe("pass");
    expect(row.detail).toMatchObject({ deterministic: true, rule: "approved_term_in_text", modelStatus: "fail" });
    expect(r.factMatches?.find((m) => m.category === "hazard")).toMatchObject({ status: "accepted_paraphrase", back: "sudden flood emergency" });
    expect(r.factMatches?.find((m) => m.category === "time")).toMatchObject({ source: "Until 1130 PM EDT", status: "exact" });
    // The new field validates against the contract.
    expect(GateResultSchema.safeParse({ ...r, token: null, cached: false, precomputed: false }).success).toBe(true);
  });

  it("fails deterministically on a dropped level even when the comparator says match", async () => {
    const llm = fakeLlm({ back_translate: backOf({ ...FACTS, hazard: "flash flood" }), compare_facts: ALL_MATCH });
    const r = await runGate(input(BN_VARIANT_TEXT), deps(llm));
    const row = r.checks.find((c) => c.id === "fact_hazard")!;
    expect(row.status).toBe("fail");
    expect(row.detail).toMatchObject({ rule: "different_level", modelStatus: "pass" });
    expect(r.status).toBe("failed");
  });

  it("keeps the model's verdict when the data does not settle it", async () => {
    const llm = fakeLlm({ back_translate: backOf({ ...FACTS, hazard: "flash flood emergency warning" }), compare_facts: ALL_MATCH });
    const r = await runGate(input(BN_VARIANT_TEXT), deps(llm));
    const row = r.checks.find((c) => c.id === "fact_hazard")!;
    expect(row).toMatchObject({ status: "pass", reason: "Same meaning." });
    expect(row.detail).toBeUndefined();
  });

  it("has no factMatches when the model checks did not run", async () => {
    const r = await runGate({ ...input(BN_VARIANT_TEXT), runModelChecks: false }, deps(fakeLlm({})));
    expect(r.factMatches).toBeUndefined();
  });
});
