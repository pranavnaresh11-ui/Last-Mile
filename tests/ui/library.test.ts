import { describe, expect, it } from "vitest";
import { loadFccTemplates } from "@/core/fcc";
import { getLanguageConfig, listLanguageInfos } from "@/core/languages";
import { buildNegationDrills, englishNegations } from "@/features/library/drills";
import { scoreDrills, scoreLine } from "@/features/library/drillScore";
import { ALL, filterEntries, hazardOptions, languageOptions, prefillFromParams, prepareHref, textDir, toLibraryEntries } from "@/features/library/logic";

const templates = loadFccTemplates();
const entries = toLibraryEntries(templates);
const supported = listLanguageInfos().map((l) => l.code);

describe("preparedness library", () => {
  it("lists every FCC row as stored, flagged rows included", () => {
    expect(entries).toHaveLength(templates.length);
    expect(entries.filter((e) => e.sourceIssue).length).toBe(templates.filter((t) => t.sourceIssue).length);
    for (const [i, e] of entries.entries()) expect(e.text).toBe(templates[i]!.text);
  });
  it("offers each hazard and language once, in file order", () => {
    const h = hazardOptions(entries);
    expect(h.length).toBe(new Set(templates.map((t) => t.alertTypeKey)).size);
    const l = languageOptions(entries);
    expect(l.length).toBe(new Set(templates.map((t) => t.language)).size);
    expect(l[0]?.code).toBe("en");
    expect(l.find((x) => x.code === "vi")?.name).toBe("Vietnamese");
  });
  it("filters by hazard, language and text", () => {
    const one = filterEntries(entries, { hazard: "flash_flood_warning", language: "vi" });
    expect(one).toHaveLength(1);
    expect(filterEntries(entries, { hazard: ALL, language: "en" })).toHaveLength(hazardOptions(entries).length);
    expect(filterEntries(entries, { hazard: ALL, language: ALL })).toHaveLength(entries.length);
    const q = filterEntries(entries, { hazard: ALL, language: "en", query: "do not" });
    expect(q.length).toBeGreaterThan(0);
    for (const e of q) expect(e.text.toLowerCase()).toContain("do not");
  });
  it("marks Arabic as right-to-left", () => {
    expect(textDir("ar")).toBe("rtl");
    expect(textDir("vi")).toBe("ltr");
  });
  it("links to Preparedness Mode with a supported language only", () => {
    expect(prepareHref("flash_flood_warning", "vi", ["vi", "bn"])).toBe("/prepare?template=flash_flood_warning&lang=vi");
    expect(prepareHref("flash_flood_warning", "ko", ["vi", "bn"])).toBe("/prepare?template=flash_flood_warning");
    expect(prepareHref("flash_flood_warning", "en", ["vi", "bn"])).toBe("/prepare?template=flash_flood_warning");
  });
  it("reads the prefill safely", () => {
    const p = prefillFromParams({ template: "hazardous_materials_warning", lang: "vi" }, templates, ["vi"]);
    expect(p?.title).toBe("Hazardous Materials Warning");
    expect(p?.lang).toBe("vi");
    expect(p?.text).toBe(templates.find((t) => t.alertTypeKey === "hazardous_materials_warning" && t.language === "en")?.text);
    expect(prefillFromParams({ template: "hazardous_materials_warning", lang: "xx" }, templates, ["vi"])?.lang).toBeNull();
    expect(prefillFromParams({ template: "not_a_type" }, templates, ["vi"])).toBeNull();
    expect(prefillFromParams({}, templates, ["vi"])).toBeNull();
  });
});

describe("keep the do not drill", () => {
  const vi = getLanguageConfig("vi")!;
  const drills = buildNegationDrills(templates, vi);

  it("builds questions only from FCC translations whose English says do not", () => {
    expect(supported).toContain("vi");
    expect(drills.length).toBeGreaterThan(0);
    for (const q of drills) {
      expect(englishNegations(q.sourceText).length).toBeGreaterThan(0);
      const right = q.options.filter((o) => o.correct);
      expect(right).toHaveLength(1);
      expect(q.options.map((o) => o.label)).toEqual(["A", "B"]);
      const wrong = q.options.find((o) => !o.correct)!;
      expect(wrong.text).not.toBe(right[0]!.text);
      expect(q.plantedError).toMatch(/^Removed negation/);
    }
  });
  it("the right answer is the official FCC text and keeps a sourced negation marker", () => {
    const markers = vi.negationMarkers.map((m) => m.text);
    for (const q of drills) {
      const right = q.options.find((o) => o.correct)!;
      expect(templates.some((t) => t.language === "vi" && t.alertTypeKey === q.alertTypeKey)).toBe(true);
      expect(markers.some((m) => right.text.toLowerCase().includes(m))).toBe(true);
      const wrong = q.options.find((o) => !o.correct)!.text;
      for (const m of markers) expect(new RegExp(`(?<![\\p{L}\\p{M}])${m}(?![\\p{L}\\p{M}])`, "iu").test(wrong)).toBe(false);
    }
  });
  it("puts the right answer in both positions", () => {
    const positions = new Set(drills.map((q) => q.options.findIndex((o) => o.correct)));
    expect(positions).toEqual(new Set([0, 1]));
  });
  it("has no questions for a language without an FCC translation", () => {
    const bn = getLanguageConfig("bn");
    if (bn) expect(buildNegationDrills(templates, bn)).toEqual([]);
  });
  it("scores only the answers given", () => {
    const qs = drills.slice(0, 3);
    const right = (i: number) => qs[i]!.options.find((o) => o.correct)!.label;
    const wrong = (i: number) => qs[i]!.options.find((o) => !o.correct)!.label;
    expect(scoreDrills(qs, {})).toEqual({ answered: 0, correct: 0, total: 3 });
    const s = scoreDrills(qs, { [qs[0]!.id]: right(0), [qs[1]!.id]: wrong(1) });
    expect(s).toEqual({ answered: 2, correct: 1, total: 3 });
    expect(scoreLine(s)).toBe("1 of 2 answered correctly (1 not answered yet).");
    expect(scoreLine({ answered: 0, correct: 0, total: 3 })).toMatch(/^No answers yet/);
  });
});
