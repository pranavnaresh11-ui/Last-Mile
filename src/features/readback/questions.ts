import type { Action, AlertFacts } from "@/contracts";
import type { Choice } from "./schema";

/**
 * Questions come only from the source fact record (the gate's `sourceFacts`): the hazard (what), the places
 * (where), the times (when), and every protective action, including every "do not". Nothing is invented:
 * there are no made-up wrong options. Yes/no questions are scored automatically; open answers are matched
 * automatically only on text that is copied verbatim (place names, digits) and otherwise wait for a human.
 */

export type QuestionTopic = "what" | "where" | "when" | "do" | "do_not" | "direction";

export interface Question {
  id: string;
  kind: "yesno" | "open";
  topic: QuestionTopic;
  /** English wording, built from the source facts. */
  prompt: string;
  /** For yes/no questions: the action being asked about, exactly as the fact record names it. */
  subject: string | null;
  expectedChoice: Exclude<Choice, "unsure"> | null;
  /** The source fact the answer is scored against, in English. */
  expectedFact: string;
  /** How an open answer can be matched without a human: verbatim text, digits only, or not at all. */
  match: { mode: "text" | "digits" | "none"; tokens: string[] };
}

export const TOPIC_LABEL: Record<QuestionTopic, string> = {
  what: "What (hazard)",
  where: "Where",
  when: "When",
  do: "Instruction",
  do_not: "“Do not” instruction",
  direction: "Direction",
};

function clean(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

export function actionPhrase(a: Action): string {
  return clean([a.verb, a.object ?? ""].join(" "));
}

/** Same verb, object and polarity once only (extractors sometimes repeat an action). */
export function uniqueActions(actions: Action[]): Action[] {
  const seen = new Set<string>();
  const out: Action[] = [];
  for (const a of actions) {
    if (!clean(a.verb)) continue;
    const key = `${a.negated ? "-" : "+"}${actionPhrase(a).toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }
  return out;
}

/** Digit runs in time strings, e.g. "until 11:45 PM EDT" gives "11:45", "Until 1130 PM EDT" gives "1130". */
export function timeTokens(times: string[]): string[] {
  const out = new Set<string>();
  for (const t of times) for (const m of t.matchAll(/\d+(?:[:.]\d+)*/g)) out.add(m[0]);
  return [...out];
}

export function buildQuestions(facts: AlertFacts): Question[] {
  const qs: Question[] = [];
  const hazard = clean(facts.hazard);
  if (hazard) {
    qs.push({
      id: "what",
      kind: "open",
      topic: "what",
      prompt: "In your own words: what danger does the message warn about?",
      subject: null,
      expectedChoice: null,
      expectedFact: hazard,
      match: { mode: "none", tokens: [] },
    });
  }
  const places = facts.locations.map(clean).filter(Boolean);
  if (places.length) {
    qs.push({
      id: "where",
      kind: "open",
      topic: "where",
      prompt: "Which place or places does the message name?",
      subject: null,
      expectedChoice: null,
      expectedFact: places.join("; "),
      match: { mode: "text", tokens: places },
    });
  }
  const times = facts.times.map(clean).filter(Boolean);
  if (times.length) {
    const tokens = timeTokens(times);
    qs.push({
      id: "when",
      kind: "open",
      topic: "when",
      prompt: "What time or times does the message give?",
      subject: null,
      expectedChoice: null,
      expectedFact: times.join("; "),
      match: tokens.length ? { mode: "digits", tokens } : { mode: "none", tokens: [] },
    });
  }
  uniqueActions(facts.actions).forEach((a, i) => {
    const phrase = actionPhrase(a);
    qs.push({
      id: `action-${i}`,
      kind: "yesno",
      topic: a.negated ? "do_not" : "do",
      prompt: "According to the message, should you do this?",
      subject: phrase,
      expectedChoice: a.negated ? "no" : "yes",
      expectedFact: a.negated ? `Do not: ${phrase}` : `Do: ${phrase}`,
      match: { mode: "none", tokens: [] },
    });
  });
  const objects = new Set(facts.actions.map((a) => clean(a.object ?? "").toLowerCase()));
  const directions = facts.directions.map(clean).filter((d) => d && !objects.has(d.toLowerCase()));
  if (directions.length) {
    qs.push({
      id: "direction",
      kind: "open",
      topic: "direction",
      prompt: "Which way, or to where, does the message tell you to go?",
      subject: null,
      expectedChoice: null,
      expectedFact: directions.join("; "),
      match: { mode: "none", tokens: [] },
    });
  }
  return qs;
}
