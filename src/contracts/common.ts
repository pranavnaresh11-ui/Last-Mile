import { z } from "zod";

export const DataModeSchema = z.enum(["live", "demo", "stale", "offline", "simulation"]);
export type DataMode = z.infer<typeof DataModeSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

/** A Census-style estimate. moe is the ACS 90% margin of error (or a combined approximation). */
export const EstimateSchema = z.object({
  estimate: z.number().nonnegative(),
  moe: z.number().nonnegative(),
  low: z.number().nonnegative(),
  high: z.number().nonnegative(),
});
export type Estimate = z.infer<typeof EstimateSchema>;

export const GeometrySchema = z.object({
  type: z.enum(["Polygon", "MultiPolygon"]),
  coordinates: z.array(z.unknown()),
});
export type Geometry = z.infer<typeof GeometrySchema>;

export const FeatureCollectionSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z.array(
    z.object({
      type: z.literal("Feature"),
      geometry: GeometrySchema,
      properties: z.record(z.string(), z.unknown()),
    }),
  ),
});
export type FeatureCollection = z.infer<typeof FeatureCollectionSchema>;
