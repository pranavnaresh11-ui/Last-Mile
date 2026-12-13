import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { ComposeResultSchema, COPY, ExportResultSchema, GlossarySchema, LanguageConfigSchema, type ExportResult } from "@/contracts";
import exportOk from "@/contracts/fixtures/export-ok.json";
import { POST as composePOST } from "@/app/api/compose/route";
import { POST as exportPOST } from "@/app/api/export/route";
import bnGlossary from "../../content/glossary/bn.json";
import bnConfig from "../../content/languages/bn.json";
import {
  buildBanner,
  buildEmail,
  buildEml,
  buildSocial,
  escapeHtml,
  MORE_EXPORT_LIMITS,
  moreExportFilename,
  moreExportSource,
  safeUrl,
  type MoreExportSource,
} from "@/features/exports/formats";
import { emphasize, englishTerms, flyerState, handoffFromExport, parseHandoff, targetTerms, translationTypeSize, type FlyerHandoff } from "@/features/flyer/logic";
import { alignmentPositions, encodeQr, numDataCodewords, rsDivisor, rsRemainder } from "@/features/flyer/qr";

const TEXT = "এখনই উঁচু স্থানে যান। বন্যার পানিতে গাড়ি চালাবেন না।";
const fixture = ExportResultSchema.parse(exportOk);
function realResult(over: { text?: string; channel?: "flyer" | "wea360" } = {}): ExportResult {
  const text = over.text ?? TEXT;
  return {
    ...fixture,
    ok: true,
    blockedReason: null,
    body: `${COPY.exportHeader}\n\n${text}`,
    record: { ...fixture.record!, text, textHash: "ab".repeat(32), channel: over.channel ?? "wea360", reviewer: { decision: "approved", note: "" }, alertId: "demo-ida-nyc-2021", languageCode: "bn" },
  };
}
const ALERT = { event: "Flash Flood Warning", sourceUrl: "https://mesonet.agron.iastate.edu/api/1/nwstext/202109020128-KOKX-WGUS51-FFWOKX" };

describe("more exports: only from a ready server export of the exact on-screen text", () => {
  it("refuses blocked, sample, or mismatched results", () => {
    expect(moreExportSource(fixture, TEXT, ALERT, "Bengali")).toBeNull(); // all-zero hash sample
    expect(moreExportSource({ ...realResult(), ok: false, blockedReason: "x" }, TEXT, ALERT, "Bengali")).toBeNull();
    expect(moreExportSource(realResult(), `${TEXT} edited`, ALERT, "Bengali")).toBeNull();
    expect(moreExportSource({ ...realResult(), body: "no header" }, TEXT, ALERT, "Bengali")).toBeNull();
  });
  it("uses the record's text, header and source link in every format", () => {
    const src = moreExportSource(realResult(), TEXT, ALERT, "Bengali")!;
    expect(src.text).toBe(TEXT);
    const email = buildEmail(src);
    expect(email.body.startsWith(COPY.exportHeader)).toBe(true);
    expect(email.body).toContain(TEXT);
    expect(email.body).toContain(`Source alert: ${ALERT.sourceUrl}`);
    expect(email.subject).toMatch(/^UNOFFICIAL DRAFT: Flash Flood Warning \(Bengali\)/);
    expect(email.fits).toBe(true);
    const social = buildSocial(src);
    expect(social.text.startsWith(COPY.exportHeader)).toBe(true);
    expect(social.text).toContain(TEXT);
    expect(social.text).toContain(ALERT.sourceUrl);
    const banner = buildBanner(src);
    expect(banner.html).toContain(escapeHtml(COPY.exportHeader));
    expect(banner.html).toContain(`lang="bn"`);
    expect(banner.html).toContain(TEXT);
    expect(banner.html).toContain(`href="${ALERT.sourceUrl}"`);
  });
  it("states every limit as our choice", () => {
    for (const l of Object.values(MORE_EXPORT_LIMITS)) expect(l.note).toMatch(/^Our choice/);
  });
  it("never shortens: an over-long text is flagged, not trimmed", () => {
    const long = "ক".repeat(800);
    const src = moreExportSource(realResult({ text: long }), long, ALERT, "Bengali")!;
    const s = buildSocial(src);
    expect(s.measure.fits).toBe(false);
    expect(s.text).toContain(long);
    expect(buildBanner(src).measure.fits).toBe(false);
  });
  it("escapes HTML and drops non-http links", () => {
    const src: MoreExportSource = { ...moreExportSource(realResult(), TEXT, ALERT, "Bengali")!, text: `<script>alert(1)</script>`, sourceUrl: safeUrl("javascript:alert(1)") };
    const b = buildBanner(src);
    expect(b.html).not.toContain("<script>");
    expect(b.html).toContain("&lt;script&gt;");
    expect(b.html).not.toContain("javascript:");
    expect(b.html).toContain("no link available");
    expect(safeUrl("https://api.weather.gov/alerts/x")).toBe("https://api.weather.gov/alerts/x");
  });
  it("builds an unsent .eml with a UTF-8 base64 body that decodes back to the email", () => {
    const email = buildEmail(moreExportSource(realResult(), TEXT, ALERT, "Bengali")!);
    const eml = buildEml(email);
    expect(eml).toContain("X-Unsent: 1");
    expect(eml).not.toMatch(/^To:/m);
    const b64 = eml.split("\r\n\r\n")[1]!.replace(/\r\n/g, "");
    expect(Buffer.from(b64, "base64").toString("utf8")).toBe(email.body.replace(/\n/g, "\r\n"));
    expect(moreExportFilename("urn:oid:1/x", "bn", "banner", "html")).toBe("lastmile-urn_oid_1_x-bn-banner.html");
  });
});

