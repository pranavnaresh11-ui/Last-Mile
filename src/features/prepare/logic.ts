import type { CheckResult, ComposeResult, Format, GateResult, GateStatus, Geometry, ImpactResult, LanguageEstimate, TrimReport } from "@/contracts";
import { fillTemplate } from "@/core/fcc/fill";
import { estimateLabel, formatCount } from "@/components/common/EstimateText";
import { isPlaceholderGate } from "@/features/studio/logic";
import { couldNotRun } from "@/features/verification/logic";
import { PREPARE_GAP_THRESHOLD, hazardLabel, type HazardKey } from "./config";

/* ---------- drawing ---------- */

export type Vertex = [number, number];

const same = (a: Vertex, b: Vertex) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

/** Adds a clicked point, ignoring an exact repeat of the last one (the second click of a double-click). */
export function addVertex(vs: Vertex[], v: Vertex): Vertex[] {
  const last = vs.at(-1);
  return last && same(last, v) ? vs : [...vs, v];
}

/** Closed GeoJSON polygon from at least 3 distinct vertices; null otherwise. */
export function closePolygon(vs: Vertex[]): Geometry | null {
  const distinct = vs.filter((v, i) => vs.findIndex((w) => same(v, w)) === i);
  if (distinct.length < 3) return null;
  const ring = [...distinct, distinct[0]!];
  return { type: "Polygon", coordinates: [ring] } as Geometry;
}

const cross = (o: Vertex, a: Vertex, b: Vertex) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function segmentsCross(a: Vertex, b: Vertex, c: Vertex, d: Vertex): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True when the closed ring through these corners crosses itself (a bow-tie). Such a shape has no clear inside. */
export function selfIntersects(vs: Vertex[]): boolean {
  const n = vs.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      // Neighbouring edges share a corner and cannot properly cross.
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsCross(vs[i]!, vs[(i + 1) % n]!, vs[j]!, vs[(j + 1) % n]!)) return true;
    }
  }
  return false;
}

/** Why the current corners cannot be closed into an area, or null when they can. */
export function closeBlocker(vs: Vertex[]): string | null {
  if (closePolygon(vs) === null) return "Place at least 3 different corners.";
  if (selfIntersects(vs)) return "This shape crosses itself. Undo a corner or clear it and draw again.";
  return null;
}

/** "40.7214, -73.9321": latitude first, as people read coordinates. */
export function formatCoord(v: Vertex): string {
  return `${v[1].toFixed(4)}, ${v[0].toFixed(4)}`;
}

/* ---------- gap flag (spec 16.10) ---------- */

/** The largest language with no FCC template and no phone-alert coverage (individual languages and Census groups alike). */
export function topNoTemplateLanguage(impact: Pick<ImpactResult, "languages">): LanguageEstimate | null {
  const gap = impact.languages.filter((l) => !l.fccTemplateLanguage && !l.coveredByCurrentPhoneAlerts);
  return gap.reduce<LanguageEstimate | null>((best, l) => (best === null || l.estimate.estimate > best.estimate.estimate ? l : best), null);
}

/** Spec 16.10 gap flag text, or null under the threshold. */
export function gapFlag(impact: Pick<ImpactResult, "languages">, threshold = PREPARE_GAP_THRESHOLD): string | null {
  const top = topNoTemplateLanguage(impact);
  if (!top || top.estimate.estimate <= threshold) return null;
  return `Language gap: ${top.name} speakers have no FCC template. Prepare checked messages for this area before the next storm.`;
}

/** Share of the area's people with potential language-access needs who speak this language; null without a denominator. */
export function languageShare(l: Pick<LanguageEstimate, "estimate">, impact: Pick<ImpactResult, "totals">): number | null {
  const all = impact.totals.lepAll.estimate;
  return all > 0 ? Math.min(1, l.estimate.estimate / all) : null;
}

/* ---------- sample warning ---------- */

/** English FCC template with LOCATION "Drawn area" (spec 16.10). Other slots stay visible as placeholders; [URL] is removed. */
export function sampleWarningText(englishTemplate: string): string {
  return fillTemplate(englishTemplate, { LOCATION: "Drawn area" });
}

/** True when bracketed FCC placeholders are still in the text. */
export const hasPlaceholders = (text: string) => /\[\s*(SENDING AGENCY|LOCATION|TIME|URL)\s*\]/.test(text);

export interface ScenarioSlots {
  sender: string;
  areaName: string;
  until: string;
}

