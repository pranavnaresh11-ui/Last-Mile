"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { COPY, type Format, type Glossary, type LanguageConfig, type Translator, type VerificationRecord } from "@/contracts";
import { countText, getFormatLimit } from "@/core/limits";
import { ErrorState } from "@/components/common/ErrorState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { StatusPill } from "@/components/common/StatusPill";
import { Skeleton } from "@/components/ui/skeleton";
import { useAlert, useCompose, useImpact, useLanguages, useVerify } from "@/hooks/api";
import { useDataModeStore } from "@/stores/dataMode";
import {
  formatSummaryLabel,
  formatTally,
  labelForGateStatus,
  toneForGateStatus,
  useTimelineStore,
} from "@/stores/timeline";
import type { FccTemplate } from "@/core/fcc/fill";
import type { SupportBadge } from "@/core/metrics";
import { Concordance } from "./Concordance";
import { ReadAloud } from "./ReadAloud";
import { badgeFor, SupportBadgeText } from "@/features/support/SupportBadgeText";
import { cn } from "cn";
import { VerificationCenter } from "@/features/verification/VerificationCenter";
import { ExportPanel } from "@/features/export/ExportPanel";
import { MemoryPanel } from "@/features/memory/MemoryPanel";
import { ReviewPanel } from "@/features/review/ReviewPanel";
import { StudioHandoff } from "@/features/readback/StudioHandoff";
import { BudgetBar } from "./BudgetBar";
import { PhonePreview } from "./PhonePreview";
import { canCompose, canExport, DEMO_PRECOMPUTED_LANGUAGES, EMPTY_STUDIO, FORMAT_TABS, NOT_PRECOMPUTED_NOTE, isEdited, isPlaceholderGate, passedWithoutToken, pillStatus, shortHash, studioReducer } from "./logic";

