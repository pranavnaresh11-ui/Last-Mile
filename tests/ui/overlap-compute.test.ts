import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import demoAlertJson from "../../data/demo/alert.json";
import { AlertDetailSchema, type Geometry } from "@/contracts";
import { candidateFromDetail, candidateFromFeature, candidatesFromArchive } from "@/features/overlap/candidates";
import { classifyPair, countOverlaps, findOverlaps, overlapAreaKm2, windowsOverlap, type OverlapCandidate } from "@/features/overlap/compute";
import { overlapHeading, overlapHow } from "@/features/overlap/labels";

const archiveJson: unknown = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "demo", "raw", "sbw-okx-ida-2021.geojson"), "utf8"));

const sq = (x: number, y: number, s: number): Geometry => ({
  type: "Polygon",
  coordinates: [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]],
});

function cand(id: string, over: Partial<OverlapCandidate> = {}): OverlapCandidate {
  return {
    id, event: "Test Event", severity: "Severe", urgency: "Immediate", certainty: "Observed", headline: null, areaDesc: "", senderName: "NWS",
    messageType: "Alert", sent: "2026-12-13T10:00:00Z", start: "2026-12-13T10:00:00Z", end: "2026-12-13T12:00:00Z", instruction: null,
    geometry: null, ugc: [], same: [], references: [], sourceUrl: "https://api.weather.gov/alerts/" + id, origin: "live", note: null, ...over,
  };
}

describe("overlap geometry and timing", () => {
  it("measures the shared area of two shapes and ignores shapes that only share a bounding box edge", () => {
    const a = sq(-74, 40, 0.1);
    expect(overlapAreaKm2(a, sq(-73.95, 40, 0.1))).toBeGreaterThan(20);
    expect(overlapAreaKm2(a, sq(-73.9, 40, 0.1))).toBeLessThan(0.01);
    expect(overlapAreaKm2(a, sq(-70, 40, 0.1))).toBe(0);
  });

  it("time windows overlap only when they really share time; missing ends are open", () => {
    expect(windowsOverlap({ start: "2026-01-01T00:00:00Z", end: "2026-01-01T02:00:00Z" }, { start: "2026-01-01T01:00:00Z", end: null })).toBe(true);
    expect(windowsOverlap({ start: "2026-01-01T00:00:00Z", end: "2026-01-01T02:00:00Z" }, { start: "2026-01-01T02:00:00Z", end: null })).toBe(false);
  });
});

describe("classifyPair", () => {
  it("polygon overlap reports the area and the share of this alert", () => {
    const m = classifyPair(cand("a", { geometry: sq(-74, 40, 0.1) }), cand("b", { geometry: sq(-73.95, 40, 0.1) }))!;
    expect(m.method).toBe("polygon");
    expect(m.shareOfThis).toBeGreaterThan(0.45);
    expect(m.shareOfThis).toBeLessThan(0.55);
  });

  it("two shapes that do not touch are not overlapping even if they share a county", () => {
    expect(classifyPair(cand("a", { geometry: sq(-74, 40, 0.1), same: ["036061"] }), cand("b", { geometry: sq(-70, 40, 0.1), same: ["036061"] }))).toBeNull();
  });

  it("shared zone code confirms; shared county only is 'same_county'", () => {
    expect(classifyPair(cand("a", { ugc: ["NYZ072"] }), cand("b", { ugc: ["NYZ072", "NYZ073"] }))?.method).toBe("shared_zone");
    expect(classifyPair(cand("a", { geometry: sq(-74, 40, 0.1), same: ["036061"] }), cand("b", { same: ["036061"] }))?.method).toBe("same_county");
  });

  it("skips cancellations, updates of the same alert, and alerts at other times", () => {
    const a = cand("a", { ugc: ["X"] });
    expect(classifyPair(a, cand("b", { ugc: ["X"], messageType: "Cancel" }))).toBeNull();
    expect(classifyPair(a, cand("b", { ugc: ["X"], references: ["a"] }))).toBeNull();
    expect(classifyPair(a, cand("b", { ugc: ["X"], start: "2026-12-14T00:00:00Z", end: "2026-12-14T06:00:00Z" }))).toBeNull();
  });
});

