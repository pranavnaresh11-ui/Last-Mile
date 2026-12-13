/** Local response schema for POST /api/impact/depth (not a shared contract; owned by this feature). */
import { z } from "zod";
import { EstimateSchema } from "@/contracts";

export const IMPACT_DEPTH_PATH = "/api/impact/depth";

export const UnitUncertaintySchema = z.object({
  geoid: z.string(),
  lepAll: z.tuple([z.number(), z.number()]),
  cv: z.number().nonnegative().nullable(),
  reliability: z.enum(["high", "medium", "low", "tiny"]),
});

export const AgeDisabilitySchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    unitsUsed: z.number().int().nonnegative(),
    unitsMissing: z.number().int().nonnegative(),
    coverageShare: z.number().min(0).max(1),
    totals: z.object({
      population: EstimateSchema,
      age65: EstimateSchema,
      civilianNoninstitutionalized: EstimateSchema,
      disability: EstimateSchema,
      disability65: EstimateSchema,
    }),
  }),
  z.object({ available: z.literal(false), reason: z.string() }),
]);

export const ImpactDepthResponseSchema = z.object({
  level: z.enum(["tract", "county", "mixed", "none"]),
  units: z.array(UnitUncertaintySchema),
  ageDisability: AgeDisabilitySchema,
  ageDisabilitySource: z
    .object({ dataVintage: z.string(), tables: z.record(z.string(), z.string()), builtAt: z.string() })
    .nullable(),
});
export type ImpactDepthResponse = z.infer<typeof ImpactDepthResponseSchema>;
