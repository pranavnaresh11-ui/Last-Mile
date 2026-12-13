import { z } from "zod";
import { AlertFactsSchema } from "@/contracts/facts";
import { PriorityItemSchema } from "@/contracts/compose";

export { AlertFactsSchema, PriorityItemSchema };

/** Spec 12.3: composer output. */
export const ComposerOutputSchema = z.object({
  text: z.string(),
  cannot_fit: z.boolean(),
  reason: z.string().nullable(),
  kept: z.array(PriorityItemSchema),
  dropped: z.array(PriorityItemSchema),
});
export type ComposerOutput = z.infer<typeof ComposerOutputSchema>;

/** Spec 12.4: back-translation plus extraction. The verifier never sees the source. */
export const BackTranslationSchema = z.object({
  language_ok: z.boolean(),
  back_translation: z.string(),
  facts: AlertFactsSchema,
  uncertainties: z.array(z.string()),
});
export type BackTranslation = z.infer<typeof BackTranslationSchema>;

/** Spec 12.5: comparator, sees only the two fact records. */
export const ComparatorItemSchema = z.object({ match: z.boolean(), reason: z.string() });
export const ComparatorSchema = z.object({
  protective_action: ComparatorItemSchema,
  direction: ComparatorItemSchema,
  location: ComparatorItemSchema,
  hazard: ComparatorItemSchema,
  no_added_instruction: ComparatorItemSchema.extend({ added: z.array(z.string()) }),
});
export type ComparatorOutput = z.infer<typeof ComparatorSchema>;

/**
 * JSON Schema for Gemini's `responseJsonSchema`. zod 4's own converter, minus the `$schema` key
 * (the API only needs the schema body).
 */
export function toResponseJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { target: "draft-2020-12" }) as Record<string, unknown>;
  const { $schema: _drop, ...rest } = json;
  void _drop;
  return rest;
}
