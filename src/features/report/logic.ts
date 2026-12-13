// After-action reports (planned item "After-action reports"). Everything runs in the browser on files the
// user picks; nothing is sent to or stored on the server. Pure functions so they can be unit tested.
import { COPY, ExportResultSchema, VerificationRecordSchema, type CheckResult, type VerificationRecord } from "@/contracts";
import { hashText } from "@/core/gate/status";
import { couldNotRun, rowWord } from "@/features/verification/logic";
import { modelLabel } from "@/lib/client/modelLabel";

export interface LoadedRecord {
  /** File name plus position when a file holds several records. */
  sourceName: string;
  record: VerificationRecord;
  hash: HashCheck;
  counts: CheckCounts;
}

export interface LoadError {
  sourceName: string;
  message: string;
}

export type HashCheck = "match" | "mismatch" | "sample";

export interface CheckCounts {
  total: number;
  passed: number;
  failed: number;
  warned: number;
  couldNotRun: number;
  skipped: number;
}

/** Records larger than this are refused (a real export is a few kilobytes). */
export const MAX_FILE_BYTES = 2_000_000;

/** An all-zero hash marks sample/fixture data, never a real export (same rule as the export panel). */
const SAMPLE_HASH = /^0+$/;

export function checkHash(r: Pick<VerificationRecord, "text" | "textHash">): HashCheck {
  if (SAMPLE_HASH.test(r.textHash)) return "sample";
  return hashText(r.text) === r.textHash.toLowerCase() ? "match" : "mismatch";
}

export function countChecks(checks: CheckResult[]): CheckCounts {
  const c: CheckCounts = { total: checks.length, passed: 0, failed: 0, warned: 0, couldNotRun: 0, skipped: 0 };
  for (const x of checks) {
    if (couldNotRun(x)) c.couldNotRun++;
    else if (x.status === "pass") c.passed++;
    else if (x.status === "fail") c.failed++;
    else if (x.status === "warn") c.warned++;
    else c.skipped++;
  }
  return c;
}

function toLoaded(sourceName: string, record: VerificationRecord): LoadedRecord {
  return { sourceName, record, hash: checkHash(record), counts: countChecks(record.checks) };
}

/**
 * Parse one downloaded file. Accepts a verification record (the "Download verification record (.json)"
 * button), a whole export response with a `record`, or an array of either. Every record is validated with
 * the contract schema; anything that does not match is reported, never guessed at.
 */
export function parseRecordFile(name: string, text: string): { records: LoadedRecord[]; errors: LoadError[] } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { records: [], errors: [{ sourceName: name, message: "Not valid JSON." }] };
  }
  const items = Array.isArray(json) ? json : [json];
  const records: LoadedRecord[] = [];
  const errors: LoadError[] = [];
  items.forEach((item, i) => {
    const label = items.length > 1 ? `${name} #${i + 1}` : name;
    const direct = VerificationRecordSchema.safeParse(item);
    if (direct.success) {
      records.push(toLoaded(label, direct.data));
      return;
    }
    const wrapped = ExportResultSchema.safeParse(item);
    if (wrapped.success) {
      if (wrapped.data.record) records.push(toLoaded(label, wrapped.data.record));
      else errors.push({ sourceName: label, message: `This export was blocked, so it has no verification record${wrapped.data.blockedReason ? `: ${wrapped.data.blockedReason}` : "."}` });
      return;
    }
    const first = direct.error.issues[0];
    const where = first?.path.length ? ` (at ${first.path.join(".")})` : "";
    errors.push({ sourceName: label, message: `Not a Last Mile verification record${where}: ${first?.message ?? "schema mismatch"}.` });
  });
  return { records, errors };
}

/** Oldest checkedAt first; records with the same time keep file order. */
export function sortRecords(records: LoadedRecord[]): LoadedRecord[] {
  return [...records].sort((a, b) => Date.parse(a.record.checkedAt) - Date.parse(b.record.checkedAt));
}

export interface ReportSummary {
  records: number;
  /** Gate status counts, only for records whose text still matches its hash. */
  byStatus: Record<VerificationRecord["gateStatus"], number>;
  /** Records whose status is not counted (sample data, or text changed after the check). */
  statusNotCounted: number;
  languages: string[];
  channels: string[];
  alerts: string[];
  firstCheckedAt: string | null;
  lastExportedAt: string | null;
  checks: CheckCounts;
  hashMatches: number;
  hashMismatches: number;
  sampleRecords: number;
  models: string[];
}

export function summarize(records: LoadedRecord[]): ReportSummary {
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort();
  const times = (xs: string[]) => xs.filter((x) => !Number.isNaN(Date.parse(x))).sort((a, b) => Date.parse(a) - Date.parse(b));
  const trusted = records.filter(statusCounts);
  const checks = countChecks(records.flatMap((r) => r.record.checks));
  const checked = times(records.map((r) => r.record.checkedAt));
  const exported = times(records.map((r) => r.record.exportedAt));
  return {
    records: records.length,
    byStatus: {
      passed_automated: trusted.filter((r) => r.record.gateStatus === "passed_automated").length,
      failed: trusted.filter((r) => r.record.gateStatus === "failed").length,
      needs_human: trusted.filter((r) => r.record.gateStatus === "needs_human").length,
    },
    statusNotCounted: records.length - trusted.length,
    languages: uniq(records.map((r) => r.record.languageCode)),
    channels: uniq(records.map((r) => r.record.channel)),
    alerts: uniq(records.map((r) => (r.record.alertId ? `${r.record.alertId}${r.record.alertVersion ? ` (version ${r.record.alertVersion})` : ""}` : null))),
    firstCheckedAt: checked[0] ?? null,
    lastExportedAt: exported.at(-1) ?? null,
    checks,
    hashMatches: records.filter((r) => r.hash === "match").length,
    hashMismatches: records.filter((r) => r.hash === "mismatch").length,
    sampleRecords: records.filter((r) => r.hash === "sample").length,
    models: uniq(records.flatMap((r) => [r.record.modelIds.generator, r.record.modelIds.verifier, r.record.modelIds.extractor].map((m) => modelLabel(m)))),
  };
}