/**
 * An FCC template (English or an official translation) with the scenario's slots filled in.
 * Empty fields keep their bracketed placeholder, so a reader can see what is still missing.
 */
export function fillScenario(template: string, slots: ScenarioSlots): string {
  return fillTemplate(template, { "SENDING AGENCY": slots.sender, LOCATION: slots.areaName, TIME: slots.until });
}

/** FCC template texts handed from the server page: hazard key -> language code -> template text. */
export type ScenarioTemplates = Record<string, Record<string, string>>;

export function scenarioSource(templates: ScenarioTemplates, hazard: HazardKey, slots: ScenarioSlots): string {
  const en = templates[hazard]?.en;
  return en ? fillScenario(en, slots) : "";
}

/** The FCC's own translation of this hazard's template with the scenario slots filled; null when the FCC has none. */
export function officialDraft(templates: ScenarioTemplates, hazard: HazardKey, languageCode: string, slots: ScenarioSlots): string | null {
  const t = templates[hazard]?.[languageCode];
  return t ? fillScenario(t, slots) : null;
}

/* ---------- where a draft comes from ---------- */

export type DraftSourceKind = "ai" | "fcc" | "example" | "own";

export interface DraftSourceOption {
  kind: DraftSourceKind;
  label: string;
  description: string;
  available: boolean;
  /** Why it is unavailable, shown up front next to the option. */
  reason: string | null;
  /** True for the precomputed Hurricane Ida draft: it is DEMO DATA and was not written for this scenario. */
  demo: boolean;
}

export interface DraftSourceContext {
  /** undefined while /api/health is loading; null when it failed. */
  liveGenerationEnabled: boolean | null | undefined;
  generatorLabel: string | null;
  languageName: string;
  /** The FCC publishes a template for this hazard in this language. */
  hasOfficialText: boolean;
  hazard: HazardKey;
  format: Format;
  /** Formats with a precomputed Ida draft (the flyer has none). */
  examplePrecomputed: boolean;
  demoAlertId: string | null;
}

/** The four ways to get a draft, with the reason up front for any that cannot be used right now. Never a dead end: "own" always works. */
export function draftSources(c: DraftSourceContext): DraftSourceOption[] {
  const aiReason =
    c.liveGenerationEnabled === undefined
      ? "Checking whether this server can write new drafts."
      : c.liveGenerationEnabled === null
        ? "The server status could not be read, so new drafts are not offered."
        : c.liveGenerationEnabled
          ? null
          : "Live generation is turned off on this server, so no new draft can be written for this scenario.";
  const exampleReason = !c.demoAlertId
    ? "This server has no Hurricane Ida replay."
    : !c.examplePrecomputed
      ? "No flyer draft was precomputed for the Ida replay."
      : null;
  return [
    {
      kind: "ai",
      label: "Write a new draft",
      description: c.generatorLabel ? `${c.generatorLabel} writes it for this scenario; a separate model checks it.` : "A model writes it for this scenario; a separate model checks it.",
      available: aiReason === null,
      reason: aiReason,
      demo: false,
    },
    {
      kind: "fcc",
      label: "Official FCC template",
      description: `The FCC's own ${c.languageName} translation of the ${hazardLabel(c.hazard).toLowerCase()} template.`,
      available: c.hasOfficialText,
      reason: c.hasOfficialText ? null : `The FCC publishes no ${c.languageName} template for a ${hazardLabel(c.hazard).toLowerCase()}.`,
      demo: false,
    },
    {
      kind: "example",
      label: "Hurricane Ida example",
      description: "A precomputed draft and its checks from the Ida replay. It was not written for this scenario.",
      available: exampleReason === null,
      reason: exampleReason,
      demo: true,
    },
    {
      kind: "own",
      label: "My own text",
      description: "Type or paste a translation and run the checks on it.",
      available: true,
      reason: null,
      demo: false,
    },
  ];
}

const SOURCE_ORDER: DraftSourceKind[] = ["ai", "fcc", "example", "own"];

/** First usable source in order: a new draft, the official template, the labeled Ida example, your own text. */
export function defaultDraftSource(options: DraftSourceOption[]): DraftSourceKind {
  return SOURCE_ORDER.find((k) => options.find((o) => o.kind === k)?.available) ?? "own";
}

export const SOURCE_SHORT: Record<DraftSourceKind, string> = {
  ai: "New draft",
  fcc: "Official FCC template",
  example: "Hurricane Ida example",
  own: "Own text",
};

