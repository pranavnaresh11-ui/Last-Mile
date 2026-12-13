import Link from "next/link";
import { LimitationNote } from "@/components/common/LimitationNote";
import { StatusChip } from "./CoverageCell";
import type { CoverageData } from "./loadCoverage";
import { anomaliesFor } from "./matrix";

/** One alert type across every language: the FCC text itself, flagged rows, glossary matches and harness counts. */
export function AlertTypeCoverageView({ data, alertTypeKey }: { data: CoverageData; alertTypeKey: string }) {
  const { matrix } = data;
  const a = matrix.alertTypes.find((x) => x.alertTypeKey === alertTypeKey)!;
  const notes = anomaliesFor(data.anomalies, alertTypeKey);
  return (
    <div className="mx-auto max-w-4xl space-y-8 py-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/coverage" className="text-lm-accent underline underline-offset-2 hover:no-underline">
          Coverage matrix
        </Link>{" "}
        / {a.fccTitle}
      </nav>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{a.fccTitle}: coverage by language</h1>
        <p className="text-sm text-muted-foreground">
          Official FCC template text for each language (slots such as [LOCATION] left as published), plus the sourced glossary terms found in the
          English template. Templates in {matrix.rowTemplateCounts[alertTypeKey]} of {matrix.languages.filter((l) => !l.isSource).length} languages.
        </p>
      </header>
      {notes.length ? (
        <section aria-labelledby="notes-h" className="space-y-2">
          <h2 id="notes-h" className="text-lg font-semibold">
            Notes from the FCC file parse
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-labelledby="langs-h" className="space-y-3">
        <h2 id="langs-h" className="text-lg font-semibold">
          Languages
        </h2>
        <ul className="space-y-3">
          {matrix.languages.map((l) => {
            const cell = matrix.cells[alertTypeKey]![l.id]!;
            return (
              <li key={l.id} id={`lang-${l.id}`} className="scroll-mt-24 space-y-2 rounded-lg border border-border bg-card p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium">{l.name}</h3>
                  <span className="text-xs text-muted-foreground">{l.id}</span>
                  <StatusChip status={cell.status} />
                </div>
                {cell.templateText ? (
                  <p lang={l.id} dir="auto" className="rounded-md bg-muted/40 p-2 text-sm leading-relaxed">
                    {cell.templateText}
                  </p>
                ) : null}
                {cell.sourceIssue ? <LimitationNote>{cell.sourceIssue}</LimitationNote> : null}
                {cell.glossaryMatches ? (
                  cell.glossaryMatches.length ? (
                    <div className="text-sm">
                      <p className="text-muted-foreground">Sourced glossary terms that appear in the English template ({cell.glossaryMatches.length}):</p>
                      <ul className="mt-1 flex flex-wrap gap-2">
                        {cell.glossaryMatches.map((g) => (
                          <li key={g.key} className="rounded border border-border px-2 py-0.5">
                            {g.en} → <span lang={l.appCode}>{g.target}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">This language has a glossary, but none of its sourced terms appear in this English template.</p>
                  )
                ) : null}
                {cell.harnessCases !== null ? (
                  <p className="text-sm text-muted-foreground">
                    {cell.harnessCases} harness {cell.harnessCases === 1 ? "case" : "cases"} for this alert type.{" "}
                    <Link href="/scoreboard" className="text-lm-accent underline underline-offset-2 hover:no-underline">
                      See results
                    </Link>
                  </p>
                ) : null}
                {cell.status === "none" ? <p className="text-sm text-muted-foreground">No FCC template and no glossary in the repo.</p> : null}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
