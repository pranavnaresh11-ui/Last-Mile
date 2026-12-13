import { describe, expect, it } from "vitest";
import type { GateResult } from "@/contracts";
import { geometryToPath } from "@/features/design-studio/areaPath";
import { buildPdfFromJpegs } from "@/features/design-studio/exportPdf";
import { commit, initHistory, redo, undo } from "@/features/design-studio/history";
import { WATERMARK_TEXT, designStatus } from "@/features/design-studio/link";
import { emptyPage, shapeElement, textElement, type MessageLink } from "@/features/design-studio/model";
import { addElements, groupElements, ungroupElements } from "@/features/design-studio/ops";

describe("design studio honesty & watermark rules", () => {
  const link: MessageLink = {
    incidentId: "demo-ida-nyc-2021",
    incidentTitle: "Hurricane Ida replay",
    mode: "demo",
    languageCode: "vi",
    languageName: "Vietnamese",
    format: "wea360",
    textHash: "hash-v1",
    text: "Cảnh báo lũ quét",
    alertVersion: "2021-09-02T01:28:00Z",
    checkedAt: "2026-12-13T14:40:00Z",
  };

  const signedGate = {
    status: "passed_automated",
    token: "signed-token",
    textHash: "hash-v1",
    candidateText: "Cảnh báo lũ quét",
    checks: [],
    modelIds: { generator: "gemini", verifier: "claude:claude-sonnet-5-5" },
  } as unknown as GateResult;

  it("forces NOT CHECKED watermark when unlinked, edited on canvas, outdated, or failed", () => {
    const unlinked = designStatus({ link: null, current: null, currentState: "ready", canvasMessageTexts: [], review: null });
    expect(unlinked.watermark).toBe("not_checked");
    expect(WATERMARK_TEXT[unlinked.watermark as "not_checked"]).toContain("NOT CHECKED");

    const edited = designStatus({ link, current: signedGate, currentState: "ready", canvasMessageTexts: ["Edited text!"], review: null });
    expect(edited.canvasEdited).toBe(true);
    expect(edited.checked).toBe(false);
    expect(edited.watermark).toBe("not_checked");

    const outdated = designStatus({
      link,
      current: { ...signedGate, textHash: "hash-v2" },
      currentState: "ready",
      canvasMessageTexts: ["Cảnh báo lũ quét"],
      review: null,
    });
    expect(outdated.needsUpdate).toBe(true);
    expect(outdated.watermark).toBe("not_checked");
  });

  it("removes watermark ONLY when server passed with token AND human approved exact text hash", () => {
    const unreviewed = designStatus({ link, current: signedGate, currentState: "ready", canvasMessageTexts: ["Cảnh báo lũ quét"], review: null });
    expect(unreviewed.checked).toBe(true);
    expect(unreviewed.approved).toBe(false);
    expect(unreviewed.watermark).toBe("not_reviewed");

    const approved = designStatus({
      link,
      current: signedGate,
      currentState: "ready",
      canvasMessageTexts: ["Cảnh báo lũ quét"],
      review: { textHash: "hash-v1", decision: "approved", note: "OK", reviewerName: "Dana", at: "2026-12-13T15:00:00Z" },
    });
    expect(approved.approved).toBe(true);
    expect(approved.watermark).toBe("none");
  });
});

describe("design studio ops, history, geometry, and PDF export", () => {
  it("groups, ungroups, and supports undo/redo cleanly", () => {
    const p0 = emptyPage(816, 1056);
    const a = textElement({ text: "Title", x: 20, y: 20, width: 200 });
    const b = shapeElement({ shape: "rect", x: 20, y: 80, width: 200, height: 100 });
    const p1 = addElements(p0, [a, b]);
    const grouped = groupElements(p1, [a.id, b.id]);
    expect(grouped.groupId).not.toBeNull();
    expect(grouped.page.elements).toHaveLength(1);
    const ungrouped = ungroupElements(grouped.page, [grouped.groupId!]);
    expect(ungrouped.page.elements).toHaveLength(2);

    const h0 = initHistory({ pages: [p0] });
    const h1 = commit(h0, { pages: [p1] });
    expect(undo(h1).present.pages[0]?.elements).toHaveLength(0);
    expect(redo(undo(h1)).present.pages[0]?.elements).toHaveLength(2);
  });

  it("converts GeoJSON warning polygon to SVG path and builds valid PDF bytes", () => {
    const path = geometryToPath({
      type: "Polygon",
      coordinates: [[[-74.0, 40.7], [-73.9, 40.7], [-73.9, 40.8], [-74.0, 40.7]]],
    });
    expect(path?.d).toMatch(/^M.*Z$/);

    const fakeJpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
    const pdf = buildPdfFromJpegs([{ jpegDataUrl: fakeJpeg, widthPx: 816, heightPx: 1056 }]);
    const header = new TextDecoder().decode(pdf.slice(0, 8));
    const trailer = new TextDecoder().decode(pdf.slice(-8));
    expect(header).toBe("%PDF-1.4");
    expect(trailer).toContain("%%EOF");
  });
});
