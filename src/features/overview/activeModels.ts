import type { HealthResponse } from "@/contracts";
import { modelLabel } from "@/lib/client/modelLabel";

export interface ActiveModelRow {
  role: "Writes" | "Checks";
  label: string;
  /** Raw model id for the tooltip; null when not configured. */
  raw: string | null;
}

/**
 * Which models the server would use now (contract v4 HealthResponse.models). null: the server does not
 * report models (older contract), so nothing is shown. A null id means no key: "not configured".
 */
export function activeModelRows(health: Pick<HealthResponse, "models"> | null | undefined): ActiveModelRow[] | null {
  const m = health?.models;
  if (!m) return null;
  const row = (role: ActiveModelRow["role"], id: string | null): ActiveModelRow => ({ role, label: modelLabel(id) ?? "not configured", raw: id });
  return [row("Writes", m.generator), row("Checks", m.verifier)];
}
