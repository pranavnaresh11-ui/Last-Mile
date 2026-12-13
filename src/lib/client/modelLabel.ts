// Friendly display names for model ids (contract v4). The raw id stays available for a tooltip (ModelName).
//   "groq:openai/gpt-oss-120b" -> "gpt-oss-120b (on Groq)"
//   "claude:claude-opus-5-5"   -> "Claude Opus 5.5 (Anthropic)"; sonnet / haiku likewise
//   Gemini ids are shown as they are.

const GROQ_PREFIX = "groq:";
const CLAUDE_PREFIX = "claude:";

/** "claude-opus-5-5" -> "Claude Opus 5.5"; other shapes keep their bare id. */
function claudeName(id: string): string {
  const m = id.match(/^claude-(opus|sonnet|haiku)-(\d+)(?:-(\d+))?$/i);
  if (!m) return id;
  const family = m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1).toLowerCase();
  return `Claude ${family} ${m[3] !== undefined ? `${m[2]}.${m[3]}` : m[2]}`;
}

/** Display label for a model id; null/empty stays null so callers choose their own fallback text. */
export function modelLabel(id: string | null | undefined): string | null {
  const raw = id?.trim();
  if (!raw) return null;
  if (raw.startsWith(GROQ_PREFIX)) {
    const name = raw.slice(GROQ_PREFIX.length).split("/").pop()?.trim();
    return `${name || raw.slice(GROQ_PREFIX.length)} (on Groq)`;
  }
  if (raw.startsWith(CLAUDE_PREFIX)) {
    const bare = raw.slice(CLAUDE_PREFIX.length).trim();
    return `${bare ? claudeName(bare) : raw} (Anthropic)`;
  }
  return raw;
}
