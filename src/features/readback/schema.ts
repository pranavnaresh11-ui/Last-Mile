import { z } from "zod";
import { AlertFactsSchema, GateStatusSchema } from "@/contracts";

/**
 * HumanReadback: local types only (contracts are Lane A's). Nothing here is sent to or stored on a server:
 * the test travels inside the link's #fragment, answers travel as files the reader sends back by hand.
 */

export const SourceKindSchema = z.enum(["gate_result", "compose_result", "export_result", "verification_record", "studio"]);
export type SourceKind = z.infer<typeof SourceKindSchema>;

/** Everything a reader's device needs to show the test. Questions are rebuilt from `facts`, never stored. */
export const TestSpecSchema = z.object({
  kind: z.literal("lastmile-readback-test"),
  version: z.literal(1),
  languageCode: z.string().min(1).max(20),
  text: z.string().min(1).max(4000),
  textHash: z.string().max(128).nullable(),
  alertId: z.string().max(300).nullable(),
  alertVersion: z.string().max(100).nullable(),
  format: z.string().max(20).nullable(),
  gateStatus: GateStatusSchema.nullable(),
  checkedAt: z.string().max(100).nullable(),
  sourceKind: SourceKindSchema,
  facts: AlertFactsSchema,
  /** Optional question wording typed by a bilingual person, keyed by question id. Never machine-made. */
  promptTranslations: z.record(z.string(), z.string().max(500)),
});
export type TestSpec = z.infer<typeof TestSpecSchema>;

export const ChoiceSchema = z.enum(["yes", "no", "unsure"]);
export type Choice = z.infer<typeof ChoiceSchema>;

export const ReadingLevelSchema = z.enum(["first_language", "well", "a_little", "not_said"]);
export type ReadingLevel = z.infer<typeof ReadingLevelSchema>;

export const READING_LEVEL_LABEL: Record<ReadingLevel, string> = {
  first_language: "First language",
  well: "Reads it well",
  a_little: "Reads it a little",
  not_said: "Not said",
};

export const AnswerSchema = z.object({
  questionId: z.string().max(40),
  choice: ChoiceSchema.nullable(),
  text: z.string().max(1000).nullable(),
});
export type Answer = z.infer<typeof AnswerSchema>;

export const AnswerFileSchema = z.object({
  kind: z.literal("lastmile-readback-answers"),
  version: z.literal(1),
  submissionId: z.string().min(8).max(64),
  testId: z.string().min(8).max(64),
  languageCode: z.string().max(20),
  /** Optional short code such as "R1". The form asks readers not to type names. */
  readerCode: z.string().max(40),
  readingLevel: ReadingLevelSchema,
  /** "paper": typed in by the coordinator from a printed sheet. */
  entryMode: z.enum(["reader", "paper"]),
  answeredAt: z.string().max(100),
  answers: z.array(AnswerSchema).max(60),
});
export type AnswerFile = z.infer<typeof AnswerFileSchema>;

export const MarkSchema = z.enum(["correct", "incorrect", "unsure"]);
export type Mark = z.infer<typeof MarkSchema>;

/** Coordinator marks for open answers, keyed `${submissionId}:${questionId}`. */
export const MarksSchema = z.record(z.string(), MarkSchema);
export type Marks = z.infer<typeof MarksSchema>;

export const ResultsFileSchema = z.object({
  kind: z.literal("lastmile-readback-results"),
  version: z.literal(1),
  testId: z.string(),
  storage: z.string(),
  exportedAt: z.string(),
  test: TestSpecSchema,
  submissions: z.array(AnswerFileSchema),
  marks: MarksSchema,
  summary: z.unknown(),
});
export type ResultsFile = z.infer<typeof ResultsFileSchema>;

/** What the coordinator page keeps in this browser's localStorage. */
export const SavedSessionSchema = z.object({
  version: z.literal(1),
  spec: TestSpecSchema.nullable(),
  submissions: z.array(AnswerFileSchema),
  marks: MarksSchema,
});
export type SavedSession = z.infer<typeof SavedSessionSchema>;
