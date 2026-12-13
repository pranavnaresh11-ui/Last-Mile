import { z } from "zod";

export const LanguageInfoSchema = z.object({
  code: z.string(),
  name: z.string(),
  nativeName: z.string(),
  script: z.string(), // Unicode script name, e.g. "Bengali", "Latin", "Han"
  fccTemplateLanguage: z.boolean(),
  hasFccAnswerKey: z.boolean(),
  negationMarkers: z.object({ count: z.number().int(), sourced: z.number().int() }),
  directionPairs: z.object({ count: z.number().int(), sourced: z.number().int() }),
  glossary: z.object({ total: z.number().int(), sourced: z.number().int(), needsReview: z.number().int() }),
  ttsLang: z.string().nullable(), // BCP-47 tag for speechSynthesis, e.g. "bn-BD"
});
export type LanguageInfo = z.infer<typeof LanguageInfoSchema>;

export const LanguagesResponseSchema = z.object({
  contractVersion: z.number(),
  languages: z.array(LanguageInfoSchema),
});
export type LanguagesResponse = z.infer<typeof LanguagesResponseSchema>;

/** Support badge computed by Lane B (section 15.6) */
export const SupportLevelSchema = z.enum(["tested", "partly_tested", "untested"]);
export type SupportLevel = z.infer<typeof SupportLevelSchema>;
