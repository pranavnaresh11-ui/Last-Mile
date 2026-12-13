import { describe, expect, it } from "vitest";
import { getGlossary, getMustPreserve } from "@/core/languages";
import { NON_FCC_DRILL_LABEL, alertTypesByGlossaryKey, buildNonFccDrill } from "@/features/library/nonFccDrill";

const glossary = getGlossary("bn");
const mp = getMustPreserve();

describe("buildNonFccDrill (Bengali)", () => {
  it("is deterministic for a given seed", () => {
    expect(buildNonFccDrill(glossary, mp, { seed: 7 })).toEqual(buildNonFccDrill(glossary, mp, { seed: 7 }));
  });

  it("builds questions only from sourced glossary terms present in content", () => {
    const qs = buildNonFccDrill(glossary, mp, { seed: 1 });
    expect(qs.length).toBeGreaterThan(0);
    const sourced = new Map(glossary!.entries.filter((e) => e.status === "sourced").map((e) => [e.key, e]));
    for (const q of qs) {
      const entry = sourced.get(q.glossaryKey);
      expect(entry).toBeDefined();
      expect(q.answer).toBe(entry!.target);
      expect(q.source).toBe(entry!.source);
      expect(q.options.filter((o) => o.correct)).toHaveLength(1);
      const texts = q.options.map((o) => o.text);
      expect(new Set(texts).size).toBe(texts.length);
      for (const o of q.options) expect(sourced.get(o.glossaryKey)?.target).toBe(o.text);
    }
  });

  it("puts must-preserve terms first and links them to real alert types", () => {
    const byKey = alertTypesByGlossaryKey(mp);
    const qs = buildNonFccDrill(glossary, mp, { seed: 1 });
    expect(byKey.has(qs[0]!.glossaryKey)).toBe(true);
    for (const q of qs) expect(q.alertTypes).toEqual(byKey.get(q.glossaryKey) ?? []);
  });

  it("returns nothing without a glossary and carries the fixed label", () => {
    expect(buildNonFccDrill(null, mp)).toEqual([]);
    expect(NON_FCC_DRILL_LABEL).toBe("Practice drill, not native-reviewed. Built from our sourced glossary; not an official translation.");
  });
});
