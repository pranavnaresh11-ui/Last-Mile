import type { CharCount, ComposeResult, Format, GateResult } from "@/contracts";
import type { PillStatus } from "@/components/common/StatusPill";

/* ---------- formats ---------- */

export interface FormatTab {
  format: Format;
  label: string;
  hint: string;
  /** Server compose/verify handles this format (all five since A-016). */
  serverReady: boolean;
  /** Demo mode serves a precomputed draft for this format (A-012: not the flyer, by Lane A's choice). */
  demoPrecomputed: boolean;
}

export const FORMAT_TABS: FormatTab[] = [
  { format: "wea360", label: "Phone alert 360", hint: "standard", serverReady: true, demoPrecomputed: true },
  { format: "wea90", label: "Phone alert 90", hint: "stress test", serverReady: true, demoPrecomputed: true },
  { format: "sms", label: "SMS", hint: "2 segments", serverReady: true, demoPrecomputed: true },
  { format: "radio", label: "Radio", hint: "about 30 s", serverReady: true, demoPrecomputed: true },
  { format: "flyer", label: "Flyer", hint: "600 characters (our choice)", serverReady: true, demoPrecomputed: true },
];

/** Languages with AI drafts precomputed for the demo replay (data/demo/compose/{lang}-{format}.json). */
export const DEMO_PRECOMPUTED_LANGUAGES: readonly string[] = ["bn", "vi"];

/** Shown in demo mode where no precomputed draft exists, instead of the compose button (and its 403). */
export const NOT_PRECOMPUTED_NOTE =
  "AI drafts are not precomputed for this language in the demo (only Bengali and Vietnamese are). Choose the FCC official template if offered, paste your own text and press \"Check this text\", or use live mode with generation on.";

/**
 * Whether the Studio offers "Load precomputed draft and checks" / "Generate and check" for this tab.
 * In demo mode, AI drafts exist only for DEMO_PRECOMPUTED_LANGUAGES; the FCC template translator needs no model.
 * `languageCode` and `translator` are optional so a format-only call keeps its old meaning.
 */
export function canCompose(tab: FormatTab, mode: "live" | "demo", languageCode?: string | null, translator?: "llm" | "fcc_template"): boolean {
  if (!tab.serverReady) return false;
  if (mode === "live") return true;
  if (!tab.demoPrecomputed) return false;
  if (translator === "fcc_template") return true;
  return languageCode == null || DEMO_PRECOMPUTED_LANGUAGES.includes(languageCode);
}

export function parseFormat(raw: string | undefined): Format {
  return FORMAT_TABS.some((t) => t.format === raw) ? (raw as Format) : "wea360";
}

/* ---------- budget ---------- */

export type BudgetTone = "ok" | "near" | "over";

/** Orange above 90% of the limit, red when over (spec 16.5.2). */
export function budgetTone(count: Pick<CharCount, "measured" | "limit">): BudgetTone {
  if (count.limit === null || count.limit <= 0) return "ok";
  if (count.measured > count.limit) return "over";
  if (count.measured > 0.9 * count.limit) return "near";
  return "ok";
}

export function budgetRatio(count: Pick<CharCount, "measured" | "limit">): number {
  if (count.limit === null || count.limit <= 0) return 0;
  return Math.min(1, count.measured / count.limit);
}

const UNIT_WORD: Record<CharCount["unit"], [string, string]> = {
  characters: ["character", "characters"],
  segments: ["SMS segment", "SMS segments"],
  seconds: ["second (estimated)", "seconds (estimated)"],
};

/** Counter text in the server's unit (FORMAT_LIMITS): characters, "SMS segments" or "seconds (estimated)". */
export function budgetLabel(count: CharCount): string {
  const [one, many] = UNIT_WORD[count.unit];
  if (count.limit === null) return `${count.measured} ${count.measured === 1 ? one : many}`;
  const over = count.overBy > 0 ? `, ${Math.round(count.overBy * 10) / 10} over` : "";
  return `${count.measured} of ${count.limit} ${many}${over}`;
}

export const UCS2_NOTE = "Needs Unicode (UCS-2): SMS holds 70 characters per segment instead of 160.";

/** A pass the server could not sign (no signing key on this server): shown as passed, export stays closed. */
export function passedWithoutToken(s: StudioState): boolean {
  return s.gate !== null && !isPlaceholderGate(s.gate) && !isEdited(s) && s.gate.status === "passed_automated" && !s.gate.token;
}

/* ---------- placeholder detection ---------- */

/**
 * The API stubs (A-001) answer with fixtures whose textHash is all zeros and whose text starts "STUB:".
 * Those are not real gate runs, so the UI must never show their status as a result (AGENTS.md 7.2).
 */
export function isPlaceholderGate(g: Pick<GateResult, "textHash" | "candidateText"> & Partial<Pick<GateResult, "modelIds">>): boolean {
  if (/^0+$/.test(g.textHash) || g.candidateText.startsWith("STUB:")) return true;
  // Fixture model ids ("stub-generator", ...) mean no real model ran, whatever the status says.
  const ids = g.modelIds ? Object.values(g.modelIds) : [];
  return ids.some((m) => typeof m === "string" && /^stub[-_]/i.test(m));
}

/* ---------- studio state ---------- */

export interface StudioState {
  text: string;
  /** Last gate result received from the server for `checkedText`. */
  gate: GateResult | null;
  /** The exact text that `gate` checked. */
  checkedText: string | null;
  compose: Pick<ComposeResult, "attempts" | "trimReport" | "note" | "translator"> | null;
}

export type StudioAction =
  | { type: "composed"; result: ComposeResult }
  | { type: "verified"; result: GateResult }
  | { type: "edit"; text: string }
  | { type: "reset" };

export const EMPTY_STUDIO: StudioState = { text: "", gate: null, checkedText: null, compose: null };

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case "composed":
      return {
        text: action.result.final.candidateText,
        gate: action.result.final,
        checkedText: action.result.final.candidateText,
        compose: {
          attempts: action.result.attempts,
          trimReport: action.result.trimReport,
          note: action.result.note,
          translator: action.result.translator,
        },
      };
    case "verified":
      // The user may have typed while the check ran: the result only covers the text it checked.
      return { ...state, gate: action.result, checkedText: action.result.candidateText };
    case "edit":
      if (action.text === state.text) return state;
      // Any edit discards the token at once; the old result stays only as context for what changed.
      return { ...state, text: action.text, gate: state.gate ? { ...state.gate, token: null } : null };
    case "reset":
      return EMPTY_STUDIO;
  }
}

/** True when the shown text is not exactly the text the server checked. */
export function isEdited(s: StudioState): boolean {
  return s.gate !== null && s.checkedText !== s.text;
}

export function pillStatus(s: StudioState): PillStatus {
  if (!s.gate || isPlaceholderGate(s.gate)) return "not_checked";
  if (isEdited(s)) return "not_checked_edited";
  return s.gate.status;
}

/**
 * Export needs a real, unedited pass with a server-signed token. The server re-checks anyway.
 * With `format`, the pass must also be for that format: each format has its own token (A-016).
 */
export function canExport(s: StudioState, format?: Format): boolean {
  return (
    s.gate !== null &&
    (format === undefined || s.gate.format === format) &&
    !isPlaceholderGate(s.gate) &&
    !isEdited(s) &&
    s.gate.status === "passed_automated" &&
    typeof s.gate.token === "string" &&
    s.gate.token.length > 0
  );
}

export function shortHash(hash: string): string {
  return hash.slice(0, 12);
}
