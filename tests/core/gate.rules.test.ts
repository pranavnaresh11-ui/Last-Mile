// A-008 rule checks and the must-fail cases of BUILD_SPEC 11.6 (1 to 8; case 9 needs the model layer, A-010).
//
// TEST-ONLY DATA: the Vietnamese fixture below is built in this test from the wording of the FCC Vietnamese
// Flash Flood Warning template (data/fcc/templates.json) for test purposes only. It is not used by the app,
// which reads human-sourced content/ files.
import { describe, expect, it } from "vitest";
import type { CheckResult, Glossary, LanguageConfig, MustPreserve } from "@/contracts";
import {
  decideStatus,
  hashText,
  parseTimes,
  rulesOnlyStatus,
  runRuleChecks,
  runSourceChecks,
  sourceLocations,
  type ContentBundle,
  type GateInput,
} from "@/core/gate";

const SRC = "FCC template";

const VI: LanguageConfig = {
  code: "vi",
  name: "Vietnamese (test fixture)",
  nativeName: "Tiếng Việt",
  script: "Latin",
  ttsLang: "vi-VN",
  fccTemplateLanguage: true,
  negationMarkers: [
    { text: "không", source: SRC },
    { text: "đừng", source: SRC },
  ],
  directionPairs: [
    { id: "higher_lower", a: { en: ["higher", "higher ground"], target: ["cao"] }, b: { en: ["lower", "lower ground"], target: ["thấp"] }, source: SRC },
    { id: "north_south", a: { en: ["north"], target: ["bắc"] }, b: { en: ["south"], target: ["nam"] }, source: SRC },
  ],
  amPm: { am: ["sáng", "SA"], pm: ["tối", "chiều", "CH"], source: SRC },
  nativeDigits: null,
};

const VI_GLOSSARY: Glossary = {
  code: "vi",
  entries: [
    { key: "flash_flood", category: "hazard", en: ["flash flood"], target: "lũ quét", variants: [], source: SRC, status: "sourced" },
    { key: "flood", category: "hazard", en: ["flood", "flooded", "flooding"], target: "ngập lụt", variants: [], source: SRC, status: "sourced" },
    { key: "warning", category: "other", en: ["warning"], target: "cảnh báo", variants: [], source: SRC, status: "sourced" },
    { key: "unreviewed", category: "other", en: ["roads"], target: "đường xá", variants: [], source: SRC, status: "needsReview" },
  ],
};

const MUST_PRESERVE: MustPreserve = {
  source: "test fixture",
  alertTypes: {
    flash_flood_warning: [
      { itemId: "hazard_flash_flood", kind: "glossary", glossaryKey: "flash_flood", requiredWhen: "always" },
      { itemId: "do_not_drive", kind: "negation", requiredWhen: "sourceMentions", enTriggers: ["do not drive"] },
      { itemId: "expiry_time", kind: "time", requiredWhen: "always" },
      { itemId: "roads_term", kind: "glossary", glossaryKey: "unreviewed", requiredWhen: "always" },
    ],
  },
};

const CONTENT: ContentBundle = { language: VI, glossary: VI_GLOSSARY, mustPreserve: MUST_PRESERVE };

const SOURCE = "Flash Flood Warning for Queens County until 11:45 PM EDT. Move to higher ground now. Do not drive through flooded roads.";
const CLEAN = "CẢNH BÁO LŨ QUÉT tại Queens County cho đến 11:45 tối EDT. Hãy di chuyển lên vùng đất cao ngay. Không lái xe qua đường bị ngập lụt.";

function input(candidateText: string, source = SOURCE, over: Partial<GateInput> = {}): GateInput {
  return {
    candidateText,
    languageCode: "vi",
    format: "wea360",
    source: { text: source, facts: null, alertTypeKey: "flash_flood_warning" },
    alertId: null,
    alertVersion: null,
    runModelChecks: false,
    generatorModelId: null,
    ...over,
  };
}

