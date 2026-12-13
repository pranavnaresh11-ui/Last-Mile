import { describe, expect, it } from "vitest";
import { FCC_LANGUAGE_TO_CODE, fillTemplate, findTemplate, loadFccTemplates } from "@/core/fcc";
import { FCC_ALERT_TYPE_KEYS } from "@/core/nws/alertTypes";
import summary from "../../data/fcc/summary.json";

const templates = loadFccTemplates();
const languages = Object.keys(FCC_LANGUAGE_TO_CODE);

describe("FCC template answer key (B-004)", () => {
  it("has 18 alert types x 15 languages, every text non-empty", () => {
    expect(new Set(templates.map((t) => t.language))).toEqual(new Set(languages));
    for (const lang of languages) {
      const keys = templates.filter((t) => t.language === lang).map((t) => t.alertTypeKey);
      expect(new Set(keys)).toEqual(new Set(FCC_ALERT_TYPE_KEYS));
      expect(keys).toHaveLength(18);
    }
    expect(templates).toHaveLength(270);
    for (const t of templates) expect(t.text.trim().length).toBeGreaterThan(0);
  });

  it("keys match the NWS mapping list exactly (one canonical list)", () => {
    expect([...new Set(templates.map((t) => t.alertTypeKey))].sort()).toEqual([...FCC_ALERT_TYPE_KEYS].sort());
  });

  it("slots are only the four FCC slots and match the text", () => {
    for (const t of templates) {
      const inText = [...t.text.matchAll(/\[([A-Z ]+)\]/g)].map((m) => m[1]!.trim());
      expect(new Set(t.slots)).toEqual(new Set(inText));
      for (const s of t.slots) expect(["SENDING AGENCY", "LOCATION", "TIME", "URL"]).toContain(s);
    }
  });

  it("summary has English grapheme lengths for every type and logs the source issue", () => {
    expect(summary.alertTypes).toHaveLength(18);
    const byKey = Object.fromEntries(summary.alertTypes.map((a) => [a.alertTypeKey, a]));
    const en = (k: string) => templates.find((t) => t.language === "en" && t.alertTypeKey === k)!.text;
    const graphemes = (s: string) => [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s.normalize("NFC"))].length;
    for (const k of FCC_ALERT_TYPE_KEYS) expect(byKey[k]?.englishGraphemes).toBe(graphemes(en(k)));
    // Measured: every English template is over 90 except Earthquake Warning (83); six are over 360.
    expect(summary.alertTypes.filter((a) => !a.exceeds90).map((a) => a.alertTypeKey)).toEqual(["earthquake_warning"]);
    expect(summary.alertTypes.filter((a) => a.exceeds360).length).toBe(6);
    expect(summary.sourceIssues).toEqual([{ language: "es", alertTypeKey: "tornado_warning" }]);
    expect(summary.usableTemplates).toBe(269);
  });

  it("the Spanish Tornado Warning row is the emergency text, so it is flagged and never returned", () => {
    const row = templates.find((t) => t.language === "es" && t.alertTypeKey === "tornado_warning")!;
    expect(row.text).toMatch(/EMERGENCIA POR TORNADO/);
    expect(row.sourceIssue).toBeTruthy();
    expect(findTemplate(templates, "tornado_warning", "es")).toBeNull();
    expect(findTemplate(templates, "tornado_emergency", "es")?.text).toMatch(/EMERGENCIA POR TORNADO/);
    expect(templates.filter((t) => t.sourceIssue)).toHaveLength(1);
  });

  it("findTemplate accepts template languages and app codes", () => {
    expect(findTemplate(templates, "flash_flood_emergency", "en")?.fccTitle).toBe("Flash Flood Emergency");
    expect(findTemplate(templates, "tornado_warning", "zh-Hant")?.language).toBe("zh-Hant");
    expect(findTemplate(templates, "tornado_warning", "zh")?.language).toBe("zh-Hans");
    expect(findTemplate(templates, "tornado_warning", "bn")).toBeNull();
    expect(findTemplate(templates, "not_a_key", "en")).toBeNull();
    expect(FCC_LANGUAGE_TO_CODE["zh-Hans"]).toBe("zh");
    expect(FCC_LANGUAGE_TO_CODE["zh-Hant"]).toBe("zh");
  });

  it("fillTemplate fills slots, removes an unfilled URL, keeps other placeholders, tidies spaces", () => {
    const t = "[SENDING AGENCY]: A FLASH FLOOD EMERGENCY is in effect for [LOCATION] until [TIME]. Check media. [URL]";
    expect(fillTemplate(t, { "SENDING AGENCY": "NWS New York", LOCATION: "Queens", TIME: "11:30 PM", URL: "weather.gov" })).toBe(
      "NWS New York: A FLASH FLOOD EMERGENCY is in effect for Queens until 11:30 PM. Check media. weather.gov",
    );
    expect(fillTemplate(t, { "SENDING AGENCY": "NWS", LOCATION: "Queens", TIME: "now" })).toBe(
      "NWS: A FLASH FLOOD EMERGENCY is in effect for Queens until now. Check media.",
    );
    expect(fillTemplate("Text [URL] more.", {})).toBe("Text more.");
    expect(fillTemplate("For [LOCATION] [URL].", {})).toBe("For [LOCATION].");
    expect(fillTemplate(t, { URL: "  " })).toContain("[LOCATION]");
    expect(fillTemplate("Check media. [ URL ]", {})).toBe("Check media.");
  });

  it("fills every real template without leftover URL slots", () => {
    for (const tpl of templates) {
      const out = fillTemplate(tpl.text, { "SENDING AGENCY": "A", LOCATION: "B", TIME: "C" });
      expect(out).not.toMatch(/\[(URL|LOCATION|TIME|SENDING AGENCY)\]/);
      expect(out).not.toMatch(/ {2}/);
    }
  });
});
