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

/**
 * Per-fact match status between the source facts and the back-translation facts (R-B-4 item 2), so the UI can
 * colour the back-translation diff honestly.
 * - "exact": normalised string equality (lowercase, trimmed, whitespace collapsed, punctuation dropped). Times are
 *   exact when they carry the same clock time (times.ts parsing: "1130 PM EDT" = "11:30 PM EDT"); numbers when
 *   their digits are equal ("1130" = "11:30").
 * - "accepted_paraphrase": not exact, but the check for that category passed: the comparator item matched, the
 *   deterministic hazard rule accepted it (fact_hazard), or the deterministic fact_time / fact_numbers check found
 *   the value in the back-translation text.
 * - "mismatch": everything else, including "not confirmed" when the comparator could not run.
 * `back` is the matching back-translation fact text, or null when no single back fact corresponds.
 */
export const FactMatchStatusSchema = z.enum(["exact", "accepted_paraphrase", "mismatch"]);
export type FactMatchStatus = z.infer<typeof FactMatchStatusSchema>;

export const FactMatchSchema = z.object({
  category: z.enum(["hazard", "location", "action", "direction", "time", "number"]),
  source: z.string(), // the source fact as text; a negated action reads "do not <verb> <object>"
  back: z.string().nullable(),
  status: FactMatchStatusSchema,
});
export type FactMatch = z.infer<typeof FactMatchSchema>;

/**
 * Why a result is not passed_automated (R-B-13c), one entry per blocking check, in check order.
 * code: source_has_instruction (the source gives no instruction: needs a human), check_failed,
 * model_check_not_run (a model row is skip, or no model rows at all: checkId null), needs_human_warning
 * (a warn on a check that needs a human look: script, times).
 */
export const BlockReasonSchema = z.object({
  checkId: z.string().nullable(),
  code: z.enum(["source_has_instruction", "check_failed", "model_check_not_run", "needs_human_warning"]),
});
export type BlockReason = z.infer<typeof BlockReasonSchema>;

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
  /**
   * Optional (additive, R-B-4 item 2). One entry per source fact in order: hazard, each location, each action,
   * each direction, each time, each number. Present only when the back-translation ran and its language was
   * readable; absent on older/precomputed results. See FactMatchSchema for the status rules.
   */
  factMatches: z.array(FactMatchSchema).optional(),
  /** Optional (additive, R-B-13c): empty when passed_automated; absent on older/precomputed results. */
  blockedBy: z.array(BlockReasonSchema).optional(),
});
export type GateResult = z.infer<typeof GateResultSchema>;
