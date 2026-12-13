import { describe, expect, it } from "vitest";
import { COPY, ExportResultSchema } from "@/contracts";
import exportOk from "@/contracts/fixtures/export-ok.json";
import composePass from "@/contracts/fixtures/compose-pass.json";
import { exportFilename, exportView, isPlaceholderExport } from "@/features/export/logic";
import { canExport, isPlaceholderGate, type StudioState } from "@/features/studio/logic";

const fixture = ExportResultSchema.parse(exportOk);
const realBody = `${COPY.exportHeader}\n\nএখনই উঁচু স্থানে যান।`;
const real = {
  ...fixture,
  body: realBody,
  record: fixture.record ? { ...fixture.record, textHash: "ab".repeat(32), text: "এখনই উঁচু স্থানে যান।" } : null,
};

describe("export view", () => {
  it("treats the A-001 stub as a placeholder, never as copyable text", () => {
    expect(isPlaceholderExport(fixture)).toBe(true);
    expect(exportView(fixture).kind).toBe("placeholder");
  });
  it("shows a real body exactly, header first", () => {
    const v = exportView(real);
    expect(v).toEqual({ kind: "ready", body: realBody });
    if (v.kind === "ready") expect(v.body.startsWith(COPY.exportHeader)).toBe(true);
  });
  it("refuses a body without the unofficial-draft header", () => {
    expect(exportView({ ...real, body: "no header" }).kind).toBe("blocked");
  });
  it("shows the server's reason when blocked (rejected, simulated cancellation)", () => {
    expect(exportView({ ...real, ok: false, blockedReason: "Rejected by reviewer." })).toEqual({ kind: "blocked", reason: "Rejected by reviewer." });
    const cancelled = {
      ...real,
      ok: false,
      blockedReason: null,
      currency: { ...real.currency, status: "simulated_cancelled" as const, reason: COPY.simulatedLabel },
    };
    expect(exportView(cancelled)).toEqual({ kind: "blocked", reason: COPY.simulatedLabel });
  });
  it("builds the spec filename", () => {
    expect(exportFilename("demo-ida-nyc-2021", "bn", "wea360", "txt")).toBe("lastmile-demo-ida-nyc-2021-bn-wea360.txt");
    expect(exportFilename("urn:oid:2.49/x", "vi", "wea90", "json")).toBe("lastmile-urn_oid_2.49_x-vi-wea90-verification.json");
  });
});

describe("fixture gates never look like real passes", () => {
  const g = composePass.final as unknown as NonNullable<StudioState["gate"]>;
  it("flags stub model ids even with a non-zero hash", () => {
    const disguised = { ...g, textHash: "9f".repeat(32), candidateText: "এখনই উঁচু স্থানে যান।" };
    expect(isPlaceholderGate(disguised)).toBe(true);
    const state: StudioState = { text: disguised.candidateText, gate: { ...disguised, token: "t" }, checkedText: disguised.candidateText, compose: null };
    expect(canExport(state)).toBe(false);
  });
  it("accepts real model ids", () => {
    const realGate = { ...g, textHash: "9f".repeat(32), candidateText: "x", modelIds: { generator: "gemini-3-pro", verifier: "gemini-3-flash", extractor: "gemini-3-flash" } };
    expect(isPlaceholderGate(realGate)).toBe(false);
  });
});
