"use client";

import { useState } from "react";
import type { CheckId, GateResult } from "@/contracts";
import { StatusBadge } from "@/components/common/StatusBadge";
import { cn } from "cn";
import { FACT_CATEGORY_LABEL, FACT_MATCH_META, backMarks, compareFacts, markText, type FactMatch } from "./logic";

const MARK_CLASS = {
  // Never color alone: the two kinds also differ in underline style, and the table below carries the words.
  paraphrase: "rounded-[3px] bg-hazard/15 px-0.5 text-ink underline decoration-hazard decoration-dotted decoration-2 underline-offset-[3px]",
  mismatch: "rounded-[3px] bg-glow px-0.5 text-ink underline decoration-crimson decoration-wavy decoration-1 underline-offset-[3px]",
} as const;

const ROW_ORDER: Record<FactMatch, number> = { mismatch: 0, not_compared: 1, paraphrase: 2, exact: 3 };

/**
 * Back-translation comparison. The checker translates the draft back to English without seeing the
 * original, then its facts are compared with the original's. Identical wording is not highlighted;
 * accepted rewording is amber and dotted; a mismatch (a failed server row) is red and wavy.
 */
export function FactCompare({ gate, languageName, onReveal }: { gate: GateResult; languageName: string; onReveal?: (id: CheckId) => void }) {
  const [showExact, setShowExact] = useState(false);
  const rows = compareFacts(gate.sourceFacts, gate.backFacts, gate.checks);
  const marks = backMarks(rows, gate.backFacts);
  const exact = rows.filter((r) => r.match === "exact");
  const others = rows.filter((r) => r.match !== "exact").sort((a, b) => ROW_ORDER[a.match] - ROW_ORDER[b.match]);
  const has = (m: FactMatch) => rows.some((r) => r.match === m);

  return (
    <section aria-labelledby="bt-h" className="border-b border-hairline px-4 py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h3 id="bt-h" className="text-[0.8125rem] font-medium text-ink">
          Back-translation comparison
        </h3>
        <p className="text-[0.6875rem] text-steel">{languageName} to English, by machine</p>
      </div>
      {gate.backTranslation ? (
        <>
          <p data-testid="back-translation" className="mt-2 rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-[0.8125rem] leading-[1.6] whitespace-pre-wrap text-ink">
            {markText(gate.backTranslation, marks).map((s, i) =>
              s.kind ? (
                <mark key={i} data-mark={s.kind} className={MARK_CLASS[s.kind]} title={FACT_MATCH_META[s.kind].note}>
                  {s.text}
                </mark>
              ) : (
                <span key={i}>{s.text}</span>
              ),
            )}
          </p>
          {marks.length > 0 ? (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-steel">
              {has("paraphrase") ? (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className={cn(MARK_CLASS.paraphrase, "text-[0.6875rem]")}>
                    Aa
                  </span>
                  Dotted amber: reworded, accepted by the checker
                </span>
              ) : null}
              {has("mismatch") ? (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className={cn(MARK_CLASS.mismatch, "text-[0.6875rem]")}>
                    Aa
                  </span>
                  Wavy red: does not match the original
                </span>
              ) : null}
            </p>
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-[0.8125rem] text-steel">No back-translation (the AI check did not run).</p>
      )}

      {rows.length > 0 ? (
        <div className="mt-3">
          <table className="w-full table-fixed border-collapse text-left text-xs" aria-label="Facts in the original and in the back-translation">
            <thead>
              <tr className="text-[0.6875rem] text-steel">
                <th scope="col" className="w-[38%] pb-1.5 font-medium">
                  Original says
                </th>
                <th scope="col" className="w-[36%] pb-1.5 pl-2 font-medium">
                  Read back as
                </th>
                <th scope="col" className="pb-1.5 pl-2 font-medium">
                  Result
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline border-y border-hairline align-top">
              {(showExact ? [...others, ...exact] : others).map((r) => {
                const meta = FACT_MATCH_META[r.match];
                return (
                  <tr key={r.id} data-fact-match={r.match}>
                    <td className="py-1.5 pr-1 leading-[1.125rem]">
                      <span className="block text-[0.6875rem] tracking-wide text-steel uppercase">{FACT_CATEGORY_LABEL[r.category]}</span>
                      {r.source ? <span className="break-words text-ink">{r.source}</span> : <span className="text-steel">Not in the original</span>}
                    </td>
                    <td className="py-1.5 pl-2 leading-[1.125rem] break-words text-ink">
                      <span aria-hidden className="block text-[0.6875rem] leading-[1.125rem]">
                        &nbsp;
                      </span>
                      {r.back.length > 0 ? r.back.join("; ") : <span className="text-steel">Nothing</span>}
                    </td>
                    <td className="py-1.5 pl-2 leading-[1.125rem]">
                      <span aria-hidden className="block text-[0.6875rem] leading-[1.125rem]">
                        &nbsp;
                      </span>
                      {onReveal && r.match !== "exact" ? (
                        <button type="button" onClick={() => onReveal(r.checkId)} title={meta.note} className="rounded text-left">
                          <StatusBadge status={meta.status} variant="inline" className="whitespace-normal">
                            {meta.word}
                          </StatusBadge>
                        </button>
                      ) : (
                        <StatusBadge status={meta.status} variant="inline" className="whitespace-normal">
                          {meta.word}
                        </StatusBadge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {exact.length > 0 ? (
            <button type="button" aria-expanded={showExact} onClick={() => setShowExact((v) => !v)} className="mt-2 rounded text-xs text-steel underline decoration-hairline underline-offset-[3px] hover:text-ink">
              {showExact ? "Hide" : "Show"} {exact.length} {exact.length === 1 ? "fact" : "facts"} read back in the same words
            </button>
          ) : null}
          {others.length === 0 && !showExact ? <p className="mt-2 text-xs text-steel">Every fact was read back in the same words as the original.</p> : null}
        </div>
      ) : gate.backTranslation ? (
        <p className="mt-2 text-xs text-steel">The fact reader returned no facts to compare.</p>
      ) : null}
    </section>
  );
}
