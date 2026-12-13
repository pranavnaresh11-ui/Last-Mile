"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { COPY, type AlertDetail, type Glossary, type LanguageConfig } from "@/contracts";
import { ErrorState } from "@/components/common/ErrorState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { Skeleton } from "@/components/ui/skeleton";
import { useAlert, useExport, useLanguages } from "@/hooks/api";
import { safeUrl } from "@/features/exports/formats";
import { cn } from "cn";
import { QrCode } from "./QrCode";
import {
  emphasize,
  englishTerms,
  FLYER_HANDOFF_KEY,
  flyerState,
  PAPERS,
  parseHandoff,
  targetTerms,
  translationTypeSize,
  type FlyerHandoff,
  type FlyerState,
  type Paper,
  type Segment,
} from "./logic";

const SIZE: Record<"xl" | "lg" | "md", string> = {
  xl: "text-3xl leading-snug print:text-[26pt]",
  lg: "text-2xl leading-snug print:text-[21pt]",
  md: "text-xl leading-normal print:text-[17pt]",
};

function Emphasized({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments.map((s, i) =>
        s.kind === "hazard" ? (
          <strong key={i} data-emphasis="hazard" className="font-extrabold text-[#9b1c1c] underline decoration-2 underline-offset-4">
            {s.text}
          </strong>
        ) : s.kind === "action" ? (
          <strong key={i} data-emphasis="action" className="bg-[#fde68a] px-0.5 font-extrabold text-black [print-color-adjust:exact]">
            {s.text}
          </strong>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

const SSR = "\u0000ssr";
const noSubscribe = () => () => {};
function readHandoff(): string | null {
  try {
    return window.sessionStorage.getItem(FLYER_HANDOFF_KEY);
  } catch {
    return null;
  }
}

function fmt(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

/** Print rules: only the sheet prints; without a pass only the "not checked" notice prints. */
function PrintStyles({ paper, printable }: { paper: Paper; printable: boolean }) {
  const size = PAPERS.find((p) => p.value === paper)?.css ?? "letter portrait";
  const css = `
@page { size: ${size}; margin: 12mm; }
@media print {
  html, body { background: #fff !important; }
  body * { visibility: hidden !important; }
  ${printable ? ".lm-flyer-sheet, .lm-flyer-sheet *" : ".lm-flyer-print-blocked, .lm-flyer-print-blocked *"} { visibility: visible !important; }
  ${printable ? ".lm-flyer-sheet" : ".lm-flyer-print-blocked"} { position: absolute; left: 0; top: 0; width: 100%; margin: 0; border: 0 !important; box-shadow: none !important; }
  .lm-flyer-print-blocked { display: block !important; }
}`;
  return <style>{css}</style>;
}

function Watermark() {
  return (
    <div aria-hidden data-testid="flyer-watermark" className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
      <span className="-rotate-30 select-none text-7xl font-black tracking-widest whitespace-nowrap text-[#b42318]/25 sm:text-8xl">NOT CHECKED</span>
    </div>
  );
}

function Sheet({
  alert,
  state,
  handoff,
  languageName,
  glossary,
  config,
  enGlossary,
}: {
  alert: AlertDetail;
  state: FlyerState;
  handoff: FlyerHandoff | null;
  languageName: string | null;
  glossary: Glossary | null;
  config: LanguageConfig | null;
  enGlossary: Glossary | null;
}) {
  const passed = state.kind === "passed";
  const record = passed ? state.result.record : null;
  // After a pass the text is the server's record text; otherwise the hand-off text, under the watermark.
  const text = record?.text ?? handoff?.text ?? null;
  const code = record?.languageCode ?? handoff?.languageCode ?? null;
  const sourceUrl = safeUrl(alert.sourceUrl);
  const expires = fmt(alert.expires);

  return (
    <article
      aria-label="Flyer preview"
      data-testid="flyer-sheet"
      data-checked={passed ? "passed" : "not-checked"}
      className="lm-flyer-sheet relative mx-auto w-full max-w-[210mm] space-y-5 border border-border bg-white p-6 text-black shadow-lg sm:p-10 print:p-0"
    >
      {passed ? null : <Watermark />}
      <p className="border-4 border-[#b42318] p-2 text-center text-sm font-bold print:text-[11pt]">{COPY.exportHeader}</p>
      {alert.dataMode === "demo" ? (
        <p className="text-center text-xs font-semibold tracking-wide text-[#92400e]">DEMO DATA: historical replay, not a current alert.</p>
      ) : null}

      <header className="space-y-1 border-b-4 border-black pb-3">
        <p className="text-xs font-semibold tracking-widest uppercase">Hazard</p>
        <p lang="en" className="text-4xl font-black uppercase leading-tight text-[#9b1c1c] print:text-[30pt]">
          {alert.event}
        </p>
        <p lang="en" className="text-base print:text-[12pt]">
          {alert.areaDesc}
          {expires ? ` · Until ${expires}` : ""}
        </p>
        <p lang="en" className="text-sm print:text-[10pt]">Issued by {alert.senderName}</p>
      </header>

      {text && code ? (
        <section aria-label={`Message in ${languageName ?? code}`} className="space-y-1">
          <p className="text-xs font-semibold tracking-widest uppercase">{languageName ?? code}</p>
          <p lang={code} dir="auto" data-testid="flyer-translation" className={cn("font-medium whitespace-pre-wrap", SIZE[translationTypeSize(text)])}>
            <Emphasized segments={emphasize(text, targetTerms(glossary, config))} />
          </p>
        </section>
      ) : null}

      <section aria-label="Original English" className="space-y-1 border-t-2 border-black pt-3">
        <p className="text-xs font-semibold tracking-widest uppercase">English (original alert text)</p>
        <p lang="en" data-testid="flyer-english" className="text-lg leading-relaxed whitespace-pre-wrap print:text-[13pt]">
          <Emphasized segments={emphasize(alert.sourceText.composeSource, englishTerms(enGlossary))} />
        </p>
      </section>

      <footer className="flex flex-col gap-4 border-t-2 border-black pt-3 sm:flex-row sm:items-start print:flex-row">
        {sourceUrl ? (
          <div className="shrink-0 space-y-1">
            <QrCode value={sourceUrl} label={`QR code linking to the source alert: ${sourceUrl}`} className="size-32 print:size-[32mm]" />
            <p className="max-w-40 text-[0.6875rem] break-all">Scan for the source alert</p>
          </div>
        ) : null}
        <div className="min-w-0 space-y-1 text-xs print:text-[9pt]">
          <p className="break-all">
            <span className="font-semibold">Source alert:</span> {sourceUrl ?? "no link available for this alert."}
          </p>
          {record ? (
            <>
              <p>
                <span className="font-semibold">{COPY.statusLabels[record.gateStatus]}</span> on the server, re-checked for print{" "}
                {fmt(record.exportedAt) ?? record.exportedAt}. Reviewer decision: {record.reviewer.decision}.
              </p>
              <p className="break-all">Verification hash: {record.textHash}</p>
            </>
          ) : (
            <p className="font-semibold text-[#b42318]">NOT CHECKED. This layout cannot be printed until the server re-check passes.</p>
          )}
          <p>{COPY.neverSends}</p>
          <p>Passing automated checks is not a guarantee of safety.</p>
        </div>
      </footer>
    </article>
  );
}

/**
 * Print layout for flyer-format text (planned item "Flyer design studio"). The text arrives from the export panel
 * in this tab and is sent back to /api/export, which re-checks token, text hash, rules and alert currency.
 * Only a server pass shows the print button; anything else shows the NOT CHECKED watermark and cannot print.
 */
export function FlyerView({
  id,
  mode,
  content,
}: {
  id: string;
  mode: "live" | "demo";
  content: Record<string, { config: LanguageConfig | null; glossary: Glossary | null }>;
}) {
  const alertQ = useAlert(id, mode);
  const langsQ = useLanguages();
  const exp = useExport();
  const { mutate } = exp;
  const [paper, setPaper] = useState<Paper>("letter");
  const sent = useRef(false);
  // sessionStorage is read with useSyncExternalStore: the server render (and hydration) sees "loading".
  const raw = useSyncExternalStore(noSubscribe, readHandoff, () => SSR);
  const handoff = useMemo<FlyerHandoff | null | undefined>(() => (raw === SSR ? undefined : parseHandoff(raw, id)), [raw, id]);

  useEffect(() => {
    if (!handoff || sent.current) return;
    sent.current = true;
    mutate({
      candidateText: handoff.text,
      token: handoff.token,
      channel: "flyer",
      reviewer: handoff.reviewer,
      demoSimulation: "none",
    });
  }, [handoff, mutate]);

  const studioHref = `/translate/${encodeURIComponent(id)}?${new URLSearchParams({ format: "flyer", mode, ...(handoff ? { lang: handoff.languageCode } : {}) }).toString()}`;
  const back = (
    <Link href={studioHref} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground print:hidden">
      <ArrowLeft aria-hidden className="size-4" /> Back to the Studio (Flyer format)
    </Link>
  );
  const heading = (
    <header className="space-y-1 print:hidden">
      <h1 className="text-2xl font-semibold">Flyer design studio</h1>
      <p className="text-sm text-muted-foreground">
        A print layout for flyer-format text that passed the server&apos;s automated checks and was exported by a reviewer. {COPY.neverSends}
      </p>
    </header>
  );

  if (alertQ.isPending || handoff === undefined) {
    return (
      <div className="space-y-4" aria-busy="true">
        {back}
        {heading}
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (alertQ.isError || !alertQ.data) {
    return (
      <div className="space-y-4">
        {back}
        {heading}
        <ErrorState error={alertQ.error} title="This alert could not be loaded" />
      </div>
    );
  }

  const alert = alertQ.data.alert;
  const state = flyerState(handoff, exp.data, exp.isPending || (handoff !== null && exp.isIdle), exp.isError);
  const code = handoff?.languageCode ?? null;
  const languageName = code ? (langsQ.data?.languages.find((l) => l.code === code)?.name ?? code) : null;
  const printable = state.kind === "passed";

  return (
    <div className="space-y-6">
      <PrintStyles paper={paper} printable={printable} />
      {back}
      {heading}

      <section aria-label="Print settings" className="flex flex-wrap items-end gap-4 rounded-lg border border-border bg-card p-4 print:hidden">
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Paper size</span>
          <select value={paper} onChange={(e) => setPaper(e.target.value as Paper)} className="h-9 rounded-md border border-border bg-background px-2 text-sm">
            {PAPERS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {printable ? (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85"
          >
            <Printer aria-hidden className="size-4" /> Print flyer
          </button>
        ) : null}
        <div aria-live="polite" className="min-w-0 flex-1 text-sm" data-testid="flyer-status">
          {state.kind === "passed" ? (
            <p className="text-lm-pass">Re-checked on the server just now: {COPY.statusLabels.passed_automated}. Ready to print.</p>
          ) : state.kind === "checking" ? (
            <p className="inline-flex items-center gap-2 text-muted-foreground">
              <Loader2 aria-hidden className="size-4 animate-spin" /> Re-checking this text on the server…
            </p>
          ) : state.kind === "not_checked" ? (
            <p role="alert" className="text-lm-severity">NOT CHECKED: {state.reason} Printing is turned off.</p>
          ) : (
            <p className="text-muted-foreground">
              NOT CHECKED: no checked flyer text in this tab. Printing is turned off. In the Studio, choose the Flyer format, pass the
              checks, approve and prepare the export, then open the flyer layout from there.
            </p>
          )}
        </div>
      </section>

      <LimitationNote className="print:hidden">
        Emphasis marks only hazard and action words found in sourced glossary entries and sourced &quot;do not&quot; markers
        (content/). Unsourced terms are not emphasized. The hazard name is the National Weather Service event name in English.
      </LimitationNote>

      <p className="lm-flyer-print-blocked hidden p-8 text-2xl font-bold text-black">
        NOT CHECKED. Last Mile does not print flyer text that has not passed the server re-check.
      </p>

      <Sheet
        alert={alert}
        state={state}
        handoff={handoff}
        languageName={languageName}
        glossary={code ? (content[code]?.glossary ?? null) : null}
        config={code ? (content[code]?.config ?? null) : null}
        enGlossary={code ? (content[code]?.glossary ?? null) : (Object.values(content)[0]?.glossary ?? null)}
      />
    </div>
  );
}
