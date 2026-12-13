// Server-side helpers shared by /api/compose and /api/verify (Lane A). Not a route (private folder).
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { ComposeResultSchema, type ComposeResult, type DataMode, type Format, type GateResult } from "@/contracts";
import { type ComposeCore, type ContentBundle, type GateCore, blockedBy, decideStatus, rulesOnlyStatus, runRuleChecks } from "@/core/gate";
import type { AreaCounties } from "@/core/gate/counties";
import { areaCountiesFor } from "@/core/geo/counties";
import { DEMO_ALERT_ID, loadAlert } from "@/core/geo/resolve";
import { getGlossary, getLanguageConfig, getMustPreserve, listLanguageInfos } from "@/core/languages";
import { issueToken } from "@/core/security/token";
import { activeReferencesFetcher, alertSnapshotFetcher, type CurrencyDeps } from "@/core/currency";
import { getAlertDetail } from "@/core/nws";
import { DEFAULT_USER_AGENT } from "@/core/nws/client";

export interface ResolvedSource {
  composeSource: string;
  alertTypeKey: string | null;
  alertId: string | null;
  alertVersion: string | null;
  senderName: string | null;
  area?: AreaCounties | null;
}

/** alertId (demo or live via Lane B) or a free source text (Preparedness Mode, Break-it page). */
export async function resolveSource(req: { alertId?: string | null; sourceText?: string | null; mode: DataMode }): Promise<ResolvedSource | null> {
  if (req.sourceText) {
    return { composeSource: req.sourceText, alertTypeKey: null, alertId: null, alertVersion: null, senderName: null };
  }
  if (!req.alertId) return null;
  const alert = await loadAlert(req.alertId, req.alertId === DEMO_ALERT_ID ? "demo" : req.mode);
  if (!alert) return null;
  return {
    composeSource: alert.sourceText.composeSource,
    alertTypeKey: alert.alertTypeKey,
    alertId: alert.id,
    alertVersion: alert.version,
    senderName: alert.senderName,
    area: areaCountiesFor(alert.areaDesc),
  };
}

/** Content for a language, or null if the app does not know the language code at all. */
export function contentFor(code: string): { content: ContentBundle; languageName: string } | null {
  const info = listLanguageInfos().find((l) => l.code === code);
  const language = getLanguageConfig(code);
  if (!info && !language) return null;
  return {
    content: { language, glossary: getGlossary(code), mustPreserve: getMustPreserve() },
    languageName: language?.name ?? info?.name ?? code,
  };
}

export function finishGate(core: GateCore, mode: DataMode, extra: { cached?: boolean; precomputed?: boolean } = {}): GateResult {
  return { ...core, token: issueToken(core, mode), cached: extra.cached ?? false, precomputed: extra.precomputed ?? false };
}

export function finishCompose(core: ComposeCore, mode: DataMode, precomputed = false): ComposeResult {
  return {
    ...core,
    attempts: core.attempts.map((a) => ({ ...a, gate: { ...a.gate, token: null, cached: false, precomputed } })),
    final: finishGate(core.final, mode, { precomputed }),
  };
}

/**
 * Precomputed demo result (section 7): data/demo/compose/<lang>-<format>.json. The rule checks are
 * re-run on the stored text and the token is re-signed with a fresh timestamp. Model rows are kept
 * as stored (they ran when the file was made; the note says when and with which models).
 */
export function loadPrecomputed(languageCode: string, format: Format, content: ContentBundle, mode: DataMode): ComposeResult | null {
  const file = path.join(process.cwd(), "data", "demo", "compose", `${languageCode}-${format}.json`);
  if (!fs.existsSync(file)) return null;
  const parsed = ComposeResultSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
  if (!parsed.success) return null;
  const stored = parsed.data;
  const f = stored.final;
  const fresh = runRuleChecks(
    {
      candidateText: f.candidateText,
      languageCode: f.languageCode,
      format: f.format,
      source: { text: precomputedSource(), facts: f.sourceFacts, alertTypeKey: "flash_flood_emergency" },
      alertId: f.alertId,
      alertVersion: f.alertVersion,
      runModelChecks: false,
      generatorModelId: f.modelIds.generator,
    },
    content,
  );
  const checks = [...f.checks.filter((c) => c.layer === "source"), ...fresh, ...f.checks.filter((c) => c.layer === "model")];
  const { token: _t, cached: _c, precomputed: _p, ...core } = { ...f, checks, status: decideStatus(checks), rulesOnlyStatus: rulesOnlyStatus(checks), blockedBy: blockedBy(checks) };
  void _t;
  void _c;
  void _p;
  const final = finishGate(core, mode, { precomputed: true });
  return {
    ...stored,
    status: stored.status === f.status ? final.status : stored.status, // cannot_fit stays needs_human
    attempts: stored.attempts.map((a) => ({ ...a, gate: { ...a.gate, token: null, precomputed: true } })),
    final,
  };
}

let demoSource: string | null = null;
function precomputedSource(): string {
  if (demoSource === null) {
    const alert = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "demo", "alert.json"), "utf8")) as { sourceText: { composeSource: string } };
    demoSource = alert.sourceText.composeSource;
  }
  return demoSource;
}

/**
 * UpdateLock lookups for the real server (A-011): GET /alerts/{id} through Lane B's getAlertDetail
 * (cached 60 s, NWS_USER_AGENT header), and GET /alerts/active with the same User-Agent.
 */
export function serverCurrencyDeps(): CurrencyDeps {
  return {
    getAlert: alertSnapshotFetcher((id) => getAlertDetail(id, "live")),
    getActiveReferences: activeReferencesFetcher((url, init) => fetch(url, init), process.env.NWS_USER_AGENT?.trim() || DEFAULT_USER_AGENT),
    now: () => new Date(),
  };
}
