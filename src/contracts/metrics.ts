import { z } from "zod";

export const CorruptionTypeSchema = z.enum([
  "remove_negation",
  "reverse_direction",
  "change_location",
  "change_time",
  "change_number",
  "remove_action",
  "change_hazard",
  "wrong_hazard_transplant",
]);
export type CorruptionType = z.infer<typeof CorruptionTypeSchema>;

/** k successes out of n, with a Wilson 95% interval. rate/ci are null when n = 0. */
export const RateSchema = z.object({
  k: z.number().int().nonnegative(),
  n: z.number().int().nonnegative(),
  rate: z.number().min(0).max(1).nullable(),
  ciLow: z.number().min(0).max(1).nullable(),
  ciHigh: z.number().min(0).max(1).nullable(),
});
export type Rate = z.infer<typeof RateSchema>;

export const GatePairSchema = z.object({ fullGate: RateSchema, rulesOnly: RateSchema });

export const MissSchema = z.object({
  caseId: z.string(),
  type: CorruptionTypeSchema.or(z.literal("clean_false_alarm")),
  text: z.string(),
  note: z.string(),
});

export const LanguageMetricsSchema = z.object({
  languageCode: z.string(),
  answerKey: z.enum(["fcc_human", "human_reviewed", "model_passed_unreviewed"]),
  corrupted: z.object({
    overall: GatePairSchema, // k = caught (not passed_automated)
    byType: z.record(z.string(), GatePairSchema.extend({ notApplicable: z.number().int() })),
  }),
  clean: z.object({
    n: z.number().int(),
    falseAlarms: GatePairSchema, // k = clean cases NOT passed_automated
  }),
  needsHumanCount: z.number().int(),
  misses: z.array(MissSchema),
});
export type LanguageMetrics = z.infer<typeof LanguageMetricsSchema>;

export const HarnessMetricsSchema = z.object({
  metricsVersion: z.literal(1),
  placeholder: z.boolean(), // true only for the fixture; UI shows "Not yet measured"
  runAt: z.string(),
  gitSha: z.string(),
  modelIds: z.object({ generator: z.string().nullable(), verifier: z.string().nullable() }),
  languages: z.array(LanguageMetricsSchema),
  method: z.string(),
  limitations: z.array(z.string()),
});
export type HarnessMetrics = z.infer<typeof HarnessMetricsSchema>;
