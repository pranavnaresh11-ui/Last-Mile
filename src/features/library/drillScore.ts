// Drill types and honest scoring. Browser-safe: no harness or gate imports.

export interface DrillOption {
  /** "A" or "B". */
  label: string;
  text: string;
  /** True for the official FCC translation (keeps every "do not"). */
  correct: boolean;
}

export interface DrillQuestion {
  id: string;
  alertTypeKey: string;
  fccTitle: string;
  languageCode: string;
  /** English FCC template, filled with the harness's fixed demo values. */
  sourceText: string;
  /** The English "do not" style phrases found in the source, shown as a hint after answering. */
  englishNegations: string[];
  options: [DrillOption, DrillOption];
  /** The harness's description of the planted error, e.g. 'Removed negation: "không".' */
  plantedError: string;
}

export interface DrillScore {
  answered: number;
  correct: number;
  total: number;
}

/** Score only what the user actually answered. Unanswered questions are not counted as right or wrong. */
export function scoreDrills(questions: Pick<DrillQuestion, "id" | "options">[], answers: Record<string, string>): DrillScore {
  let answered = 0;
  let correct = 0;
  for (const q of questions) {
    const pick = answers[q.id];
    if (!pick) continue;
    answered++;
    if (q.options.find((o) => o.label === pick)?.correct) correct++;
  }
  return { answered, correct, total: questions.length };
}

export function scoreLine(s: DrillScore): string {
  if (s.answered === 0) return `No answers yet. ${s.total} ${s.total === 1 ? "question" : "questions"} in this drill.`;
  return `${s.correct} of ${s.answered} answered correctly (${s.total - s.answered} not answered yet).`;
}
