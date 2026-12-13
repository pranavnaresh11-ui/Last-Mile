// Must-fail cases from Lane B's 02:20 ET [AUDIT] (B-009 rules-only run on the Vietnamese FCC set).
// Uses the real FCC templates (data/fcc) and the human-sourced content (content/), slots filled with
// NWS New York NY / Queens County / 11:45 PM EDT as the audit asks.
import { describe, expect, it } from "vitest";
import { fillTemplate, findTemplate, loadFccTemplates } from "@/core/fcc";
import { runRuleChecks, runSourceChecks, type ContentBundle, type GateInput } from "@/core/gate";
import { getGlossary, getLanguageConfig, getMustPreserve } from "@/core/languages";

const SLOTS = { "SENDING AGENCY": "NWS New York NY", LOCATION: "Queens County", TIME: "11:45 PM EDT" } as const;
const templates = loadFccTemplates();
const text = (type: string, lang: string) => fillTemplate(findTemplate(templates, type, lang)!.text, SLOTS);
const content: ContentBundle = { language: getLanguageConfig("vi"), glossary: getGlossary("vi"), mustPreserve: getMustPreserve() };

function input(type: string, candidate: string): GateInput {
  return {
    candidateText: candidate,
    languageCode: "vi",
    format: "flyer",
    source: { text: text(type, "en"), facts: null, alertTypeKey: type },
    alertId: null,
    alertVersion: null,
    runModelChecks: false,
    generatorModelId: null,
  };
}
const row = (type: string, candidate: string, id: string) => runRuleChecks(input(type, candidate), content).find((c) => c.id === id)!;

describe("02:20 AUDIT: no-facts imperative cues", () => {
  it("earthquake 'Drop, Cover, Hold On. Protect Yourself.' counts as an instruction", () => {
    expect(runSourceChecks(input("earthquake_warning", text("earthquake_warning", "vi")))[0]!.status).toBe("pass");
  });
  it("snow squall 'Slow down or delay travel' counts as an instruction", () => {
    expect(runSourceChecks(input("snow_squall", text("snow_squall", "vi")))[0]!.status).toBe("pass");
  });
  it("the test alert ('No action is required') still has no instruction", () => {
    expect(runSourceChecks(input("test_alert", text("test_alert", "vi")))[0]!.status).toBe("fail");
  });
});

describe("02:20 AUDIT: numbers", () => {
  const clean = text("911_outage_alert", "vi");
  it("clean 9-1-1 outage text passes", () => {
    expect(row("911_outage_alert", clean, "numbers").status).toBe("pass");
  });
  it("must-fail: first 9-1-1 changed to 10-1-1 while a later 9-1-1 remains", () => {
    const changed = clean.replace("9-1-1", "10-1-1");
    expect(changed).toContain("9-1-1");
    const r = row("911_outage_alert", changed, "numbers");
    expect(r.status).toBe("fail");
    expect(r.reason).toBe("The number 10 is not in the original.");
  });
  it("a 24-hour form of a source time is not an extra number", () => {
    const storm = text("severe_thunderstorm", "vi").replace("11:45 PM EDT", "23:45 EDT");
    expect(row("severe_thunderstorm", storm, "numbers").status).toBe("pass");
  });
});

describe("02:20 AUDIT: hazard_term", () => {
  const clean = text("severe_thunderstorm", "vi");
  it("clean severe thunderstorm text passes hazard_term", () => {
    expect(row("severe_thunderstorm", clean, "hazard_term").status).toBe("pass");
  });
  it("must-fail: headline hazard replaced with lũ quét while GIÔNG BÃO remains later", () => {
    const changed = clean.replace("GIÔNG BÃO NGHIÊM TRỌNG", "lũ quét");
    expect(changed).toContain("GIÔNG BÃO");
    const r = row("severe_thunderstorm", changed, "hazard_term");
    expect(r.status).toBe("fail");
    expect(r.reason).toContain("lũ quét");
  });
});

describe("02:26 AUDIT: official FCC Vietnamese texts are not false alarms", () => {
  it("snow_squall clean passes numbers ('near zero' -> 'xuống 0')", () => {
    expect(row("snow_squall", text("snow_squall", "vi"), "numbers").status).toBe("pass");
  });
  it("dust_storm clean passes numbers", () => {
    expect(row("dust_storm", text("dust_storm", "vi"), "numbers").status).toBe("pass");
  });
  it("hurricane clean passes hazard_term ('gió mạnh' is the alert's own wind hazard)", () => {
    const r = row("hurricane", text("hurricane", "vi"), "hazard_term");
    expect(r.status).toBe("pass");
  });
});

describe("A-012 precompute finding: hazard family", () => {
  // The demo source says FLASH FLOOD EMERGENCY and also "an area subject to flooding". A draft that names the
  // flash flood with the approved term must not fail for omitting the general word for flooding.
  const demoSource =
    "This is a FLASH FLOOD EMERGENCY for New York City Metro. SEEK HIGHER GROUND NOW! Do not attempt to travel unless you are fleeing an area subject to flooding or under an evacuation order.";
  const at = (candidate: string, id: string) =>
    runRuleChecks({ ...input("flash_flood_warning", candidate), source: { text: demoSource, facts: null, alertTypeKey: "flash_flood_emergency" } }, content).find(
      (c) => c.id === id,
    )!;
  it("flash flood named (lũ quét) covers the source's 'flooding'", () => {
    const r = at("TÌNH TRẠNG KHẨN CẤP lũ quét cho New York City Metro. Di chuyển đến vùng đất cao ngay!", "hazard_term");
    expect(r.status).toBe("pass");
  });
  it("must-fail: no hazard named at all still fails", () => {
    expect(at("TÌNH TRẠNG KHẨN CẤP cho New York City Metro. Di chuyển đến vùng đất cao ngay!", "hazard_term").status).toBe("fail");
  });
});

// ---------- R-B-13c: blockedBy ----------
import { blockedBy as blockedByFn } from "@/core/gate";
describe("blockedBy (R-B-13c)", () => {
  const c = (id: string, layer: "source" | "rule" | "model", status: "pass" | "fail" | "warn" | "skip") => ({ id, layer, status, label: id, reason: "r" }) as never;
  it("is empty when everything passes and model checks ran", () => {
    expect(blockedByFn([c("char_limit", "rule", "pass"), c("back_translation", "model", "pass")])).toEqual([]);
  });
  it("lists failed rules, skipped model rows and needs-human warnings, in check order", () => {
    expect(
      blockedByFn([c("source_has_instruction", "source", "fail"), c("char_limit", "rule", "fail"), c("times", "rule", "warn"), c("glossary", "rule", "warn"), c("fact_hazard", "model", "skip")]),
    ).toEqual([
      { checkId: "source_has_instruction", code: "source_has_instruction" },
      { checkId: "char_limit", code: "check_failed" },
      { checkId: "times", code: "needs_human_warning" },
      { checkId: "fact_hazard", code: "model_check_not_run" },
    ]);
  });
  it("flags missing model checks with checkId null", () => {
    expect(blockedByFn([c("char_limit", "rule", "pass")])).toEqual([{ checkId: null, code: "model_check_not_run" }]);
  });
});