/* ---------- draft state (one per language and format, so switching tabs keeps the text) ---------- */

export interface DraftState {
  text: string;
  /** Where the text came from. */
  kind: DraftSourceKind | null;
  /** A person changed the loaded text (a new draft, FCC template or example that was then edited). */
  edited: boolean;
  /** Which English text the checks compare against: this scenario's sample warning, or the Ida replay's warning. */
  basis: "scenario" | "example";
  /** Last server result for `checkedText`. The token is always removed: a simulation never exports. */
  gate: GateResult | null;
  /** The server signed that pass (a token came back). Kept as a fact; the token itself is dropped at once. */
  signed: boolean;
  checkedText: string | null;
  /** The scenario's English text the checks ran against (null for the Ida example). */
  checkedSource: string | null;
  note: string | null;
  trimReport: TrimReport | null;
  attempts: number | null;
}

export const EMPTY_DRAFT: DraftState = { text: "", kind: null, edited: false, basis: "scenario", gate: null, signed: false, checkedText: null, checkedSource: null, note: null, trimReport: null, attempts: null };

export const draftKey = (languageCode: string, format: Format) => `${languageCode}|${format}`;

export type DraftAction =
  | { type: "loaded"; key: string; text: string; kind: DraftSourceKind; basis: DraftState["basis"] }
  | { type: "composed"; key: string; result: ComposeResult; kind: DraftSourceKind; basis: DraftState["basis"]; source: string | null }
  | { type: "verified"; key: string; result: GateResult; source: string | null }
  | { type: "edit"; key: string; text: string }
  | { type: "clear"; key: string }
  | { type: "reset" };

/** Removes the export token. Preparedness results are never exportable, so the token is not kept anywhere. */
export function stripToken(gate: GateResult): GateResult {
  return gate.token === null ? gate : { ...gate, token: null };
}

export function draftsReducer(state: Record<string, DraftState>, action: DraftAction): Record<string, DraftState> {
  if (action.type === "reset") return {};
  const prev = state[action.key] ?? EMPTY_DRAFT;
  switch (action.type) {
    case "loaded":
      return { ...state, [action.key]: { ...EMPTY_DRAFT, text: action.text, kind: action.kind, basis: action.basis } };
    case "composed": {
      const f = action.result.final;
      return {
        ...state,
        [action.key]: {
          text: f.candidateText,
          kind: action.kind,
          edited: false,
          basis: action.basis,
          gate: stripToken(f),
          signed: Boolean(f.token),
          checkedText: f.candidateText,
          checkedSource: action.source,
          note: action.result.note,
          trimReport: action.result.trimReport,
          attempts: action.result.attempts.length,
        },
      };
    }
    case "verified":
      // The user may have typed while the check ran: the result only covers the text it checked.
      return { ...state, [action.key]: { ...prev, gate: stripToken(action.result), signed: Boolean(action.result.token), checkedText: action.result.candidateText, checkedSource: action.source } };
    case "edit":
      if (action.text === prev.text) return state;
      // An edit turns any text into the user's own, and the old result no longer describes it.
      return { ...state, [action.key]: { ...prev, text: action.text, kind: prev.kind ?? "own", edited: prev.edited || (prev.kind !== null && prev.kind !== "own"), signed: false } };
    case "clear": {
      const { [action.key]: _dropped, ...rest } = state;
      void _dropped;
      return rest;
    }
  }
}

export type DraftStatus = "empty" | "not_checked" | "edited" | "source_changed" | "placeholder" | "passed_unsigned" | GateStatus;

/**
 * What can honestly be said about a draft right now. A pass is only reported for the exact text the server
 * checked, against the scenario text it was checked with, and only as "passed_automated" when the server signed it.
 */
export function draftStatus(d: DraftState, currentSource: string): DraftStatus {
  if (!d.text.trim()) return "empty";
  if (!d.gate) return "not_checked";
  if (isPlaceholderGate(d.gate)) return "placeholder";
  if (d.checkedText !== d.text) return "edited";
  if (d.basis === "scenario" && d.checkedSource !== currentSource) return "source_changed";
  if (d.gate.status === "passed_automated") return d.signed ? "passed_automated" : "passed_unsigned";
  return d.gate.status;
}

/** True when the checks on screen describe the text on screen. */
export const isCurrent = (s: DraftStatus) => s === "passed_automated" || s === "passed_unsigned" || s === "failed" || s === "needs_human";

