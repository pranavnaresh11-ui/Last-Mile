"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { COPY, type Format, type Glossary, type LanguageConfig } from "@/contracts";
import { countText } from "@/core/limits";
import { ErrorState } from "@/components/common/ErrorState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { StatusPill } from "@/components/common/StatusPill";
import { useAlert, useCompose, useLanguages, useVerify } from "@/hooks/api";
import { ApiClientError } from "@/lib/client/api";
import { CheckRows } from "@/features/verification/CheckRows";
import { BudgetBar } from "@/features/studio/BudgetBar";
import { DEMO_PRECOMPUTED_LANGUAGES, isPlaceholderGate, shortHash } from "@/features/studio/logic";
import { DEMO_ALERT_ID } from "@/features/overview/OverviewView";
import { BREAKERS, breakIt, modelChecksSkipped, NOT_STORED, RATE_LIMIT_MESSAGE } from "./logic";
import { ModelName } from "@/components/common/ModelName";
import { SecondReadingPanel } from "@/features/second-reading/SecondReadingPanel";
import { AlertSourceGuard } from "@/features/sourceguard/AlertSourceGuard";
import type { SourceGuardData } from "@/features/sourceguard/loadSourceGuard";
import { SourceGuardPanel } from "@/features/sourceguard/SourceGuardPanel";

const FORMATS: { format: Format; label: string }[] = [
  { format: "wea360", label: "Phone alert 360 (standard)" },
  { format: "wea90", label: "Phone alert 90 (stress test)" },
];

