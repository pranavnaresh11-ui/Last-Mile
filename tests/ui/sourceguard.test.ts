import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { AlertDetail } from "@/contracts";
import { loadFccTemplates } from "@/core/fcc";
import { getGlossary } from "@/core/languages";
import {
  defaultShortText,
  fullWarningText,
  negatedClauses,
  runSourceGuard,
  shortPlaces,
  termsFromGlossaries,
  type SourceGuardCheckId,
} from "@/features/sourceguard/logic";

// The real Ida demo alert (DEMO DATA snapshot), the real FCC English templates and the real sourced glossaries.
const IDA = JSON.parse(fs.readFileSync("data/demo/alert.json", "utf8")) as AlertDetail;
const EN = loadFccTemplates().filter((t) => t.language === "en");
const TERMS = termsFromGlossaries([getGlossary("vi"), getGlossary("bn")]);
const FULL = fullWarningText(IDA.sourceText);

const guard = (shortText: string, full = FULL, instructions: string | null = IDA.sourceText.instruction) =>
  runSourceGuard({ shortText, fullText: full, instructions, areaDesc: IDA.areaDesc, terms: TERMS });
const status = (r: ReturnType<typeof guard>, id: SourceGuardCheckId) => r.checks.find((c) => c.id === id)!;

describe("SourceGuard terms", () => {
  it("uses only sourced glossary entries in the action, direction and hazard categories", () => {
    expect(TERMS.length).toBeGreaterThan(0);
    for (const t of TERMS) expect(["action", "direction", "hazard"]).toContain(t.category);
    const sourcedKeys = new Set(
      [getGlossary("vi"), getGlossary("bn")].flatMap((g) => (g?.entries ?? []).filter((e) => e.status === "sourced").map((e) => e.key)),
    );
    for (const t of TERMS) expect(sourcedKeys.has(t.key)).toBe(true);
  });
  it("has no terms (and skips term checks) when there is no glossary", () => {
    expect(termsFromGlossaries([null])).toEqual([]);
    const r = runSourceGuard({ shortText: "Take shelter now.", fullText: FULL, terms: [] });
    expect(status(r, "actions_supported").status).toBe("skip");
  });
});

describe("SourceGuard on the Ida demo alert", () => {
  it("defaults to the filled FCC English template because the alert has no phone-alert text", () => {
    const s = defaultShortText(IDA, EN);
    expect(s.origin).toBe("fcc_template");
    expect(s.text).toContain("FLASH FLOOD EMERGENCY");
    expect(s.text).toContain("11:30 PM");
    expect(s.text).not.toContain("[TIME]");
  });

  it("supports every claim in the FCC short text and flags the instructions it leaves out", () => {
    const r = guard(defaultShortText(IDA, EN).text);
    expect(r.overall).toBe("needs_review");
    for (const id of ["actions_supported", "negations_supported", "negations_not_dropped", "hazards_supported", "places_supported", "times_supported"] as const) {
      expect(status(r, id).status, id).toBe("pass");
    }
    const kept = status(r, "key_actions_kept");
    expect(kept.status).toBe("warn");
    expect(kept.items.join(" ").toLowerCase()).toContain("higher ground");
    expect(kept.items.join(" ").toLowerCase()).toContain("turn around");
  });

  it("prefers the NWS's own phone-alert text when the alert has one", () => {
    const live = { ...IDA, sourceText: { ...IDA.sourceText, weaLong: "Flash Flood Emergency this area til 11:30 PM EDT. Move to higher ground now." } };
    expect(defaultShortText(live, EN)).toEqual({ text: live.sourceText.weaLong, origin: "weaLong" });
  });

  it("has nothing to check without both texts", () => {
    expect(guard("").overall).toBe("no_input");
    expect(guard("Move to higher ground.", "").overall).toBe("no_input");
  });
});

