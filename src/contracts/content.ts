import { z } from "zod";

/** Every item needs a source: a URL, the FCC template file, or a native-speaker review recorded in content/human-review. */
const Source = z.string().url().or(z.string().regex(/^(FCC template|Native speaker review)/));

export const LanguageConfigSchema = z.object({
  code: z.string(),
  name: z.string(),
  nativeName: z.string(),
  script: z.string(), // Unicode script name used in \p{Script=...}, e.g. "Bengali"
  ttsLang: z.string().nullable(),
  fccTemplateLanguage: z.boolean(),
  negationMarkers: z.array(z.object({ text: z.string(), note: z.string().optional(), source: Source })),
  directionPairs: z.array(
    z.object({
      id: z.string(), // e.g. "higher_lower"
      a: z.object({ en: z.array(z.string()), target: z.array(z.string()) }),
      b: z.object({ en: z.array(z.string()), target: z.array(z.string()) }),
      source: Source,
    }),
  ),
  amPm: z
    .object({ am: z.array(z.string()), pm: z.array(z.string()), source: Source })
    .nullable(),
  nativeDigits: z.string().nullable(), // the ten native digits 0-9 in order, e.g. Bengali digits; null if Western only
  notes: z.string().optional(),
});
export type LanguageConfig = z.infer<typeof LanguageConfigSchema>;

export const GlossaryEntrySchema = z.object({
  key: z.string(), // e.g. "flash_flood", "do_not_drive_flooded"
  category: z.enum(["hazard", "action", "direction", "time", "other"]),
  en: z.array(z.string()), // English triggers, lowercase
  target: z.string(), // approved target-language term
  variants: z.array(z.string()), // other acceptable renderings
  source: Source,
  status: z.enum(["sourced", "needsReview"]),
});
export const GlossarySchema = z.object({ code: z.string(), entries: z.array(GlossaryEntrySchema) });
export type Glossary = z.infer<typeof GlossarySchema>;

export const MustPreserveItemSchema = z.object({
  itemId: z.string(),
  kind: z.enum(["glossary", "time", "negation"]),
  glossaryKey: z.string().optional(), // for kind = glossary
  requiredWhen: z.enum(["always", "sourceMentions"]),
  enTriggers: z.array(z.string()).optional(), // for sourceMentions: lowercase English phrases
});
export const MustPreserveSchema = z.object({
  source: z.string(),
  alertTypes: z.record(z.string(), z.array(MustPreserveItemSchema)),
});
export type MustPreserve = z.infer<typeof MustPreserveSchema>;

export const HumanReviewSchema = z.object({
  code: z.string(),
  reviewerNote: z.string(), // no names or personal data
  items: z.array(
    z.object({
      caseId: z.string(),
      text: z.string(),
      verdict: z.enum(["correct", "incorrect", "unsure"]),
      note: z.string(),
    }),
  ),
});
