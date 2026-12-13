// R-B-4 item 3 (A-018): a county list that covers the alert's counties satisfies the "Places kept" check.
// Real data only: data/demo/alert.json (areaDesc, sourceText), data/census/counties-us.geojson, data/fcc/templates.json.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fillTemplate, findTemplate } from "@/core/fcc";
import { runRuleChecks, type GateInput } from "@/core/gate";
import { countyCover, parseAreaDesc } from "@/core/gate/counties";
import { areaCountiesFor } from "@/core/geo/counties";

const read = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(process.cwd(), ...p), "utf8"));
const alert = read("data", "demo", "alert.json") as { areaDesc: string; senderName: string; sourceText: { composeSource: string } };
const templates = read("data", "fcc", "templates.json");
const area = areaCountiesFor(alert.areaDesc);
const CONTENT = { language: null, glossary: null, mustPreserve: null };

function placeCheck(candidateText: string, withArea: boolean) {
  const input: GateInput = {
    candidateText,
    languageCode: "vi",
    format: "wea360",
    source: { text: alert.sourceText.composeSource, facts: null, alertTypeKey: "flash_flood_emergency", area: withArea ? area : null },
    alertId: null,
    alertVersion: null,
    runModelChecks: false,
    generatorModelId: null,
  };
  return runRuleChecks(input, CONTENT).find((c) => c.id === "location")!;
}

const vi = () => {
  const t = findTemplate(Array.isArray(templates) ? templates : templates.templates, "flash_flood_emergency", "vi")!;
  return (loc: string) => fillTemplate(t.text, { "SENDING AGENCY": alert.senderName, LOCATION: loc, TIME: "11:30 PM EDT" });
};

describe("Places kept: county list", () => {
  it("parses the demo areaDesc into 5 counties with real data", () => {
    expect(parseAreaDesc(alert.areaDesc).map((c) => c.names)).toEqual([["Bronx"], ["Kings"], ["New York", "Manhattan"], ["Queens"], ["Westchester"]]);
    expect(area!.others.length).toBeGreaterThan(50);
    expect(area!.others).toContain("Richmond");
    expect(area!.others).not.toContain("Los Angeles");
  });

  it("before: the vi FCC template with the county list fails Places kept without county data", () => {
    const text = vi()("Bronx, Kings, New York, Queens, Westchester");
    expect(placeCheck(text, false).status).toBe("fail");
  });

  it("passes when the candidate lists every affected county (vi FCC template)", () => {
    const text = vi()("Bronx [NY], Kings [NY], New York (Manhattan) [NY], Queens [NY], Westchester [NY]");
    const r = placeCheck(text, true);
    expect(r.status).toBe("pass");
    expect(r.detail).toMatchObject({ counties: ["Bronx", "Kings", "New York", "Queens", "Westchester"] });
  });

  it("fails when one affected county is missing", () => {
    const r = placeCheck(vi()("Bronx, Kings, New York, Queens"), true);
    expect(r.status).toBe("fail");
  });

  it("fails when a county outside the alert is named", () => {
    const r = placeCheck(vi()("Bronx, Kings, New York, Queens, Westchester, Richmond"), true);
    expect(r.status).toBe("fail");
    expect(countyCover("Bronx, Kings, New York, Queens, Westchester, Richmond", area)!.outside).toEqual(["Richmond"]);
  });

  it("keeps the existing behaviour: place names verbatim still pass, dropped place still fails", () => {
    expect(placeCheck("Lũ quét tại New York City Metro cho đến 11:30 PM.", true).status).toBe("pass");
    expect(placeCheck("Lũ quét tại khu vực của bạn.", true).status).toBe("fail");
  });

  it("without an alert county list the rule is off", () => {
    expect(countyCover("Bronx, Kings, New York, Queens, Westchester", null)).toBeNull();
    expect(areaCountiesFor("")).toBeNull();
  });
});
