"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { type Format, type Glossary, type LanguageConfig } from "@/contracts";
import { countText } from "@/core/limits";
import { DemoBadge } from "@/components/common/DemoBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { PageBody, PageHeader } from "@/components/common/Page";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { CharCounter } from "@/components/message/CharCounter";
import { Button } from "@/components/ui/button";
import { useAlert, useCompose, useLanguages, useVerify } from "@/hooks/api";
import { ApiClientError } from "@/lib/client/api";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import { BREAKERS, breakIt, modelChecksSkipped, NOT_STORED, RATE_LIMIT_MESSAGE } from "@/features/check/logic";
import { isPlaceholderGate } from "@/features/studio/logic";
import { cn } from "cn";
import { GatePanel } from "./GatePanel";
import { FORMAT_LABEL } from "./logic";
import { SourceColumn } from "./SourceColumn";

const FORMATS: Format[] = ["wea360", "wea90", "sms", "radio", "flyer"];
const UNIT_WORD: Record<string, string> = { characters: "characters", segments: "SMS segments", seconds: "seconds (estimated)" };

/**
 * "Check any translation": the old /check page as a mode of Translation and verification. Paste or edit any
 * translation (of the Ida replay or of English text you paste), plant an error on purpose, and run the same
 * real /api/verify gate. Nothing typed here is stored, and nothing here can be exported.
 */
