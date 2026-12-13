/**
 * A deliberately small Markdown reader for Research's content/ files (headings, paragraphs, lists,
 * tables, bold, italics, inline code, links). It produces a plain data tree; the React side renders it
 * as elements, never as raw HTML, so content/ text can't inject markup.
 */
export type Inline =
  | { t: "text"; v: string }
  | { t: "strong"; c: Inline[] }
  | { t: "em"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; c: Inline[] };

export type Block =
  | { t: "h"; level: 1 | 2 | 3 | 4; c: Inline[] }
  | { t: "p"; c: Inline[] }
  | { t: "quote"; c: Inline[] }
  | { t: "ul" | "ol"; items: { c: Inline[]; sub: Inline[][] }[] }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] };

const SAFE_HREF = /^(https?:\/\/|\/|#|mailto:)/i;

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)\s]+\))|(https?:\/\/[^\s)<>]+[^\s)<>.,;:!?'"])|(\*[^*\s][^*]*\*)/g;
  let last = 0;
  for (const m of src.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ t: "text", v: src.slice(last, i) });
    const tok = m[0];
    if (m[1]) out.push({ t: "code", v: tok.slice(1, -1) });
    else if (m[2]) out.push({ t: "strong", c: parseInline(tok.slice(2, -2)) });
    else if (m[3]) {
      const mm = tok.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)!;
      const href = mm[2]!;
      if (SAFE_HREF.test(href)) out.push({ t: "link", href, c: parseInline(mm[1]!) });
      else out.push({ t: "text", v: mm[1]! });
    } else if (m[4]) out.push({ t: "link", href: tok, c: [{ t: "text", v: tok }] });
    else if (m[5]) out.push({ t: "em", c: parseInline(tok.slice(1, -1)) });
    last = i + tok.length;
  }
  if (last < src.length) out.push({ t: "text", v: src.slice(last) });
  return out;
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => parseInline(c.trim()));

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "p", c: parseInline(para.join(" ")) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      flush();
      blocks.push({ t: "h", level: h[1]!.length as 1 | 2 | 3 | 4, c: parseInline(h[2]!) });
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? "")) {
      flush();
      const head = cells(line);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]!)) rows.push(cells(lines[i++]!));
      i--;
      blocks.push({ t: "table", head, rows });
      continue;
    }
    const q = line.match(/^>\s?(.*)$/);
    if (q) {
      flush();
      const prev = blocks[blocks.length - 1];
      if (prev && prev.t === "quote") prev.c.push({ t: "text", v: " " }, ...parseInline(q[1]!));
      else blocks.push({ t: "quote", c: parseInline(q[1]!) });
      continue;
    }
    const li = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (li) {
      flush();
      const ordered = /\d/.test(li[2]!);
      const indent = li[1]!.length;
      const prev = blocks[blocks.length - 1];
      if (indent >= 2 && prev && (prev.t === "ul" || prev.t === "ol") && prev.items.length) {
        prev.items[prev.items.length - 1]!.sub.push(parseInline(li[3]!));
        continue;
      }
      const kind = ordered ? "ol" : "ul";
      if (prev && prev.t === kind) prev.items.push({ c: parseInline(li[3]!), sub: [] });
      else blocks.push({ t: kind, items: [{ c: parseInline(li[3]!), sub: [] }] });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    para.push(line.trim());
  }
  flush();
  return blocks;
}
