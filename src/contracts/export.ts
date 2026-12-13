import { z } from "zod";
import { AlertCurrencySchema } from "./alerts";
import { CheckResultSchema, FormatSchema, GateStatusSchema } from "./gate";

export const ReviewerSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  note: z.string().max(500),
});

export const ExportRequestSchema = z.object({
  candidateText: z.string().min(1).max(2000),
  token: z.string(),
  channel: FormatSchema,
  reviewer: ReviewerSchema,
  demoSimulation: z.enum(["none", "cancelled", "updated"]).default("none"),
});
export type ExportRequest = z.infer<typeof ExportRequestSchema>;

export const VerificationRecordSchema = z.object({
  recordVersion: z.literal(1),
  tool: z.literal("Last Mile"),
  contractVersion: z.number(),
  alertId: z.string().nullable(),
  alertVersion: z.string().nullable(),
  languageCode: z.string(),
  channel: FormatSchema,
  text: z.string(),
  textHash: z.string(),
  gateStatus: GateStatusSchema,
  checks: z.array(CheckResultSchema),
  modelIds: z.object({
    generator: z.string().nullable(),
    verifier: z.string().nullable(),
    extractor: z.string().nullable(),
  }),
  checkedAt: z.string(),
  exportedAt: z.string(),
  reviewer: ReviewerSchema,
  currency: AlertCurrencySchema,
  limitations: z.array(z.string()),
});
export type VerificationRecord = z.infer<typeof VerificationRecordSchema>;

export const ExportResultSchema = z.object({
  contractVersion: z.number(),
  ok: z.boolean(),
  blockedReason: z.string().nullable(),
  currency: AlertCurrencySchema,
  header: z.string(),
  body: z.string(), // header + text + back-translation + checklist, ready to copy
  record: VerificationRecordSchema.nullable(),
});
export type ExportResult = z.infer<typeof ExportResultSchema>;
