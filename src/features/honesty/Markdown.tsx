import { Fragment } from "react";
import { parseMarkdown, type Block, type Inline } from "./mdParse";

/** Script-based language guess so screen readers switch voice for Bengali or Vietnamese words in content/ docs. */
const BENGALI = /[\u0980-\u09FF]/;
const VIETNAMESE = /[ăâđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
function scriptLang(s: string): string | undefined {
  if (/^https?:\/\//.test(s)) return undefined;
  if (BENGALI.test(s)) return "bn";
  if (VIETNAMESE.test(s)) return "vi";
  return undefined;
}

function Inl({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.t) {
          case "text":
            return <Fragment key={i}>{n.v}</Fragment>;
          case "strong":
            return <strong key={i} className="font-semibold"><Inl nodes={n.c} /></strong>;
          case "em":
            return <em key={i}><Inl nodes={n.c} /></em>;
          case "code":
            return <code key={i} lang={scriptLang(n.v)} className="rounded bg-muted px-1 font-mono text-[0.85em] [overflow-wrap:anywhere]">{n.v}</code>;
          case "link":
            return (
              <a key={i} href={n.href} className="break-words text-lm-accent underline-offset-2 hover:underline" rel="noreferrer noopener" target={n.href.startsWith("http") ? "_blank" : undefined}>
                <Inl nodes={n.c} />
              </a>
            );
        }
      })}
    </>
  );
}

const H = { 1: "text-lg font-semibold", 2: "text-base font-semibold", 3: "text-sm font-semibold", 4: "text-sm font-medium" } as const;

function Blk({ b, shift }: { b: Block; shift: number }) {
  switch (b.t) {
    case "h": {
      const level = Math.min(6, b.level + shift) as 2 | 3 | 4 | 5 | 6;
      const Tag = `h${level}` as const;
      return <Tag className={`${H[b.level]} mt-4`}><Inl nodes={b.c} /></Tag>;
    }
    case "p":
      return <p className="text-sm leading-relaxed"><Inl nodes={b.c} /></p>;
    case "quote":
      return <blockquote className="border-l-2 border-lm-accent pl-3 text-sm text-muted-foreground"><Inl nodes={b.c} /></blockquote>;
    case "ul":
    case "ol": {
      const L = b.t;
      return (
        <L className={`${L === "ul" ? "list-disc" : "list-decimal"} space-y-1 pl-5 text-sm`}>
          {b.items.map((it, i) => (
            <li key={i}>
              <Inl nodes={it.c} />
              {it.sub.length ? (
                <ul className="mt-1 list-[circle] space-y-1 pl-5">{it.sub.map((s, j) => <li key={j}><Inl nodes={s} /></li>)}</ul>
              ) : null}
            </li>
          ))}
        </L>
      );
    }
    case "table":
      return (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-muted/50">
              <tr>{b.head.map((c, i) => <th key={i} scope="col" className="p-2 align-top font-semibold"><Inl nodes={c} /></th>)}</tr>
            </thead>
            <tbody className="divide-y divide-border">
              {b.rows.map((r, i) => (
                <tr key={i}>{r.map((c, j) => <td key={j} className="p-2 align-top"><Inl nodes={c} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

/** Renders content/ Markdown verbatim. `shift` lowers heading levels to fit under the page's own h2. */
export function Markdown({ source, shift = 1, dropTitle = false }: { source: string; shift?: number; dropTitle?: boolean }) {
  let blocks = parseMarkdown(source);
  if (dropTitle && blocks[0]?.t === "h" && blocks[0].level === 1) blocks = blocks.slice(1);
  return <div className="space-y-3">{blocks.map((b, i) => <Blk key={i} b={b} shift={shift} />)}</div>;
}
