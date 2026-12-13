import { describe, expect, it } from "vitest";
import composePass from "@/contracts/fixtures/compose-pass.json";
import { ComposeResultSchema, type GateResult } from "@/contracts";
import { countText, truncateToLimit } from "@/core/limits";
import { fillTemplate, findTemplate, type FccTemplate } from "@/core/fcc/fill";
import templates from "../../data/fcc/templates.json";
import {
  budgetLabel,
  budgetTone,
  canCompose,
  canExport,
  EMPTY_STUDIO,
  isEdited,
  isPlaceholderGate,
  FORMAT_TABS,
  NOT_PRECOMPUTED_NOTE,
  DEMO_PRECOMPUTED_LANGUAGES,
  parseFormat,
  passedWithoutToken,
  pillStatus,
  studioReducer,
} from "@/features/studio/logic";

const fixture = ComposeResultSchema.parse(composePass);

function realGate(over: Partial<GateResult> = {}): GateResult {
  return { ...fixture.final, textHash: "ab".repeat(32), candidateText: "Real text", token: "signed.token", status: "passed_automated", modelIds: { generator: "gen-model", verifier: "check-model", extractor: "check-model" }, ...over };
}

// Real strings: the Vietnamese FCC Flash Flood Warning (official human translation) and the Bengali demo fixture sentence.
const vi = fillTemplate(findTemplate(templates as FccTemplate[], "flash_flood_warning", "vi")!.text, {
  "SENDING AGENCY": "NWS New York NY",
  LOCATION: "Queens County",
  TIME: "11:45 PM EDT",
});
const bn = fixture.final.candidateText.replace(/^STUB: /, "");

describe("studio budget on real Bengali and Vietnamese text", () => {
  it("Vietnamese template fits 360 but a phone on the 90 limit cuts it", () => {
    const c360 = countText(vi, "wea360");
    expect(c360.overBy).toBe(0);
    expect(budgetTone(c360)).toBe("ok");
    const c90 = countText(vi, "wea90");
    expect(c90.overBy).toBe(c90.graphemes - 90);
    expect(budgetTone(c90)).toBe("over");
    const t = truncateToLimit(vi, "wea90");
    expect([...new Intl.Segmenter().segment(t.kept)]).toHaveLength(90);
    expect(t.kept + t.cut).toBe(vi);
    expect(budgetLabel(c90)).toContain(`of 90 characters, ${c90.overBy} over`);
  });
  it("Bengali counts graphemes, needs UCS-2, and the 90 cut never splits a grapheme", () => {
    const c = countText(bn, "wea90");
    expect(c.encoding).toBe("UCS2");
    expect(c.graphemes).toBeLessThan(c.codeUnits);
    const t = truncateToLimit(bn, "wea90");
    if (c.graphemes > 90) {
      expect([...new Intl.Segmenter().segment(t.kept)]).toHaveLength(90);
      expect(t.kept + t.cut).toBe(bn);
    } else expect(t.cut).toBe("");
    expect(countText(bn, "wea360").overBy).toBe(0);
  });
  it("turns orange above 90% and red when over", () => {
    expect(budgetTone({ measured: 324, limit: 360 })).toBe("ok");
    expect(budgetTone({ measured: 325, limit: 360 })).toBe("near");
    expect(budgetTone({ measured: 360, limit: 360 })).toBe("near");
    expect(budgetTone({ measured: 361, limit: 360 })).toBe("over");
    expect(budgetTone({ measured: 5, limit: null })).toBe("ok");
  });
});

