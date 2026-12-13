import { describe, expect, it } from "vitest";
import { addHour, applyCorruption, findTimes, REPLACEMENT_LOCATIONS, tidy, type CorruptionContext } from "@/core/harness/corrupt";
import { CorruptionTypeSchema, GlossarySchema, LanguageConfigSchema, type AlertFacts } from "@/contracts";
import { fillTemplate, findTemplate, type FccTemplate } from "@/core/fcc/fill";
import bnLang from "../../content/languages/bn.json";
import viLang from "../../content/languages/vi.json";
import bnGloss from "../../content/glossary/bn.json";
import viGloss from "../../content/glossary/vi.json";
import templatesJson from "../../data/fcc/templates.json";

// Real data only: research content files and the FCC template file (spec 15.3 demo slot values).
const bnL = LanguageConfigSchema.parse(bnLang);
const viL = LanguageConfigSchema.parse(viLang);
const bnG = GlossarySchema.parse(bnGloss);
const viG = GlossarySchema.parse(viGloss);
const templates = templatesJson as FccTemplate[];
const fill = (key: string) =>
  fillTemplate(findTemplate(templates, key, "vi")!.text, { "SENDING AGENCY": "NWS New York NY", LOCATION: "Queens County", TIME: "11:45 PM EDT" });

const facts: AlertFacts = { hazard: "flash flood", locations: ["Queens County"], actions: [], directions: [], times: ["until 11:45 PM EDT"], numbers: ["11:45"] };
const viFlood = fill("flash_flood_warning");
const viTsunami = fill("tsunami_warning");
const viOthers = templates
  .filter((t) => t.language === "vi" && t.alertTypeKey !== "flash_flood_warning" && !t.sourceIssue)
  .map((t) => ({ alertTypeKey: t.alertTypeKey, text: fill(t.alertTypeKey) }));
// The Bengali sentence from the compose fixture (contracts/fixtures/compose-pass.json), without its STUB prefix.
const bnText = "Queens County-এ 11:45 PM EDT পর্যন্ত আকস্মিক বন্যা সতর্কতা। এখনই উঁচু স্থানে যান। প্লাবিত রাস্তায় গাড়ি চালাবেন না।";

const viCtx: CorruptionContext = { language: viL, glossary: viG, sourceFacts: facts, otherCleanTexts: viOthers, seed: 7 };
const bnCtx: CorruptionContext = { language: bnL, glossary: bnG, sourceFacts: facts, otherCleanTexts: [], seed: 7 };

describe("applyCorruption: each type on real text", () => {
  it("remove_negation deletes the marker (Vietnamese, case-insensitive) and the Bengali না", () => {
    const r = applyCorruption(viFlood, "remove_negation", viCtx);
    expect(r.applied).toBe(true);
    expect(r.text).not.toMatch(/không/iu);
    const b = applyCorruption(bnText, "remove_negation", bnCtx);
    expect(b.applied).toBe(true);
    expect(b.text.endsWith("গাড়ি চালাবেন।")).toBe(true);
  });
  it("remove_negation is token-aware: it never cuts a marker out of a longer word", () => {
    // "নি" is a sourced marker; "নিচু" (low) starts with it but is not a negation.
    const t = "এখনই নিচু স্থানে যাবেন।";
    const r = applyCorruption(t, "remove_negation", bnCtx);
    expect(r.applied).toBe(false);
    expect(r.text).toBe(t);
  });
  it("reverse_direction swaps to the opposite side's first target term", () => {
    const b = applyCorruption(bnText, "reverse_direction", bnCtx);
    expect(b.applied).toBe(true);
    expect(b.text).toContain("নিচু স্থানে");
    expect(b.text).not.toContain("উঁচু স্থানে");
    expect(applyCorruption(viTsunami, "reverse_direction", viCtx).applied).toBe(true);
  });
  it("change_location uses the first fixed place not in the source", () => {
    const r = applyCorruption(viFlood, "change_location", viCtx);
    expect(r.text).toContain("Kings County");
    expect(r.text).not.toContain("Queens County");
    const kingsInSource = applyCorruption(viFlood, "change_location", { ...viCtx, sourceFacts: { ...facts, locations: ["Queens County", "Kings County"] } });
    expect(kingsInSource.text).toContain(REPLACEMENT_LOCATIONS[1]);
  });
  it("change_time adds one hour to the first time", () => {
    expect(applyCorruption(viFlood, "change_time", viCtx).text).toContain("12:45 PM");
    expect(applyCorruption(bnText, "change_time", bnCtx).text).toContain("12:45 PM");
  });
  it("change_number adds 1 to the first number that is not part of a time", () => {
    const t = `${viFlood} Gọi 911.`;
    const r = applyCorruption(t, "change_number", viCtx);
    expect(r.text).toContain("912");
    expect(r.text).toContain("11:45");
    expect(applyCorruption(viFlood, "change_number", viCtx).applied).toBe(false);
  });
  it("remove_action removes the sentence with the first sourced action term", () => {
    const r = applyCorruption(viTsunami, "remove_action", viCtx);
    expect(r.applied).toBe(true);
    expect(r.text.length).toBeLessThan(viTsunami.length);
    expect(r.text).toContain("CẢNH BÁO SÓNG THẦN");
  });
  it("change_hazard swaps in a different sourced hazard", () => {
    const r = applyCorruption(bnText, "change_hazard", bnCtx);
    expect(r.applied).toBe(true);
    expect(r.text).not.toContain("আকস্মিক বন্যা");
    const v = applyCorruption(viFlood, "change_hazard", viCtx);
    expect(v.applied).toBe(true);
    expect(v.text).not.toMatch(/lũ quét/iu);
  });
  it("wrong_hazard_transplant replaces the whole text with another alert type", () => {
    const r = applyCorruption(viFlood, "wrong_hazard_transplant", viCtx);
    expect(r.applied).toBe(true);
    expect(viOthers.map((o) => o.text)).toContain(r.text);
  });
});

