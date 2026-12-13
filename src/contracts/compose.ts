import { z } from "zod";
import { DataModeSchema } from "./common";
import { FormatSchema, GateResultSchema, GateStatusSchema } from "./gate";

export const TranslatorSchema = z.enum(["fcc_template", "llm"]);
export type Translator = z.infer<typeof TranslatorSchema>;

export const PriorityItemSchema = z.enum([
  "protective_action",
  "hazard",
  "location",
  "direction",
  "negation",
  "timing",
  "context",
]);

export const TrimReportSchema = z.object({
  kept: z.array(PriorityItemSchema),
  dropped: z.array(PriorityItemSchema),
  note: z.string(),
});
export type TrimReport = z.infer<typeof TrimReportSchema>;

export const ComposeRequestSchema = z
  .object({
    alertId: z.string().optional(),
    sourceText: z.string().min(1).max(4000).optional(), // for Preparedness Mode and the Break-it page
    mode: DataModeSchema,
    languageCode: z.string(),
    format: FormatSchema,
    translator: TranslatorSchema,
  })
  .refine((v) => Boolean(v.alertId) !== Boolean(v.sourceText), {
    message: "Provide exactly one of alertId or sourceText",
  });
export type ComposeRequest = z.infer<typeof ComposeRequestSchema>;

export const ComposeAttemptSchema = z.object({
  attempt: z.number().int(),
  candidateText: z.string(),
  gate: GateResultSchema,
  feedbackGiven: z.array(z.string()), // the failed-check reasons fed into this attempt
});

export const ComposeResultSchema = z.object({
  contractVersion: z.number(),
  translator: TranslatorSchema,
  status: GateStatusSchema,
  attempts: z.array(ComposeAttemptSchema),
  final: GateResultSchema,
  trimReport: TrimReportSchema.nullable(),
  note: z.string().nullable(), // e.g. "Precomputed on 2026-12-13 with <models>" or "cannot fit"
});
export type ComposeResult = z.infer<typeof ComposeResultSchema>;

export const VerifyRequestSchema = z
  .object({
    alertId: z.string().nullable(),
    sourceText: z.string().min(1).max(4000).nullable(),
    mode: DataModeSchema,
    languageCode: z.string(),
    format: FormatSchema,
    candidateText: z.string().min(1).max(2000),
    runModelChecks: z.boolean().default(true),
  })
  .refine((v) => Boolean(v.alertId) !== Boolean(v.sourceText), {
    message: "Provide exactly one of alertId or sourceText",
  });
export type VerifyRequest = z.infer<typeof VerifyRequestSchema>;
