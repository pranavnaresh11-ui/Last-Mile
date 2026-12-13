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

/** Inline Markdown (bold, code, links) as elements. Exported for one-line content such as source notes. */
export function Inl({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.t) {
          case "text":
            return <Fragment key={i}>{n.v}</Fragment>;
          case "strong":
            return <strong key={i} className="font-medium text-ink"><Inl nodes={n.c} /></strong>;
          case "em":
            return <em key={i}><Inl nodes={n.c} /></em>;
          case "code":
            return <code key={i} lang={scriptLang(n.v)} className="rounded bg-well px-1 font-mono text-[0.85em] text-ink [overflow-wrap:anywhere]">{n.v}</code>;
          case "link":
            return (
              <a key={i} href={n.href} className="break-words text-ink underline decoration-steel/60 underline-offset-2 hover:decoration-signal" rel="noreferrer noopener" target={n.href.startsWith("http") ? "_blank" : undefined}>
                <Inl nodes={n.c} />
              </a>
            );
        }
      })}
    </>
  );
}

const H = { 1: "text-sm font-semibold text-ink", 2: "text-sm font-semibold text-ink", 3: "text-[0.8125rem] font-medium text-ink", 4: "text-[0.8125rem] font-medium text-ink" } as const;

function Blk({ b, shift }: { b: Block; shift: number }) {
  switch (b.t) {
    case "h": {
      const level = Math.min(6, b.level + shift) as 2 | 3 | 4 | 5 | 6;
      const Tag = `h${level}` as const;
      return <Tag className={`${H[b.level]} mt-4`}><Inl nodes={b.c} /></Tag>;
    }
    case "p":
      return <p className="text-[0.8125rem] leading-6 text-steel"><Inl nodes={b.c} /></p>;
    case "quote":
      return <blockquote className="border-l-2 border-signal pl-3 text-sm leading-6 text-ink"><Inl nodes={b.c} /></blockquote>;
    case "ul":
    case "ol": {
      const L = b.t;
      return (
        <L className={`${L === "ul" ? "list-disc" : "list-decimal"} space-y-1.5 pl-5 text-[0.8125rem] leading-6 text-steel marker:text-steel/60`}>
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
        <div className="overflow-x-auto rounded-xl border border-hairline bg-panel">
          <table className="w-full min-w-[40rem] text-left text-[0.8125rem] leading-5">
            <thead className="border-b border-hairline">
              <tr>{b.head.map((c, i) => <th key={i} scope="col" className="px-3 py-2 align-top text-xs font-medium text-steel"><Inl nodes={c} /></th>)}</tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {b.rows.map((r, i) => (
                <tr key={i}>{r.map((c, j) => <td key={j} className="px-3 py-2.5 align-top text-steel first:text-ink"><Inl nodes={c} /></td>)}</tr>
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
