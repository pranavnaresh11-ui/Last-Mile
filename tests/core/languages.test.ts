// Test data below uses obvious placeholders (TEST_*), never real linguistic data (AGENTS.md rule 11).
import { describe, expect, it } from "vitest";
import { LanguageInfoSchema } from "@/contracts";
import { acceptedRenderings, entriesTriggeredBy, sourcedEntries } from "@/core/glossary";
import {
  buildLanguageInfo,
  contentWarnings,
  fccAnswerKeyLanguages,
  fccLanguagesFromTemplates,
  getGlossary,
  getLanguageConfig,
  getMustPreserve,
  listLanguageInfos,
  parseGlossary,
  parseLanguageConfig,
  parseMustPreserve,
} from "@/core/languages";

const SRC = "https://example.org/test-source";

const config = {
  code: "xx",
  name: "Test Language",
  nativeName: "TEST_NATIVE",
  script: "Latin",
  ttsLang: null,
  fccTemplateLanguage: false,
  negationMarkers: [
    { text: "TEST_NEG_1", source: SRC },
    { text: "TEST_NEG_2", source: "Native speaker review 2026-12-13" },
    { text: "TEST_NEG_NO_SOURCE" }, // excluded
  ],
  directionPairs: [
    { id: "higher_lower", a: { en: ["higher"], target: ["TEST_UP"] }, b: { en: ["lower"], target: ["TEST_DOWN"] }, source: SRC },
    { id: "bad", a: { en: ["north"] }, source: SRC }, // excluded
  ],
  amPm: { am: ["TEST_AM"], pm: ["TEST_PM"], source: SRC },
  nativeDigits: null,
};

const glossary = {
  code: "xx",
  entries: [
    { key: "flash_flood", category: "hazard", en: ["flash flood"], target: "TEST_FF", variants: ["TEST_FF2"], source: SRC, status: "sourced" },
    { key: "higher_ground", category: "action", en: ["higher ground"], target: "TEST_HG", variants: [], source: SRC, status: "needsReview" },
    { key: "no_source", category: "other", en: ["warning"], target: "TEST_W", variants: [], status: "sourced" }, // excluded
  ],
};

describe("parseLanguageConfig", () => {
  it("keeps valid items, excludes unsourced or malformed ones, and reports them", () => {
    const r = parseLanguageConfig(config, "xx");
    expect(r.value?.negationMarkers.map((n) => n.text)).toEqual(["TEST_NEG_1", "TEST_NEG_2"]);
    expect(r.value?.directionPairs).toHaveLength(1);
    expect(r.rawCounts).toEqual({ negationMarkers: 3, directionPairs: 2 });
    expect(r.errors.some((e) => e.startsWith("negationMarkers[2] excluded"))).toBe(true);
    expect(r.errors.some((e) => e.startsWith("directionPairs[1] excluded"))).toBe(true);
  });

  it("rejects a file whose code does not match its name", () => {
    const r = parseLanguageConfig(config, "yy");
    expect(r.value).toBeNull();
    expect(r.errors[0]).toMatch(/does not match/);
  });

  it("treats a structurally invalid file as missing without throwing", () => {
    expect(parseLanguageConfig({ code: "xx" }).value).toBeNull();
    expect(parseLanguageConfig(null).value).toBeNull();
    expect(parseLanguageConfig("nonsense").errors.length).toBeGreaterThan(0);
  });

  it("drops nativeDigits unless exactly ten are listed", () => {
    const r = parseLanguageConfig({ ...config, nativeDigits: "0123" });
    expect(r.value?.nativeDigits).toBeNull();
    expect(r.errors.some((e) => e.includes("nativeDigits"))).toBe(true);
    expect(parseLanguageConfig({ ...config, nativeDigits: "0123456789" }).value?.nativeDigits).toBe("0123456789");
  });
});

describe("parseGlossary and glossary helpers", () => {
  it("counts total, sourced and needsReview, excluding entries without a source", () => {
    const g = parseGlossary(glossary, "xx");
    expect(g.value?.entries).toHaveLength(2);
    expect(g.rawCounts.entries).toBe(3);
    const info = buildLanguageInfo(parseLanguageConfig(config, "xx"), g, new Set(["xx"]));
    expect(info?.glossary).toEqual({ total: 3, sourced: 1, needsReview: 1 });
    expect(info?.negationMarkers).toEqual({ count: 3, sourced: 2 });
    expect(info?.directionPairs).toEqual({ count: 2, sourced: 1 });
    expect(info?.hasFccAnswerKey).toBe(true);
    expect(() => LanguageInfoSchema.parse(info)).not.toThrow();
  });

  it("only sourced entries take part in checks", () => {
    const g = parseGlossary(glossary).value;
    expect(sourcedEntries(g).map((e) => e.key)).toEqual(["flash_flood"]);
    expect(entriesTriggeredBy(g, "A FLASH FLOOD warning. Move to higher ground.").map((e) => e.key)).toEqual(["flash_flood"]);
    expect(acceptedRenderings(sourcedEntries(g)[0]!)).toEqual(["TEST_FF", "TEST_FF2"]);
    expect(sourcedEntries(null)).toEqual([]);
  });

  it("flags duplicate keys", () => {
    const dup = { code: "xx", entries: [glossary.entries[0], glossary.entries[0]] };
    expect(parseGlossary(dup).errors.some((e) => e.includes("duplicate"))).toBe(true);
  });
});

describe("parseMustPreserve", () => {
  it("validates items per alert type", () => {
    const r = parseMustPreserve({
      source: "FCC template text",
      alertTypes: {
        flash_flood_warning: [
          { itemId: "ff1", kind: "glossary", glossaryKey: "flash_flood", requiredWhen: "always" },
          { itemId: "bad", kind: "unknown", requiredWhen: "always" },
        ],
      },
    });
    expect(r.value?.alertTypes.flash_flood_warning).toHaveLength(1);
    expect(r.rawCounts.flash_flood_warning).toBe(2);
    expect(r.errors).toHaveLength(1);
  });
});

describe("FCC answer-key languages", () => {
  it("maps script variants to base codes", () => {
    const langs = fccLanguagesFromTemplates([{ language: "zh-Hans" }, { language: "zh-Hant" }, { language: "vi" }, {}]);
    expect([...langs].sort()).toEqual(["vi", "zh"]);
    expect(fccLanguagesFromTemplates({ templates: [{ languageCode: "ko" }] }).has("ko")).toBe(true);
    expect(fccLanguagesFromTemplates(null).size).toBe(0);
  });

  it("reads data/fcc/templates.json when present", () => {
    const langs = fccAnswerKeyLanguages();
    if (langs.size > 0) expect(langs.has("vi")).toBe(true);
  });
});

describe("loader with the repo's current content/", () => {
  it("never throws, returns null or empty for missing files, and rejects path tricks", () => {
    expect(() => listLanguageInfos()).not.toThrow();
    expect(() => contentWarnings()).not.toThrow();
    expect(getLanguageConfig("../package")).toBeNull();
    expect(getGlossary("zz")).toBeNull();
    for (const info of listLanguageInfos()) expect(() => LanguageInfoSchema.parse(info)).not.toThrow();
    const mp = getMustPreserve();
    expect(mp === null || typeof mp.source === "string").toBe(true);
  });
});