export function StudioView({
  id,
  mode,
  lang,
  format,
  content,
  support,
  fccTemplates,
}: {
  id: string;
  mode: "live" | "demo";
  lang: string | null;
  format: Format;
  /** Sourced language configs and glossaries, loaded on the server from content/ (for the naive-vs-verified seed). */
  content: Record<string, { config: LanguageConfig | null; glossary: Glossary | null }>;
  /** Support badges (15.6) computed on the server from content/ and the real metrics file. */
  support: Record<string, SupportBadge>;
  /** Official FCC templates for the supported languages (B-017), read on the server. */
  fccTemplates: FccTemplate[];
}) {
  const router = useRouter();
  const alertQ = useAlert(id, mode);
  const langsQ = useLanguages();
  const alert = alertQ.data?.alert;
  const impactQ = useImpact(alert && alert.impactAvailable !== "none" ? { alertId: alert.id, mode } : null);
  const setMode = useDataModeStore((s) => s.setMode);
  const compose = useCompose();
  const verify = useVerify();
  const [state, dispatch] = useReducer(studioReducer, EMPTY_STUDIO);
  const [translator, setTranslator] = useState<Translator>("llm");
  const [exportRecord, setExportRecord] = useState<VerificationRecord | null>(null);

  useEffect(() => {
    if (alert) setMode(alert.dataMode, alert.sent);
  }, [alert, setMode]);

  // Supported languages, sorted by estimate inside this polygon (16.5.1).
  const languages = useMemo(() => {
    const all = langsQ.data?.languages ?? [];
    const est = new Map((impactQ.data?.languages ?? []).map((l) => [l.code, l.estimate.estimate]));
    return [...all].sort((a, b) => (est.get(b.code) ?? -1) - (est.get(a.code) ?? -1));
  }, [langsQ.data, impactQ.data]);
  // With no language in the URL, demo mode opens on the first language that has precomputed drafts, so the
  // first "Load precomputed draft" click works; otherwise the largest group in this polygon.
  const language =
    languages.find((l) => l.code === lang) ??
    (mode === "demo" ? languages.find((l) => DEMO_PRECOMPUTED_LANGUAGES.includes(l.code)) : undefined) ??
    languages[0] ??
    null;
  const tab = FORMAT_TABS.find((t) => t.format === format) ?? FORMAT_TABS[0]!;
  const fccAvailable = Boolean(language?.fccTemplateLanguage && alert?.alertTypeKey);
  const effectiveTranslator: Translator = translator === "fcc_template" && !fccAvailable ? "llm" : translator;

  const edited = isEdited(state);
  // The counter uses the server's charCount (limit and unit from FORMAT_LIMITS) for the exact text it checked,
  // and the same FORMAT_LIMITS on the client while the user types.
  const serverCount = state.gate && !edited && state.gate.format === format && !isPlaceholderGate(state.gate) ? state.gate.charCount : null;
  const localCount = useMemo(() => countText(state.text, format), [state.text, format]);
  const count = serverCount ?? localCount;
  const status = pillStatus(state);
  const exportable = canExport(state, format);
  const placeholder = state.gate !== null && isPlaceholderGate(state.gate);

  // The draft target a server answer must still match when it arrives (the user may switch tabs meanwhile).
  const target = `${language?.code ?? ""}|${format}`;
  // Language / format changes go through the URL, which updates a moment later. Until it has, a compose or
  // check would run for the old target and its answer would be dropped on arrival, so both stay disabled.
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const switching = switchingTo !== null && switchingTo !== target;

  const setQuery = (next: { lang?: string; format?: Format }) => {
    const lang = next.lang ?? language?.code ?? "";
    const fmt = next.format ?? format;
    setSwitchingTo(`${lang}|${fmt}`);
    const p = new URLSearchParams({ lang, format: fmt, mode });
    router.replace(`/alerts/${encodeURIComponent(id)}/studio?${p.toString()}`, { scroll: false });
  };
  const targetRef = useRef(target);

  // A new language or format starts a fresh draft: the old result and its token are for different text rules.
  // Each format has its own gate run and token (A-016), so the user must check again in the new format.
  useEffect(() => {
    targetRef.current = target;
    dispatch({ type: "reset" });
    compose.reset();
    verify.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the target changes
  }, [target]);

  const generate = () => {
    if (!language || !alert) return;
    const alertId = alert.id;
    compose.mutate(
      { alertId, mode, languageCode: language.code, format, translator: effectiveTranslator },
      { onSuccess: (result) => {
        if (targetRef.current === `${result.final.languageCode}|${result.final.format}`) dispatch({ type: "composed", result });
        if (!isPlaceholderGate(result.final)) {
          const rec = useTimelineStore.getState().record;
          const tag = formatSummaryLabel(result.final.languageCode, result.final.format);
          if (result.attempts.length > 0) {
            for (const att of result.attempts) {
              rec({
                alertId,
                kind: "compose",
                tone: toneForGateStatus(att.gate.status),
                title: `Compose attempt ${att.attempt} (${tag}): ${labelForGateStatus(att.gate.status)}`,
                detail: `${result.translator === "fcc_template" ? "FCC template" : "AI draft"}${att.gate.precomputed ? " (precomputed)" : ""} · ${formatTally(att.gate.checks)}`,
              });
            }
          } else {
            rec({
              alertId,
              kind: "compose",
              tone: toneForGateStatus(result.final.status),
              title: `Compose (${tag}): ${labelForGateStatus(result.final.status)}`,
              detail: result.note ?? formatTally(result.final.checks),
            });
          }
        }
      } },
    );
  };
  const check = () => {
    if (!language || !alert || !state.text.trim()) return;
    const alertId = alert.id;
    verify.mutate(
      { alertId, sourceText: null, mode, languageCode: language.code, format, candidateText: state.text, runModelChecks: true },
      { onSuccess: (result) => {
        if (targetRef.current === `${result.languageCode}|${result.format}`) dispatch({ type: "verified", result });
        if (!isPlaceholderGate(result)) {
          const tag = formatSummaryLabel(result.languageCode, result.format);
          useTimelineStore.getState().record({
            alertId,
            kind: "verify",
            tone: toneForGateStatus(result.status),
            title: `Check (${tag}): ${labelForGateStatus(result.status)}`,
            detail: formatTally(result.checks),
          });
        }
      } },
    );
  };
  const handleEdit = (nextText: string) => {
    if (exportable && alert && language && nextText !== state.text) {
      useTimelineStore.getState().record({
        alertId: alert.id,
        kind: "edit_closed_export",
        tone: "warn",
        title: `Draft edited — export closed (${formatSummaryLabel(language.code, format)})`,
        detail: "Editing a checked draft clears its server verification token until checked again.",
      });
    }
    dispatch({ type: "edit", text: nextText });
  };

  const back = (
    <Link href={`/alerts/${encodeURIComponent(id)}?mode=${mode}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" /> Back to the alert
    </Link>
  );

  if (alertQ.isPending || langsQ.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        {back}
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (alertQ.isError || !alert) return <div className="space-y-4">{back}<ErrorState error={alertQ.error} title="This alert could not be loaded" /></div>;
  if (langsQ.isError) return <div className="space-y-4">{back}<ErrorState error={langsQ.error} title="Supported languages could not be loaded" /></div>;
  if (!language) {
    return (
      <div className="space-y-4">
        {back}
        <LimitationNote>No language has sourced word lists yet, so nothing can be checked.</LimitationNote>
      </div>
    );
  }

  const badge = badgeFor(support, language.code);
  const busy = compose.isPending || verify.isPending || switching;

  return (
    <div className="space-y-6">
      {back}
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Translation Studio</h1>
        <p className="text-sm text-muted-foreground">
          {alert.event} · {alert.areaDesc}
        </p>
        <p className="text-xs text-muted-foreground">{COPY.neverSends}</p>
      </header>

      {/* Controls (16.5.1) */}
      <section aria-label="Draft settings" className="space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-end gap-4">
          <label className="min-w-0 max-w-full space-y-1 text-sm">
            <span className="block font-medium">Language</span>
            <select
              value={language.code}
              onChange={(e) => setQuery({ lang: e.target.value })}
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0 max-w-full space-y-1 text-sm">
            <span className="block font-medium">Translator</span>
            <select
              value={effectiveTranslator}
              onChange={(e) => setTranslator(e.target.value as Translator)}
              className="h-9 w-full max-w-full rounded-md border border-border bg-background px-2 text-sm"
            >
              <option value="llm">AI translator</option>
              <option value="fcc_template" disabled={!fccAvailable}>
                FCC official template{fccAvailable ? "" : " (none for this language or alert type)"}
              </option>
            </select>
          </label>
          <p className="pb-2">
            <SupportBadgeText badge={badge} prefix="Support:" />
          </p>
        </div>

        <div role="tablist" aria-label="Format" className="flex flex-wrap gap-1">
          {FORMAT_TABS.map((t) => (
            <button
              key={t.format}
              type="button"
              role="tab"
              aria-selected={t.format === format}
              onClick={() => {
                if (t.format === format) return;
                dispatch({ type: "reset" }); // drop the old token at once, before the URL changes
                setQuery({ format: t.format });
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm",
                t.format === format ? "border-lm-accent bg-lm-accent/15 font-medium" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              <span className="text-xs text-muted-foreground">{t.hint}</span>
            </button>
          ))}
        </div>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">More details</summary>
          <p className="mt-1">{COPY.charLimitNote}</p>
        </details>
        <p className="text-xs text-muted-foreground">{getFormatLimit(format).note}</p>

        {canCompose(tab, mode, language?.code ?? null, effectiveTranslator) ? (
          <button
            type="button"
            onClick={generate}
            disabled={busy}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground shadow-sm hover:bg-primary/85 disabled:opacity-60 sm:w-auto"
          >
            {compose.isPending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
            {mode === "demo" ? "Load precomputed draft and checks" : "Generate and check"}
          </button>
        ) : (
          <div className="space-y-2">
            <p data-testid="not-precomputed" className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
              {NOT_PRECOMPUTED_NOTE}
            </p>
            {mode === "demo" ? (
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span>See a checked demo draft:</span>
                <a href={`/alerts/${encodeURIComponent(alert.id)}/studio?lang=bn&format=${format}&mode=demo`} className="inline-flex h-8 items-center rounded-md bg-primary px-3 font-medium text-primary-foreground hover:bg-primary/85">Bengali</a>
                <a href={`/alerts/${encodeURIComponent(alert.id)}/studio?lang=vi&format=${format}&mode=demo`} className="inline-flex h-8 items-center rounded-md bg-primary px-3 font-medium text-primary-foreground hover:bg-primary/85">Vietnamese</a>
              </p>
            ) : null}
          </div>
        )}
        {compose.isError ? <ErrorState error={compose.error} title="The draft could not be prepared" /> : null}
      </section>

      {/* Editor, budget bar and phone preview (16.5.2) */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="cand-h" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="cand-h" className="text-base font-semibold">
              Draft in {language.name}
            </h2>
            <div aria-live="polite">
              <StatusPill status={status} />
            </div>
          </div>
          <textarea
            value={state.text}
            onChange={(e) => handleEdit(e.target.value)}
            lang={language.code}
            rows={7}
            aria-labelledby="cand-h"
            aria-describedby="cand-help"
            placeholder="Generate a draft, or type or paste one to check."
            className="w-full rounded-md border border-border bg-background p-3 text-base leading-relaxed"
          />
          <p id="cand-help" className="text-xs text-muted-foreground">
            Any edit clears the checks. Check the edited text again before it can be exported.
          </p>
          <BudgetBar count={count} />
          {format === "radio" ? <ReadAloud text={state.text} ttsLang={language.ttsLang} languageName={language.name} /> : null}
          {edited || (state.gate === null && state.text.trim() && tab.serverReady) ? (
            <button
              type="button"
              onClick={check}
              disabled={busy || !state.text.trim()}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-lm-accent px-4 text-sm font-medium text-foreground hover:bg-lm-accent/15 disabled:opacity-60"
            >
              {verify.isPending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
              Check this text
            </button>
          ) : null}
          {verify.isError ? <ErrorState error={verify.error} title="The check could not run" /> : null}

          {placeholder ? (
            <LimitationNote>
              Placeholder response: the server returned sample data, not a real check. No result is shown.
            </LimitationNote>
          ) : null}
          {!placeholder && state.compose?.note ? <LimitationNote>{state.compose.note}</LimitationNote> : null}
          {state.gate?.precomputed && state.compose?.note === null ? (
            <LimitationNote>Precomputed result (demo mode).</LimitationNote>
          ) : null}
          {!placeholder && state.compose?.trimReport ? (
            <p className="text-sm" data-testid="trim-report">
              {/* The writer model's own claim about its draft. The checks decide; this can disagree with them. */}
              <span className="block text-xs text-muted-foreground">The writer model&apos;s own summary (not a check):</span>
              <span className="font-medium">Kept:</span> {state.compose.trimReport.kept.join(", ").replaceAll("_", " ") || "nothing"}.{" "}
              <span className="font-medium">Dropped:</span> {state.compose.trimReport.dropped.join(", ").replaceAll("_", " ") || "nothing"}.
              <span className="block text-xs text-muted-foreground">{state.compose.trimReport.note}</span>
            </p>
          ) : null}
          {state.gate && !placeholder ? (
            <p className="tabular text-xs text-muted-foreground">
              Text hash {shortHash(state.gate.textHash)} · checked {new Date(state.gate.checkedAt).toLocaleString()}
              {state.gate.cached ? " · cached" : ""}
              {exportable ? " · ready for review and export" : ""}
            </p>
          ) : null}
          {state.gate && !placeholder ? (
            <a href="#export-h" className="inline-block text-sm font-medium text-lm-accent underline-offset-2 hover:underline">
              Jump to review and export ↓
            </a>
          ) : null}
        </section>
        <aside aria-label="Phone preview">
          <PhonePreview text={state.text} format={format} lang={language.code} />
        </aside>
      </div>

      <section aria-labelledby="orig-h" className="space-y-2 rounded-lg border border-border bg-card p-4">
        <h2 id="orig-h" className="text-base font-semibold">Original English</h2>
        <p className="text-sm whitespace-pre-wrap">{alert.sourceText.composeSource}</p>
      </section>

      <Concordance
        templates={fccTemplates}
        alert={alert}
        mode={mode}
        languageCode={language.code}
        languageName={language.name}
        config={content[language.code]?.config ?? null}
        format={format}
        candidate={state.text}
      />

      <VerificationCenter
        state={state}
        sourceText={alert.sourceText.composeSource}
        languageName={language.name}
        badge={badge}
        config={content[language.code]?.config ?? null}
        glossary={content[language.code]?.glossary ?? null}
        mode={mode}
        alertId={alert.id}
        format={format}
      />

      {state.gate && !edited && !placeholder ? <StudioHandoff gate={state.gate} /> : null}

      {exportable && state.gate?.token ? (
        <ExportPanel
          alertId={alert.id}
          languageCode={language.code}
          format={state.gate.format}
          candidateText={state.text}
          token={state.gate.token}
          demo={mode === "demo"}
          onRecord={setExportRecord}
        />
      ) : (
        <section aria-labelledby="export-h" className="rounded-lg border border-border bg-card p-4">
          <h2 id="export-h" className="text-base font-semibold">Review and export</h2>
          <p className="text-sm text-muted-foreground">
            Export opens only for text that passed the server&apos;s automated checks in this format and has not been edited since.
          </p>
          {passedWithoutToken(state) ? (
            <p className="mt-2 text-sm text-lm-warning">
              This text passed, but this server issued no export token (its signing key is not set), so export stays closed.
            </p>
          ) : null}
        </section>
      )}

      {/* Secondary tools sit after the main path (draft, checks, export) so a first-time visitor reads top to bottom. */}
      <h2 className="border-t border-border pt-6 text-sm font-semibold tracking-wide text-muted-foreground">More tools</h2>

      <MemoryPanel
        state={state}
        sourceText={alert.sourceText.composeSource}
        languageCode={language.code}
        languageName={language.name}
        format={format}
        onUse={(text) => handleEdit(text)}
      />

      <ReviewPanel state={state} alertId={alert.id} languageCode={language.code} format={format} exportRecord={exportRecord} />
    </div>
  );
}