function rules(candidate: string, source = SOURCE, content = CONTENT, over: Partial<GateInput> = {}) {
  return runRuleChecks(input(candidate, source, over), content);
}
const byId = (checks: CheckResult[], id: string) => checks.find((c) => c.id === id)!;
function statusOf(candidate: string, source = SOURCE) {
  const inp = input(candidate, source);
  return decideStatus([...runSourceChecks(inp), ...runRuleChecks(inp, CONTENT)]);
}

describe("clean candidate", () => {
  it("passes every rule check (encoding warns only because Vietnamese needs UCS-2)", () => {
    const checks = rules(CLEAN);
    for (const c of checks) {
      expect(c.reason.length).toBeGreaterThan(0);
      if (c.id === "encoding") expect(c.status).toBe("warn");
      else expect([c.id, c.status]).toEqual([c.id, "pass"]);
    }
    expect(rulesOnlyStatus([...runSourceChecks(input(CLEAN)), ...checks])).toBe("passed_automated");
  });

  it("every check carries its label and the rule layer", () => {
    for (const c of rules(CLEAN)) {
      expect(c.layer).toBe("rule");
      expect(c.label.length).toBeGreaterThan(0);
    }
  });
});

describe("must-fail cases (BUILD_SPEC 11.6)", () => {
  it("1. dropping the negation fails negation_marker and the gate", () => {
    const cand = CLEAN.replace("Không lái xe", "Lái xe");
    const c = byId(rules(cand), "negation_marker");
    expect(c.status).toBe("fail");
    expect(c.reason).toBe("The original says DO NOT DRIVE THROUGH FLOODED ROADS; this text has 0 negation word(s) and needs 1.");
    expect(byId(rules(cand), "must_preserve").status).toBe("fail");
    expect(statusOf(cand)).toBe("failed");
  });

  it('2. "higher ground" turned into "lower ground" fails polarity', () => {
    const c = byId(rules(CLEAN.replace("vùng đất cao", "vùng đất thấp")), "polarity");
    expect(c.status).toBe("fail");
    expect(c.reason).toBe('The original says "higher ground" but this text says the opposite ("thấp").');
  });

  it('3. "evacuate north" turned into "south" fails polarity', () => {
    const src = "Hurricane Warning for Queens County. Evacuate north now.";
    expect(byId(rules("Cảnh báo tại Queens County. Hãy di tản về phía bắc ngay.", src), "polarity").status).toBe("pass");
    const c = byId(rules("Cảnh báo tại Queens County. Hãy di tản về phía nam ngay.", src), "polarity");
    expect(c.status).toBe("fail");
    expect(c.reason).toContain('"north"');
  });

  it('4. "Queens County" replaced by "Kings County" fails location', () => {
    const c = byId(rules(CLEAN.replace("Queens County", "Kings County")), "location");
    expect(c.status).toBe("fail");
    expect(c.reason).toBe('The place "Queens County" from the original is missing.');
  });

  it('5. "11:45 PM" changed to "10:45 PM" fails times', () => {
    const checks = rules(CLEAN.replace("11:45", "10:45"));
    expect(byId(checks, "times").status).toBe("fail");
    expect(byId(checks, "times").reason).toBe("The time 11:45 PM is missing or changed.");
    expect(byId(checks, "numbers").status).toBe("fail");
  });

  it("6. a 361-character candidate fails char_limit for wea360", () => {
    const c = byId(rules("a".repeat(361)), "char_limit");
    expect(c.status).toBe("fail");
    expect(c.reason).toContain("This text is 361 characters; the limit for a 360-character phone alert is 360.");
    expect(byId(rules("a".repeat(360)), "char_limit").status).toBe("pass");
  });

  it("7. a source with no instruction gives needs_human", () => {
    const src = "Flash Flood Warning for Queens County until 11:45 PM EDT.";
    const s = runSourceChecks(input("x", src));
    expect(s[0]!.status).toBe("fail");
    expect(s[0]!.reason).toBe("This alert states no protective action. Last Mile will not invent one.");
    expect(statusOf("CẢNH BÁO LŨ QUÉT tại Queens County cho đến 11:45 tối.", src)).toBe("needs_human");
  });

  it("8. without model checks, a perfect candidate is never passed_automated", () => {
    expect(statusOf(CLEAN)).toBe("needs_human");
  });
});

