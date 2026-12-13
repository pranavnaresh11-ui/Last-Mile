import { z } from "zod";
import { DataModeSchema, GeometrySchema } from "./common";

export const MessageTypeSchema = z.enum(["Alert", "Update", "Cancel"]);

export const AlertSummarySchema = z.object({
  id: z.string(), // NWS alert id, or "demo-ida-nyc-2021" style id for snapshots
  version: z.string(), // properties.sent (ISO). Used by UpdateLock and signing
  event: z.string(), // NWS event name, e.g. "Flash Flood Warning"
  alertTypeKey: z.string().nullable(), // key of one of the FCC's 18 template types, else null
  isEmergencyTag: z.boolean(), // true for Flash Flood Emergency / Tornado Emergency tags
  headline: z.string().nullable(),
  severity: z.string(),
  urgency: z.string(),
  certainty: z.string(),
  areaDesc: z.string(),
  senderName: z.string(),
  messageType: MessageTypeSchema,
  sent: z.string(),
  effective: z.string().nullable(),
  expires: z.string().nullable(),
  geometrySource: z.enum(["polygon", "zones", "none"]),
  impactAvailable: z.enum(["tract", "county", "none"]),
  dataMode: DataModeSchema,
});
export type AlertSummary = z.infer<typeof AlertSummarySchema>;

export const AlertsResponseSchema = z.object({
  contractVersion: z.number(),
  dataMode: DataModeSchema,
  fetchedAt: z.string(),
  stale: z.boolean(),
  alerts: z.array(AlertSummarySchema),
  warnings: z.array(z.string()),
});
export type AlertsResponse = z.infer<typeof AlertsResponseSchema>;

export const SourceTextSchema = z.object({
  weaShort: z.string().nullable(), // NWS short WEA text if present (90-char style)
  weaLong: z.string().nullable(), // NWS long WEA text if present (360-char style)
  headline: z.string().nullable(),
  description: z.string().nullable(),
  instruction: z.string().nullable(),
  /** The single English text the gate treats as the source for composing. */
  composeSource: z.string(),
});

export const AlertDetailSchema = AlertSummarySchema.extend({
  geometry: GeometrySchema.nullable(),
  sourceText: SourceTextSchema,
  sourceTextOrigin: z.enum(["CMAMlongtext", "CMAMtext", "headline+instruction", "demo", "headline+description"]), // headline+description added in v3 (B request)
  references: z.array(z.string()),
  replacedBy: z.string().nullable(),
  sourceUrl: z.string(),
  demoNote: z.string().nullable(), // non-null only for DEMO DATA snapshots: where it came from
});
export type AlertDetail = z.infer<typeof AlertDetailSchema>;

export const AlertDetailResponseSchema = z.object({
  contractVersion: z.number(),
  alert: AlertDetailSchema,
  warnings: z.array(z.string()),
});
export type AlertDetailResponse = z.infer<typeof AlertDetailResponseSchema>;

export const AlertCurrencySchema = z.object({
  alertId: z.string(),
  status: z.enum([
    "current",
    "updated",
    "cancelled",
    "expired",
    "unknown",
    "demo",
    "simulated_cancelled",
    "simulated_updated",
  ]),
  checkedAt: z.string(),
  reason: z.string(),
  replacedBy: z.string().nullable(),
});
export type AlertCurrency = z.infer<typeof AlertCurrencySchema>;