describe("real routes, in-process: demo compose pass -> export -> more formats", () => {
  it("derives the formats from a real server export (skips if this server issues no token)", async () => {
    const cRes = await composePOST(
      new NextRequest("http://localhost/api/compose", {
        method: "POST",
        body: JSON.stringify({ alertId: "demo-ida-nyc-2021", mode: "demo", languageCode: "bn", format: "wea360", translator: "llm" }),
      }),
    );
    expect(cRes.status).toBe(200);
    const compose = ComposeResultSchema.parse(await cRes.json());
    const gate = compose.final;
    if (gate.status !== "passed_automated" || !gate.token) return; // no signing key: export stays closed, nothing to derive
    const eRes = await exportPOST(
      new NextRequest("http://localhost/api/export", {
        method: "POST",
        body: JSON.stringify({ candidateText: gate.candidateText, token: gate.token, channel: "wea360", reviewer: { decision: "approved", note: "" }, demoSimulation: "none" }),
      }),
    );
    const result = ExportResultSchema.parse(await eRes.json());
    expect(result.ok).toBe(true);
    const src = moreExportSource(result, gate.candidateText, ALERT, "Bengali");
    expect(src?.text).toBe(gate.candidateText);
    expect(buildSocial(src!).text).toContain(gate.candidateText);
    // A wea360 export never opens the flyer layout.
    expect(handoffFromExport(result, gate.token, gate.candidateText, "demo")).toBeNull();
    // An edited text gets nothing.
    expect(moreExportSource(result, `${gate.candidateText}!`, ALERT, "Bengali")).toBeNull();
  });
});

describe("flyer gating", () => {
  const handoff: FlyerHandoff = { v: 1, alertId: "demo-ida-nyc-2021", mode: "demo", languageCode: "bn", text: TEXT, token: "t.s", reviewer: { decision: "approved", note: "" } };
  it("hand-off only from a ready flyer-format export of the same text", () => {
    expect(handoffFromExport(realResult({ channel: "flyer" }), "t.s", TEXT, "demo")).toEqual(handoff);
    expect(handoffFromExport(realResult({ channel: "wea360" }), "t.s", TEXT, "demo")).toBeNull();
    expect(handoffFromExport(realResult({ channel: "flyer" }), "", TEXT, "demo")).toBeNull();
    expect(handoffFromExport(realResult({ channel: "flyer" }), "t.s", "other", "demo")).toBeNull();
  });
  it("parses only a well-formed hand-off for this alert", () => {
    expect(parseHandoff(JSON.stringify(handoff), "demo-ida-nyc-2021")).toEqual(handoff);
    expect(parseHandoff(JSON.stringify(handoff), "other-alert")).toBeNull();
    expect(parseHandoff("{", "demo-ida-nyc-2021")).toBeNull();
    expect(parseHandoff(null, "demo-ida-nyc-2021")).toBeNull();
  });
  it("prints only after the server re-check passed for this exact flyer text", () => {
    expect(flyerState(null, undefined, false, false).kind).toBe("no_text");
    expect(flyerState(handoff, undefined, true, false).kind).toBe("checking");
    expect(flyerState(handoff, undefined, false, true).kind).toBe("not_checked");
    expect(flyerState(handoff, { ...realResult({ channel: "flyer" }), ok: false, blockedReason: "Alert cancelled." }, false, false)).toEqual({
      kind: "not_checked",
      reason: "Alert cancelled.",
    });
    expect(flyerState(handoff, realResult({ channel: "wea360" }), false, false).kind).toBe("not_checked");
    expect(flyerState(handoff, fixture, false, false).kind).toBe("not_checked");
    expect(flyerState(handoff, realResult({ channel: "flyer" }), false, false).kind).toBe("passed");
  });
  it("type size steps down for longer text", () => {
    expect(translationTypeSize("ক".repeat(100))).toBe("xl");
    expect(translationTypeSize("ক".repeat(300))).toBe("lg");
    expect(translationTypeSize("ক".repeat(600))).toBe("md");
  });
});

