"use client";

import Link from "next/link";
import { ArrowRight, FileSearch, Radio } from "lucide-react";
import { COPY, type LanguageInfo } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { PageBody, PageHeader } from "@/components/common/Page";
import { Panel, PanelHeader } from "@/components/common/Panel";
import { StatusIcon } from "@/components/common/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { useImpact, useLanguages } from "@/hooks/api";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import { FORMAT_LABEL, GATE_STATUS_KIND, storyLine } from "./logic";
import { DEMO_FORMATS, useDemoResults, verdictOf } from "./useDemoResults";

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));

/** One language of the Ida replay: the real estimate in the warning area and the stored per-format verdicts. */
function LanguageRow({ language, estimate }: { language: LanguageInfo; estimate: { estimate: number; low: number; high: number } | null }) {
  const demo = useDemoResults(DEMO_INCIDENT_ID, language.code, true);
  const verdicts = DEMO_FORMATS.map((f) => verdictOf(f, demo.byFormat.get(f)));
  const story = storyLine(language.name, verdicts);
  return (
    <li>
      <Link
        href={routes.translate(DEMO_INCIDENT_ID, { lang: language.code, format: "wea360", mode: "demo" })}
        className="group grid gap-x-6 gap-y-2 px-4 py-3.5 hover:bg-well/60 md:grid-cols-[12rem_minmax(0,1fr)_auto]"
      >
        <span className="min-w-0">
          <span className="block text-[0.8125rem] font-medium text-ink">
            {language.name} <span lang={language.code} className="font-normal text-steel">{language.nativeName}</span>
          </span>
          <span className="mono block text-[0.6875rem] text-steel">
            {estimate ? `est. ${fmt(estimate.estimate)} (${fmt(estimate.low)} to ${fmt(estimate.high)})` : "Estimate not available"}
          </span>
        </span>
        <span className="min-w-0 space-y-1.5">
          <span className="flex flex-wrap gap-1.5">
            {verdicts.map((v) => (
              <span key={v.format} className="inline-flex h-5 items-center gap-1 rounded-md border border-hairline bg-well px-1.5 text-[0.6875rem] text-ink">
                {v.status ? <StatusIcon status={GATE_STATUS_KIND[v.status]} className="size-3" /> : <StatusIcon status="not_checked" className="size-3" />}
                {FORMAT_LABEL[v.format].short}
                <span className="sr-only">: {v.status ? COPY.statusLabels[v.status] : demo.settled(v.format) ? "no stored result" : "loading"}</span>
              </span>
            ))}
          </span>
          <span className="block text-xs leading-[1.125rem] text-steel">{story ?? (demo.pending ? "Loading the stored results…" : "No stored replay results for this language.")}</span>
        </span>
        <span className="inline-flex items-center gap-1 self-center text-xs font-medium text-ink">
          Open <ArrowRight aria-hidden className="size-3.5 text-steel transition-transform duration-fast group-hover:translate-x-0.5 group-hover:text-ink" />
        </span>
      </Link>
    </li>
  );
}

/** Index of SCREEN 4: pick a message to work on. Every verdict shown is the server's stored answer for the replay. */
export function TranslateIndex() {
  const langsQ = useLanguages();
  const impactQ = useImpact({ alertId: DEMO_INCIDENT_ID, mode: "demo" });
  const est = new Map((impactQ.data?.languages ?? []).map((l) => [l.code, l.estimate]));
  const languages = [...(langsQ.data?.languages ?? [])].sort((a, b) => (est.get(b.code)?.estimate ?? -1) - (est.get(a.code)?.estimate ?? -1));

  return (
    <>
      <PageHeader
        title="Translation & verification"
        description="Draft a warning in another language, run independent checks, and prepare a reviewed draft for a human alert originator."
        actions={
          <Link href={routes.check()} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-hairline px-2.5 text-[0.8rem] font-medium text-ink hover:bg-well">
            <FileSearch aria-hidden className="size-3.5" /> Check any translation
          </Link>
        }
      />
      <PageBody className="space-y-5">
        <Panel aria-labelledby="ida-h">
          <PanelHeader
            id="ida-h"
            title="Hurricane Ida replay: Flash Flood Emergency, New York City"
            badges={<DemoBadge size="xs" />}
            description="Estimated people with potential language-access needs in the warning area, and the stored automated-check result per format."
          />
          {langsQ.isPending ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : langsQ.isError ? (
            <div className="p-4">
              <ErrorState error={langsQ.error} title="Supported languages could not be loaded" />
            </div>
          ) : (
            <ul className="divide-y divide-hairline" aria-label="Languages for the Hurricane Ida replay">
              {languages.map((l) => (
                <LanguageRow key={l.code} language={l} estimate={est.get(l.code) ?? null} />
              ))}
            </ul>
          )}
        </Panel>

        <div className="grid gap-3 sm:grid-cols-2">
          <Link href={routes.incidents({ mode: "live" })} className="group flex items-start gap-3 rounded-xl border border-hairline bg-panel px-4 py-3.5 hover:bg-well/60">
            <Radio aria-hidden className="mt-0.5 size-4 text-steel" />
            <span className="min-w-0">
              <span className="block text-[0.8125rem] font-medium text-ink">Start from a live warning</span>
              <span className="block text-xs text-steel">Open an active National Weather Service alert, then pick a language from its table.</span>
            </span>
          </Link>
          <Link href={routes.check()} className="group flex items-start gap-3 rounded-xl border border-hairline bg-panel px-4 py-3.5 hover:bg-well/60">
            <FileSearch aria-hidden className="mt-0.5 size-4 text-steel" />
            <span className="min-w-0">
              <span className="block text-[0.8125rem] font-medium text-ink">Check any translation</span>
              <span className="block text-xs text-steel">Paste a translation, plant an error on purpose, and see what the checks catch.</span>
            </span>
          </Link>
        </div>
        <p className="text-xs text-steel">{COPY.neverSends}</p>
      </PageBody>
    </>
  );
}
