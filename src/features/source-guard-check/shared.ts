// P4 (R-B-28): shared by the /api/source-guard-check route and its panel. No server-only imports.
import { z } from "zod";

export const SOURCE_GUARD_CHECK_NOTE =
  "Advisory model check of the source alert. Not part of the verdict and not measured in our test lab.";

export const SOURCE_GUARD_CHECK_MAX_CHARS = 2000;

export const SourceGuardCheckRequestSchema = z.object({
  sourceText: z.string().trim().min(1).max(SOURCE_GUARD_CHECK_MAX_CHARS),
});

export const SourceGuardFindingSchema = z.object({
  issue: z.string().min(1).max(300),
  severity: z.enum(["info", "warning"]),
});
export type SourceGuardFinding = z.infer<typeof SourceGuardFindingSchema>;

/** What the model must return. */
export const SourceGuardModelOutputSchema = z.object({
  findings: z.array(SourceGuardFindingSchema).max(8),
});

export const SOURCE_GUARD_CHECK_SYSTEM = [
  "You review the English text of a public emergency alert before it is translated.",
  "Report only problems you can see in the text itself: a missing protective action (what people should do),",
  "a missing time or expiry, a missing place, contradictory or ambiguous instructions, or text that is cut off.",
  "Do not invent facts, do not rewrite the alert, do not judge the weather itself.",
  "Each finding is one short sentence. severity is \"warning\" for a missing action, missing time or a contradiction, else \"info\".",
  "If you find nothing, return an empty findings array. Return JSON only.",
].join(" ");

export function sourceGuardCheckUser(sourceText: string): string {
  return `Alert text:\n"""\n${sourceText}\n"""`;
}

export type SourceGuardCheckResponse =
  | { available: true; advisory: true; model: string; findings: SourceGuardFinding[]; note: string }
  | { available: false; advisory: true; reason: string; note: string };