export function CheckWorkspace({ content }: { content: Record<string, { config: LanguageConfig | null; glossary: Glossary | null }> }) {
  const langsQ = useLanguages();
  const alertQ = useAlert(DEMO_INCIDENT_ID, "demo");
  const compose = useCompose();
  const verify = useVerify();
  const [source, setSource] = useState<"demo" | "paste">("demo");
  const [pasted, setPasted] = useState("");
  const [lang, setLang] = useState<string | null>(null);
  const [format, setFormat] = useState<Format>("wea360");
  const [text, setText] = useState("");
  const [breakNote, setBreakNote] = useState<string | null>(null);
  const [seed, setSeed] = useState(1);
  const resultRef = useRef<HTMLDivElement>(null);
  // Set once the person types: a late prefill answer must never overwrite their text.
  const typed = useRef(false);

  const languages = langsQ.data?.languages ?? [];
  const language = languages.find((l) => l.code === lang) ?? languages[0] ?? null;
  const config = language ? (content[language.code]?.config ?? null) : null;
  const glossary = language ? (content[language.code]?.glossary ?? null) : null;
  const count = useMemo(() => countText(text, format), [text, format]);

  // Prefill with the replay's stored draft for this language and format (no model cost). Never a stub answer.
  useEffect(() => {
    if (!language || source !== "demo") return;
    typed.current = false;
    compose.mutate(
      { alertId: DEMO_INCIDENT_ID, mode: "demo", languageCode: language.code, format, translator: "llm" },
      { onSuccess: (r) => (isPlaceholderGate(r.final) || typed.current ? undefined : setText(r.final.candidateText)) },
    );
    verify.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refill only when the target changes
  }, [language?.code, format, source]);

  // The result scrolls into view when it arrives (judge audit: the answer appeared below the fold).
  useEffect(() => {
    if (verify.data || verify.isError) resultRef.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [verify.data, verify.isError]);

  const noDemoDraft = source === "demo" && compose.error instanceof ApiClientError && compose.error.code === "budget_exhausted";
  const gate = verify.data ?? null;
  const placeholder = gate ? isPlaceholderGate(gate) : false;
  const rateLimited = verify.error instanceof ApiClientError && verify.error.code === "rate_limited";
  const canCheck = Boolean(language && text.trim() && (source === "demo" || pasted.trim()));

  const run = () => {
    if (!language || !canCheck) return;
    verify.mutate({
      alertId: source === "demo" ? DEMO_INCIDENT_ID : null,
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
    const r = breakIt(text, type, config, glossary, gate && !placeholder ? gate.sourceFacts : null, seed);
    setSeed((s) => s + 1);
    if (r.applied) {
      setText(r.text);
      verify.reset();
    }
    setBreakNote(r.applied ? `Seeded test, planted on purpose: ${r.description}` : /^not applicable/i.test(r.description) ? r.description : `Not applicable: ${r.description}`);
  };

  const alert = alertQ.data?.alert ?? null;

  return (
    <>
      <PageHeader
        eyebrow="Translation & verification"
        title="Check any translation"
        description="Paste or edit any translation and see whether the checks catch the problem. Try removing a “do not” or flipping a direction."
        badges={source === "demo" ? <DemoBadge /> : null}
        actions={
          <Link href={routes.translate(DEMO_INCIDENT_ID, { mode: "demo" })} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-hairline px-2.5 text-[0.8rem] font-medium text-ink hover:bg-well">
            <ArrowLeft aria-hidden className="size-3.5" /> Compose from an alert
          </Link>
        }
      />
      <PageBody width="full" className="pt-4">
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] xl:grid-cols-[17.5rem_minmax(0,1fr)_minmax(0,25rem)]">
          {/* LEFT: source */}
          <div className="order-3 min-w-0 space-y-4 lg:order-none lg:col-start-1 lg:row-start-1">
            <Panel aria-labelledby="src-h">
              <PanelHeader id="src-h" title="Source" description="The English text the translation must match." />
              <PanelBody className="space-y-3">
                <fieldset className="space-y-1.5 text-[0.8125rem]">
                  <legend className="sr-only">Source</legend>
                  <label className="flex items-center gap-2 text-ink">
                    <input type="radio" name="source" checked={source === "demo"} onChange={() => setSource("demo")} className="accent-[var(--lm-signal)]" />
                    Hurricane Ida replay
                  </label>
                  <label className="flex items-center gap-2 text-ink">
                    <input type="radio" name="source" checked={source === "paste"} onChange={() => setSource("paste")} className="accent-[var(--lm-signal)]" />
                    Paste English alert text
                  </label>
                </fieldset>
                {source === "paste" ? (
                  <textarea
                    aria-label="English alert text"
                    value={pasted}
                    onChange={(e) => {
                      setPasted(e.target.value);
                      verify.reset();
                    }}
                    maxLength={4000}
                    rows={6}
                    placeholder="Paste the English alert text the translation should match."
                    className="block w-full rounded-lg border border-hairline bg-canvas px-3 py-2 text-[0.8125rem] leading-5 text-ink placeholder:text-steel"
                  />
                ) : null}
              </PanelBody>
            </Panel>
            {source === "demo" ? (
              alert ? (
                <SourceColumn alert={alert} sourceText={alert.sourceText.composeSource} gate={gate && !placeholder ? gate : null} factsFrom={gate && !placeholder ? gate : null} demo />
              ) : (
                <p className="text-[0.8125rem] text-steel">Loading the replay…</p>
              )
            ) : null}
          </div>

          {/* CENTER: the text to check */}
          <div className="order-1 min-w-0 lg:order-none lg:col-start-1 lg:row-start-2 xl:col-start-2 xl:row-start-1">
            <Panel aria-labelledby="cand-h">
              <PanelHeader id="cand-h" title="Translation to check" description={NOT_STORED} />
              <PanelBody className="space-y-3.5">
                <div className="space-y-3">
                  <label className="block min-w-0 text-xs">
                    <span className="font-medium text-ink">Language</span>
                    <select value={language?.code ?? ""} onChange={(e) => setLang(e.target.value)} className="mt-1 h-8 w-full rounded-lg border border-hairline bg-well px-2 text-[0.8125rem] text-ink">
                      {languages.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name} ({l.nativeName})
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="min-w-0 text-xs">
                    <span className="font-medium text-ink" id="fmt-l">
                      Format
                    </span>
                    <div role="tablist" aria-labelledby="fmt-l" className="mt-1 flex flex-wrap gap-0.5 rounded-lg border border-hairline bg-well p-0.5">
                      {FORMATS.map((f) => (
                        <button
                          key={f}
                          type="button"
                          role="tab"
                          aria-selected={f === format}
                          title={FORMAT_LABEL[f].label}
                          onClick={() => setFormat(f)}
                          className={cn("h-6 shrink-0 rounded-md px-2 text-xs font-medium whitespace-nowrap", f === format ? "bg-panel text-ink shadow-[0_0_0_1px_var(--lm-hairline)]" : "text-steel hover:text-ink")}
                        >
                          {FORMAT_LABEL[f].label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                {langsQ.isError ? <ErrorState error={langsQ.error} title="Supported languages could not be loaded" /> : null}
                {compose.isPending ? <p className="text-xs text-steel">Loading the replay&apos;s stored draft…</p> : null}
                {noDemoDraft && !text ? <p className="text-xs text-steel">No stored replay draft for {language?.name ?? "this language"} in this format. Type or paste a translation to try.</p> : null}
                <textarea
                  aria-label="Translated alert text"
                  lang={language?.code}
                  value={text}
                  onChange={(e) => {
                    typed.current = true;
                    setText(e.target.value);
                    verify.reset();
                    setBreakNote(null);
                  }}
                  maxLength={2000}
                  rows={6}
                  className="block w-full resize-y rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-[0.9375rem] leading-[1.6] text-ink"
                />
                <CharCounter used={count.measured} limit={count.limit} unit={UNIT_WORD[count.unit] ?? count.unit} encoding={count.encoding === "UCS2" ? "UCS2" : undefined} />
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-ink">Plant an error (seeded test)</p>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Plant an error">
                    {BREAKERS.map((b) => (
                      <Button key={b.type} size="xs" variant="outline" onClick={() => applyBreak(b.type)} disabled={!config || !text.trim()}>
                        {b.label}
                      </Button>
                    ))}
                  </div>
                  {breakNote ? (
                    <p className="text-xs text-hazard" aria-live="polite">
                      {breakNote}
                    </p>
                  ) : null}
                </div>
                <Button onClick={run} disabled={!canCheck || verify.isPending}>
                  {verify.isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                  Check it
                </Button>
                {verify.isPending ? <p className="text-xs text-steel">Running deterministic rules and independent back-translation…</p> : null}
              </PanelBody>
            </Panel>
          </div>

          {/* RIGHT: result */}
          <div ref={resultRef} className="order-2 min-w-0 scroll-mt-4 space-y-3 lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1 xl:col-start-3 xl:row-span-1">
            {rateLimited ? (
              <p role="alert" className="rounded-lg border border-hazard/40 bg-hazard/[0.06] px-3 py-2 text-[0.8125rem] text-ink">
                {RATE_LIMIT_MESSAGE}
              </p>
            ) : verify.isError ? (
              <ErrorState error={verify.error} title="Verification could not finish" />
            ) : null}
            {gate && !placeholder && modelChecksSkipped(gate) ? (
              <p className="rounded-lg border border-hazard/40 bg-hazard/[0.06] px-3 py-2 text-xs leading-[1.125rem] text-ink">
                The AI check was unavailable for this text, so only the rules ran. Treat the result as needing human review.
              </p>
            ) : null}
            <GatePanel
              key={gate?.textHash ?? "none"}
              gate={gate}
              placeholder={placeholder}
              languageName={language?.name ?? "this language"}
              headingId="check-res-h"
              title="Result"
              emptyText="No check has run yet."
            />
          </div>
        </div>
      </PageBody>
    </>
  );
}