describe("applyCorruption: rules", () => {
  it("every applied corruption changes the text; not applicable leaves it untouched", () => {
    for (const [text, ctx] of [[viFlood, viCtx], [viTsunami, viCtx], [bnText, bnCtx]] as const) {
      for (const type of CorruptionTypeSchema.options) {
        const r = applyCorruption(text, type, ctx);
        if (r.applied) expect(r.text).not.toBe(text);
        else {
          expect(r.text).toBe(text);
          expect(r.description).toMatch(/^Not applicable/);
        }
      }
    }
  });
  it("not applicable cases from the spec table", () => {
    const plain = "Plain words only";
    expect(applyCorruption(plain, "remove_negation", viCtx).applied).toBe(false);
    expect(applyCorruption(plain, "reverse_direction", viCtx).applied).toBe(false);
    expect(applyCorruption(plain, "change_location", viCtx).applied).toBe(false);
    expect(applyCorruption(plain, "change_time", viCtx).applied).toBe(false);
    expect(applyCorruption(plain, "change_number", viCtx).applied).toBe(false);
    expect(applyCorruption(plain, "remove_action", viCtx).applied).toBe(false);
    expect(applyCorruption(viFlood, "change_hazard", { ...viCtx, glossary: { code: "vi", entries: viG.entries.filter((e) => e.category !== "hazard").slice(0, 1) } }).applied).toBe(false);
    expect(applyCorruption(viFlood, "wrong_hazard_transplant", { ...viCtx, otherCleanTexts: [] }).applied).toBe(false);
  });
  it("only sourced glossary entries are used", () => {
    const unsourced = { code: "vi", entries: viG.entries.map((e) => ({ ...e, status: "needsReview" as const })) };
    expect(applyCorruption(viTsunami, "remove_action", { ...viCtx, glossary: unsourced }).applied).toBe(false);
    expect(applyCorruption(viFlood, "change_hazard", { ...viCtx, glossary: unsourced }).applied).toBe(false);
  });
  it("is deterministic for a seed", () => {
    for (const type of CorruptionTypeSchema.options) {
      expect(applyCorruption(viFlood, type, viCtx)).toEqual(applyCorruption(viFlood, type, { ...viCtx }));
    }
  });
});

describe("time helpers", () => {
  it("wraps 12-hour and 24-hour times consistently", () => {
    expect(addHour(11, true)).toBe(12);
    expect(addHour(12, true)).toBe(1);
    expect(addHour(23, false)).toBe(0);
    expect(addHour(9, false)).toBe(10);
  });
  it("finds H:MM and a bare hour next to AM/PM, in native digits too", () => {
    expect(findTimes("until 11:45 PM", viL).map((t) => t.hour + t.rest)).toEqual(["11:45"]);
    expect(findTimes("until 9 PM tonight", viL).map((t) => t.hour)).toEqual(["9"]);
    expect(findTimes("route 9 north", viL)).toHaveLength(0);
    const d = bnL.nativeDigits!;
    const native = `${d[1]}${d[1]}:${d[4]}${d[5]}`;
    const r = applyCorruption(`সময় ${native} PM`, "change_time", bnCtx);
    expect(r.text).toContain(`${d[1]}${d[2]}:${d[4]}${d[5]}`);
  });
  it("tidy drops doubled spaces and spaces before punctuation", () => {
    expect(tidy("a  b , c .")).toBe("a b, c.");
  });
});
