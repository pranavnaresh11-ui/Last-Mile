import type { CheckResult, ComposeResult, Format, GateStatus } from "@/contracts";
import { couldNotRun } from "@/features/verification/logic";

/**
 * Draft summaries for the Overview, built only from real ComposeResults (the same objects /api/compose
 * serves for the Hurricane Ida replay). Nothing in this file knows which language passes: every
 * sentence on the screen is derived from the verdicts, the failing rows and the token.
 */

/** Order drafts are listed and compared in: the standard phone alert first. */
export const FORMAT_ORDER: Format[] = ["wea360", "radio", "sms", "wea90", "flyer"];

export const FORMAT_LABEL: Record<Format, string> = {
  wea360: "Phone alert, 360 characters",
  wea90: "Phone alert, 90 characters",
  sms: "Text message",
  radio: "Radio script",
  flyer: "Flyer",
};

/** Short form for chips and joined lists ("360 characters and radio"). */
export const FORMAT_SHORT: Record<Format, string> = {
  wea360: "360 characters",
  wea90: "90 characters",
  sms: "text message",
  radio: "radio",
  flyer: "flyer",
};

/**
 * What the server decided for one draft.
 * "ready": passed the automated checks AND the server signed an export token.
 * "unsigned": passed, but no token was issued (no signing key): never shown as a pass.
 */
export type Verdict = "ready" | "unsigned" | "needs_human" | "blocked";

export interface MessageFailure {
  id: string;
  /** The server's label for the check, e.g. "Protective action kept". */
  label: string;
  layer: CheckResult["layer"];
  /** The server's reason, with internal keys rewritten as words (see plainReason). */
  reason: string;
}

export interface MessageSummary {
  languageCode: string;
  languageName: string;
  /** Name in the language itself; rendered with a lang attribute. Null when not known. */
  nativeName: string | null;
  format: Format;
  /** The compose verdict (ComposeResult.status). */
  status: GateStatus;
  verdict: Verdict;
  /** Failed checks, the most consequential first. */
  failures: MessageFailure[];
  /** Checks that were supposed to run and could not. Never counted as passes. */
  couldNotRun: number;
  passed: number;
  /** Checks that ran (everything except skipped rows). */
  ran: number;
  checkedAt: string;
  attempts: number;
  generator: string | null;
  verifier: string | null;
  precomputed: boolean;
  /** The server's own note when it could not fit the text, else null. */
  humanNote: string | null;
}

/** Internal keys that read badly when split on underscores. */
const KEY_WORDS: Record<string, string> = {
  higher_lower: "higher ground",
  do_not_travel_or_drive: "do not travel or drive",
};

/**
 * The server's reason in plain words: must-preserve keys such as do_not_travel_or_drive become
 * 'do not travel or drive', and the verifier's shorthand "CHECK" becomes "the back-translation".
 * Only wording changes; nothing is added or removed.
 */
export function plainReason(reason: string): string {
  return reason
    .replace(/\b[a-z]+(?:_[a-z]+)+\b/g, (key) => `'${KEY_WORDS[key] ?? key.replace(/_/g, " ")}'`)
    .replace(/\b[Tt]he CHECK facts\b/g, (m) => `${m[0]}he back-translation`)
    .replace(/\bCHECK\b/g, "the back-translation")
    .replace(/\s+/g, " ")
    .trim();
}

