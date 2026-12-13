import { describe, expect, it } from "vitest";
import type { Glossary } from "@/contracts";
import type { FccTemplate } from "@/core/fcc/fill";
import { anomaliesFor, buildCoverageMatrix, glossaryMatches, uncoveredAcsLanguages } from "@/features/coverage/matrix";
import type { HarnessCaseRow } from "@/features/scoreboard/cases";

// Fixture data only (no real glossary terms or translations are invented here: these strings are test fixtures).
const t = (alertTypeKey: string, language: string, text: string, sourceIssue?: string): FccTemplate => ({
  alertTypeKey,
  fccTitle: alertTypeKey,
  language,
  text,
  slots: [],
  ...(sourceIssue ? { sourceIssue } : {}),
});

const templates: FccTemplate[] = [
  t("flood_x", "en", "A FLOOD X is in effect. Do not drive through water."),
  t("flood_x", "aa", "AA-TEXT-1"),
  t("flood_x", "zh-Hans", "ZH-HANS-1"),
  t("wind_x", "en", "A WIND X is in effect. Take shelter."),
  t("wind_x", "aa", "AA-TEXT-2", "Row text belongs to another alert type."),
];

const glossary: Glossary = {
  code: "qq",
  entries: [
    { key: "flood", category: "hazard", en: ["flood"], target: "QQ-FLOOD", variants: [], source: "https://example.org/a", status: "sourced" },
    { key: "drive", category: "action", en: ["do not drive"], target: "QQ-NODRIVE", variants: [], source: "https://example.org/b", status: "sourced" },
    { key: "shelter", category: "action", en: ["take shelter"], target: "QQ-SHELTER", variants: [], source: "https://example.org/c", status: "needsReview" },
    { key: "floo", category: "other", en: ["floo"], target: "QQ-FLOO", variants: [], source: "https://example.org/d", status: "sourced" },
  ],
};

const cases: HarnessCaseRow[] = [
  { id: "qq:flood_x:clean", type: "clean", applied: true, status: "passed_automated", rulesOnlyStatus: "passed_automated", alertTypeKey: "flood_x" },
  { id: "qq:flood_x:remove_negation", type: "remove_negation", applied: true, status: "failed", rulesOnlyStatus: "failed", alertTypeKey: "flood_x" },
  { id: "qq:flood_x:change_time", type: "change_time", applied: false, status: "passed_automated", rulesOnlyStatus: "passed_automated", alertTypeKey: "flood_x" },
];

const m = buildCoverageMatrix({
  templates,
  alertTypes: [{ alertTypeKey: "flood_x", fccTitle: "Flood X" }],
  templateLanguages: ["en", "aa", "zh-Hans"],
  glossaries: { qq: glossary },
  harnessCases: { qq: cases },
  languageName: (id) => `name-${id}`,
});

describe("coverage matrix", () => {
  it("puts English first, then FCC languages, then glossary/harness-only languages", () => {
    expect(m.languages.map((l) => l.id)).toEqual(["en", "aa", "zh-Hans", "qq"]);
    expect(m.languages.find((l) => l.id === "zh-Hans")!.appCode).toBe("zh");
  });

  it("appends alert types that are only in the templates file", () => {
    expect(m.alertTypes.map((a) => a.alertTypeKey)).toEqual(["flood_x", "wind_x"]);
  });

  it("marks FCC templates, flagged rows, glossary-only and none", () => {
    expect(m.cells.flood_x!.aa!.status).toBe("fcc_template");
    expect(m.cells.flood_x!.aa!.templateText).toBe("AA-TEXT-1");
    expect(m.cells.wind_x!.aa!.status).toBe("template_flagged");
    expect(m.cells.wind_x!.aa!.templateText).toBeNull();
    expect(m.cells.wind_x!.aa!.sourceIssue).toMatch(/another alert type/);
    expect(m.cells.wind_x!["zh-Hans"]!.status).toBe("none");
    expect(m.cells.flood_x!.qq!.status).toBe("glossary_only");
  });

  it("counts templates per row (targets only) and per column, never counting flagged rows", () => {
    expect(m.rowTemplateCounts).toEqual({ flood_x: 2, wind_x: 0 });
    expect(m.columnTemplateCounts).toEqual({ en: 2, aa: 1, "zh-Hans": 1, qq: 0 });
    expect(m.totals).toEqual({ templateRows: 5, usableTemplates: 4, flaggedTemplates: 1, targetLanguages: 3, alertTypes: 2 });
  });

  it("counts only sourced glossary terms that appear in the English template, as whole words", () => {
    expect(m.cells.flood_x!.qq!.glossaryMatches!.map((g) => g.key)).toEqual(["flood", "drive"]);
    expect(m.cells.wind_x!.qq!.glossaryMatches).toEqual([]); // "take shelter" is needsReview
    expect(m.cells.flood_x!.aa!.glossaryMatches).toBeNull(); // no glossary for aa
    expect(glossaryMatches("FLOODING", glossary)).toEqual([]);
  });

  it("counts harness cases that applied, per alert type; null when there is no harness file", () => {
    expect(m.cells.flood_x!.qq!.harnessCases).toBe(2);
    expect(m.cells.wind_x!.qq!.harnessCases).toBe(0);
    expect(m.cells.flood_x!.aa!.harnessCases).toBeNull();
  });

  it("lists Census languages with nothing in the repo", () => {
    const acs = [
      { code: "zh", name: "Chinese" },
      { code: "qq", name: "Q" },
      { code: "xx", name: "X" },
    ];
    expect(uncoveredAcsLanguages(acs, m)).toEqual([{ code: "xx", name: "X" }]);
  });

  it("finds FCC parse notes for one alert type only", () => {
    const notes = ["Slot difference for ar/911_outage_alert: got A", "Slot difference for ko/fire_warning: got B"];
    expect(anomaliesFor(notes, "fire_warning")).toEqual([notes[1]]);
  });
});

describe("coverage from the real repo files", async () => {
  const { loadCoverage } = await import("@/features/coverage/loadCoverage");
  const d = loadCoverage();
  it("reads every FCC template row and flags only rows the parser flagged", async () => {
    const fs = await import("node:fs");
    const rows = JSON.parse(fs.readFileSync("data/fcc/templates.json", "utf8")) as FccTemplate[];
    expect(d.matrix.totals.templateRows).toBe(rows.length);
    expect(d.matrix.totals.flaggedTemplates).toBe(rows.filter((r) => r.sourceIssue).length);
    for (const r of rows.filter((x) => x.sourceIssue)) expect(d.matrix.cells[r.alertTypeKey]![r.language]!.status).toBe("template_flagged");
  });
  it("English comes first and is the source", () => {
    expect(d.matrix.languages[0]).toMatchObject({ id: "en", isSource: true });
  });
});