export function CheckView({ content, sourceGuard }: { content: Record<string, { config: LanguageConfig | null; glossary: Glossary | null }>; sourceGuard?: SourceGuardData }) {
  const langsQ = useLanguages();
  const alertQ = useAlert(DEMO_ALERT_ID, "demo");
  const compose = useCompose();
  const verify = useVerify();
  const [source, setSource] = useState<"demo" | "paste">("demo");
  const [pasted, setPasted] = useState("");
  const [lang, setLang] = useState<string | null>(null);
  const [format, setFormat] = useState<Format>("wea360");
  const [text, setText] = useState("");
  const [breakNote, setBreakNote] = useState<string | null>(null);
  const [seed, setSeed] = useState(1);

  const languages = langsQ.data?.languages ?? [];
  // Default to a language with a precomputed demo draft (the list is alphabetical, so languages[0] would be one without).
  const language =
    languages.find((l) => l.code === lang) ?? languages.find((l) => DEMO_PRECOMPUTED_LANGUAGES.includes(l.code)) ?? languages[0] ?? null;
  const config = language ? (content[language.code]?.config ?? null) : null;
  const glossary = language ? (content[language.code]?.glossary ?? null) : null;
  const count = useMemo(() => countText(text, format), [text, format]);

  // Prefill with the demo's checked translation (precomputed in demo mode, no model cost). A stub answer is not used.
  useEffect(() => {
    if (!language || source !== "demo") return;
    compose.mutate(
      { alertId: DEMO_ALERT_ID, mode: "demo", languageCode: language.code, format, translator: "llm" },
      {
        onSuccess: (r) => {
          if (!isPlaceholderGate(r.final)) setText(r.final.candidateText);
        },
      },
    );
    verify.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refill only when the target changes
  }, [language?.code, format, source]);

  const prefillUnavailable = source === "demo" && compose.isSuccess && compose.data && isPlaceholderGate(compose.data.final);
  // Demo drafts are precomputed only for some languages and formats; elsewhere the server declines (no live generation).
  const noDemoDraft = source === "demo" && compose.error instanceof ApiClientError && compose.error.code === "budget_exhausted";
  const gate = verify.data && !isPlaceholderGate(verify.data) ? verify.data : null;
  const placeholder = verify.data ? isPlaceholderGate(verify.data) : false;
  const rateLimited = verify.error instanceof ApiClientError && verify.error.code === "rate_limited";
  const canCheck = Boolean(language && text.trim() && (source === "demo" || pasted.trim()));

  const run = () => {
    if (!language || !canCheck) return;
    verify.mutate({
      alertId: source === "demo" ? DEMO_ALERT_ID : null,
      sourceText: source === "paste" ? pasted.trim() : null,
      mode: source === "demo" ? "demo" : "live",
      languageCode: language.code,
      format,
      candidateText: text,
      runModelChecks: true,
    });
  };

  const applyBreak = (type: (typeof BREAKERS)[number]["type"]) => {
    if (!config) return;
    const r = breakIt(text, type, config, glossary, gate?.sourceFacts ?? (source === "demo" ? compose.data?.final.sourceFacts : null) ?? null, seed);
    setSeed((s) => s + 1);
    if (r.applied) {
      setText(r.text);
      verify.reset();
    }
    setBreakNote(r.applied ? `Changed: ${r.description}` : /^not applicable/i.test(r.description) ? r.description : `Not applicable: ${r.description}`);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 py-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Break it</h1>
        <p className="text-xs text-muted-foreground">
          Plant an error, press Check it, see if we catch it.
        </p>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">More details</summary>
          <p className="mt-1">
            Paste or edit any translation and see whether our checks catch the problem. Try removing a &apos;do not&apos; or flipping a direction.
          </p>
          <p className="mt-1">{NOT_STORED}</p>
        </details>
      </header>

      <section aria-labelledby="src-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 id="src-h" className="text-base font-semibold">Source</h2>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="source" checked={source === "demo"} onChange={() => setSource("demo")} />
            Hurricane Ida replay (demo alert)
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="source" checked={source === "paste"} onChange={() => setSource("paste")} />
            Paste English alert text
          </label>
        </div>
        {source === "demo" ? (
          <p className="rounded-md border border-border bg-background p-3 text-sm whitespace-pre-wrap">
            {alertQ.data?.alert.sourceText.composeSource ?? "Loading the demo alert…"}
          </p>
        ) : (
          <textarea
            aria-label="English alert text"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            maxLength={4000}
            rows={4}
            placeholder="Paste the English alert text the translation should match."
            className="block w-full rounded-md border border-border bg-background p-2 text-sm"
          />
        )}
        <div className="flex flex-wrap gap-4">
          <label className="text-sm">
            <span className="block font-medium">Language</span>
            <select
              value={language?.code ?? ""}
              onChange={(e) => setLang(e.target.value)}
              className="mt-1 h-9 rounded-md border border-border bg-background px-2 text-sm"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>{l.name}{l.nativeName ? ` (${l.nativeName})` : ""}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="block font-medium">Format</span>
            <select value={format} onChange={(e) => setFormat(e.target.value as Format)} className="mt-1 h-9 rounded-md border border-border bg-background px-2 text-sm">
              {FORMATS.map((f) => <option key={f.format} value={f.format}>{f.label}</option>)}
            </select>
          </label>
        </div>
        {langsQ.isError ? <ErrorState error={langsQ.error} title="Supported languages could not be loaded" /> : null}
      </section>

      {sourceGuard && source === "demo" && alertQ.data ? <AlertSourceGuard alert={alertQ.data.alert} data={sourceGuard} idPrefix="sg-check" /> : null}
      {sourceGuard && source === "paste" ? (
        <SourceGuardPanel key="paste" defaultShort="" shortOrigin="user" defaultFull={null} instructions={null} areaDesc={null} terms={sourceGuard.terms} idPrefix="sg-check" />
      ) : null}

      <section aria-labelledby="cand-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 id="cand-h" className="text-base font-semibold">Translation to check</h2>
        {compose.isPending ? <p className="text-sm text-muted-foreground">Loading the demo&apos;s checked translation…</p> : null}
        {noDemoDraft && !text ? (
          <LimitationNote>
            No precomputed demo draft for {language?.name ?? "this language"} in this format. Type or paste a translation to try.
          </LimitationNote>
        ) : null}
        {prefillUnavailable && !text ? (
          <LimitationNote>The demo&apos;s checked translation is not available yet (the server&apos;s checks are still being built). Type or paste a translation to try.</LimitationNote>
        ) : null}
        <textarea
          aria-label="Translated alert text"
          lang={language?.code}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            verify.reset();
            setBreakNote(null);
          }}
          maxLength={2000}
          rows={5}
          className="block w-full rounded-md border border-border bg-background p-2 text-base"
        />
        <BudgetBar count={count} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Plant an error">
          {BREAKERS.map((b) => (
            <button
              key={b.type}
              type="button"
              onClick={() => applyBreak(b.type)}
              disabled={!config || !text.trim()}
              className="h-8 rounded-md border border-border px-3 text-sm hover:bg-muted disabled:opacity-50"
            >
              {b.label}
            </button>
          ))}
        </div>
        {breakNote ? <p className="text-xs text-muted-foreground" aria-live="polite">{breakNote}</p> : null}
        <button
          type="button"
          onClick={run}
          disabled={!canCheck || verify.isPending}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
        >
          {verify.isPending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          Check it
        </button>
      </section>

      <section aria-labelledby="res-h" aria-live="polite" className="space-y-3">
        <h2 id="res-h" className="text-lg font-semibold">Result</h2>
        {rateLimited ? (
          <p role="alert" className="text-sm text-lm-warning">{RATE_LIMIT_MESSAGE}</p>
        ) : verify.isError ? (
          <ErrorState error={verify.error} title="The check could not run" />
        ) : null}
        {placeholder ? (
          <LimitationNote>Placeholder response: the server returned sample data, not a real check. No result is shown.</LimitationNote>
        ) : null}
        {gate ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <StatusPill status={gate.status} />
            </div>
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">More details</summary>
              <p className="tabular mt-1">
                Text hash {shortHash(gate.textHash)} · checker <ModelName id={gate.modelIds.verifier} />
              </p>
              {gate.status !== "passed_automated" && gate.rulesOnlyStatus !== gate.status ? (
                <p className="mt-1">Rules alone said: {COPY.statusLabels[gate.rulesOnlyStatus]}.</p>
              ) : null}
            </details>
            {modelChecksSkipped(gate) ? (
              <LimitationNote>The AI check was unavailable for this text, so only the rules ran. Treat the result as needing human review.</LimitationNote>
            ) : null}
            <CheckRows checks={gate.checks} />
            {gate.backTranslation ? (
              <figure className="space-y-1 rounded-md border border-border p-3">
                <figcaption className="text-xs font-semibold text-muted-foreground">Back-translation (English, machine)</figcaption>
                <p className="text-sm">{gate.backTranslation}</p>
              </figure>
            ) : null}
            <SecondReadingPanel key={`sr-${gate.textHash}`} text={gate.candidateText} languageCode={gate.languageCode} />
          </div>
        ) : !verify.data && !verify.isError ? (
          <p className="text-sm text-muted-foreground">No check has run yet.</p>
        ) : null}
      </section>
    </div>
  );
}