/** A recorded gate status only applies when the text still matches the hash it was checked with. */
export const statusCounts = (r: Pick<LoadedRecord, "hash">): boolean => r.hash === "match";

/** The status as the report states it. Sample data and edited text never show as a pass. */
export function statusLine(r: Pick<LoadedRecord, "hash" | "record">): string {
  const recorded = STATUS_LABEL[r.record.gateStatus];
  if (r.hash === "sample") return `Not counted: sample data (the file says "${recorded}", but its hash is all zeros)`;
  if (r.hash === "mismatch") return `Not counted: the text was changed after it was checked (the file says "${recorded}")`;
  return recorded;
}

export const HASH_WORD: Record<HashCheck, string> = {
  match: "Matches the text (re-computed in this browser)",
  mismatch: "Does NOT match the text: the text was changed after it was checked",
  sample: "All zeros: sample data, not a real export",
};

export const TOKEN_NOTE =
  "The server writes a verification record only after it has verified the signed check token for this exact text. The record does not carry the token, so this report cannot re-verify it; it re-computes the text hash instead.";

export const NOT_TRACKED_NOTE =
  "Not available yet: delivery and acknowledgement. Last Mile never sends alerts, so this report cannot say who received a message. Delivery tracking is planned.";

export const MODEL_CHECK_NOTE =
  "The record names the models that wrote and checked the text. It keeps the rule checks re-run at export and the alert-currency check; the individual AI check rows are not part of the record.";



export const STATUS_LABEL = COPY.statusLabels;

const md = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

/** The printable report as Markdown. `generatedAt` is passed in so the output is deterministic in tests. */
export function buildMarkdown(records: LoadedRecord[], generatedAt: string): string {
  const s = summarize(records);
  const L: string[] = [];
  L.push("# After-action report", "");
  L.push(`Generated ${generatedAt} by Last Mile from ${s.records} downloaded verification ${s.records === 1 ? "record" : "records"}. Nothing was stored on a server.`, "");
  L.push(`> ${COPY.neverSends}`, "");
  L.push("## Summary", "");
  L.push(`- Records: ${s.records}`);
  L.push(`- ${STATUS_LABEL.passed_automated}: ${s.byStatus.passed_automated}; ${STATUS_LABEL.failed}: ${s.byStatus.failed}; ${STATUS_LABEL.needs_human}: ${s.byStatus.needs_human}; not counted: ${s.statusNotCounted}`);
  L.push(`- Alerts: ${s.alerts.join(", ") || "none recorded"}`);
  L.push(`- Languages: ${s.languages.join(", ") || "none"}; channels: ${s.channels.join(", ") || "none"}`);
  L.push(`- First checked: ${s.firstCheckedAt ?? "unknown"}; last exported: ${s.lastExportedAt ?? "unknown"}`);
  L.push(`- Checks in the records: ${s.checks.total} (passed ${s.checks.passed}, failed ${s.checks.failed}, warnings ${s.checks.warned}, could not run ${s.checks.couldNotRun}, skipped ${s.checks.skipped})`);
  L.push(`- Text hash re-computed: ${s.hashMatches} match, ${s.hashMismatches} do not match, ${s.sampleRecords} sample data`);
  L.push(`- Models named in the records: ${s.models.join(", ") || "none recorded"}`);
  L.push("");
  L.push(`Signed token: ${TOKEN_NOTE}`, "");
  L.push(NOT_TRACKED_NOTE, "");
  sortRecords(records).forEach((r, i) => {
    const x = r.record;
    L.push(`## ${i + 1}. ${x.languageCode} · ${x.channel} · ${x.alertId ?? "no alert"}`, "");
    L.push(`- File: ${r.sourceName}`);
    L.push(`- Status: ${statusLine(r)}`);
    L.push(`- Alert version: ${x.alertVersion ?? "none"}; alert status at export: ${x.currency.status} (${x.currency.reason})`);
    L.push(`- Checked: ${x.checkedAt}; exported: ${x.exportedAt}`);
    L.push(`- Reviewer: ${x.reviewer.decision}${x.reviewer.note ? `, note: "${md(x.reviewer.note)}"` : ""}`);
    L.push(`- Models: writer ${modelLabel(x.modelIds.generator) ?? "none"}; checker ${modelLabel(x.modelIds.verifier) ?? "none"}; fact extractor ${modelLabel(x.modelIds.extractor) ?? "none"}`);
    L.push(`- Text hash: \`${x.textHash}\`: ${HASH_WORD[r.hash]}`);
    L.push("", "Prepared text:", "", "```text", x.text, "```", "");
    L.push("| Check | Layer | Result | Reason |", "| --- | --- | --- | --- |");
    for (const c of x.checks) L.push(`| ${md(c.label)} | ${c.layer} | ${rowWord(c)} | ${md(c.reason)} |`);
    L.push("");
    if (x.limitations.length) {
      L.push("Limitations recorded:", "");
      for (const l of x.limitations) L.push(`- ${l}`);
      L.push("");
    }
  });
  return L.join("\n").trimEnd() + "\n";
}

export function reportFilename(generatedAt: string): string {
  return `lastmile-after-action-${generatedAt.slice(0, 19).replace(/[^0-9T]/g, "")}.md`;
}
