// Friendly display names for model ids (contract v4). The raw id stays available for a tooltip.
//   "groq:openai/gpt-oss-120b" -> "gpt-oss-120b (on Groq)"; Gemini ids are shown as they are.

const GROQ_PREFIX = "groq:";

/** Display label for a model id; null/empty stays null so callers choose their own fallback text. */
export function modelLabel(id: string | null | undefined): string | null {
  const raw = id?.trim();
  if (!raw) return null;
  if (raw.startsWith(GROQ_PREFIX)) {
    const name = raw.slice(GROQ_PREFIX.length).split("/").pop()?.trim();
    return `${name || raw.slice(GROQ_PREFIX.length)} (on Groq)`;
  }
  return raw;
}
