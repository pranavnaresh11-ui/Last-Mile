import type { Question } from "./questions";
import { AnswerFileSchema, MarksSchema, ResultsFileSchema, type Answer, type AnswerFile, type Mark, type Marks } from "./schema";

export type Outcome = "correct" | "incorrect" | "unsure" | "no_answer" | "needs_review";

export const OUTCOMES: Outcome[] = ["correct", "incorrect", "unsure", "needs_review", "no_answer"];

export const OUTCOME_LABEL: Record<Outcome, string> = {
  correct: "Matches source",
  incorrect: "Does not match",
  unsure: "Not sure",
  needs_review: "Needs your review",
  no_answer: "No answer",
};

export interface Scored {
  outcome: Outcome;
  /** Who decided: the reader's yes/no compared with the source, an exact verbatim match, or the coordinator. */
  by: "auto_choice" | "auto_match" | "coordinator" | null;
}

/* Native digits for normalising answers, taken from the runtime's own Unicode/CLDR data (Intl), not a hand list. */
const NUMBERING_SYSTEMS = [
  "arab", "arabext", "beng", "deva", "fullwide", "gujr", "guru", "hanidec", "khmr", "knda",
  "laoo", "mlym", "mymr", "orya", "tamldec", "telu", "thai", "tibt",
];
let digitMap: Map<string, string> | null = null;
function nativeDigits(): Map<string, string> {
  if (digitMap) return digitMap;
  const map = new Map<string, string>();
  for (const ns of NUMBERING_SYSTEMS) {
    try {
      const f = new Intl.NumberFormat(`en-u-nu-${ns}`, { useGrouping: false });
      for (let d = 0; d < 10; d++) {
        const ch = f.format(d);
        if (ch !== String(d) && [...ch].length === 1) map.set(ch, String(d));
      }
    } catch {
      // numbering system not available in this runtime: skip it
    }
  }
  digitMap = map;
  return map;
}

export function normalizeText(s: string): string {
  const map = nativeDigits();
  return [...s.normalize("NFKC").toLowerCase()]
    .map((c) => map.get(c) ?? c)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** Digits only, separators between digits dropped, so "11:30", "11.30" and "1130" compare equal. */
function digitsOnly(s: string): string {
  return normalizeText(s).replace(/(\d)[\s:.]+(?=\d)/g, "$1");
}

export const markKey = (submissionId: string, questionId: string) => `${submissionId}:${questionId}`;

export function scoreAnswer(q: Question, answer: Answer | undefined, mark: Mark | undefined): Scored {
  if (q.kind === "yesno") {
    const c = answer?.choice ?? null;
    if (!c) return { outcome: "no_answer", by: null };
    if (c === "unsure") return { outcome: "unsure", by: "auto_choice" };
    return { outcome: c === q.expectedChoice ? "correct" : "incorrect", by: "auto_choice" };
  }
  const text = answer?.text?.trim() ?? "";
  if (!text) return { outcome: "no_answer", by: null };
  if (mark) return { outcome: mark, by: "coordinator" };
  if (q.match.mode === "text" && q.match.tokens.length) {
    const a = normalizeText(text);
    if (q.match.tokens.every((t) => a.includes(normalizeText(t)))) return { outcome: "correct", by: "auto_match" };
  }
  if (q.match.mode === "digits" && q.match.tokens.length) {
    const a = digitsOnly(text);
    if (q.match.tokens.every((t) => a.includes(digitsOnly(t)))) return { outcome: "correct", by: "auto_match" };
  }
  // No automatic "wrong": an answer in another language or script may be right. A person decides.
  return { outcome: "needs_review", by: null };
}

export interface QuestionSummary {
  questionId: string;
  counts: Record<Outcome, number>;
}

export interface Summary {
  readers: number;
  paperEntries: number;
  questions: QuestionSummary[];
  /** Every "do not" question across all readers. */
  doNot: { correct: number; incorrect: number; unsure: number; noAnswer: number; total: number };
  needsReview: number;
}

const zero = (): Record<Outcome, number> => ({ correct: 0, incorrect: 0, unsure: 0, no_answer: 0, needs_review: 0 });

export function summarize(questions: Question[], submissions: AnswerFile[], marks: Marks): Summary {
  const qs = questions.map((q) => ({ questionId: q.id, counts: zero() }));
  const doNot = { correct: 0, incorrect: 0, unsure: 0, noAnswer: 0, total: 0 };
  let needsReview = 0;
  for (const s of submissions) {
    const byId = new Map(s.answers.map((a) => [a.questionId, a]));
    questions.forEach((q, i) => {
      const r = scoreAnswer(q, byId.get(q.id), marks[markKey(s.submissionId, q.id)]);
      qs[i]!.counts[r.outcome] += 1;
      if (r.outcome === "needs_review") needsReview += 1;
      if (q.topic === "do_not") {
        doNot.total += 1;
        if (r.outcome === "correct") doNot.correct += 1;
        else if (r.outcome === "incorrect") doNot.incorrect += 1;
        else if (r.outcome === "unsure") doNot.unsure += 1;
        else doNot.noAnswer += 1;
      }
    });
  }
  return {
    readers: submissions.length,
    paperEntries: submissions.filter((s) => s.entryMode === "paper").length,
    questions: qs,
    doNot,
    needsReview,
  };
}

export interface MergeResult {
  submissions: AnswerFile[];
  marks: Marks;
  added: number;
  duplicates: number;
  rejected: { name: string; reason: string }[];
}

/**
 * Merge answer files (one per reader) or exported results files into the current set. Files for a different
 * test are refused (the wording or translation differs, so the answers are not comparable). A submission
 * already present (same submissionId) is counted once.
 */
export function mergeFiles(
  testId: string,
  current: { submissions: AnswerFile[]; marks: Marks },
  files: { name: string; json: unknown }[],
): MergeResult {
  const submissions = [...current.submissions];
  const marks: Marks = { ...current.marks };
  const seen = new Set(submissions.map((s) => s.submissionId));
  let added = 0;
  let duplicates = 0;
  const rejected: { name: string; reason: string }[] = [];

  const take = (name: string, s: AnswerFile) => {
    if (s.testId !== testId) {
      rejected.push({ name, reason: `For a different test (${s.testId}); this test is ${testId}.` });
      return false;
    }
    if (seen.has(s.submissionId)) {
      duplicates += 1;
      return false;
    }
    seen.add(s.submissionId);
    submissions.push(s);
    added += 1;
    return true;
  };

  for (const f of files) {
    const one = AnswerFileSchema.safeParse(f.json);
    if (one.success) {
      take(f.name, one.data);
      continue;
    }
    const results = ResultsFileSchema.safeParse(f.json);
    if (results.success) {
      if (results.data.testId !== testId) {
        rejected.push({ name: f.name, reason: `Results for a different test (${results.data.testId}); this test is ${testId}.` });
        continue;
      }
      for (const s of results.data.submissions) take(f.name, s);
      const m = MarksSchema.safeParse(results.data.marks);
      if (m.success) for (const [k, v] of Object.entries(m.data)) if (!(k in marks)) marks[k] = v;
      continue;
    }
    rejected.push({ name: f.name, reason: "Not a Last Mile reader answer file or results file." });
  }
  return { submissions, marks, added, duplicates, rejected };
}

export function newSubmissionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function safeFilePart(s: string): string {
  return s.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 40) || "x";
}
