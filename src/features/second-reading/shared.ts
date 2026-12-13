// P1 (R-B-28): shared by the /api/second-reading route and its panel. No server-only imports.
import { z } from "zod";

export const SECOND_READING_NOTE =
  "Advisory second reading by a third model family. Not part of the verdict and not measured in our test lab.";

export const SECOND_READING_MAX_CHARS = 1200;

export const SecondReadingRequestSchema = z.object({
  text: z.string().trim().min(1).max(SECOND_READING_MAX_CHARS),
  languageCode: z.string().trim().min(1).max(20),
});

export type SecondReadingResponse =
  | { available: true; advisory: true; model: string; backTranslation: string; languageOk: boolean; uncertainties: string[]; note: string }
  | { available: false; advisory: true; model: string; reason: string; note: string };
