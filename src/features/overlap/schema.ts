/**
 * Response shapes for /api/alerts/overlaps and /api/alerts/[id]/overlaps. Local to this feature (not in
 * src/contracts) because only this feature uses them; both the route and the browser parse with them.
 */
import { z } from "zod";

const CueSchema = z.object({
  ruleId: z.string(),
  label: z.string(),
  groups: z.array(z.enum(["leave", "shelter", "go_high", "go_low", "no_travel"])),
  phrase: z.string(),
  context: z.string(),
});

const ConflictSchema = z.object({ ruleId: z.string(), explain: z.string(), thisCue: CueSchema, otherCue: CueSchema });

const AlertSideSchema = z.object({
  id: z.string(),
  event: z.string(),
  severity: z.string(),
  urgency: z.string(),
  certainty: z.string(),
  headline: z.string().nullable(),
  areaDesc: z.string(),
  senderName: z.string(),
  messageType: z.string(),
  sent: z.string(),
  start: z.string().nullable(),
  end: z.string().nullable(),
  instruction: z.string().nullable(),
  sourceUrl: z.string(),
  origin: z.enum(["live", "archive", "demo"]),
  note: z.string().nullable(),
});

export const OverlapItemSchema = z.object({
  method: z.enum(["polygon", "shared_zone", "same_county"]),
  overlapKm2: z.number().nullable(),
  shareOfThis: z.number().nullable(),
  sharedCodes: z.array(z.string()),
  timeOverlap: z.boolean(),
  alert: AlertSideSchema,
  cues: z.array(CueSchema),
  conflicts: z.array(ConflictSchema),
});
export type OverlapItemView = z.infer<typeof OverlapItemSchema>;

export const AlertOverlapsResponseSchema = z.object({
  alertId: z.string(),
  mode: z.enum(["live", "demo"]),
  checkedAt: z.string(),
  /** Where the other alerts came from, in plain words. */
  comparedWith: z.string(),
  candidatesScanned: z.number().int().nonnegative(),
  self: AlertSideSchema,
  selfCues: z.array(CueSchema),
  confirmed: z.array(OverlapItemSchema),
  possible: z.array(OverlapItemSchema),
  notes: z.array(z.string()),
});
export type AlertOverlapsResponse = z.infer<typeof AlertOverlapsResponseSchema>;

export const OverlapCountsResponseSchema = z.object({
  mode: z.enum(["live", "demo"]),
  checkedAt: z.string(),
  counts: z.record(z.string(), z.object({ confirmed: z.number().int().nonnegative(), possible: z.number().int().nonnegative() })),
  notes: z.array(z.string()),
});
export type OverlapCountsResponse = z.infer<typeof OverlapCountsResponseSchema>;
