import { describe, expect, it } from "vitest";
import { getLanguageConfig } from "@/core/languages";
import { loadFccTemplates } from "@/core/fcc";
import { etTime, officialTranslation, wordOverlap } from "@/features/studio/officialTemplate";

const all = loadFccTemplates();
const alert = {
  alertTypeKey: "flash_flood_warning",
  senderName: "NWS New York NY",
  areaDesc: "Queens County",
  expires: "2021-09-02T03:30:00Z",
};

describe("official FCC translation (B-017)", () => {
  it("fills Vietnamese slots from the alert, in New York time", () => {
    const o = officialTranslation(all, alert, "vi")!;
    expect(o.template.language).toBe("vi");
    expect(o.text).toContain("NWS New York NY");
    expect(o.text).toContain("Queens County");
    expect(o.text).toContain("11:30 PM EDT");
    expect(o.text).not.toMatch(/\[\s*(SENDING AGENCY|LOCATION|TIME|URL)\s*\]/);
  });
  it("keeps [TIME] visible when the alert has no expiry", () => {
    expect(officialTranslation(all, { ...alert, expires: null }, "vi")!.text).toMatch(/\[\s*TIME\s*\]/);
  });
  it("returns null for Bengali (no FCC template) and for alerts with no FCC type", () => {
    expect(officialTranslation(all, alert, "bn")).toBeNull();
    expect(officialTranslation(all, { ...alert, alertTypeKey: null }, "vi")).toBeNull();
  });
  it("never uses the flagged Spanish Tornado Warning row", () => {
    expect(officialTranslation(all, { ...alert, alertTypeKey: "tornado_warning" }, "es")).toBeNull();
    expect(officialTranslation(all, { ...alert, alertTypeKey: "tornado_emergency" }, "es")).not.toBeNull();
  });
  it("formats ET with the right daylight-saving abbreviation", () => {
    expect(etTime("2021-09-02T03:30:00Z")).toBe("11:30 PM EDT");
    expect(etTime("2026-12-13T06:05:00Z")).toBe("1:05 AM EST");
  });
});

describe("wordOverlap", () => {
  const vi = getLanguageConfig("vi");
  it("counts whole tokens, not substrings", () => {
    // "không" must not match inside "khôngkhí"-style joins, and "khí" alone is not "không khí"
    const r = wordOverlap("không lái xe", "khôngkhí lái", vi);
    expect(r).toEqual({ shared: 1, total: 3, share: 1 / 3 });
  });
  it("is case- and normalization-insensitive and handles empty official text", () => {
    expect(wordOverlap("Không", "không", vi).shared).toBe(1);
    expect(wordOverlap("", "x", vi).share).toBeNull();
  });
});
