import { COPY, type Action, type AlertFacts, type CheckId, type CheckResult, type Format, type GateResult, type GateStatus } from "@/contracts";
import type { StatusKind } from "@/components/common/StatusBadge";
import type { VerificationRowStatus } from "@/components/message/VerificationRow";
import { couldNotRun, rateLimited } from "@/features/verification/logic";

/**
 * Pure logic for the Translation and verification workspace: how the server's check rows are grouped
 * into the facts a reader cares about, why a draft is blocked, and how the back-translation compares
 * with the original fact by fact. Nothing here decides a result: every status comes from a row the
 * server returned.
 */

/* ---------- time: one format everywhere (Eastern Time) ---------- */

const ET_DATE = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });
const ET_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

/** "Sep 1, 2021, 9:28 PM ET". Empty string for a missing or unreadable time (never an invented one). */
export function formatEt(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${ET_DATE.format(d)}, ${ET_TIME.format(d)} ET`;
}

/* ---------- raw keys to words ---------- */

const KEY_LABELS: Record<string, string> = {
  higher_lower: "higher ground",
  north_south: "north or south",
  east_west: "east or west",
  inside_outside: "inside or outside",
  up_down: "up or down",
  hazard_flash_flood: "the flash flood hazard",
  emergency_level: "the emergency level",
  move_higher_ground: "“move to higher ground”",
  expiry_time: "the time it ends",
  flash_flood_emergency: "flash flood emergency",
  flash_flood_warning: "flash flood warning",
  protective_action: "what to do",
  leave_area: "leaving the area",
  turn_around: "“turn around, don’t drown”",
};

/** A content key such as `do_not_travel_or_drive` as words: "do not travel or drive" in quotes. */
export function humanizeKey(key: string): string {
  const known = KEY_LABELS[key];
  if (known) return known;
  const words = key.replaceAll("_", " ");
  return /^(do not|dont|never|avoid)\b/.test(words) ? `“${words}”` : words;
}

/** Replaces snake_case keys inside a server reason with words. The reason is otherwise unchanged. */
export function humanizeText(text: string): string {
  return text.replace(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g, (m) => humanizeKey(m));
}

/* ---------- formats ---------- */

export const FORMAT_LABEL: Record<Format, { label: string; short: string; hint: string }> = {
  wea360: { label: "Phone alert 360", short: "360", hint: "standard" },
  wea90: { label: "Phone alert 90", short: "90", hint: "stress test" },
  sms: { label: "SMS", short: "SMS", hint: "2 segments" },
  radio: { label: "Radio", short: "Radio", hint: "about 30 s" },
  flyer: { label: "Flyer", short: "Flyer", hint: "600 characters" },
};

/* ---------- status vocabulary ---------- */

export function rowStatus(c: Pick<CheckResult, "status" | "layer" | "reason">): VerificationRowStatus {
  if (couldNotRun(c)) return "could_not_run";
  return c.status === "skip" ? "skipped" : c.status;
}

export const GATE_STATUS_KIND: Record<GateStatus, StatusKind> = {
  passed_automated: "pass",
  failed: "blocked",
  needs_human: "warn",
};

export const LAYER_TAG: Record<CheckResult["layer"], string> = {
  source: "Source",
  rule: "Rule",
  model: "AI check",
  export: "Export",
};

/* ---------- the gate, grouped by the fact a reader cares about ---------- */

export type GateGroupKey = "hazard" | "location" | "direction" | "time" | "negation" | "instruction" | "language" | "back" | "export" | "other";

const GROUP_DEFS: { key: GateGroupKey; label: string; question: string; ids: CheckId[] }[] = [
  { key: "hazard", label: "Hazard", question: "Does it name the same danger?", ids: ["hazard_term", "fact_hazard"] },
  { key: "location", label: "Location", question: "Are the places the same?", ids: ["location", "fact_location"] },
  { key: "direction", label: "Direction", question: "Is the direction of travel unchanged?", ids: ["polarity", "fact_direction"] },
  { key: "time", label: "Time and numbers", question: "Are the times and numbers the same?", ids: ["times", "numbers", "fact_time", "fact_numbers"] },
  { key: "negation", label: "Negation", question: "Does every “do not” still say do not?", ids: ["negation_marker", "fact_negation"] },
  {
    key: "instruction",
    label: "Critical instruction",
    question: "Does it still tell people what to do, with nothing added?",
    ids: ["source_has_instruction", "must_preserve", "fact_protective_action", "no_added_instruction"],
  },
  { key: "language", label: "Language and format", question: "Right script, approved terms, inside the limit?", ids: ["script", "glossary", "encoding", "char_limit"] },
  { key: "back", label: "Back-translation", question: "Could a separate model read it back to English?", ids: ["back_translation"] },
  { key: "export", label: "Alert still current", question: "Is the warning still in effect?", ids: ["alert_current"] },
];

export interface GateGroup {
  key: GateGroupKey;
  label: string;
  question: string;
  checks: CheckResult[];
  status: VerificationRowStatus;
  /** Status word for the group. Never "Passed" unless every check that should have run did run and none failed. */
  word: string;
}

const count = (checks: CheckResult[], s: VerificationRowStatus) => checks.filter((c) => rowStatus(c) === s).length;

export function groupStatus(checks: CheckResult[]): { status: VerificationRowStatus; word: string } {
  const fails = count(checks, "fail");
  const notRun = count(checks, "could_not_run");
  const warns = count(checks, "warn");
  const passes = count(checks, "pass");
  if (fails > 0) return { status: "fail", word: fails === checks.length || checks.length === 1 ? "Failed" : `${fails} of ${checks.length} failed` };
  if (notRun > 0) return { status: "could_not_run", word: notRun === checks.length ? "Could not run" : `${notRun} of ${checks.length} could not run` };
  if (warns > 0) return { status: "warn", word: passes > 0 ? "Passed with a warning" : "Warning" };
  if (passes > 0) return { status: "pass", word: "Passed" };
  return { status: "skipped", word: "Skipped" };
}

/** Groups the server's rows. Every row lands in exactly one group; unknown ids go to "Other checks". */
export function groupGate(checks: CheckResult[]): GateGroup[] {
  const used = new Set<CheckResult>();
  const groups: GateGroup[] = [];
  for (const def of GROUP_DEFS) {
    const mine = checks.filter((c) => def.ids.includes(c.id));
    if (mine.length === 0) continue;
    for (const c of mine) used.add(c);
    groups.push({ key: def.key, label: def.label, question: def.question, checks: mine, ...groupStatus(mine) });
  }
  const rest = checks.filter((c) => !used.has(c));
  if (rest.length > 0) groups.push({ key: "other", label: "Other checks", question: "", checks: rest, ...groupStatus(rest) });
  return groups;
}

export function groupKeyOf(id: CheckId): GateGroupKey {
  return GROUP_DEFS.find((d) => d.ids.includes(id))?.key ?? "other";
}

export interface GateTally {
  total: number;
  passed: number;
  failed: number;
  warned: number;
  couldNotRun: number;
  skipped: number;
}

export function tally(checks: CheckResult[]): GateTally {
  return {
    total: checks.length,
    passed: count(checks, "pass"),
    failed: count(checks, "fail"),
    warned: count(checks, "warn"),
    couldNotRun: count(checks, "could_not_run"),
    skipped: count(checks, "skipped"),
  };
}

/* ---------- why blocked ---------- */

export interface BlockReason {
  id: CheckId;
  group: GateGroupKey;
  label: string;
  reason: string;
  kind: "fail" | "could_not_run" | "warn";
}

export interface WhyBlocked {
  title: string;
  /** One plain sentence above the list. */
  summary: string;
  reasons: BlockReason[];
}

/**
 * The plain-language explanation shown above the rows when a draft cannot be exported.
 * Null for a pass. Every reason is the server's own text for a row it returned.
 */
export function whyBlocked(gate: Pick<GateResult, "status" | "checks">): WhyBlocked | null {
  if (gate.status === "passed_automated") return null;
  const pick = (kind: BlockReason["kind"]): BlockReason[] =>
    gate.checks
      .filter((c) => rowStatus(c) === kind)
      .map((c) => ({ id: c.id, group: groupKeyOf(c.id), label: c.label, reason: humanizeText(c.reason), kind }));
  const fails = pick("fail");
  const notRun = pick("could_not_run");
  if (gate.status === "failed") {
    return {
      title: "Why this draft is blocked",
      summary:
        fails.length === 1
          ? "One check failed, so this text cannot be exported. Fix it and check again."
          : `${fails.length} checks failed, so this text cannot be exported. Fix them and check again.`,
      reasons: fails,
    };
  }
  const reasons = [...fails, ...notRun];
  const allRateLimited = notRun.length > 0 && gate.checks.filter((c) => couldNotRun(c)).every((c) => rateLimited(c));
  return {
    title: "Why this needs a human",
    summary:
      notRun.length > 0 && fails.length === 0
        ? `${notRun.length} ${notRun.length === 1 ? "check" : "checks"} could not run${allRateLimited ? " (the checker's provider was limiting requests)" : ""}, so the result is not a pass. A person who reads the language has to decide.`
        : reasons.length > 0
          ? "The automated checks could not settle this text. A person who reads the language has to decide."
          : "The automated checks could not settle this text. A person who reads the language has to decide.",
    reasons: reasons.length > 0 ? reasons : pick("warn"),
  };
}

/** One sentence for a verdict chip or a table cell: the status word plus the first failing reason. */
export function verdictLine(gate: Pick<GateResult, "status" | "checks">): string {
  const why = whyBlocked(gate);
  const first = why?.reasons[0];
  return first ? `${COPY.statusLabels[gate.status]}. ${first.label}: ${first.reason}` : COPY.statusLabels[gate.status];
}

/* ---------- back-translation, fact by fact ---------- */

export type FactMatch = "exact" | "paraphrase" | "mismatch" | "not_compared";
export type FactCategory = "hazard" | "location" | "direction" | "time" | "number" | "action";

export const FACT_CATEGORY_LABEL: Record<FactCategory, string> = {
  hazard: "Hazard",
  location: "Location",
  direction: "Direction",
  time: "Time",
  number: "Number",
  action: "Instruction",
};

export const FACT_MATCH_META: Record<FactMatch, { word: string; status: StatusKind; note: string }> = {
  exact: { word: "Same words", status: "pass", note: "The back-translation uses the same words as the original." },
  paraphrase: { word: "Reworded, accepted", status: "warn", note: "Different words. The checker judged the meaning to be the same." },
  mismatch: { word: "Does not match", status: "fail", note: "The checker judged the meaning to be different or missing." },
  not_compared: { word: "Not compared", status: "not_checked", note: "The AI check for this fact did not run." },
};

export interface FactRow {
  id: string;
  category: FactCategory;
  /** What the original says. Null for something that appears only in the back-translation. */
  source: string | null;
  /** What the back-translation says for this fact (empty when nothing corresponds). */
  back: string[];
  match: FactMatch;
  /** The server row this status was read from. */
  checkId: CheckId;
}

const normFact = (s: string) =>
  s
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s:]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:(?:until|to|into|in|on|at|the|a|an)\s+)+/, "");

export const actionText = (a: Action): string => `${a.negated ? "do not " : ""}${a.verb}${a.object ? ` ${a.object}` : ""}`;

function statusOf(checks: CheckResult[], id: CheckId): VerificationRowStatus | null {
  const c = checks.find((x) => x.id === id);
  return c ? rowStatus(c) : null;
}

/** pass (or warn) on the meaning check = accepted; fail = mismatch; anything else = not compared. */
function judged(checks: CheckResult[], ...ids: CheckId[]): Exclude<FactMatch, "exact"> {
  const states = ids.map((id) => statusOf(checks, id));
  if (states.some((s) => s === "fail")) return "mismatch";
  if (states.every((s) => s === "pass" || s === "warn")) return "paraphrase";
  return "not_compared";
}

/**
 * Compares the facts the checker read from the original with the facts it read from its own
 * back-translation. Identical wording is "exact" and gets no highlight. Different wording takes the
 * status of the server's meaning check for that fact: accepted (amber), mismatch (red), or not compared.
 * Nothing is marked as a mismatch unless a server row failed.
 */
export function compareFacts(source: AlertFacts | null, back: AlertFacts | null, checks: CheckResult[]): FactRow[] {
  if (!source || !back) return [];
  const rows: FactRow[] = [];

  const list = (category: FactCategory, src: string[], bk: string[], checkId: CheckId, extraCheck: CheckId = checkId) => {
    const srcN = src.map(normFact);
    const leftover = bk.filter((b) => b.trim() && !srcN.includes(normFact(b)));
    let shown = false;
    src.forEach((s, i) => {
      if (!s.trim()) return;
      const same = bk.find((b) => normFact(b) === normFact(s));
      if (same) {
        rows.push({ id: `${category}-${i}`, category, source: s, back: [same], match: "exact", checkId });
        return;
      }
      shown = true;
      rows.push({ id: `${category}-${i}`, category, source: s, back: leftover, match: judged(checks, checkId), checkId });
    });
    if (!shown && leftover.length > 0) {
      rows.push({ id: `${category}-extra`, category, source: null, back: leftover, match: judged(checks, extraCheck), checkId: extraCheck });
    }
  };

  list("hazard", [source.hazard], [back.hazard], "fact_hazard");
  list("location", source.locations, back.locations, "fact_location");
  list("direction", source.directions, back.directions, "fact_direction");
  list("time", source.times, back.times, "fact_time");
  list("number", source.numbers, back.numbers, "fact_numbers");

  const key = (a: Action) => `${a.negated ? "!" : ""}${normFact(a.verb)}|${normFact(a.object ?? "")}`;
  const srcKeys = source.actions.map(key);
  const leftover = back.actions.filter((a) => !srcKeys.includes(key(a))).map(actionText);
  let shown = false;
  source.actions.forEach((a, i) => {
    const same = back.actions.find((b) => key(b) === key(a));
    if (same) {
      rows.push({ id: `action-${i}`, category: "action", source: actionText(a), back: [actionText(same)], match: "exact", checkId: "fact_protective_action" });
      return;
    }
    shown = true;
    const match = a.negated ? judged(checks, "fact_protective_action", "fact_negation") : judged(checks, "fact_protective_action");
    rows.push({ id: `action-${i}`, category: "action", source: actionText(a), back: leftover, match, checkId: a.negated && statusOf(checks, "fact_negation") === "fail" ? "fact_negation" : "fact_protective_action" });
  });
  if (!shown && leftover.length > 0) {
    rows.push({ id: "action-extra", category: "action", source: null, back: leftover, match: judged(checks, "no_added_instruction"), checkId: "no_added_instruction" });
  }
  return rows;
}

export interface Mark {
  term: string;
  kind: "paraphrase" | "mismatch";
}

/** Terms to mark inside the back-translation text. Exact matches are never marked. */
export function backMarks(rows: FactRow[], back: AlertFacts | null): Mark[] {
  const out = new Map<string, Mark["kind"]>();
  const add = (term: string, kind: Mark["kind"]) => {
    const t = term.trim();
    if (t.length < 3) return;
    if (out.get(t) === "mismatch") return;
    out.set(t, kind);
  };
  for (const r of rows) {
    if (r.match !== "paraphrase" && r.match !== "mismatch") continue;
    for (const b of r.back) {
      add(b, r.match);
      if (r.category === "action") add(b.replace(/^do not /, ""), r.match);
    }
    if (r.category === "action" && back) {
      for (const a of back.actions) if (a.object && r.back.includes(actionText(a))) add(a.object, r.match);
    }
  }
  return [...out].map(([term, kind]) => ({ term, kind }));
}

export interface MarkedSegment {
  text: string;
  kind: Mark["kind"] | null;
}

/** Splits text into plain and marked runs. Longest terms win; a mismatch wins over a paraphrase. */
export function markText(text: string, marks: Mark[]): MarkedSegment[] {
  const usable = [...marks].filter((m) => m.term.trim()).sort((a, b) => b.term.length - a.term.length);
  if (usable.length === 0 || !text) return [{ text, kind: null }];
  const kinds = new Map(usable.map((m) => [m.term.toLocaleLowerCase(), m.kind]));
  const re = new RegExp(usable.map((m) => m.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "giu");
  const segs: MarkedSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) segs.push({ text: text.slice(last, i), kind: null });
    segs.push({ text: m[0], kind: kinds.get(m[0].toLocaleLowerCase()) ?? "paraphrase" });
    last = i + m[0].length;
  }
  if (last < text.length) segs.push({ text: text.slice(last), kind: null });
  return segs;
}

/* ---------- check detail, as words instead of JSON ---------- */

export interface DetailLine {
  label: string;
  value: string;
}

const DETAIL_LABEL: Record<string, string> = {
  found: "Negation words found",
  required: "Negation words needed",
  expected: "Expected from the original",
  times: "Times",
  present: "Found",
  missing: "Missing",
  kept: "Kept",
  skipped: "Not checked",
  uncertainties: "Unclear to the checker",
  source: "Original says do not",
  back: "Back-translation says do not",
  added: "Added",
  checked: "Directions checked",
  encoding: "Encoding",
  share: "Share of letters in the expected script",
  letters: "Letters counted",
  cut: "A phone would cut off",
  method: "Read from",
};
const DETAIL_HIDE = new Set(["graphemes", "codeUnits", "words", "smsSegments", "limit", "unit", "measured", "overBy", "joinersAllowed"]);

function detailValue(key: string, v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return key === "share" ? `${Math.round(v * 100)}%` : String(v);
  if (typeof v === "string") return key === "encoding" ? (v === "UCS2" ? "UCS-2 (Unicode)" : "GSM-7") : key === "method" ? (v === "facts" ? "the facts the extractor found" : humanizeKey(v)) : v;
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (Array.isArray(v)) {
    return v
      .map((x) => {
        if (typeof x === "string") return /^[a-z0-9]+(_[a-z0-9]+)+$/.test(x) ? humanizeKey(x) : x;
        if (x && typeof x === "object") {
          const o = x as Record<string, unknown>;
          if (typeof o.en === "string" && typeof o.target === "string") return `${o.target} (for “${o.en}”)`;
          if (typeof o.itemId === "string") return `${humanizeKey(o.itemId)}${typeof o.why === "string" ? ` (${o.why})` : ""}`;
          return Object.values(o).filter((p) => typeof p === "string" || typeof p === "number").join(" ");
        }
        return String(x);
      })
      .join("; ");
  }
  return "";
}

/** A check's `detail` as readable label/value lines. Counter internals already shown elsewhere are left out. */
export function detailLines(detail: CheckResult["detail"]): DetailLine[] {
  if (!detail) return [];
  const lines: DetailLine[] = [];
  for (const [k, v] of Object.entries(detail)) {
    if (DETAIL_HIDE.has(k)) continue;
    const value = detailValue(k, v);
    if (!value) continue;
    lines.push({ label: DETAIL_LABEL[k] ?? humanizeKey(k), value });
  }
  return lines;
}

/* ---------- the story across formats ---------- */

export interface FormatVerdict {
  format: Format;
  /** Null when the server has no result for this format (not precomputed, or not run yet). */
  status: GateStatus | null;
  /** First reason the server gave when it is not a pass. */
  reason: string | null;
}

const join = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * One honest sentence per language built only from the verdicts the server returned, e.g.
 * "Vietnamese passed automated checks at 360 and Radio; needs human review at 90; blocked at SMS."
 */
export function storyLine(languageName: string, verdicts: FormatVerdict[]): string | null {
  const known = verdicts.filter((v) => v.status !== null);
  if (known.length === 0) return null;
  const by = (s: GateStatus) => known.filter((v) => v.status === s).map((v) => FORMAT_LABEL[v.format].short);
  const parts: string[] = [];
  const passed = by("passed_automated");
  const human = by("needs_human");
  const failed = by("failed");
  if (passed.length > 0) parts.push(`passed automated checks at ${join(passed)}`);
  if (human.length > 0) parts.push(`needs human review at ${join(human)}`);
  if (failed.length > 0) parts.push(failed.length === known.length ? `blocked in ${known.length === 1 ? "this format" : `all ${known.length} checked formats`}` : `blocked at ${join(failed)}`);
  return `${languageName} ${parts.join("; ")}.`;
}
