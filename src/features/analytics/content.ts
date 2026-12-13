// Readers for Research's content/ Markdown (method summary, source list). Pure string work: the text itself
// is never rewritten, only split so the screen can lead with the test plan and show sources as linked titles.

export interface MdSection {
  title: string;
  body: string;
}

/** Splits a document on its "## " headings. Text before the first one is dropped (the document title). */
export function splitSections(md: string): MdSection[] {
  const out: MdSection[] = [];
  let current: MdSection | null = null;
  for (const line of md.split(/\r?\n/)) {
    const m = line.match(/^##\s+(.*)$/);
    if (m) {
      current = { title: m[1]!.trim(), body: "" };
      out.push(current);
    } else if (current) {
      current.body += `${line}\n`;
    }
  }
  return out.map((s) => ({ title: s.title, body: s.body.trim() }));
}

export interface MethodParts {
  /** What the test lab measures: shown first. */
  testPlan: string | null;
  /** Everything else except the limitations list: shown collapsed under "For engineers". */
  engineering: MdSection[];
  /** True when the document carries its own limitations list, which the page does not repeat. */
  hasOwnLimitations: boolean;
}

/** Sorts the method document's sections. The limitations section is left out because the page shows one list. */
export function methodParts(md: string | null): MethodParts {
  const parts: MethodParts = { testPlan: null, engineering: [], hasOwnLimitations: false };
  if (!md) return parts;
  for (const s of splitSections(md)) {
    if (/cannot do|limitation/i.test(s.title)) parts.hasOwnLimitations = true;
    else if (/measure/i.test(s.title) && parts.testPlan === null) parts.testPlan = s.body;
    else parts.engineering.push(s);
  }
  return parts;
}

export interface SourceEntry {
  /** The bold lead of the bullet, without the trailing colon. */
  title: string;
  /** The rest of the bullet (Markdown inline text). */
  description: string;
  /** First plain URL under the bullet: the title links to it. */
  href: string | null;
  /** Further plain URLs under the same bullet. */
  moreLinks: string[];
  /** Sub-bullets that are more than a bare URL (kept as Markdown inline text). */
  notes: string[];
  accessed: string | null;
}

export interface SourceGroup {
  heading: string;
  entries: SourceEntry[];
}

const BARE_URL = /^(https?:\/\/\S+?)(?:\s+\(accessed\s+([^)]+)\))?$/i;

/**
 * Reads content/SOURCES.md ("## Group", "- **Title:** note", "  - https://… (accessed date)") into groups of
 * titled sources. Returns [] when the file does not have that shape, and the caller then shows it as written.
 */
export function parseSources(md: string | null): SourceGroup[] {
  if (!md) return [];
  const groups: SourceGroup[] = [];
  let group: SourceGroup | null = null;
  let entry: SourceEntry | null = null;
  for (const raw of md.split(/\r?\n/)) {
    const h = raw.match(/^##\s+(.*)$/);
    if (h) {
      group = { heading: h[1]!.replace(/\s*\([^)]*\)\s*$/, "").trim(), entries: [] };
      groups.push(group);
      entry = null;
      continue;
    }
    if (!group) continue;
    const top = raw.match(/^-\s+\*\*(.+?)\*\*\s*(.*)$/);
    if (top) {
      entry = { title: top[1]!.replace(/[:\s]+$/, ""), description: top[2]!.trim(), href: null, moreLinks: [], notes: [], accessed: null };
      group.entries.push(entry);
      continue;
    }
    const sub = raw.match(/^\s{2,}-\s+(.*)$/);
    if (sub && entry) {
      const url = sub[1]!.trim().match(BARE_URL);
      if (!url) {
        entry.notes.push(sub[1]!.trim());
      } else if (entry.href === null) {
        entry.href = url[1]!;
        entry.accessed = url[2] ?? null;
      } else {
        entry.moreLinks.push(url[1]!);
      }
    }
  }
  return groups.filter((g) => g.entries.length > 0);
}

/** "www2.census.gov/…/acsdt5y2024-b16001.dat": a readable label for an extra link. */
export function linkLabel(href: string): string {
  try {
    const u = new URL(href);
    const last = u.pathname.split("/").filter(Boolean).pop();
    return last ? `${u.hostname.replace(/^www\./, "")} · ${decodeURIComponent(last)}` : u.hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

/** "en.wiktionary.org/wiki/না": a URL shown the way a person would read it. */
export function readableUrl(href: string): string {
  try {
    const u = new URL(href);
    return `${u.hostname.replace(/^www\./, "")}${decodeURIComponent(u.pathname)}${u.hash}`.replace(/[\[\]]/g, "");
  } catch {
    return href;
  }
}

/** Turns a URL written as inline code (`https://…`) into a Markdown link with a readable label. Other text is untouched. */
export function linkifyCodeUrls(text: string): string {
  return text.replace(/`(https?:\/\/[^`\s()]+)`/g, (_, url: string) => `[${readableUrl(url)}](${url})`);
}
