import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  AlertFactsSchema,
  ComposeResultSchema,
  ExportResultSchema,
  GateResultSchema,
  VerificationRecordSchema,
  type AlertFacts,
  type GateResult,
} from "@/contracts";
import { isPlaceholderGate } from "@/features/studio/logic";
import { buildQuestions, type Question } from "./questions";
import { TestSpecSchema, type SourceKind, type TestSpec } from "./schema";

/** A checked translation as loaded by the coordinator, before the test is built. */
export interface LoadedTranslation {
  sourceKind: SourceKind;
  languageCode: string;
  text: string;
  textHash: string | null;
  alertId: string | null;
  alertVersion: string | null;
  format: string | null;
  gateStatus: TestSpec["gateStatus"];
  checkedAt: string | null;
  /** Null for export records: they do not carry the source facts, so the coordinator must add them. */
  facts: AlertFacts | null;
}

export type LoadOutcome =
  | { ok: true; kind: "translation"; loaded: LoadedTranslation }
  | { ok: true; kind: "spec"; spec: TestSpec }
  | { ok: false; error: string };

const PLACEHOLDER =
  "This file is placeholder sample data (stub text, an all-zero hash or stub model ids), not a real checked translation. It cannot be used for a reader test.";

function fromGate(g: GateResult, sourceKind: SourceKind): LoadOutcome {
  if (isPlaceholderGate(g)) return { ok: false, error: PLACEHOLDER };
  return {
    ok: true,
    kind: "translation",
    loaded: {
      sourceKind,
      languageCode: g.languageCode,
      text: g.candidateText,
      textHash: g.textHash,
      alertId: g.alertId,
      alertVersion: g.alertVersion,
      format: g.format,
      gateStatus: g.status,
      checkedAt: g.checkedAt,
      facts: g.sourceFacts,
    },
  };
}

/**
 * Accepts what Last Mile already produces: a gate result (/api/verify), a compose result (/api/compose,
 * its final gate), an export result or the downloaded verification record, or a saved reader test.
 */
export function parseLoadInput(json: unknown, sourceKind?: SourceKind): LoadOutcome {
  const spec = TestSpecSchema.safeParse(json);
  if (spec.success) return { ok: true, kind: "spec", spec: spec.data };
  const compose = ComposeResultSchema.safeParse(json);
  if (compose.success) return fromGate(compose.data.final, sourceKind ?? "compose_result");
  const gate = GateResultSchema.safeParse(json);
  if (gate.success) return fromGate(gate.data, sourceKind ?? "gate_result");
  const exp = ExportResultSchema.safeParse(json);
  const record = exp.success ? exp.data.record : null;
  if (exp.success && !record) {
    return { ok: false, error: "This export was blocked, so it holds no checked text to test." };
  }
  const rec = record ?? (VerificationRecordSchema.safeParse(json).data ?? null);
  if (rec) {
    const ids = Object.values(rec.modelIds);
    if (/^0+$/.test(rec.textHash) || rec.text.startsWith("STUB:") || ids.some((m) => typeof m === "string" && /^stub[-_]/i.test(m))) {
      return { ok: false, error: PLACEHOLDER };
    }
    return {
      ok: true,
      kind: "translation",
      loaded: {
        sourceKind: exp.success ? "export_result" : "verification_record",
        languageCode: rec.languageCode,
        text: rec.text,
        textHash: rec.textHash,
        alertId: rec.alertId,
        alertVersion: rec.alertVersion,
        format: rec.channel,
        gateStatus: rec.gateStatus,
        checkedAt: rec.checkedAt,
        facts: null,
      },
    };
  }
  return {
    ok: false,
    error:
      "Not recognised. Load a verification record (.json) from the export panel, a gate or compose result from the Studio, or a saved reader test.",
  };
}

/** Source facts on their own, or taken from a gate/compose result (its `sourceFacts`). */
export function parseFactsInput(json: unknown, alertId: string | null): { ok: true; facts: AlertFacts } | { ok: false; error: string } {
  const bare = AlertFactsSchema.safeParse(json);
  if (bare.success) return { ok: true, facts: bare.data };
  const compose = ComposeResultSchema.safeParse(json);
  const gate = compose.success ? compose.data.final : GateResultSchema.safeParse(json).data;
  if (gate) {
    if (!gate.sourceFacts) return { ok: false, error: "This result has no source facts (sourceFacts is empty)." };
    if (alertId && gate.alertId && gate.alertId !== alertId) {
      return { ok: false, error: `These facts are for alert ${gate.alertId}, but the loaded record is for alert ${alertId}.` };
    }
    return { ok: true, facts: gate.sourceFacts };
  }
  return { ok: false, error: "Not recognised. Paste the sourceFacts object, or a gate or compose result that contains it." };
}

export function makeSpec(loaded: LoadedTranslation, facts: AlertFacts): TestSpec {
  return TestSpecSchema.parse({
    kind: "lastmile-readback-test",
    version: 1,
    languageCode: loaded.languageCode,
    text: loaded.text,
    textHash: loaded.textHash,
    alertId: loaded.alertId,
    alertVersion: loaded.alertVersion,
    format: loaded.format,
    gateStatus: loaded.gateStatus,
    checkedAt: loaded.checkedAt,
    sourceKind: loaded.sourceKind,
    facts,
    promptTranslations: {},
  });
}

/** Stable id over everything a reader sees and is scored against. Key order is fixed by hand. */
export function testIdOf(spec: TestSpec): string {
  const f = spec.facts;
  const translations = Object.keys(spec.promptTranslations)
    .sort()
    .map((k) => [k, spec.promptTranslations[k] ?? ""]);
  const canonical = JSON.stringify([
    spec.version,
    spec.languageCode,
    spec.text.normalize("NFC"),
    spec.textHash,
    spec.alertId,
    spec.alertVersion,
    [f.hazard, f.locations, f.actions.map((a) => [a.verb, a.object, a.negated]), f.directions, f.times, f.numbers],
    translations,
  ]);
  return bytesToHex(sha256(utf8ToBytes(canonical))).slice(0, 16);
}

export interface ReadbackTest {
  spec: TestSpec;
  testId: string;
  questions: Question[];
}

export function buildTest(spec: TestSpec): ReadbackTest {
  return { spec, testId: testIdOf(spec), questions: buildQuestions(spec.facts) };
}

/* ---------- link encoding: the test lives in the #fragment, which browsers never send to a server ---------- */

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeSpec(spec: TestSpec): string {
  return toBase64Url(JSON.stringify(spec));
}

export function fragmentFor(spec: TestSpec): string {
  return `#t=${encodeSpec(spec)}`;
}

export function decodeFragment(hash: string): { ok: true; spec: TestSpec } | { ok: false; error: string } {
  const m = /(?:^#|&)t=([A-Za-z0-9_-]+)/.exec(hash.startsWith("#") ? hash : `#${hash}`);
  if (!m?.[1]) return { ok: false, error: "This link has no test in it. Ask the person who sent it for the full link." };
  try {
    const parsed = TestSpecSchema.safeParse(JSON.parse(fromBase64Url(m[1])));
    if (parsed.success) return { ok: true, spec: parsed.data };
  } catch {
    // fall through
  }
  return { ok: false, error: "This link is damaged or incomplete. Ask the person who sent it for the full link." };
}