export const DRAFT_STATUS_LABEL: Record<DraftStatus, string> = {
  empty: "No draft yet",
  not_checked: "Not checked yet",
  edited: "Not checked (edited)",
  source_changed: "Not checked (scenario changed)",
  placeholder: "No result",
  passed_automated: "Passed automated checks",
  passed_unsigned: "Passed automated checks (unsigned)",
  failed: "Failed automated checks",
  needs_human: "Needs human review",
};

/* ---------- check rows ---------- */

/** Internal keys the server may print in a reason, in plain words. Anything else with underscores is spaced out. */
const KEY_WORDS: Record<string, string> = {
  higher_lower: "higher ground",
  do_not_travel_or_drive: "do not travel or drive",
  do_not_travel: "do not travel",
  move_higher_ground: "move to higher ground",
  turn_around: "turn around, don't drown",
  leave_area: "leave the area",
  hazard_flash_flood: "the flash flood hazard",
  emergency_level: "the emergency level",
  expiry_time: "the expiry time",
  take_shelter: "take shelter",
};

/** Replaces raw keys such as do_not_travel_or_drive with quoted plain words. */
export function plainWords(text: string): string {
  return text.replace(/\b[a-z0-9]+(?:_[a-z0-9]+)+\b/g, (key) => `'${KEY_WORDS[key] ?? key.replaceAll("_", " ")}'`);
}

export interface CheckBuckets {
  failed: CheckResult[];
  warned: CheckResult[];
  passed: CheckResult[];
  /** Supposed to run but could not (no key, rate limit, timeout). Never a pass. */
  couldNotRun: { reason: string; checks: CheckResult[] }[];
  /** Not applicable or not requested. */
  skipped: CheckResult[];
}

/** Sorts a result into what failed, what warned, what passed, what could not run (grouped by reason) and what was skipped. */
export function bucketChecks(checks: CheckResult[]): CheckBuckets {
  const out: CheckBuckets = { failed: [], warned: [], passed: [], couldNotRun: [], skipped: [] };
  for (const c of checks) {
    if (c.status === "fail") out.failed.push(c);
    else if (c.status === "warn") out.warned.push(c);
    else if (c.status === "pass") out.passed.push(c);
    else if (couldNotRun(c)) {
      const group = out.couldNotRun.find((g) => g.reason === c.reason);
      if (group) group.checks.push(c);
      else out.couldNotRun.push({ reason: c.reason, checks: [c] });
    } else out.skipped.push(c);
  }
  return out;
}

export const couldNotRunCount = (b: CheckBuckets) => b.couldNotRun.reduce((n, g) => n + g.checks.length, 0);

const PRIORITY_WORDS: Record<string, string> = {
  protective_action: "what to do",
  hazard: "the hazard",
  location: "the place",
  direction: "the direction",
  negation: 'the "do not"',
  timing: "the time",
  context: "background detail",
};

/**
 * What the shortening kept and dropped, in plain words. An item the server lists as dropped is never also
 * shown as kept (the stored reports sometimes list "context" in both).
 */
export function trimSummary(report: TrimReport | null): { kept: string[]; dropped: string[] } | null {
  if (!report) return null;
  const dropped = [...new Set(report.dropped)];
  const kept = [...new Set(report.kept)].filter((k) => !dropped.includes(k));
  const word = (k: string) => PRIORITY_WORDS[k] ?? k.replaceAll("_", " ");
  return { kept: kept.map(word), dropped: dropped.map(word) };
}

/* ---------- time ---------- */

/** One timestamp format for the screen: "Dec 13, 9:05 AM ET". */
export function formatEt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const s = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).format(d);
  return `${s} ET`;
}

/* ---------- outcome ---------- */

export interface RunRecord {
  key: string;
  languageCode: string;
  languageName: string;
  format: Format;
  kind: DraftSourceKind;
  edited: boolean;
  basis: DraftState["basis"];
  status: DraftStatus;
  failed: string[];
  couldNotRun: number;
  checkedAt: string | null;
  textHash: string | null;
}

export const FORMAT_LABEL: Record<Format, string> = {
  wea360: "Phone alert 360",
  wea90: "Phone alert 90",
  sms: "SMS",
  radio: "Radio script",
  flyer: "Flyer",
};