/** First sentence, cut at a word boundary when it is still too long. For one-line summaries. */
export function shortReason(reason: string, max = 170): string {
  const text = plainReason(reason);
  const stop = text.search(/[.!?](\s|$)/);
  const first = stop > 40 ? text.slice(0, stop + 1) : text;
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > 60 ? space : max).replace(/[,;:\s]+$/, "")}…`;
}

/** Which failed check explains a block best: meaning changes first, then rules, wording rules last. */
const FAILURE_PRIORITY: string[] = [
  "fact_protective_action",
  "fact_negation",
  "negation_marker",
  "polarity",
  "fact_direction",
  "no_added_instruction",
  "must_preserve",
  "fact_hazard",
  "fact_location",
  "fact_time",
  "fact_numbers",
  "numbers",
  "times",
  "location",
  "hazard_term",
  "char_limit",
  "source_has_instruction",
  "back_translation",
  "script",
  "encoding",
  "glossary",
  "alert_current",
];

function failureRank(id: string): number {
  const i = FAILURE_PRIORITY.indexOf(id);
  return i === -1 ? FAILURE_PRIORITY.length : i;
}

export function verdictOf(status: GateStatus, token: string | null): Verdict {
  if (status === "passed_automated") return token ? "ready" : "unsigned";
  return status === "needs_human" ? "needs_human" : "blocked";
}

/** One real compose result as an Overview row. */
export function summarizeCompose(result: ComposeResult, names: { name: string; nativeName: string | null }): MessageSummary {
  const f = result.final;
  const failures = f.checks
    .filter((c) => c.status === "fail")
    .sort((a, b) => failureRank(a.id) - failureRank(b.id))
    .map((c) => ({ id: c.id, label: c.label, layer: c.layer, reason: plainReason(c.reason) }));
  const ran = f.checks.filter((c) => c.status !== "skip");
  // The precompute note ends with the model's own "cannot fit" explanation when there is one.
  const extra = result.note?.split("Model output not edited.")[1]?.trim() ?? "";
  return {
    languageCode: f.languageCode,
    languageName: names.name,
    nativeName: names.nativeName,
    format: f.format,
    status: result.status,
    verdict: verdictOf(result.status, f.token),
    failures,
    couldNotRun: f.checks.filter(couldNotRun).length,
    passed: ran.filter((c) => c.status === "pass" || c.status === "warn").length,
    ran: ran.length,
    checkedAt: f.checkedAt,
    attempts: result.attempts.length,
    generator: f.modelIds.generator,
    verifier: f.modelIds.verifier,
    precomputed: f.precomputed,
    humanNote: result.status === "needs_human" && extra ? extra : null,
  };
}

const formatRank = (f: Format) => {
  const i = FORMAT_ORDER.indexOf(f);
  return i === -1 ? FORMAT_ORDER.length : i;
};

/** Languages in code order, formats in FORMAT_ORDER: a stable order for lists. */
export function sortMessages(messages: MessageSummary[]): MessageSummary[] {
  return [...messages].sort((a, b) => a.languageCode.localeCompare(b.languageCode) || formatRank(a.format) - formatRank(b.format));
}

/** Newest check first, for "recent results". */
export function byRecency(messages: MessageSummary[]): MessageSummary[] {
  return [...messages].sort((a, b) => b.checkedAt.localeCompare(a.checkedAt) || formatRank(a.format) - formatRank(b.format));
}

export interface PipelineCounts {
  total: number;
  /** Passed automated checks and holds a signed token. */
  ready: number;
  /** The server asked for a person (or passed without a token). */
  needsHuman: number;
  blocked: number;
}

export function pipelineCounts(messages: MessageSummary[]): PipelineCounts {
  const n = (v: Verdict[]) => messages.filter((m) => v.includes(m.verdict)).length;
  return { total: messages.length, ready: n(["ready"]), needsHuman: n(["needs_human", "unsigned"]), blocked: n(["blocked"]) };
}

export interface LanguageGroup {
  code: string;
  name: string;
  nativeName: string | null;
  messages: MessageSummary[];
  ready: MessageSummary[];
  blocked: MessageSummary[];
  needsHuman: MessageSummary[];
}

export function groupByLanguage(messages: MessageSummary[]): LanguageGroup[] {
  const groups = new Map<string, LanguageGroup>();
  for (const m of sortMessages(messages)) {
    let g = groups.get(m.languageCode);
    if (!g) {
      g = { code: m.languageCode, name: m.languageName, nativeName: m.nativeName, messages: [], ready: [], blocked: [], needsHuman: [] };
      groups.set(m.languageCode, g);
    }
    g.messages.push(m);
    if (m.verdict === "ready") g.ready.push(m);
    else if (m.verdict === "blocked") g.blocked.push(m);
    else g.needsHuman.push(m);
  }
  return [...groups.values()];
}

export interface Story {
  /** The language with the most drafts that passed and were signed; null when none passed. */
  pass: { language: LanguageGroup; formats: MessageSummary[]; lead: MessageSummary; signed: boolean } | null;
  /** A blocked draft to explain; prefers a language with no pass at all. Null when nothing is blocked. */
  blocked: { language: LanguageGroup; lead: MessageSummary; reason: MessageFailure | null; formats: MessageSummary[] } | null;
}

/**
 * The two-sided demo story, read from the verdicts: one language clears the checks, another is stopped,
 * and here is the failed check that stopped it. Whichever language that is today.
 */
export function buildStory(messages: MessageSummary[]): Story {
  const groups = groupByLanguage(messages);
  // A draft that passed every check is a pass whether or not this server could sign an export token
  // (a local build has no signing key). Signed passes are preferred; "signed" says which one we show.
  const passedOf = (g: LanguageGroup) => g.messages.filter((m) => m.status === "passed_automated");
  const signedGroup = [...groups].sort((a, b) => b.ready.length - a.ready.length).find((g) => g.ready.length > 0) ?? null;
  const passGroup = signedGroup ?? [...groups].sort((a, b) => passedOf(b).length - passedOf(a).length).find((g) => passedOf(g).length > 0) ?? null;
  const passFormats = signedGroup ? signedGroup.ready : passGroup ? passedOf(passGroup) : [];
  const pass = passGroup ? { language: passGroup, formats: passFormats, lead: passFormats[0] as MessageSummary, signed: signedGroup !== null } : null;

  const withBlocks = groups.filter((g) => g.blocked.length > 0);
  const blockedGroup =
    // A language where nothing passed tells the clearest story; then any other language; then the passing one's own blocked format.
    [...withBlocks].sort((a, b) => a.ready.length - b.ready.length || b.blocked.length - a.blocked.length).find((g) => g.code !== passGroup?.code) ??
    withBlocks[0] ??
    null;
  const lead = blockedGroup?.blocked[0] ?? null;
  const blocked = blockedGroup && lead ? { language: blockedGroup, lead, reason: lead.failures[0] ?? null, formats: blockedGroup.blocked } : null;
  return { pass, blocked };
}

/** "360 characters and radio" from a list of drafts. */
export function joinFormats(messages: MessageSummary[]): string {
  const parts = messages.map((m) => FORMAT_SHORT[m.format]);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
