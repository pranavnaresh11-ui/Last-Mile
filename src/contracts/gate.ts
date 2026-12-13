import { z } from "zod";
import { AlertFactsSchema } from "./facts";

export const FormatSchema = z.enum(["wea360", "wea90", "sms", "radio", "flyer"]);
export type Format = z.infer<typeof FormatSchema>;

export const CheckIdSchema = z.enum([
  "source_has_instruction",
  "char_limit",
  "encoding",
  "script",
  "numbers",
  "times",
  "location",
  "negation_marker",
  "polarity",
  "hazard_term",
  "must_preserve",
  "glossary",
  "back_translation",
  "fact_protective_action",
  "fact_negation",
  "fact_direction",
  "fact_location",
  "fact_hazard",
  "fact_time",
  "fact_numbers",
  "no_added_instruction",
  "alert_current",
]);
export type CheckId = z.infer<typeof CheckIdSchema>;

export const CheckLayerSchema = z.enum(["source", "rule", "model", "export"]);
export type CheckLayer = z.infer<typeof CheckLayerSchema>;

export const CheckStatusSchema = z.enum(["pass", "fail", "warn", "skip"]);
export type CheckStatus = z.infer<typeof CheckStatusSchema>;

export const CheckResultSchema = z.object({
  id: CheckIdSchema,
  layer: CheckLayerSchema,
  status: CheckStatusSchema,
  label: z.string(), // short human name, e.g. "Negation kept"
  reason: z.string(), // plain-language explanation, always present
  detail: z.record(z.string(), z.unknown()).optional(),
});
export type CheckResult = z.infer<typeof CheckResultSchema>;

export const GateStatusSchema = z.enum(["passed_automated", "failed", "needs_human"]);
export type GateStatus = z.infer<typeof GateStatusSchema>;

export const CharCountSchema = z.object({
  graphemes: z.number().int(), // user-perceived characters (Intl.Segmenter)
  codeUnits: z.number().int(), // UTF-16 code units
  words: z.number().int(),
  encoding: z.enum(["GSM7", "UCS2"]),
  smsSegments: z.number().int().nullable(),
  limit: z.number().int().nullable(),
  unit: z.enum(["characters", "seconds", "segments"]),
  measured: z.number(), // value compared against limit, in `unit`
  overBy: z.number(), // max(0, measured - limit)
});
export type CharCount = z.infer<typeof CharCountSchema>;

export const GateResultSchema = z.object({
  contractVersion: z.number(),
  status: GateStatusSchema,
  rulesOnlyStatus: GateStatusSchema, // status computed from source + rule layers only (for ablation)
  checks: z.array(CheckResultSchema),
  candidateText: z.string(),
  textHash: z.string(), // sha256 hex of candidateText (NFC normalized)
  languageCode: z.string(),
  format: FormatSchema,
  alertId: z.string().nullable(),
  alertVersion: z.string().nullable(),
  sourceFacts: AlertFactsSchema.nullable(),
  backTranslation: z.string().nullable(),
  backFacts: AlertFactsSchema.nullable(),
  charCount: CharCountSchema,
  modelIds: z.object({
    generator: z.string().nullable(),
    verifier: z.string().nullable(),
    extractor: z.string().nullable(),
  }),
  token: z.string().nullable(), // server-signed; non-null only when status is passed_automated
  checkedAt: z.string(),
  cached: z.boolean(),
  precomputed: z.boolean(), // true when served from data/demo precomputed results
});
export type GateResult = z.infer<typeof GateResultSchema>;