/** One record per draft that has text, for the outcome table and the brief. */
export function runRecords(drafts: Record<string, DraftState>, currentSource: string, languageName: (code: string) => string): RunRecord[] {
  return Object.entries(drafts)
    .filter(([, d]) => d.text.trim())
    .map(([key, d]) => {
      const [languageCode = "", format = "wea360"] = key.split("|");
      const status = draftStatus(d, currentSource);
      const current = isCurrent(status);
      const b = current && d.gate ? bucketChecks(d.gate.checks) : null;
      return {
        key,
        languageCode,
        languageName: languageName(languageCode),
        format: format as Format,
        kind: d.kind ?? "own",
        edited: d.edited,
        basis: d.basis,
        status,
        failed: b ? b.failed.map((c) => c.label) : [],
        couldNotRun: b ? couldNotRunCount(b) : 0,
        checkedAt: current && d.gate ? d.gate.checkedAt : null,
        textHash: current && d.gate ? d.gate.textHash : null,
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

export interface ScenarioSummary {
  name: string;
  hazard: HazardKey;
  areaName: string;
  until: string;
  corners: number;
  closed: boolean;
}

export const SIMULATION_HEADER = "SIMULATED SCENARIO, prepared with Last Mile. Not a real warning. No alert was issued, sent or changed.";

/**
 * Plain-text brief of a scenario's outcome. It carries the estimates and the check outcomes only:
 * the simulated message text is deliberately left out, so a brief can never be passed on as an alert.
 */
export function scenarioBrief(s: ScenarioSummary, impact: ImpactResult | null, runs: RunRecord[], generatedAt: string): string {
  const lines: string[] = [SIMULATION_HEADER, "", `Scenario: ${s.name}`, `Hazard (sample warning): ${hazardLabel(s.hazard)}`, `Area name: ${s.areaName || "not set"}`, `Sample warning in effect until: ${s.until || "not set"}`, `Brief written: ${formatEt(generatedAt)}`, ""];
  if (!impact) {
    lines.push("Impact: not estimated yet (no closed area).");
  } else if (impact.level === "none") {
    lines.push("Impact: no Census data for this area in this build.");
  } else {
    const t = impact.totals;
    const top = topNoTemplateLanguage(impact);
    lines.push(
      `Impact estimate (${impact.dataVintage}, ${impact.level} level, ${formatCount(impact.unitsIntersected)} Census ${impact.level === "tract" ? "tracts" : "counties"}, ${impact.polygonAreaKm2.toFixed(1)} km²):`,
      `- People 5 and older: ${estimateLabel(t.population5plus)}`,
      `- Speak English less than "very well" (potential language-access needs): ${estimateLabel(t.lepAll)}`,
      `- Of those, speak Spanish (phone alerts are currently issued in English and Spanish): ${estimateLabel(t.lepSpanish)}`,
      `- Of those, speak a language other than English or Spanish: ${estimateLabel(t.lepOtherThanSpanish)}`,
      `- Of those, speak a language with no FCC template: ${estimateLabel(t.lepNoFccTemplate)}`,
      top ? `- Largest language with no FCC template: ${top.name}, ${estimateLabel(top.estimate)}` : "- No language without an FCC template in this area.",
      "Estimates with 90% ranges. People are assumed to be spread evenly inside each Census area.",
    );
  }
  lines.push("", "Message drafts checked in this session:");
  if (runs.length === 0) lines.push("- None.");
  for (const r of runs) {
    const basis = r.basis === "example" ? " (Hurricane Ida example, DEMO DATA, not written for this scenario)" : "";
    const fails = r.failed.length > 0 ? ` Failed: ${r.failed.join("; ")}.` : "";
    const notRun = r.couldNotRun > 0 ? ` ${r.couldNotRun} ${r.couldNotRun === 1 ? "check" : "checks"} could not run and ${r.couldNotRun === 1 ? "is" : "are"} not counted as passed.` : "";
    const when = r.checkedAt ? ` Checked ${formatEt(r.checkedAt)}.` : "";
    lines.push(`- ${r.languageName}, ${FORMAT_LABEL[r.format]}, ${SOURCE_SHORT[r.kind].toLowerCase()}${r.edited ? ", edited by hand" : ""}${basis}: ${DRAFT_STATUS_LABEL[r.status]}.${fails}${notRun}${when}`);
  }
  lines.push("", "Message text is not included. Simulation drafts cannot be exported.", "Passing automated checks is not a guarantee of safety.");
  return lines.join("\n");
}

/** File name for the brief: "last-mile-scenario-western-queens-flood.txt". */
export function briefFileName(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return `last-mile-scenario-${slug || "untitled"}.txt`;
}
