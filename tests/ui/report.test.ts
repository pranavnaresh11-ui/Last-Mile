import { describe, expect, it } from "vitest";
import { COPY, ExportResultSchema, type VerificationRecord } from "@/contracts";
import exportOk from "@/contracts/fixtures/export-ok.json";
import { hashText } from "@/core/gate/status";
import { buildMarkdown, checkHash, countChecks, parseRecordFile, reportFilename, statusLine, summarize } from "@/features/report/logic";

const fixture = ExportResultSchema.parse(exportOk);
const sample = fixture.record!;
const text = "Không lái xe qua đường ngập nước.";
const real: VerificationRecord = {
  ...sample,
  languageCode: "vi",
  text,
  textHash: hashText(text),
  checkedAt: "2026-12-13T02:00:00Z",
  exportedAt: "2026-12-13T02:05:00Z",
  modelIds: { generator: "gemini-2.5-flash", verifier: "groq:openai/gpt-oss-120b", extractor: null },
  checks: [
    { id: "negation_marker", layer: "rule", status: "pass", label: "Negation kept", reason: "The do-not marker is present." },
    { id: "fact_negation", layer: "model", status: "skip", label: "Negation (AI)", reason: "Model check unavailable (no API key)." },
    { id: "times", layer: "rule", status: "warn", label: "Times", reason: "Time written differently." },
    { id: "alert_current", layer: "export", status: "pass", label: "Alert still current", reason: "Historical replay." },
  ],
};

describe("after-action report: loading", () => {
  it("accepts a bare verification record", () => {
    const r = parseRecordFile("a.json", JSON.stringify(real));
    expect(r.errors).toEqual([]);
    expect(r.records).toHaveLength(1);
    expect(r.records[0]!.hash).toBe("match");
  });
  it("accepts a whole export response and arrays", () => {
    const r = parseRecordFile("b.json", JSON.stringify([{ ...fixture, record: real }, real]));
    expect(r.records.map((x) => x.sourceName)).toEqual(["b.json #1", "b.json #2"]);
  });
  it("reports a blocked export instead of inventing a record", () => {
    const r = parseRecordFile("c.json", JSON.stringify({ ...fixture, ok: false, record: null, blockedReason: "Alert updated." }));
    expect(r.records).toEqual([]);
    expect(r.errors[0]!.message).toMatch(/blocked.*Alert updated/);
  });
  it("rejects files that are not records", () => {
    expect(parseRecordFile("d.json", "{not json").errors[0]!.message).toBe("Not valid JSON.");
    const bad = parseRecordFile("e.json", JSON.stringify({ ...real, gateStatus: "safe" }));
    expect(bad.records).toEqual([]);
    expect(bad.errors[0]!.message).toMatch(/^Not a Last Mile verification record/);
  });
});

describe("after-action report: honesty", () => {
  it("re-computes the text hash and flags edits and sample data", () => {
    expect(checkHash(real)).toBe("match");
    expect(checkHash({ ...real, text: real.text + " " })).toBe("mismatch");
    expect(checkHash(sample)).toBe("sample");
  });
  it("never states a pass for sample data or edited text", () => {
    const [ok] = parseRecordFile("a.json", JSON.stringify(real)).records;
    const [smp] = parseRecordFile("s.json", JSON.stringify(sample)).records;
    const [edited] = parseRecordFile("e.json", JSON.stringify({ ...real, text: "Lái xe qua đường ngập nước." })).records;
    expect(statusLine(ok!)).toBe(COPY.statusLabels.passed_automated);
    expect(statusLine(smp!)).toMatch(/^Not counted: sample data/);
    expect(statusLine(edited!)).toMatch(/^Not counted: the text was changed/);
    expect(buildMarkdown([smp!], "x")).toContain("- Status: Not counted: sample data");
  });
  it("counts skipped model checks as could-not-run, never as passes", () => {
    expect(countChecks(real.checks)).toEqual({ total: 4, passed: 2, failed: 0, warned: 1, couldNotRun: 1, skipped: 0 });
  });
  it("summarizes across records", () => {
    const loaded = [...parseRecordFile("a.json", JSON.stringify(real)).records, ...parseRecordFile("s.json", JSON.stringify(sample)).records];
    const s = summarize(loaded);
    expect(s.records).toBe(2);
    // The sample record's "passed" is never counted.
    expect(s.byStatus.passed_automated).toBe(1);
    expect(s.statusNotCounted).toBe(1);
    expect(s.languages).toEqual(["bn", "vi"]);
    expect(s.hashMatches).toBe(1);
    expect(s.sampleRecords).toBe(1);
    expect(s.firstCheckedAt).toBe("2026-12-13T00:00:00Z");
    expect(s.models).toContain("gpt-oss-120b (on Groq)");
  });
  it("writes Markdown with the facts and caveats", () => {
    const loaded = parseRecordFile("a.json", JSON.stringify(real)).records;
    const out = buildMarkdown(loaded, "2026-12-13T12:00:00.000Z");
    expect(out).toMatch(/^# After-action report\n/);
    expect(out).toContain(COPY.neverSends);
    expect(out).toContain(text);
    expect(out).toContain("| Negation (AI) | model | Could not run |");
    expect(out).toContain("Matches the text (re-computed in this browser)");
    expect(out).toContain("could not run 1");
    expect(out).toContain("Not available yet: delivery and acknowledgement");
    expect(out).toContain("cannot re-verify it");
    expect(out).toContain("writer gemini-2.5-flash; checker gpt-oss-120b (on Groq); fact extractor none");
    expect(reportFilename("2026-12-13T12:00:00.000Z")).toBe("lastmile-after-action-20261213T120000.md");
  });
  it("escapes table pipes and newlines in reasons", () => {
    const r = { ...real, checks: [{ ...real.checks[0]!, reason: "a | b\nc" }] };
    const out = buildMarkdown(parseRecordFile("p.json", JSON.stringify(r)).records, "x");
    expect(out).toContain("a \\| b c");
  });
});
