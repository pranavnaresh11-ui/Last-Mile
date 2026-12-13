// UpdateLock (BUILD_SPEC 13.2): is the alert a draft was checked against still the current NWS message?
// Pure: the NWS lookups and the clock are passed in (see ./nws.ts for the real fetchers), so every
// status is unit-testable with a mocked fetch. Not server-only.
import { COPY, type AlertCurrency } from "@/contracts";

export type CurrencyStatus = AlertCurrency["status"];
export type Simulate = "none" | "cancelled" | "updated";

export const DEMO_PREFIX = "demo-";

export const CURRENCY_REASONS = {
  demo: "Historical replay. There is no live NWS message to compare.",
  unknown: "Could not confirm this alert is still current.",
  cancelled: "The National Weather Service cancelled this alert. Do not share a draft of it.",
  updated: "The National Weather Service issued a newer version of this alert. Check the new message and prepare a new draft.",
  expired: "This alert has expired.",
  current: "This alert is still current on the National Weather Service.",
} as const;

/** Statuses that let an export go ahead (13.3 step 6). Everything else blocks. */
export const EXPORTABLE_STATUSES: readonly CurrencyStatus[] = ["current", "demo"];

export function isDemoAlertId(id: string): boolean {
  return id.startsWith(DEMO_PREFIX);
}

export function parseSimulate(v: string | null | undefined): Simulate {
  return v === "cancelled" || v === "updated" ? v : "none";
}

/** The fields of a live alert UpdateLock reads (AlertDetail from Lane B's getAlertDetail has all of them). */
export interface LiveAlertSnapshot {
  id: string;
  messageType: "Alert" | "Update" | "Cancel";
  replacedBy: string | null;
  expires: string | null;
}

/** An alert in /alerts/active with its `references` identifiers. */
export interface ActiveReference {
  id: string;
  references: string[];
}

export interface CurrencyDeps {
  /** GET /alerts/{id}. Resolves null for a 404; throws when NWS cannot be reached. */
  getAlert: (id: string) => Promise<LiveAlertSnapshot | null>;
  /** GET /alerts/active, reduced to ids and references. Throws when NWS cannot be reached. */
  getActiveReferences: () => Promise<ActiveReference[]>;
  now: () => Date;
}

function result(alertId: string, status: CurrencyStatus, now: Date, reason: string, replacedBy: string | null = null): AlertCurrency {
  return { alertId, status, checkedAt: now.toISOString(), reason, replacedBy };
}

/** Demo alerts: `demo`, or a labeled simulation of a cancel or update (demo ids only). */
export function demoCurrency(alertId: string, simulate: Simulate, now: Date): AlertCurrency {
  if (simulate === "cancelled") return result(alertId, "simulated_cancelled", now, COPY.simulatedLabel);
  if (simulate === "updated") return result(alertId, "simulated_updated", now, COPY.simulatedLabel);
  return result(alertId, "demo", now, CURRENCY_REASONS.demo);
}

/** A reference matches if it is the bare id (identifier) or a URL ending in the id (`@id`). */
function refersTo(ref: string, id: string): boolean {
  return ref === id || ref.endsWith(`/${id}`) || ref.endsWith(`/${encodeURIComponent(id)}`);
}

/** The id of a newer active alert that lists `id` in its references, or null. */
export function findReplacement(id: string, active: ActiveReference[]): string | null {
  const newer = active.find((a) => a.id !== id && a.references.some((r) => refersTo(r, id)));
  return newer ? newer.id : null;
}

export function isExpired(expires: string | null, now: Date): boolean {
  if (!expires) return false;
  const t = Date.parse(expires);
  return Number.isFinite(t) && t < now.getTime();
}

/**
 * Live alerts, in the order of 13.2:
 * fetch fails or times out -> unknown; messageType Cancel -> cancelled; replacedBy present or a newer
 * active alert references this id -> updated; expires in the past -> expired; otherwise current.
 * If /alerts/active cannot be fetched we cannot rule out an update, so the result is `unknown`
 * (unless the alert is already known to be cancelled, replaced or expired).
 */
export async function liveCurrency(alertId: string, deps: CurrencyDeps): Promise<AlertCurrency> {
  const now = deps.now();
  let alert: LiveAlertSnapshot | null;
  try {
    alert = await deps.getAlert(alertId);
  } catch {
    return result(alertId, "unknown", now, CURRENCY_REASONS.unknown);
  }
  if (!alert) return result(alertId, "unknown", now, CURRENCY_REASONS.unknown);

  if (alert.messageType === "Cancel") return result(alertId, "cancelled", now, CURRENCY_REASONS.cancelled);
  if (alert.replacedBy) return result(alertId, "updated", now, CURRENCY_REASONS.updated, alert.replacedBy);

  let active: ActiveReference[] | null;
  try {
    active = await deps.getActiveReferences();
  } catch {
    active = null;
  }
  const replacement = active ? findReplacement(alertId, active) : null;
  if (replacement) return result(alertId, "updated", now, CURRENCY_REASONS.updated, replacement);

  if (isExpired(alert.expires, now)) return result(alertId, "expired", now, CURRENCY_REASONS.expired);
  if (!active) return result(alertId, "unknown", now, CURRENCY_REASONS.unknown);
  return result(alertId, "current", now, CURRENCY_REASONS.current);
}

/** UpdateLock entry point. `simulate` is honored only for demo ids; live ids never simulate. */
export async function checkCurrency(alertId: string, simulate: Simulate, deps: CurrencyDeps): Promise<AlertCurrency> {
  if (isDemoAlertId(alertId)) return demoCurrency(alertId, simulate, deps.now());
  return liveCurrency(alertId, deps);
}

export function isExportable(currency: AlertCurrency): boolean {
  return EXPORTABLE_STATUSES.includes(currency.status);
}