describe("decideStatus order", () => {
  const mk = (id: CheckResult["id"], layer: CheckResult["layer"], status: CheckResult["status"]): CheckResult => ({
    id,
    layer,
    status,
    label: id,
    reason: id,
  });
  it("applies the five rules in order", () => {
    const model = mk("back_translation", "model", "pass");
    expect(decideStatus([mk("source_has_instruction", "source", "fail"), mk("numbers", "rule", "fail")])).toBe("needs_human");
    expect(decideStatus([mk("numbers", "rule", "fail"), model])).toBe("failed");
    expect(decideStatus([mk("numbers", "rule", "pass"), mk("fact_negation", "model", "skip")])).toBe("needs_human");
    expect(decideStatus([mk("times", "rule", "warn"), model])).toBe("needs_human");
    expect(decideStatus([mk("encoding", "rule", "warn"), model])).toBe("passed_automated");
    expect(rulesOnlyStatus([mk("numbers", "rule", "pass"), mk("fact_negation", "model", "skip")])).toBe("passed_automated");
  });
});

describe("rule details", () => {
  it("accepts the 24-hour form of a PM time without the PM word", () => {
    const checks = rules(CLEAN.replace("11:45 tối", "23:45"));
    expect(byId(checks, "times").status).toBe("pass");
    expect(byId(checks, "numbers").status).toBe("pass");
  });

  it("fails a PM time shown with the AM word", () => {
    expect(byId(rules(CLEAN.replace("11:45 tối", "11:45 sáng")), "times").status).toBe("fail");
  });

  it("warns (needs a human) when AM/PM words are not sourced", () => {
    const c = byId(rules(CLEAN, SOURCE, { ...CONTENT, language: { ...VI, amPm: null } }), "times");
    expect(c.status).toBe("warn");
    expect(c.reason).toBe("AM/PM words not yet sourced for this language.");
  });

  it('parses NWS-style "1130 PM" and matches 11:30 or 23:30', () => {
    const [t] = parseTimes("Until 1130 PM EDT.");
    expect(t).toMatchObject({ hour24: 23, minute: 30, meridiem: "pm" });
    const src = "Flash Flood Emergency for Queens County. Until 1130 PM EDT. Move to higher ground now!";
    expect(byId(rules("LŨ QUÉT tại Queens County. Cho đến 23:30. Hãy lên vùng đất cao!", src), "times").status).toBe("pass");
    expect(byId(rules("LŨ QUÉT tại Queens County. Cho đến 23:30. Hãy lên vùng đất cao!", src), "numbers").status).toBe("pass");
  });

  it("skips negation with the spec reason when no markers are sourced", () => {
    const c = byId(rules(CLEAN, SOURCE, { ...CONTENT, language: { ...VI, negationMarkers: [] } }), "negation_marker");
    expect(c.status).toBe("skip");
    expect(c.reason).toBe("Negation words not yet sourced for this language.");
  });

  it("does not let a shorter glossary trigger inside a longer one demand a second term", () => {
    // "Flash Flood" claims "flood", so only "lũ quét" is required for the hazard.
    const src = "Flash Flood Warning for Queens County. Move to higher ground.";
    expect(byId(rules("LŨ QUÉT tại Queens County. Hãy lên vùng đất cao.", src), "hazard_term").status).toBe("pass");
  });

  it("never uses needsReview glossary entries, and lists them as skipped in must_preserve", () => {
    const mp = byId(rules(CLEAN), "must_preserve");
    expect(mp.status).toBe("pass");
    expect(mp.detail?.skipped).toEqual([{ itemId: "roads_term", why: "glossary entry needs review" }]);
  });

  it("fails on hidden characters and allows ZWNJ/ZWJ only for scripts that need them", () => {
    expect(byId(rules(CLEAN.replace("tại", "t​ại")), "encoding").status).toBe("fail");
    expect(byId(rules(CLEAN.replace("tại", "t‌ại")), "encoding").status).toBe("fail");
    expect(byId(rules(`${CLEAN}�`), "encoding").reason).toMatch(/position \d+/);
    expect(byId(rules(`${CLEAN}\uD800`), "encoding").status).toBe("fail");
    const bn: LanguageConfig = { ...VI, code: "bn", script: "Bengali", amPm: null };
    expect(byId(rules("বন্যা‌র", SOURCE, { ...CONTENT, language: bn }), "encoding").status).not.toBe("fail");
  });

  it("checks the writing system, ignoring Latin names copied from the source", () => {
    const bn: LanguageConfig = { ...VI, code: "bn", script: "Bengali" };
    const content = { ...CONTENT, language: bn };
    expect(byId(rules("Queens County এলাকায় বন্যা সতর্কতা", SOURCE, content), "script").status).toBe("pass");
    expect(byId(rules("Flash flood warning in Queens County", SOURCE, content), "script").status).toBe("fail");
    expect(byId(rules(CLEAN, SOURCE, { ...CONTENT, language: null }), "script").status).toBe("skip");
  });

  it("extracts place names from the source when no facts are available", () => {
    expect(sourceLocations(input("", SOURCE))).toEqual(["Queens County"]);
    expect(sourceLocations(input("", "...FLASH FLOOD EMERGENCY FOR New York City Metro... Move to higher ground now!"))).toEqual([
      "New York City Metro",
    ]);
  });

  it("uses facts instead of regexes when they are given", () => {
    const facts = {
      hazard: "flash flood",
      locations: ["Queens"],
      actions: [{ verb: "drive", object: "flooded roads", negated: true }],
      directions: ["higher ground"],
      times: ["until 11:45 PM EDT"],
      numbers: ["11:45"],
    };
    const inp = { ...input(CLEAN), source: { text: SOURCE, facts, alertTypeKey: "flash_flood_warning" } };
    const checks = runRuleChecks(inp, CONTENT);
    expect(byId(checks, "location").detail?.expected).toEqual(["Queens"]);
    expect(byId(checks, "negation_marker").detail).toEqual({ found: 1, required: 1 });
    expect(runSourceChecks(inp)[0]!.detail).toEqual({ method: "facts" });
  });
});

describe("Bengali negation is matched as whole words", () => {
  // TEST-ONLY markers, mirroring the kind of entries in content/languages/bn.json.
  const BN: LanguageConfig = {
    ...VI,
    code: "bn",
    script: "Bengali",
    negationMarkers: [
      { text: "না", source: SRC },
      { text: "নি", source: SRC },
    ],
    directionPairs: [],
    amPm: null,
  };
  const content = { language: BN, glossary: null, mustPreserve: null };
  const src = "Do not drive through flooded roads.";
  it("counts a separate না and a marker before the danda", () => {
    expect(byId(rules("গাড়ি চালাবেন না।", src, content), "negation_marker").status).toBe("pass");
  });
  it("does not count words that merely start or end with the marker letters (নিরাপদ, নামুন, পানি)", () => {
    expect(byId(rules("নিরাপদ স্থানে নামুন, পানি দিয়ে গাড়ি চালান।", src, content), "negation_marker").status).toBe("fail");
  });
});

describe("hashText", () => {
  it("is sha256 hex of the NFC text", () => {
    expect(hashText("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hashText("é")).toBe(hashText("é"));
  });
});
