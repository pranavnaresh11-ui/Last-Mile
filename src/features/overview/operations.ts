/**
 * The operational split in one line, taken verbatim from Research's content/copy/operations.md (R-006):
 * the first sentence of each hazard section's "When to use Last Mile" bullet. Returns null if the file
 * or those lines are missing, so the page never shows invented copy.
 */
export function operationsSummary(md: string | null): string | null {
  if (!md) return null;
  const parts: string[] = [];
  for (const block of md.split(/^## /m).slice(1)) {
    const title = block.split("\n")[0]?.replace(/^\d+\.\s*/, "").trim();
    const when = block.match(/\*\*When to use Last Mile:\*\*\s*(.+)/);
    if (title && when?.[1]) parts.push(`${title}: ${when[1].replace(/\*\*/g, "").replace(/\s*\(`[^`]*`\)/g, "").trim()}`);
  }
  return parts.length ? parts.join(" ") : null;
}