describe("studio state: edits clear verification", () => {
  const composed = studioReducer(EMPTY_STUDIO, { type: "composed", result: { ...fixture, final: realGate() } });

  it("a real pass with a token can be exported", () => {
    expect(pillStatus(composed)).toBe("passed_automated");
    expect(canExport(composed)).toBe(true);
  });
  it("any edit drops the token and shows Not checked (edited)", () => {
    const e = studioReducer(composed, { type: "edit", text: "Real text!" });
    expect(isEdited(e)).toBe(true);
    expect(e.gate?.token).toBeNull();
    expect(pillStatus(e)).toBe("not_checked_edited");
    expect(canExport(e)).toBe(false);
    // Typing it back does not restore the token: it must be checked again.
    const back = studioReducer(e, { type: "edit", text: "Real text" });
    expect(isEdited(back)).toBe(false);
    expect(canExport(back)).toBe(false);
  });
  it("a verify result covers only the text it checked", () => {
    const e = studioReducer(composed, { type: "edit", text: "New text" });
    const typedMore = studioReducer(e, { type: "edit", text: "New text, more" });
    const v = studioReducer(typedMore, { type: "verified", result: realGate({ candidateText: "New text" }) });
    expect(isEdited(v)).toBe(true);
    expect(canExport(v)).toBe(false);
    const v2 = studioReducer(e, { type: "verified", result: realGate({ candidateText: "New text" }) });
    expect(canExport(v2)).toBe(true);
  });
  it("failed or needs-human results never export", () => {
    for (const status of ["failed", "needs_human"] as const) {
      const s = studioReducer(EMPTY_STUDIO, { type: "composed", result: { ...fixture, final: realGate({ status, token: null }) } });
      expect(canExport(s)).toBe(false);
      expect(pillStatus(s)).toBe(status);
    }
  });
  it("stub fixtures are never shown as a result (no passed badge without a real gate run)", () => {
    expect(isPlaceholderGate(fixture.final)).toBe(true);
    const s = studioReducer(EMPTY_STUDIO, { type: "composed", result: fixture });
    expect(pillStatus(s)).toBe("not_checked");
    expect(canExport(s)).toBe(false);
  });
  it("parses the format from the URL", () => {
    expect(parseFormat("wea90")).toBe("wea90");
    expect(parseFormat("nope")).toBe("wea360");
    expect(parseFormat(undefined)).toBe("wea360");
  });
});

describe("per-format tokens and units (A-016)", () => {
  const passed = (format: GateResult["format"]) => {
    const gate = realGate({ format, candidateText: "Real text" });
    return studioReducer(EMPTY_STUDIO, { type: "verified", result: gate });
  };
  it("a pass is exportable only in the format it was checked in", () => {
    const s = { ...passed("wea360"), text: "Real text" };
    expect(canExport(s, "wea360")).toBe(true);
    for (const f of ["wea90", "sms", "radio", "flyer"] as const) expect(canExport(s, f)).toBe(false);
  });
  it("switching the format tab clears the token and the result", () => {
    const s = { ...passed("wea360"), text: "Real text" };
    const after = studioReducer(s, { type: "reset" });
    expect(after.gate).toBeNull();
    expect(canExport(after, "wea90")).toBe(false);
    expect(pillStatus(after)).toBe("not_checked");
  });
  it("a pass with no token (server signing off) is not exportable and is flagged", () => {
    const s = { ...studioReducer(EMPTY_STUDIO, { type: "verified", result: realGate({ token: null }) }), text: "Real text" };
    expect(canExport(s, "wea360")).toBe(false);
    expect(passedWithoutToken(s)).toBe(true);
    expect(passedWithoutToken({ ...passed("wea360"), text: "Real text" })).toBe(false);
  });
  it("counter units follow FORMAT_LIMITS: characters, SMS segments, seconds (estimated)", () => {
    const text = "Lũ quét. Hãy đến nơi cao ngay. Không lái xe qua đường ngập.";
    expect(budgetLabel(countText(text, "wea360"))).toMatch(/^\d+ of 360 characters$/);
    expect(budgetLabel(countText(text, "sms"))).toMatch(/^\d+ of 2 SMS segments$/);
    expect(budgetLabel(countText(text, "radio"))).toMatch(/^[\d.]+ of 30 seconds \(estimated\)$/);
    expect(budgetLabel(countText(text, "flyer"))).toMatch(/^\d+ of 600 characters$/);
  });
  it("all five formats are server-ready and the flyer limit is labelled our choice", () => {
    expect(FORMAT_TABS.every((t) => t.serverReady)).toBe(true);
    expect(FORMAT_TABS.find((t) => t.format === "flyer")!.hint).toMatch(/our choice/i);
  });
  it("demo mode offers compose on every tab (flyer included) only for precomputed languages or the FCC template; live mode always", () => {
    for (const t of FORMAT_TABS) {
      expect(canCompose(t, "demo")).toBe(true);
      expect(canCompose(t, "live")).toBe(true);
      for (const code of DEMO_PRECOMPUTED_LANGUAGES) expect(canCompose(t, "demo", code, "llm")).toBe(true);
      expect(canCompose(t, "demo", "es", "llm")).toBe(false);
      expect(canCompose(t, "demo", "es", "fcc_template")).toBe(true);
      expect(canCompose(t, "live", "es", "llm")).toBe(true);
    }
    expect([...DEMO_PRECOMPUTED_LANGUAGES].sort()).toEqual(["bn", "vi"]);
    expect(NOT_PRECOMPUTED_NOTE).toMatch(/not precomputed for this language in the demo/);
    expect(NOT_PRECOMPUTED_NOTE).not.toMatch(/error|failed/i);
  });
});