describe("flyer emphasis uses sourced content only, whole words only", () => {
  const glossary = GlossarySchema.parse(bnGlossary);
  const config = LanguageConfigSchema.parse(bnConfig);
  it("skips needsReview glossary entries", () => {
    const terms = targetTerms(glossary, config).map((t) => t.text);
    for (const e of glossary.entries.filter((x) => x.status === "needsReview")) expect(terms).not.toContain(e.target);
  });
  it("marks a sourced hazard term and a standalone negation marker, not markers inside words", () => {
    const segs = emphasize("আকস্মিক বন্যা। গাড়ি চালাবেন না। নিরাপদ", targetTerms(glossary, config));
    expect(segs.find((s) => s.kind === "hazard")?.text).toBe("আকস্মিক বন্যা");
    expect(segs.filter((s) => s.kind === "action").map((s) => s.text)).toEqual(["না"]);
    expect(segs.map((s) => s.text).join("")).toBe("আকস্মিক বন্যা। গাড়ি চালাবেন না। নিরাপদ");
  });
  it("English: do not / don't and sourced triggers, case-insensitive", () => {
    const segs = emphasize("Do not travel. Flash flooding. Turn around, don't drown.", englishTerms(glossary));
    const hits = segs.filter((s) => s.kind).map((s) => s.text);
    expect(hits).toContain("Do not");
    expect(hits).toContain("don't");
    expect(hits).toContain("Flash flooding");
  });
});

describe("QR encoder", () => {
  it("capacities and alignment positions match the standard", () => {
    expect(numDataCodewords(1, "M")).toBe(16);
    expect(numDataCodewords(2, "M")).toBe(28);
    expect(numDataCodewords(5, "Q")).toBe(62);
    expect(alignmentPositions(2)).toEqual([6, 18]);
    expect(alignmentPositions(7)).toEqual([6, 22, 38]);
  });
  it("Reed-Solomon matches the published HELLO WORLD 1-M example", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(rsRemainder(data, rsDivisor(10))).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });
  it("draws finder patterns, timing and a decodable format field", () => {
    const url = "https://mesonet.agron.iastate.edu/api/1/nwstext/202109020128-KOKX-WGUS51-FFWOKX";
    const q = encodeQr(url, "M");
    expect(q.size).toBe(q.version * 4 + 17);
    const m = q.modules;
    for (const [x0, y0] of [[0, 0], [q.size - 7, 0], [0, q.size - 7]] as const) {
      for (let i = 0; i < 7; i++) {
        expect(m[y0]![x0 + i]).toBe(true);
        expect(m[y0 + 6]![x0 + i]).toBe(true);
      }
      expect(m[y0 + 3]![x0 + 3]).toBe(true);
      expect(m[y0 + 1]![x0 + 1]).toBe(false);
    }
    for (let i = 8; i < q.size - 8; i++) expect(m[6]![i]).toBe(i % 2 === 0);
    // Read the first format copy back: level M (00) and the chosen mask.
    let bits = 0;
    const read = (x: number, y: number, i: number) => (bits |= (m[y]![x] ? 1 : 0) << i);
    for (let i = 0; i <= 5; i++) read(8, i, i);
    read(8, 7, 6);
    read(8, 8, 7);
    read(7, 8, 8);
    for (let i = 9; i < 15; i++) read(14 - i, 8, i);
    const data = (bits ^ 0x5412) >>> 10;
    expect(data >>> 3).toBe(0);
    expect(data & 7).toBe(q.mask);
    expect(m[q.size - 8]![8]).toBe(true); // dark module
  });
  it("throws on text too long for any version", () => {
    expect(() => encodeQr("x".repeat(3000), "M")).toThrow();
  });
});
