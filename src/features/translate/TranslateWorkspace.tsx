"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, FileSearch, Loader2 } from "lucide-react";
import { COPY, type Format, type Glossary, type LanguageConfig, type Translator } from "@/contracts";
import { countText, getFormatLimit } from "@/core/limits";
import type { FccTemplate } from "@/core/fcc/fill";
import type { SupportBadge } from "@/core/metrics";
import { DemoBadge } from "@/components/common/DemoBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { PageBody, PageHeader, PageMeta } from "@/components/common/Page";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { StatusBadge, StatusIcon, type StatusKind } from "@/components/common/StatusBadge";
import { CharCounter } from "@/components/message/CharCounter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAlert, useCompose, useImpact, useLanguages, useVerify } from "@/hooks/api";
import { usePageCrumb } from "@/hooks/usePageCrumb";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import { useDataModeStore } from "@/stores/dataMode";
import { messageKey, useDraftStore } from "@/stores/messages";
import { badgeFor, SupportBadgeText } from "@/features/support/SupportBadgeText";
import { DEMO_PRECOMPUTED_LANGUAGES, EMPTY_STUDIO, FORMAT_TABS, NOT_PRECOMPUTED_NOTE, canCompose, isEdited, isPlaceholderGate, passedWithoutToken, type StudioAction } from "@/features/studio/logic";
import { cn } from "cn";
import { Attempts, CompareOriginal, OfficialTranslation, SeededTest } from "./DraftTools";
import { FormatPreview } from "./FormatPreview";
import { GatePanel } from "./GatePanel";
import { FORMAT_LABEL, GATE_STATUS_KIND, WHY_COPY, formatEt, humanizeNote, storyLine, tally, whyBlocked, writerClaim } from "./logic";
import { ReviewPanel } from "./ReviewPanel";
import { SourceColumn } from "./SourceColumn";
import { DEMO_FORMATS, useDemoResults, verdictOf } from "./useDemoResults";

type Busy = "compose" | "verify";

const UNIT_WORD: Record<string, string> = { characters: "characters", segments: "SMS segments", seconds: "seconds (estimated)" };

/** The status word for the draft on screen. Never "passed" unless the server passed this exact text. */
function draftStatus(gate: { status: "passed_automated" | "failed" | "needs_human" } | null, edited: boolean, placeholder: boolean): { status: StatusKind; word: string } {
  if (!gate || placeholder) return { status: "not_checked", word: "Not checked" };
  if (edited) return { status: "not_checked", word: "Not checked (edited)" };
  return { status: GATE_STATUS_KIND[gate.status], word: COPY.statusLabels[gate.status] };
}


/** One plain-language line for the verdict header, derived from the real gate result (never hard-coded). */
function verdictSentence(gate: GateResultLike | null, edited: boolean, placeholder: boolean, languageName: string): string {
  if (edited) return "Edited since the last check. Check this text again to get a new verdict.";
  if (!gate || placeholder) return `Not checked yet. Load or write a ${languageName} draft, then check it.`;
  if (gate.status === "passed_automated") {
    const t = tally(gate.checks);
    return `Passed: every check that ran agreed with the original${t.warned > 0 ? `, with ${t.warned} ${t.warned === 1 ? "warning" : "warnings"}` : ""}. A person who reads ${languageName} still approves it.`;
  }
  const why = whyBlocked(gate);
  const first = why?.reasons[0];
  const lead = gate.status === "failed" ? "Blocked" : "Needs a person";
  if (!first) return `${lead}.`;
  const more = (why?.reasons.length ?? 1) - 1;
  const headline = WHY_COPY[first.id]?.headline ?? first.label;
  return `${lead}: ${headline.charAt(0).toLowerCase()}${headline.slice(1).replace(/\.$/, "")}${more > 0 ? ` (+${more} more ${more === 1 ? "reason" : "reasons"})` : ""}.`;
}
type GateResultLike = Parameters<typeof whyBlocked>[0];

/**
 * SCREEN 4: Translation and verification for one alert.
 *
 * Left: the original warning and the meaning a translation must keep. Center: the composer (language, format,
 * editable draft, counter, channel preview). Right: the verification gate and the review / export steps.
 *
 * Every result comes from the real /api/compose and /api/verify answers. Each format of each language keeps its
 * own draft, server result and signed token (stores/messages), so switching format never loses a draft and one
 * format's pass never stands in for another. Language and format live in client state and are mirrored to the
 * URL without a server round trip, so a switch does not remount the workspace.
 */
