import { describe, expect, it } from "vitest";
import type { LanguageEstimate } from "@/contracts";
import { PREPARE_GAP_THRESHOLD, SAMPLE_ALERT_TYPES, SAMPLE_AREA } from "@/features/prepare/config";
import { addVertex, closePolygon, gapFlag, hasPlaceholders, sampleWarningText, topNoTemplateLanguage } from "@/features/prepare/logic";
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
