import { z } from "zod";
import { DataModeSchema, EstimateSchema, FeatureCollectionSchema, GeometrySchema } from "./common";

export const LanguageEstimateSchema = z.object({
  code: z.string(), // "bn", "vi", "zh", ... or a group key like "grp_other_indo_european"
  name: z.string(), // display name, e.g. "Bengali"
  censusLabel: z.string(), // exact ACS label
  isGroup: z.boolean(), // true for Census catch-all groups
  estimate: EstimateSchema, // people 5+ who speak English less than "very well"
  coveredByCurrentPhoneAlerts: z.boolean(), // true only for Spanish
  fccTemplateLanguage: z.boolean(),
  supportedByLastMile: z.boolean(), // a language config exists in content/languages
  splitMethod: z.enum(["direct", "county_share_split", "puma_share_split"]), // puma_share_split added in v2
});
export type LanguageEstimate = z.infer<typeof LanguageEstimateSchema>;

export const ImpactRequestSchema = z
  .object({
    alertId: z.string().optional(),
    geometry: GeometrySchema.optional(),
    mode: DataModeSchema,
  })
  .refine((v) => Boolean(v.alertId) !== Boolean(v.geometry), {
    message: "Provide exactly one of alertId or geometry",
  });
export type ImpactRequest = z.infer<typeof ImpactRequestSchema>;

export const ImpactResultSchema = z.object({
  contractVersion: z.number(),
  mode: DataModeSchema,
  level: z.enum(["tract", "county", "none"]),
  unitsIntersected: z.number().int().nonnegative(),
  polygonAreaKm2: z.number().nonnegative(),
  totals: z.object({
    population5plus: EstimateSchema,
    lepAll: EstimateSchema,
    lepSpanish: EstimateSchema,
    lepOtherThanSpanish: EstimateSchema,
    lepNoFccTemplate: EstimateSchema,
  }),
  /** lepNoFccTemplate / lepOtherThanSpanish, null if the denominator is 0 */
  templateGapShare: z.number().min(0).max(1).nullable(),
  households: z
    .object({
      limitedEnglishHouseholds: EstimateSchema,
      totalHouseholds: EstimateSchema,
      table: z.literal("B16002"),
      note: z.string(),
    })
    .nullable(),
  languages: z.array(LanguageEstimateSchema), // sorted by estimate desc; English excluded
  tableUsed: z.enum(["B16001", "C16001", "C16001+B16001_county_split", "C16001+B16001_puma_split"]), // puma split added in v2
  dataVintage: z.string(), // e.g. "ACS 2020-2024 5-year"
  disclaimer: z.string(),
  warnings: z.array(z.string()),
});
export type ImpactResult = z.infer<typeof ImpactResultSchema>;

/** Intersecting Census units for the map. properties: level ("tract" | "county"), geoid, name, fraction, lepShare, lepOtherThanSpanish */
export const ImpactUnitsResponseSchema = z.object({
  contractVersion: z.number(),
  level: z.enum(["tract", "county", "none"]),
  units: FeatureCollectionSchema,
  /** Optional (A-018). Each unit feature also carries properties.level: "tract" | "county". Honest count label for the UI. */
  countLabel: z.string().optional(),
});
export type ImpactUnitsResponse = z.infer<typeof ImpactUnitsResponseSchema>;

export const GapSummarySchema = z.object({
  contractVersion: z.number(),
  computedAt: z.string(),
  activeAlertsConsidered: z.number().int(),
  alertsWithImpact: z.number().int(),
  lepOtherThanSpanish: EstimateSchema,
  lepNoFccTemplate: EstimateSchema,
  level: z.enum(["tract", "county", "mixed", "none"]),
  note: z.string(),
});
export type GapSummary = z.infer<typeof GapSummarySchema>;