export function TranslateWorkspace({
  id,
  mode,
  lang,
  format: initialFormat,
  content,
  support,
  fccTemplates,
}: {
  id: string;
  mode: "live" | "demo";
  lang: string | null;
  format: Format;
  content: Record<string, { config: LanguageConfig | null; glossary: Glossary | null }>;
  support: Record<string, SupportBadge>;
  fccTemplates: FccTemplate[];
}) {
  const alertQ = useAlert(id, mode);
  const langsQ = useLanguages();
  const alert = alertQ.data?.alert;
  const impactQ = useImpact(alert && alert.impactAvailable !== "none" ? { alertId: alert.id, mode } : null);
  const setMode = useDataModeStore((s) => s.setMode);
  const compose = useCompose();
  const verify = useVerify();
  const [translator, setTranslator] = useState<Translator>("llm");
  const [langCode, setLangCode] = useState<string | null>(lang);
  const [format, setFormat] = useState<Format>(initialFormat);
  const [busy, setBusy] = useState<Record<string, Busy>>({});
  const [errors, setErrors] = useState<Record<string, { kind: Busy; error: unknown }>>({});

  usePageCrumb(alert ? (alert.id === DEMO_INCIDENT_ID ? "Hurricane Ida replay" : alert.event) : null);

  useEffect(() => {
    if (alert) setMode(alert.dataMode, alert.sent);
  }, [alert, setMode]);

  // Supported languages, sorted by the estimate inside this warning area (largest first).
  const estimates = useMemo(() => new Map((impactQ.data?.languages ?? []).map((l) => [l.code, l.estimate.estimate])), [impactQ.data]);
  const languages = useMemo(() => [...(langsQ.data?.languages ?? [])].sort((a, b) => (estimates.get(b.code) ?? -1) - (estimates.get(a.code) ?? -1)), [langsQ.data, estimates]);
  // With no language chosen, demo mode opens on the first language with precomputed drafts (bn, vi), never
  // on an empty screen; otherwise the largest group in this polygon.
  const language =
    languages.find((l) => l.code === langCode) ??
    (mode === "demo" ? languages.find((l) => DEMO_PRECOMPUTED_LANGUAGES.includes(l.code)) : undefined) ??
    languages[0] ??
    null;

  // Mirror the choice to the URL (shareable, reload-safe) without asking the server to re-render the page.
  useEffect(() => {
    if (!language) return;
    const next = routes.translate(id, { lang: language.code, format, mode });
    if (`${window.location.pathname}${window.location.search}` !== next) window.history.replaceState(window.history.state, "", next);
  }, [id, language, format, mode]);

  const key = alert && language ? messageKey(alert.id, language.code, format) : "";
  const state = useDraftStore((s) => s.drafts[key]) ?? EMPTY_STUDIO;
  const storeDispatch = useDraftStore((s) => s.dispatch);
  const dispatch = (action: StudioAction) => key && storeDispatch(key, action);

  const demo = useDemoResults(alert?.id ?? null, language?.code ?? null, mode === "demo" && Boolean(alert && language));
  const verdicts = DEMO_FORMATS.map((f) => verdictOf(f, demo.byFormat.get(f)));

  // Demo mode shows the server's stored result for this draft straight away (same /api/compose demo
  // response the "Load precomputed draft" button uses; the verdict comes from the server, never from here).
  // Once per draft, so clearing the text yourself does not bring it back.
  const autoLoaded = useRef(new Set<string>());
  const storedResult = demo.byFormat.get(format);
  useEffect(() => {
    if (mode !== "demo" || !key || !storedResult || autoLoaded.current.has(key)) return;
    autoLoaded.current.add(key);
    if (state.text === "" && state.gate === null) storeDispatch(key, { type: "composed", result: storedResult });
  }, [mode, key, storedResult, state.text, state.gate, storeDispatch]);
  const story = mode === "demo" && language ? storyLine(language.name, verdicts) : null;

  if (alertQ.isPending || langsQ.isPending) {
    return (
      <PageBody width="full" className="space-y-4" aria-busy="true">
        <p className="text-[0.8125rem] text-steel">Loading the alert and the supported languages…</p>
        <Skeleton className="h-10 w-1/3" />
        <div className="grid gap-4 xl:grid-cols-3">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </PageBody>
    );
  }
  if (alertQ.isError || !alert) {
    return (
      <PageBody>
        <h1 className="sr-only">Translation &amp; verification</h1>
        <ErrorState
          error={alertQ.error}
          title="This alert could not be loaded"
          action={
            <Link href={routes.incidents()} className="text-[0.8125rem] text-ink underline underline-offset-[3px]">
              Return to the alerts list
            </Link>
          }
        />
      </PageBody>
    );
  }
  if (langsQ.isError || !language) {
    return (
      <PageBody>
        <h1 className="sr-only">Translation &amp; verification</h1>
        {langsQ.isError ? <ErrorState error={langsQ.error} title="Supported languages could not be loaded" /> : <p className="text-[0.8125rem] text-steel">No language has sourced word lists yet, so nothing can be checked.</p>}
      </PageBody>
    );
  }

  const alertId = alert.id;
  const sourceText = alert.sourceText.composeSource;
  const tab = FORMAT_TABS.find((t) => t.format === format) ?? FORMAT_TABS[0]!;
  const fccAvailable = Boolean(language.fccTemplateLanguage && alert.alertTypeKey);
  const effectiveTranslator: Translator = translator === "fcc_template" && !fccAvailable ? "llm" : translator;
  const badge = badgeFor(support, language.code);

  const placeholder = state.gate !== null && isPlaceholderGate(state.gate);
  const edited = isEdited(state);
  const realGate = state.gate && !placeholder && state.gate.format === format ? state.gate : null;
  const currentGate = realGate && !edited ? realGate : null;
  const serverCount = currentGate ? currentGate.charCount : null;
  const count = serverCount ?? countText(state.text, format);
  const pill = draftStatus(state.gate, edited, placeholder);
  const pending = busy[key];
  const error = errors[key];
  const claim = !placeholder ? writerClaim(state.compose?.trimReport) : null;
  const factsFrom = realGate ?? [...demo.byFormat.values()][0]?.final ?? null;
  const config = content[language.code]?.config ?? null;
  const glossary = content[language.code]?.glossary ?? null;

  const run = (kind: Busy, k: string, job: Promise<void>) => {
    setBusy((b) => ({ ...b, [k]: kind }));
    setErrors((e) => {
      const next = { ...e };
      delete next[k];
      return next;
    });
    job
      .catch((err: unknown) => setErrors((e) => ({ ...e, [k]: { kind, error: err } })))
      .finally(() =>
        setBusy((b) => {
          const next = { ...b };
          delete next[k];
          return next;
        }),
      );
  };

  // Answers go to the message they were asked for, even if the user has switched tab meanwhile.
  const generate = () => {
    const k = key;
    run(
      "compose",
      k,
      compose.mutateAsync({ alertId, mode, languageCode: language.code, format, translator: effectiveTranslator }).then((result) => storeDispatch(k, { type: "composed", result })),
    );
  };
  const check = () => {
    if (!state.text.trim()) return;
    const k = key;
    run(
      "verify",
      k,
      verify.mutateAsync({ alertId, sourceText: null, mode, languageCode: language.code, format, candidateText: state.text, runModelChecks: true }).then((result) => storeDispatch(k, { type: "verified", result })),
    );
  };

  const showCheck = Boolean(state.text.trim()) && (edited || state.gate === null || placeholder);
  const unit = UNIT_WORD[count.unit] ?? count.unit;

  return (
    <>
      <PageHeader
        eyebrow={alert.id === DEMO_INCIDENT_ID ? "Hurricane Ida replay · September 1, 2021" : alert.event}
        title="Translation & verification"
        badges={alert.dataMode === "demo" ? <DemoBadge /> : <StatusBadge status="live">Live warning</StatusBadge>}
        description={
          <>
            {alert.event}. Checked drafts go to a person; Last Mile never sends alerts.
          </>
        }
        meta={
          <>
            <PageMeta label="Issued" mono>
              {formatEt(alert.sent) || "Not stated"}
            </PageMeta>
            <PageMeta label="Expires" mono>
              {formatEt(alert.expires) || "Not stated"}
            </PageMeta>
            <PageMeta label="Source">{alert.senderName}</PageMeta>
          </>
        }
        actions={
          <>
            <Link href={routes.incident(alertId, { mode })} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-hairline px-2.5 text-[0.8rem] font-medium text-ink hover:bg-well">
              Open incident <ArrowUpRight aria-hidden className="size-3.5" />
            </Link>
            <Link href={routes.check()} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-hairline px-2.5 text-[0.8rem] font-medium text-ink hover:bg-well">
              <FileSearch aria-hidden className="size-3.5" /> Check any translation
            </Link>
          </>
        }
      >
        <section aria-label="Verdict" data-testid="verdict-header" className="mb-4 flex flex-col gap-4 rounded-lg border border-hairline bg-panel px-6 py-5 sm:flex-row sm:items-center sm:gap-6">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
              <span lang={language.code} className="font-medium text-ink">
                {language.name}
              </span>
              <span aria-hidden>·</span>
              <span>{FORMAT_LABEL[format].label}</span>
              <span aria-hidden>·</span>
              <span className="mono tabular-nums">
                {count.measured}{count.limit !== null ? ` / ${count.limit}` : ""} {unit}
              </span>
            </p>
            <p className="max-w-[65ch] text-base leading-normal text-ink">{verdictSentence(realGate, edited, placeholder, language.name)}</p>
          </div>
          <StatusBadge status={pill.status} size="md" className="h-8 shrink-0 self-start px-3 text-sm sm:self-center">
            {pill.word}
          </StatusBadge>
        </section>
        {story ? (
          <p data-testid="language-story" className="mb-3 text-xs leading-5 text-steel">
            {story}
          </p>
        ) : null}
      </PageHeader>

      <PageBody width="full" className="pt-4">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
          {/* LEFT: source */}
          <SourceColumn
            alert={alert}
            sourceText={sourceText}
            gate={currentGate}
            factsFrom={factsFrom}
            demo={alert.dataMode === "demo"}
            className="order-3 lg:order-none lg:col-start-1 lg:row-start-2"
          />

          {/* CENTER: composer */}
          <div className="order-1 min-w-0 space-y-4 lg:order-none lg:col-start-1 lg:row-start-1">
            <Panel aria-labelledby="cand-h">
              <PanelHeader
                id="cand-h"
                title={`Draft in ${language.name}`}
                badges={
                  <span aria-live="polite" data-testid="draft-status" data-status={pill.status}>
                    <StatusBadge status={pill.status}>{pill.word}</StatusBadge>
                  </span>
                }
                actions={<SupportBadgeText badge={badge} prefix="Support:" />}
              />
              <PanelBody className="space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block min-w-0 text-xs">
                    <span className="font-medium text-ink">Target language</span>
                    <select
                      value={language.code}
                      onChange={(e) => setLangCode(e.target.value)}
                      className="mt-1 h-8 w-full rounded-lg border border-hairline bg-well px-2 text-[0.8125rem] text-ink"
                    >
                      {languages.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name} ({l.nativeName})
                          {estimates.has(l.code) ? ` · est. ${Math.round(estimates.get(l.code)!).toLocaleString("en-US")} in area` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block min-w-0 text-xs">
                    <span className="font-medium text-ink">Translator</span>
                    <select
                      value={effectiveTranslator}
                      onChange={(e) => setTranslator(e.target.value as Translator)}
                      className="mt-1 h-8 w-full rounded-lg border border-hairline bg-well px-2 text-[0.8125rem] text-ink"
                    >
                      <option value="llm">AI translator</option>
                      <option value="fcc_template" disabled={!fccAvailable}>
                        FCC official template{fccAvailable ? "" : " (none for this language or alert type)"}
                      </option>
                    </select>
                  </label>
                </div>

                <div className="space-y-1.5">
                  <div role="tablist" aria-label="Format" className="flex flex-wrap gap-0.5 rounded-lg border border-hairline bg-well p-0.5">
                    {FORMAT_TABS.map((t) => {
                      const v = verdicts.find((x) => x.format === t.format);
                      const active = t.format === format;
                      return (
                        <button
                          key={t.format}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          aria-controls="composer-body"
                          onClick={() => setFormat(t.format)}
                          title={FORMAT_LABEL[t.format].label}
                          className={cn(
                            "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap",
                            active ? "bg-panel text-ink shadow-[0_0_0_1px_var(--lm-hairline)]" : "text-steel hover:text-ink",
                          )}
                        >
                          {v?.status ? <StatusIcon status={GATE_STATUS_KIND[v.status]} className="size-3.5" /> : null}
                          {t.label}
                          <span className="text-[0.625rem] font-normal text-steel">{t.hint}</span>
                          {v?.status ? <span className="sr-only"> (stored result: {COPY.statusLabels[v.status]})</span> : null}
                        </button>
                      );
                    })}
                  </div>
                  <details className="text-[0.6875rem] leading-4 text-steel">
                    <summary className="cursor-pointer select-none hover:text-ink">About this length limit</summary>
                    <p className="mt-1">
                      {getFormatLimit(format).note} {format === "wea360" || format === "wea90" ? COPY.charLimitNote : null}
                    </p>
                  </details>
                </div>

                <div id="composer-body" className="space-y-2.5">
                  {canCompose(tab, mode) ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button onClick={generate} disabled={Boolean(pending)} size="sm">
                        {pending === "compose" ? <Loader2 aria-hidden className="animate-spin" /> : null}
                        {mode === "demo" ? "Load precomputed draft and checks" : "Generate and check"}
                      </Button>
                      <span className="text-[0.6875rem] text-steel">
                        {mode === "demo" ? "Stored from real model runs." : "Gemini writes; Claude Sonnet 5.5 checks."}
                      </span>
                    </div>
                  ) : (
                    <p data-testid="not-precomputed" className="rounded-lg border border-hairline bg-well px-3 py-2 text-[0.8125rem] leading-5 text-steel">
                      {NOT_PRECOMPUTED_NOTE}
                    </p>
                  )}

                  <label htmlFor="draft-text" className="sr-only">
                    Draft in {language.name}
                  </label>
                  <textarea
                    id="draft-text"
                    value={state.text}
                    onChange={(e) => dispatch({ type: "edit", text: e.target.value })}
                    lang={language.code}
                    rows={6}
                    aria-describedby="draft-help"
                    placeholder="Generate a draft, or type or paste one to check."
                    className="block w-full resize-y rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-[0.9375rem] leading-[1.6] text-ink placeholder:text-steel"
                  />
                  <p id="draft-help" className="text-[0.6875rem] text-steel">
                    Editing clears the checks. Check again before review.
                  </p>
                  <CharCounter used={count.measured} limit={count.limit} unit={unit} encoding={count.encoding === "UCS2" ? "UCS2" : undefined} />
                  {count.encoding === "UCS2" && format === "sms" ? <p className="text-[0.6875rem] text-hazard">Needs Unicode (UCS-2): an SMS segment holds 70 characters instead of 160.</p> : null}

                  {showCheck ? (
                    <Button onClick={check} disabled={Boolean(pending)} size="sm" variant="outline">
                      {pending === "verify" ? <Loader2 aria-hidden className="animate-spin" /> : null}
                      Check this text
                    </Button>
                  ) : null}
                  {pending === "verify" ? <p className="text-xs text-steel">Running deterministic rules and independent back-translation…</p> : null}
                  {error ? (
                    <ErrorState
                      error={error.error}
                      title={error.kind === "compose" ? "The draft could not be prepared" : "Verification could not finish"}
                    />
                  ) : null}
                  {placeholder ? (
                    <p className="text-xs text-steel">Placeholder response: the server returned sample data, not a real check. No result is shown.</p>
                  ) : null}
                  {passedWithoutToken(state) ? (
                    <p className="text-xs text-hazard">This text passed, but this server issued no export token (its signing key is not set), so export stays closed.</p>
                  ) : null}
                </div>

                {!placeholder && state.compose?.note ? (
                  <p data-testid="compose-note" className="text-[0.6875rem] leading-4 text-steel">
                    {humanizeNote(state.compose.note)}
                  </p>
                ) : null}

                {claim ? (
                  <section aria-labelledby="claim-h" data-testid="trim-report" className="rounded-lg border border-dashed border-hairline px-3 py-2.5">
                    <h3 id="claim-h" className="text-xs font-medium text-ink">
                      The writer model&apos;s own summary <span className="font-normal text-steel">(a claim, not a check)</span>
                    </h3>
                    <p className="mt-0.5 text-[0.6875rem] leading-4 text-steel">What the writer says it kept while fitting the limit. The verification gate decides; it can disagree.</p>
                    <dl className="mt-2 grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs">
                      <dt className="text-steel">Says kept</dt>
                      <dd className="text-ink">{claim.kept.join(", ") || "nothing"}</dd>
                      <dt className="text-steel">Says dropped</dt>
                      <dd className="text-ink">{claim.dropped.join(", ") || "nothing"}</dd>
                      {claim.both.length > 0 ? (
                        <>
                          <dt className="text-hazard">Both</dt>
                          <dd className="text-hazard">{claim.both.join(", ")}: listed as kept and as dropped, so the summary contradicts itself.</dd>
                        </>
                      ) : null}
                    </dl>
                    {claim.note ? <p className="mt-1.5 text-[0.6875rem] text-steel">{claim.note}</p> : null}
                  </section>
                ) : null}
              </PanelBody>
            </Panel>

            <Panel aria-labelledby="tools-h">
              <h2 id="tools-h" className="sr-only">
                Preview and comparison
              </h2>
              <Tabs defaultValue="preview" className="gap-0">
                <div className="overflow-x-auto border-b border-hairline px-2 pt-1.5">
                  <TabsList variant="line" className="h-8">
                    <TabsTrigger value="preview" className="px-2 text-xs">
                      {format === "radio" ? "Script preview" : "Preview"}
                    </TabsTrigger>
                    <TabsTrigger value="compare" className="px-2 text-xs">
                      Compare with original
                    </TabsTrigger>
                    <TabsTrigger value="attempts" className="px-2 text-xs">
                      Attempts{state.compose?.attempts.length ? ` (${state.compose.attempts.length})` : ""}
                    </TabsTrigger>
                    <TabsTrigger value="official" className="px-2 text-xs">
                      Official translation
                    </TabsTrigger>
                    <TabsTrigger value="seeded" className="px-2 text-xs">
                      Seeded test
                    </TabsTrigger>
                  </TabsList>
                </div>
                <TabsContent value="preview" className="p-4">
                  <FormatPreview text={state.text} format={format} lang={language.code} languageName={language.name} ttsLang={language.ttsLang} count={count} />
                </TabsContent>
                <TabsContent value="compare" className="p-4">
                  <CompareOriginal sourceText={sourceText} text={state.text} lang={language.code} languageName={language.name} />
                </TabsContent>
                <TabsContent value="attempts" className="p-4">
                  <Attempts attempts={placeholder ? [] : (state.compose?.attempts ?? [])} />
                </TabsContent>
                <TabsContent value="official" className="p-4">
                  <OfficialTranslation
                    templates={fccTemplates}
                    alert={alert}
                    mode={mode}
                    languageCode={language.code}
                    languageName={language.name}
                    config={config}
                    format={format}
                    candidate={state.text}
                  />
                </TabsContent>
                <TabsContent value="seeded" className="p-4">
                  <SeededTest key={key} passed={currentGate} config={config} glossary={glossary} mode={mode} alertId={alertId} format={format} />
                </TabsContent>
              </Tabs>
            </Panel>
          </div>

          {/* RIGHT: verification gate, then review and export */}
          <div className="order-2 min-w-0 space-y-4 lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-4">
            <GatePanel
              gate={realGate ?? (placeholder ? state.gate : null)}
              edited={edited}
              placeholder={placeholder}
              languageName={language.name}
              emptyText="Generate a draft or paste text to run the verification gate. Export stays locked until automated checks pass."
              badges={realGate?.precomputed ? <span className="text-[0.6875rem] text-steel">precomputed</span> : null}
            />
            <ReviewPanel messageId={key} alertId={alertId} languageCode={language.code} languageName={language.name} format={format} state={state} demo={mode === "demo"} />
          </div>
        </div>
      </PageBody>
    </>
  );
}