describe("Ida replay against the archived warning polygons (real data)", () => {
  const demo = candidateFromDetail(AlertDetailSchema.parse(demoAlertJson), null);
  const archive = candidatesFromArchive(archiveJson).filter((c) => c.sourceUrl !== demo.sourceUrl);

  it("reads every archived polygon except the replay's own product", () => {
    expect(archive.length).toBe(candidatesFromArchive(archiveJson).length - 1);
    expect(archive.every((c) => c.instruction === null && c.note)).toBe(true);
  });

  it("finds only warnings that overlapped in both place and time", () => {
    const { confirmed, possible } = findOverlaps(demo, archive);
    expect(possible).toEqual([]);
    for (const item of confirmed) {
      expect(item.method).toBe("polygon");
      const src = archive.find((c) => c.id === item.alert.id)!;
      expect(windowsOverlap(demo, src)).toBe(true);
      expect(item.overlapKm2!).toBeGreaterThan(0.5);
    }
    // Every archived polygon NOT reported either misses in time or in space.
    for (const c of archive.filter((c) => !confirmed.some((i) => i.alert.id === c.id))) {
      expect(classifyPair(demo, c)).toBeNull();
    }
    expect(confirmed.length).toBeGreaterThan(0);
  });
});

describe("candidateFromFeature and countOverlaps", () => {
  const feature = (id: string, ugc: string[], geometry: Geometry | null = null) => ({
    id: `https://api.weather.gov/alerts/${id}`,
    geometry,
    properties: {
      id, event: "Winter Storm Warning", severity: "Severe", urgency: "Expected", certainty: "Likely", messageType: "Alert",
      sent: "2026-12-13T10:00:00Z", effective: "2026-12-13T10:00:00Z", onset: "2026-12-13T12:00:00Z", expires: "2026-12-13T20:00:00Z",
      ends: "2026-12-14T06:00:00Z", areaDesc: "Somewhere", senderName: "NWS Test", instruction: "Do not travel.",
      geocode: { UGC: ugc, SAME: ["036061"] }, references: [],
    },
  });

  it("reads onset/ends, UGC and SAME codes from a feed Feature", () => {
    const c = candidateFromFeature(feature("x", ["NYZ072"]));
    expect(c.start).toBe("2026-12-13T12:00:00Z");
    expect(c.end).toBe("2026-12-14T06:00:00Z");
    expect(c.ugc).toEqual(["NYZ072"]);
    expect(c.same).toEqual(["036061"]);
    expect(c.instruction).toBe("Do not travel.");
  });

  it("counts confirmed and possible overlaps for every alert", () => {
    const all = [feature("a", ["NYZ072"]), feature("b", ["NYZ072"]), feature("c", ["NYZ999"])].map(candidateFromFeature);
    const counts = countOverlaps(all);
    expect(counts.a).toEqual({ confirmed: 1, possible: 1 });
    expect(counts.b).toEqual({ confirmed: 1, possible: 1 });
    expect(counts.c).toEqual({ confirmed: 0, possible: 2 });
  });
});

describe("labels", () => {
  it("heading and plain-language method", () => {
    expect(overlapHeading(0)).toBe("No other alerts overlap this area");
    expect(overlapHeading(1)).toBe("Overlaps with 1 other alert");
    expect(overlapHeading(3)).toBe("Overlaps with 3 other alerts");
    expect(overlapHow({ method: "polygon", overlapKm2: 94.24, shareOfThis: 0.0819, sharedCodes: [] })).toBe(
      "Shared area about 94.2 km² (8.1% of this alert's area), from the two alert shapes.",
    );
    expect(overlapHow({ method: "same_county", overlapKm2: null, shareOfThis: null, sharedCodes: ["036061"] })).toMatch(/may not touch/);
  });
});
