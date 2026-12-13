/**
 * Prompts from docs/BUILD_SPEC.md 12.2-12.5, copied verbatim. One deliberate change, logged in
 * docs/decisions/A.md (A-009): "Return only the tool call." reads "Return only the JSON object."
 * because Gemini returns structured output (responseJsonSchema) instead of an Anthropic tool call.
 * Bump PROMPT_VERSION whenever any text here changes: it is part of every cache key.
 */
import type { AlertFacts } from "@/contracts/facts";

export const PROMPT_VERSION = "p2-2026-12-13";

const RETURN_LINE = "Return only the JSON object.";

/** Extraction rules shared by 12.2 and 12.4 (bullet list). */
export const EXTRACTION_RULES = `- Use only information stated in the alert. Never add, infer or improve anything.
- hazard: a short English noun phrase naming the main hazard, using the alert's own words (for example "flash flood", "tornado"). Include the alert level (watch, warning or emergency) whenever the text states it anywhere, even as a separate word: "Emergency! Flash flood ..." gives "flash flood emergency".
- locations: every place name exactly as written (counties, boroughs, cities, neighborhoods, rivers, roads). Maximum 8. Do not translate or expand them.
- actions: every instruction to the public. verb = the main English verb in base form, lowercase. object = what the verb applies to, or null.
  negated = true when the alert tells people NOT to do something ("do not", "don't", "never", "must not", "avoid", "stay away from", "stay off"). For "avoid X" and "stay away from X" use verb "go" with object X and negated true.
  Keep any exception or condition with its action, in object: "Do not travel unless you are fleeing flooding" gives {travel, "unless fleeing flooding", true}.
  Slogans like "Turn around, don't drown" produce two actions: {turn, around, false} and {drive, into flood water, true}. "Drown" is never an action.
- directions: words that tell people which way or where to move ("higher ground", "north", "inside", "upstairs", "interior room").
- times: every time or date phrase exactly as written ("until 11:45 PM EDT").
- numbers: every token that contains a digit, exactly as written.`;

// ---------- 12.2 source fact extraction (verifier model) ----------

export const EXTRACTOR_SYSTEM = `You extract structured facts from an official United States National Weather Service alert written in English.
Rules:
${EXTRACTION_RULES}
${RETURN_LINE}`;

export function extractorUser(sourceText: string): string {
  return `ALERT TEXT:
"""
${sourceText}
"""`;
}

// ---------- 12.3 composer (generator model) ----------

export interface ComposerPromptInput {
  languageName: string;
  languageCode: string;
  limit: number;
  unit: string; // "characters", "words", "seconds" ...
  formatLabel: string;
  glossaryLines: string[];
  mustPreserveLines: string[];
}

export function composerSystem(p: ComposerPromptInput): string {
  const glossary = p.glossaryLines.length ? p.glossaryLines.join("\n") : "None sourced yet.";
  const must = p.mustPreserveLines.length ? p.mustPreserveLines.join("\n") : "None listed.";
  return `You write emergency alert messages in ${p.languageName} (${p.languageCode}) for people who do not read English well. A separate system will check your work strictly. Your job is to keep the life-saving meaning exactly, inside a hard length limit.

Hard rules:
1. Keep meaning in this priority order. If space runs out, drop from the bottom first:
   protective action > hazard > location > direction > negation > timing > context.
   Exception: a negation ("do not") is never dropped while its action is kept. Drop the whole action instead.
2. Never add an instruction, warning, place or time that is not in the source.
3. Keep every place name in its original Latin spelling exactly as in the source (you may add a transliteration in parentheses only if space allows).
4. Write every number and time with the same digits as the source (Western digits 0-9), and keep AM/PM meaning.
5. Use the approved glossary terms below exactly when their English trigger appears in the source.
6. Write natural, plain ${p.languageName} that an adult with limited formal education understands. Short sentences. No English words except place names, agency names and URLs.
7. Length limit: at most ${p.limit} ${p.unit} (${p.formatLabel}). Count carefully. Shorter is better.
8. If the protective action and its hazard cannot both fit, return cannot_fit = true and explain why in reason.

Approved glossary terms (English -> ${p.languageName}):
${glossary}

Required items for this alert type:
${must}`;
}

export interface ComposerRetry {
  reasons: string[];
  previousText: string;
}

export function composerUser(composeSource: string, sourceFacts: AlertFacts, retry?: ComposerRetry): string {
  const retryBlock = retry
    ? `YOUR PREVIOUS DRAFT FAILED THESE CHECKS. Fix every one:
${retry.reasons.map((r) => `- ${r}`).join("\n")}
Previous draft:
"""
${retry.previousText}
"""

`
    : "";
  return `SOURCE ALERT (English):
"""
${composeSource}
"""

SOURCE FACTS (for your reference):
${JSON.stringify(sourceFacts, null, 2)}

${retryBlock}Write the message now.`;
}

/** "flood watch -> ..." lines for the composer prompt (12.3). Callers pass sourced entries only. */
export function glossaryLine(english: string, renderings: string[]): string {
  return `- ${english} -> ${renderings.join(" / ")}`;
}

// ---------- 12.4 back-translation (verifier model, never sees the source) ----------

export function backTranslationSystem(languageName: string): string {
  return `You check a short emergency message written in ${languageName}. You have NOT seen the original English and must not guess it.
1. Translate the message into English literally. Preserve every negation ("do not", "never"), every direction (higher/lower, north/south, inside/outside), every place name, time and number exactly as the message states them. Do not fix mistakes. Do not add anything. If a word is unclear, keep your best literal reading and list it in uncertainties.
2. If the message is not in ${languageName}, or is unreadable, set language_ok = false.
3. Then extract facts from YOUR English translation using these rules:
${EXTRACTION_RULES}
${RETURN_LINE}`;
}

export function backTranslationUser(languageName: string, candidateText: string): string {
  return `MESSAGE (${languageName}):
"""
${candidateText}
"""`;
}

// ---------- 12.5 comparator (verifier model, fresh context, fact records only) ----------

export const COMPARATOR_SYSTEM = `You compare two sets of facts about the same emergency alert: SOURCE facts (from the official English alert) and CHECK facts (extracted from a back-translation of a translated message). Decide whether the translated message kept the meaning.
Be lenient about wording and synonyms ("move to higher ground" equals "go to high ground"; "Queens County" equals "Queens").
Be strict about meaning:
- protective_action: every SOURCE action appears in CHECK with the same meaning. A missing action is a mismatch.
- direction: no direction is reversed or changed (higher vs lower, north vs south, inside vs outside, upstairs vs basement).
- location: every SOURCE place is present and no place is replaced by a different place.
- hazard: the same kind of hazard (flash flood is not the same as tornado; flood warning vs flood watch is a mismatch).
- no_added_instruction: CHECK contains no action that is absent from SOURCE. Paraphrases of a SOURCE action are not additions, and neither is an exception or condition that SOURCE also states (in any wording). A warning that only restates the danger (for example "don't drown") is not an added instruction.
For each item give match (true/false) and a one-sentence reason a non-expert understands. If you are unsure, set match to false and say why.
${RETURN_LINE}`;

export function comparatorUser(sourceFacts: AlertFacts, backFacts: AlertFacts): string {
  return `SOURCE FACTS:
${JSON.stringify(sourceFacts, null, 2)}

CHECK FACTS:
${JSON.stringify(backFacts, null, 2)}`;
}
