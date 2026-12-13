"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { COPY } from "@/contracts";
import { EstimateText, formatCount } from "@/components/common/EstimateText";
import { Skeleton } from "@/components/ui/skeleton";
import { useGapSummary, useHealth, useImpact } from "@/hooks/api";
import { activeModelRows } from "./activeModels";
import { percent } from "@/features/alert/labels";

export const DEMO_ALERT_ID = "demo-ida-nyc-2021";

export interface MetricsHeadline {
  languageName: string;
  caught: string;
  falseAlarms: string | null;
}

const RULE_CHECKS = [
  "The source has an instruction to keep",
  "Fits the phone-alert limit",
  "Safe characters and the right writing system",
  "Numbers, times and places kept",
  '"Do not" kept, and directions not flipped',
  "Hazard named with approved terms",
  "Required items for the alert type kept",
];
const MODEL_CHECKS = [
  "Independent back-translation by a separate model that never saw the original",
  "Protective actions, negations, directions, places, hazard, times and numbers compared fact by fact",
  "No added instructions",
];

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function OverviewView({
  metrics,
  notMeasured = { sourced: [], partial: [] },
  operations,
}: {
  metrics: MetricsHeadline[];
  notMeasured?: { sourced: string[]; partial: string[] };
  operations: string | null;
}) {
  const impactQ = useImpact({ alertId: DEMO_ALERT_ID, mode: "demo" });
  const gapQ = useGapSummary();
  const models = activeModelRows(useHealth().data);
  const impact = impactQ.data;
  const gap = gapQ.data;
  // The A-001 stub answers with fixture numbers; only a real gap summary (A-014) is shown.
  const realGap = gap && !(gap.note ?? "").startsWith("STUB") ? gap : null;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 py-6">
      <header className="space-y-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={40} height={40} aria-hidden className="size-10 rounded-lg" />
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{COPY.productName}</h1>
        </div>
        <p className="max-w-2xl text-base text-muted-foreground">{COPY.tagline}</p>
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/alerts/${DEMO_ALERT_ID}?mode=demo`}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            Open the Hurricane Ida replay <ArrowRight aria-hidden className="size-4" />
          </Link>
          <Link href="/tutorial" className="inline-flex h-10 items-center rounded-md border border-border px-4 text-sm font-medium hover:bg-muted">
            3-minute tutorial
          </Link>
          <Link href="/alerts" className="inline-flex h-10 items-center rounded-md border border-border px-4 text-sm font-medium hover:bg-muted">
            See live alerts
          </Link>
        </div>
      </header>

      {realGap && realGap.lepOtherThanSpanish.estimate > 0 && realGap.level !== "none" ? (
        <p className="rounded-lg border border-border bg-card p-4 text-sm">
          Right now, inside active NWS warnings: about {formatCount(realGap.lepOtherThanSpanish.estimate)} people with potential language-access
          needs speak a language other than English or Spanish (estimate, {realGap.level} level).
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Who is left out">
          {impactQ.isPending ? (
            <Skeleton className="h-20 w-full" />
          ) : impact && impact.level !== "none" ? (
            <>
              <p className="text-sm">
                In the Hurricane Ida flash flood emergency (NYC, Sept 1, 2021):{" "}
                <EstimateText value={impact.totals.lepOtherThanSpanish} className="font-semibold" /> people with potential language-access needs
                spoke a language other than English or Spanish.
              </p>
              {percent(impact.templateGapShare) ? (
                <p className="text-sm">
                  <span className="font-semibold text-lm-warning">{percent(impact.templateGapShare)}</span> of them speak a language with no FCC
                  template, even after 2028.
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">Census estimates with 90% ranges. {impact.dataVintage}.</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">The demo impact estimate could not be loaded.</p>
          )}
        </Card>
        <Card title="What we check">
          <p className="text-sm">Rule checks with no AI, then a separate AI reads the translation back to English and compares every fact.</p>
          <details className="text-sm">
            <summary className="cursor-pointer text-xs text-muted-foreground">See every check</summary>
            <p className="mt-2 text-xs font-medium text-muted-foreground uppercase">Rules (no AI)</p>
            <ul className="list-disc space-y-0.5 pl-5">{RULE_CHECKS.map((c) => <li key={c}>{c}</li>)}</ul>
            <p className="mt-2 text-xs font-medium text-muted-foreground uppercase">AI check</p>
            <ul className="list-disc space-y-0.5 pl-5">{MODEL_CHECKS.map((c) => <li key={c}>{c}</li>)}</ul>
          </details>
          {models ? (
            <p className="text-xs text-muted-foreground">
              Models in use:{" "}
              {models.map((m, i) => (
                <span key={m.role}>
                  {i > 0 ? " · " : null}
                  {m.role.toLowerCase()} <span title={m.raw ?? undefined}>{m.label}</span>
                </span>
              ))}
            </p>
          ) : null}
        </Card>
        <Card title="How often we miss">
          {metrics.length === 0 ? (
            <p className="text-sm text-muted-foreground">Not yet measured. The test lab runs after the real checks go live.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {metrics.map((m) => (
                <li key={m.languageName}>
                  <span className="font-medium">{m.languageName}:</span> {m.caught}
                  {m.falseAlarms ? <span className="block text-muted-foreground">{m.falseAlarms}</span> : null}
                </li>
              ))}
            </ul>
          )}
          {notMeasured.sourced.length > 0 ? (
            <p className="text-sm">
              <span className="font-medium">Not measured yet ({notMeasured.sourced.length}):</span>{" "}
              <span className="text-muted-foreground">
                {notMeasured.sourced.join(", ")}. Every rule check runs with sourced words, but no test-lab run has measured the miss rate yet.
              </span>
            </p>
          ) : null}
          {notMeasured.partial.length > 0 ? (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Untested ({notMeasured.partial.length} languages)</summary>
              <p className="mt-1 text-muted-foreground">
                {notMeasured.partial.join(", ")}. Name and writing system only: the &quot;do not&quot; and glossary checks are skipped, so every draft
                needs a native reader.
              </p>
            </details>
          ) : null}
          <Link href="/honesty" className="mt-auto text-sm text-lm-accent hover:underline">
            See every miss in the Honesty Center
          </Link>
        </Card>
      </div>

      {/* COPY.neverSends is in the site footer on every page (B-001), so it is not repeated here. */}
      {operations ? (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer font-medium text-foreground">When to use it</summary>
          <p className="mt-1">{operations}</p>
        </details>
      ) : null}
    </div>
  );
}
