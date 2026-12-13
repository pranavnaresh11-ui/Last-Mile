import { describe, expect, it } from "vitest";
import type { GateResult, LanguageEstimate } from "@/contracts";
import { PREPARE_GAP_THRESHOLD, SAMPLE_ALERT_TYPES, SAMPLE_AREA } from "@/features/prepare/config";
import {
  EMPTY_DRAFT,
  SIMULATION_HEADER,
  addVertex,
  closePolygon,
  defaultDraftSource,
  draftSources,
  draftStatus,
  draftsReducer,
  gapFlag,
  hasPlaceholders,
  sampleWarningText,
  scenarioBrief,
  stripToken,
  topNoTemplateLanguage,
} from "@/features/prepare/logic";
import { findTemplate, loadFccTemplates } from "@/core/fcc";

const lang = (name: string, estimate: number, fcc: boolean, phone = false): LanguageEstimate => ({
  code: name.toLowerCase(),
  name,
  censusLabel: name,
  isGroup: false,
  estimate: { estimate, moe: 0, low: estimate, high: estimate },
  coveredByCurrentPhoneAlerts: phone,
  fccTemplateLanguage: fcc,
  supportedByLastMile: false,
  splitMethod: "direct",
});

describe("Preparedness drawing", () => {
  it("ignores the repeated point of a double-click", () => {
    expect(addVertex([[1, 2]], [1, 2])).toEqual([[1, 2]]);
    expect(addVertex([[1, 2]], [3, 4])).toEqual([[1, 2], [3, 4]]);
  });
  it("needs 3 distinct corners and closes the ring", () => {
    expect(closePolygon([[0, 0], [1, 0]])).toBeNull();
    expect(closePolygon([[0, 0], [1, 0], [0, 0]])).toBeNull();
    const g = closePolygon([[0, 0], [1, 0], [1, 1]])!;
    expect(g.type).toBe("Polygon");
    expect(g.coordinates).toEqual([[[0, 0], [1, 0], [1, 1], [0, 0]]]);
  });
  it("the sample area is a valid polygon", () => {
    expect(closePolygon(SAMPLE_AREA)).not.toBeNull();
  });
});

describe("gap flag (spec 16.10)", () => {
  const languages = [lang("Spanish", 150000, true, true), lang("Chinese", 99000, true), lang("Bengali", 21612, false), lang("Polish", 5231, false)];
  it("picks the largest language with no FCC template and no phone-alert coverage", () => {
    expect(topNoTemplateLanguage({ languages })?.name).toBe("Bengali");
  });
  it("uses the spec wording above the threshold", () => {
    expect(gapFlag({ languages })).toBe(
      "Language gap: Bengali speakers have no FCC template. Prepare checked messages for this area before the next storm.",
    );
  });
  it("is silent at or under the threshold, and with no gap language", () => {
    expect(PREPARE_GAP_THRESHOLD).toBe(500);
    expect(gapFlag({ languages: [lang("Bengali", 500, false)] })).toBeNull();
    expect(gapFlag({ languages: [lang("Bengali", 501, false)] })).not.toBeNull();
    expect(gapFlag({ languages: [lang("Spanish", 9999, true, true)] })).toBeNull();
  });
});

describe("sample warnings", () => {
  const all = loadFccTemplates();
  it("both sample alert types have an English FCC template", () => {
    for (const t of SAMPLE_ALERT_TYPES) expect(findTemplate(all, t.key, "en")).not.toBeNull();
  });
  it('fills LOCATION with "Drawn area", keeps other placeholders visible and removes [URL]', () => {
    const text = sampleWarningText(findTemplate(all, "flash_flood_warning", "en")!.text);
    expect(text).toContain("Drawn area");
    expect(text).not.toMatch(/\[\s*LOCATION\s*\]|\[\s*URL\s*\]/);
    expect(hasPlaceholders(text)).toBe(/\[\s*(SENDING AGENCY|TIME)\s*\]/.test(text));
  });
});

describe("simulation honesty & never-dead-end draft sources", () => {
  it("never dead-ends when live generation is off and falls back to available sources", () => {
    const opts = draftSources({
      liveGenerationEnabled: false,
      generatorLabel: "Gemini",
      languageName: "Bengali",
      hasOfficialText: false,
      hazard: "flash_flood_warning",
      format: "wea360",
      examplePrecomputed: true,
      demoAlertId: "demo-ida-nyc-2021",
    });
    expect(opts.find((o) => o.kind === "ai")?.available).toBe(false);
    expect(opts.find((o) => o.kind === "ai")?.reason).toMatch(/turned off/i);
    expect(defaultDraftSource(opts)).toBe("example");
    expect(opts.find((o) => o.kind === "own")?.available).toBe(true);
  });

  it("strips export tokens and invalidates verification on edit", () => {
    const gate = {
      status: "passed_automated",
      token: "signed-secret-token",
      checks: [],
      candidateText: "draft text",
      textHash: "abc123",
      checkedAt: "2026-12-13T15:00:00Z",
      modelIds: { generator: "gemini", verifier: "claude:claude-sonnet-5-5" },
      precomputed: false,
    } as unknown as GateResult;
    expect(stripToken(gate).token).toBeNull();

    const s0 = draftsReducer({}, { type: "loaded", key: "bn|wea360", text: "draft text", kind: "own", basis: "scenario" });
    const s1 = draftsReducer(s0, { type: "verified", key: "bn|wea360", result: gate, source: "Flash Flood Warning" });
    expect(s1["bn|wea360"]?.gate?.token).toBeNull();
    expect(draftStatus(s1["bn|wea360"] ?? EMPTY_DRAFT, "Flash Flood Warning")).toBe("passed_automated");

    const s2 = draftsReducer(s1, { type: "edit", key: "bn|wea360", text: "edited text" });
    expect(draftStatus(s2["bn|wea360"] ?? EMPTY_DRAFT, "Flash Flood Warning")).toBe("edited");
  });

  it("prefixes every downloaded simulation brief with the SIMULATION_HEADER", () => {
    const brief = scenarioBrief(
      { name: "Queens drill", hazard: "flash_flood_warning", areaName: "Western Queens", until: "9:00 PM", corners: 4, closed: true },
      null,
      [],
      "2026-12-13T15:00:00Z",
    );
    expect(brief.startsWith(SIMULATION_HEADER)).toBe(true);
  });
});
