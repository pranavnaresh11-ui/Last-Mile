"use client";

import { useMemo, useState } from "react";
import type { GateResult } from "@/contracts";
import { ModelName } from "@/components/common/ModelName";
import { PlannedTag } from "@/components/common/PlannedTag";
import { cn } from "cn";
import { compareBackTranslations, isThirdFamily, modelFamily, readSecondBackTranslation, type BackTranslationComparison } from "./logic";

function ComparisonRows({ cmp }: { cmp: BackTranslationComparison }) {
  return (
    <ul className="divide-y divide-border rounded-md border border-border" data-testid="bt-compare">
      {cmp.rows.map((r) => (
        <li key={r.id} data-compare-status={r.status} className={cn("px-3 py-2 text-sm", r.status === "differ" && "bg-lm-warning/5")}>
          <p>
            <span className="font-medium">{r.label}</span>{" "}
            <span className={cn("text-xs font-semibold", r.status === "differ" ? "text-lm-warning" : "text-muted-foreground")}>
              {r.id === "words" ? "Info" : r.status === "agree" ? "Same" : "Different"}
            </span>
          </p>
          <p className="text-muted-foreground">{r.reason}</p>
        </li>
      ))}
    </ul>
  );
}

/**
 * Second back-translator. When the server attaches a second back-translation (a third model family) it is shown
 * next to the first and compared with rules. Today the server has none, so the panel says "not configured" and
 * offers a comparison with a back-translation the reviewer types in themselves (never stored, never a model).
 */
export function SecondBackTranslatorPanel({ gate, idPrefix = "bt2" }: { gate: GateResult; idPrefix?: string }) {
  const second = readSecondBackTranslation(gate);
  const first = gate.backTranslation;
  const [own, setOwn] = useState("");
  const serverCmp = useMemo(() => (first && second ? compareBackTranslations(first, second.text) : null), [first, second]);
  const ownCmp = useMemo(() => (first && own.trim() ? compareBackTranslations(first, own) : null), [first, own]);
  const h = `${idPrefix}-h`;

  return (
    <section aria-labelledby={h} data-testid="second-back-translator" className="space-y-3 rounded-lg border border-border p-3">
      <h3 id={h} className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        Second back-translator {second ? null : <PlannedTag />}
      </h3>
      {second && first ? (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <figure className="space-y-1 rounded-md border border-border p-3">
              <figcaption className="text-xs font-semibold text-muted-foreground">
                First back-translation · <ModelName id={gate.modelIds.verifier} />
              </figcaption>
              <p className="text-sm whitespace-pre-wrap">{first}</p>
            </figure>
            <figure className="space-y-1 rounded-md border border-border p-3">
              <figcaption className="text-xs font-semibold text-muted-foreground">
                Second back-translation · <ModelName id={second.model} /> ({modelFamily(second.model)})
              </figcaption>
              <p className="text-sm whitespace-pre-wrap">{second.text}</p>
            </figure>
          </div>
          {!isThirdFamily(second.model, gate.modelIds.generator, gate.modelIds.verifier) ? (
            <p className="text-xs text-lm-warning">The second checker is not from a third model family, so the two back-translations are not fully independent.</p>
          ) : null}
          {serverCmp ? <ComparisonRows cmp={serverCmp} /> : null}
        </>
      ) : (
        <p data-testid="second-bt-status" className="text-sm text-muted-foreground">
          Second back-translator: not configured. The server runs at most one back-translation today; no second, independent one is made or shown.
        </p>
      )}

      {first ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Compare with your own back-translation</summary>
          <div className="mt-2 space-y-2">
            <label className="block">
              <span className="block text-xs font-medium">Your English back-translation (typed by you, not a model; not stored)</span>
              <textarea
                value={own}
                onChange={(e) => setOwn(e.target.value)}
                maxLength={2000}
                rows={3}
                className="mt-1 block w-full rounded-md border border-border bg-background p-2 text-sm"
              />
            </label>
            {ownCmp ? <ComparisonRows cmp={ownCmp} /> : <p className="text-xs text-muted-foreground">Type a back-translation to compare it with the machine one.</p>}
          </div>
        </details>
      ) : null}
    </section>
  );
}
