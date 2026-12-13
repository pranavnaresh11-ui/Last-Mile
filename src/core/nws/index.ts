import "server-only";
import {
  AlertDetailResponseSchema,
  AlertsResponseSchema,
  type AlertDetail,
  type AlertsResponse,
  type DataMode,
} from "@/contracts";
import alertsFixture from "@/contracts/fixtures/alerts.json";
import alertDetailFixture from "@/contracts/fixtures/alert-detail.json";

/**
 * Stub NWS feed module created by Lane A in A-001.
 * Ownership of src/core/nws/** transfers to Lane B at checkpoint C1 (B-003).
 */
export async function getAlerts(mode: "live" | "demo"): Promise<AlertsResponse> {
  void mode;
  return AlertsResponseSchema.parse(alertsFixture);
}

export async function getAlertDetail(id: string, mode: DataMode): Promise<AlertDetail | null> {
  void mode;
  const parsed = AlertDetailResponseSchema.parse(alertDetailFixture);
  if (id && id !== parsed.alert.id) {
    return { ...parsed.alert, id };
  }
  return parsed.alert;
}
