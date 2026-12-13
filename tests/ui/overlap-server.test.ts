import { describe, expect, it } from "vitest";
import { AlertOverlapsResponseSchema, OverlapCountsResponseSchema } from "@/features/overlap/schema";
import { alertOverlaps, overlapCounts, OverlapNotFound } from "@/features/overlap/server";

// Demo mode only: reads the committed Ida replay and archive, no network.
describe("overlap server (demo data)", () => {
  it("Ida replay: schema-valid, labelled as historical, compared with the archive", async () => {
    const r = AlertOverlapsResponseSchema.parse(await alertOverlaps("demo-ida-nyc-2021", "demo"));
    expect(r.mode).toBe("demo");
    expect(r.candidatesScanned).toBeGreaterThan(0);
    expect(r.comparedWith).toMatch(/archived/);
    expect(r.notes.join(" ")).toMatch(/Historical replay/);
    expect(r.confirmed.every((i) => i.alert.origin === "archive" && i.alert.instruction === null)).toBe(true);
    expect(r.selfCues.map((c) => c.ruleId)).toContain("higher_ground");
  });

  it("list counts agree with the alert page", async () => {
    const page = await alertOverlaps("demo-ida-nyc-2021", "demo");
    const counts = OverlapCountsResponseSchema.parse(await overlapCounts("demo"));
    expect(counts.counts["demo-ida-nyc-2021"]).toEqual({ confirmed: page.confirmed.length, possible: page.possible.length });
  });

  it("unknown demo id is not found", async () => {
    await expect(alertOverlaps("demo-nope", "demo")).rejects.toBeInstanceOf(OverlapNotFound);
  });
});