describe("SourceGuard must-fail cases (crafted short texts against the Ida full warning)", () => {
  it("fails an action the full warning never gives", () => {
    const r = guard("Flash flood emergency. Take shelter in a basement now.");
    expect(status(r, "actions_supported").status).toBe("fail");
    expect(status(r, "actions_supported").items.join(" ").toLowerCase()).toContain("take shelter");
    expect(r.overall).toBe("not_supported");
  });

  it("fails a dropped 'do not' (the instruction is reversed)", () => {
    const r = guard("Flash flood emergency until 11:30 PM EDT. Attempt to travel to higher ground.");
    expect(status(r, "negations_not_dropped").status).toBe("fail");
    expect(r.overall).toBe("not_supported");
  });

  it("fails a 'do not' that the full warning does not contain", () => {
    const r = guard("Flash flood emergency. Do not go outside.");
    expect(status(r, "negations_supported").status).toBe("fail");
  });

  it("fails a time that is not in the full warning, including a flipped AM/PM", () => {
    expect(status(guard("Flash flood emergency until 11:30 AM EDT. Move to higher ground."), "times_supported").status).toBe("fail");
    expect(status(guard("Flash flood emergency until 10:45 PM EDT. Move to higher ground."), "times_supported").status).toBe("fail");
    expect(status(guard("Flash flood emergency until 11:30 PM EDT. Move to higher ground."), "times_supported").status).toBe("pass");
  });

  it("fails a place that is not in the full warning", () => {
    const r = guard("Flash flood emergency for Bronx [NY], Nassau [NY]. Move to higher ground.");
    expect(status(r, "places_supported").status).toBe("fail");
    expect(status(r, "places_supported").items).toEqual(["Nassau"]);
  });

  it("fails a hazard that is not in the full warning", () => {
    expect(status(guard("Tornado warning. Move to higher ground."), "hazards_supported").status).toBe("fail");
  });

  it("fails a number that is not in the full warning", () => {
    expect(status(guard("Flash flood emergency. 8 inches of rain in 1 hour. Move to higher ground."), "numbers_supported").status).toBe("fail");
    expect(status(guard("Flash flood emergency. 3 to 5 inches of rain in 1 hour. Move to higher ground."), "numbers_supported").status).toBe("pass");
  });

  it("warns when the short text is too long for a 360-character phone alert", () => {
    const r = guard(`Move to higher ground now! ${"Flash flooding is already occurring. ".repeat(12)}`);
    expect(status(r, "short_length").status).toBe("warn");
  });

  it("flags a dropped exception as review: 'do not travel' without 'unless fleeing an area ... evacuation order'", () => {
    const r = guard("FLASH FLOOD EMERGENCY until 1130 PM EDT. Move to higher ground now! Do not attempt to travel. Turn around, don't drown.");
    expect(status(r, "key_actions_kept").status).toBe("warn");
    expect(status(r, "key_actions_kept").items).toEqual(expect.arrayContaining(["fleeing an area", "evacuation order"]));
  });

  it("has no problems for a short text that keeps the key actions and invents nothing", () => {
    const r = guard("FLASH FLOOD EMERGENCY for New York City Metro until 1130 PM EDT. Move to higher ground now! Do not attempt to travel unless fleeing an area or under an evacuation order. Turn around, don't drown.");
    expect(r.checks.filter((c) => c.status === "fail")).toEqual([]);
    expect(status(r, "key_actions_kept").status).toBe("pass");
    expect(r.overall).toBe("no_problems_found");
  });
});

describe("SourceGuard English helpers", () => {
  it("finds negated clauses with their verbs", () => {
    const c = negatedClauses("Do not attempt to travel. Turn around, don't drown when encountering flooded roads. Never drive through water.");
    expect(c.map((x) => x.verb)).toEqual(["attempt", "drown", "drive"]);
  });
  it("finds NWS area-list places and County names", () => {
    expect(shortPlaces("for Bronx [NY], New York (Manhattan) [NY] and Suffolk County")).toEqual(["Bronx", "New York (Manhattan)", "Suffolk County"]);
  });
  it("does not repeat instructions already inside the raw description", () => {
    const n = FULL.split("Turn around, don't drown").length - 1;
    expect(n).toBe(1);
  });
});
