// Export (BUILD_SPEC 13.3). Pure pipeline: token verification, source loading, content, UpdateLock and
// the clock are passed in, so every refusal reason is unit-testable. The route wires the real ones.
import {
  CONTRACT_VERSION,
  COPY,
  type AlertCurrency,
  type CheckResult,
  type DataMode,
  type ExportRequest,
  type ExportResult,
  type VerificationRecord,
} from "@/contracts";
import { CHECK_LABELS, runRuleChecks, type ContentBundle } from "@/core/gate";
import type { TokenCheck, TokenPayload } from "@/core/security/token";
import { CURRENCY_REASONS, isExportable, parseSimulate, type Simulate } from "./currency";

export const EXPORT_REASONS = {
  token: "This text changed after it was checked, or the check expired. Run the check again.",
  simulation: "Simulation drafts cannot be exported.",
  channel: "This text was checked for a different format.",
  rules: "Rule checks failed on re-check.",
  rejected: "Rejected by reviewer.",
  /** Not in 13.3: a token with no alert (pasted source text) has nothing to re-check against. */
  noAlert: "This text is not linked to an NWS alert, so its rule checks and alert status cannot be re-checked for export.",
} as const;

export const NOT_CHECKED_REASON = "Alert status was not checked because the export stopped at an earlier step.";

export interface ExportSource {
  text: string;
  alertTypeKey: string | null;
}

export interface ExportDeps {
  verifyToken: (token: string, candidateText: string) => TokenCheck;
  /** The alert's English source text. Null or a throw means it could not be loaded. */
  loadSource: (alertId: string, mode: DataMode) => Promise<ExportSource | null>;
  /** Language content for the rule checks, or null for an unknown language code. */
  content: (languageCode: string) => ContentBundle | null;
  /** UpdateLock (13.2); `simulate` is honored only for demo ids. */
  checkCurrency: (alertId: string, simulate: Simulate) => Promise<AlertCurrency>;
  now: () => Date;
}

function notChecked(alertId: string | null, now: Date, reason = NOT_CHECKED_REASON): AlertCurrency {
  return { alertId: alertId ?? "none", status: "unknown", checkedAt: now.toISOString(), reason, replacedBy: null };
}

function blocked(reason: string, currency: AlertCurrency): ExportResult {
  return { contractVersion: CONTRACT_VERSION, ok: false, blockedReason: reason, currency, header: COPY.exportHeader, body: "", record: null };
}

export function alertCurrentCheck(currency: AlertCurrency): CheckResult {
  return {
    id: "alert_current",
    layer: "export",
    status: isExportable(currency) ? "pass" : "fail",
    label: CHECK_LABELS.alert_current,
    reason: currency.reason,
  };
}

/** The copyable text block of 13.3 step 8. Starts with COPY.exportHeader. */
export function buildExportBody(candidateText: string, p: TokenPayload): string {
  return [
    COPY.exportHeader,
    "",
    candidateText,
    "",
    `English back-translation (machine, for the reviewer): ${p.bt ?? "not available"}`,
    "",
    "Reviewer checklist:",
    ...COPY.reviewerChecklist.map((item) => `[ ] ${item}`),
    "",
    `Checks: ${p.cs.passed}/${p.cs.total} passed automated checks. Status: ${COPY.statusLabels[p.s]}`,
    `Verification hash: ${p.h}`,
    `Checked: ${p.ca}. Alert: ${p.a ?? "none"} version ${p.av ?? "none"}.`,
  ].join("\n");
}

/** 13.3 steps 2 to 9, in order; the first failure returns ok: false with its reason. Step 1 (parse) is the route's. */
export async function runExport(req: ExportRequest, deps: ExportDeps): Promise<ExportResult> {
  // 2. Token signature, age and text hash.
  const check = deps.verifyToken(req.token, req.candidateText);
  if (!check.ok) return blocked(EXPORT_REASONS.token, notChecked(null, deps.now()));
  const p = check.payload;

  // 3. Simulation drafts never leave the app.
  if (p.m === "simulation") return blocked(EXPORT_REASONS.simulation, notChecked(p.a, deps.now()));

  // 4. The text was checked for this channel.
  if (req.channel !== p.f) return blocked(EXPORT_REASONS.channel, notChecked(p.a, deps.now()));

  // 5. Re-run the rule checks (cheap, no model calls) against the alert's source text.
  if (!p.a) return blocked(EXPORT_REASONS.noAlert, notChecked(null, deps.now(), EXPORT_REASONS.noAlert));
  let source: ExportSource | null;
  try {
    source = await deps.loadSource(p.a, p.m);
  } catch {
    source = null;
  }
  if (!source) {
    const unknown = notChecked(p.a, deps.now(), CURRENCY_REASONS.unknown);
    return blocked(CURRENCY_REASONS.unknown, unknown);
  }
  const content = deps.content(p.l);
  if (!content) return blocked(EXPORT_REASONS.rules, notChecked(p.a, deps.now()));
  const ruleChecks = runRuleChecks(
    {
      candidateText: req.candidateText,
      languageCode: p.l,
      format: p.f,
      source: { text: source.text, facts: null, alertTypeKey: source.alertTypeKey },
      alertId: p.a,
      alertVersion: p.av,
      runModelChecks: false,
      generatorModelId: p.mg,
    },
    content,
  );
  if (ruleChecks.some((c) => c.status === "fail")) return blocked(EXPORT_REASONS.rules, notChecked(p.a, deps.now()));

  // 6. UpdateLock: only `current` and `demo` may export.
  const currency = await deps.checkCurrency(p.a, parseSimulate(req.demoSimulation));
  if (!isExportable(currency)) return blocked(currency.reason, currency);

  // 7. The human reviewer has the last word.
  if (req.reviewer.decision === "rejected") return blocked(EXPORT_REASONS.rejected, currency);

  // 8 and 9. Body and verification record (from the token payload, so no database is needed).
  const record: VerificationRecord = {
    recordVersion: 1,
    tool: "Last Mile",
    contractVersion: CONTRACT_VERSION,
    alertId: p.a,
    alertVersion: p.av,
    languageCode: p.l,
    channel: p.f,
    text: req.candidateText,
    textHash: p.h,
    gateStatus: p.s,
    checks: [...ruleChecks, alertCurrentCheck(currency)],
    modelIds: { generator: p.mg, verifier: p.mv, extractor: null },
    checkedAt: p.ca,
    exportedAt: deps.now().toISOString(),
    reviewer: req.reviewer,
    currency,
    limitations: [...COPY.limitations],
  };
  return {
    contractVersion: CONTRACT_VERSION,
    ok: true,
    blockedReason: null,
    currency,
    header: COPY.exportHeader,
    body: buildExportBody(req.candidateText, p),
    record,
  };
}
