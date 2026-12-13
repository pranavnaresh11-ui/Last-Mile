"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { COPY, type Format, type GateResult, type Glossary, type LanguageConfig } from "@/contracts";
import { ErrorState } from "@/components/common/ErrorState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { StatusPill } from "@/components/common/StatusPill";
import { useVerify } from "@/hooks/api";
import { isPlaceholderGate } from "@/features/studio/logic";
import { CheckRows } from "./CheckRows";
import { seedNaiveError } from "./logic";

/**
 * Plants one error (remove_negation, else reverse_direction) into the text that passed, sends it to the
 * real /api/verify, and shows both side by side (B-007). The left column is always labeled as a seeded test.
 */
export function NaiveVsVerified({
  passed,
  config,
  glossary,
  mode,
  alertId,
  format,
}: {
  passed: GateResult | null;
  config: LanguageConfig | null;
  glossary: Glossary | null;
  mode: "live" | "demo";
  alertId: string;
  format: Format;
}) {
  const [on, setOn] = useState(false);
  const verify = useVerify();
  const ready = passed !== null && passed.status === "passed_automated" && !isPlaceholderGate(passed) && config !== null;
  const seeded = ready && config ? seedNaiveError(passed.candidateText, config, glossary, passed.sourceFacts) : null;

  const toggle = () => {
    const next = !on;
    setOn(next);
    if (next && seeded && passed) {
      verify.mutate({
        alertId,
        sourceText: null,
        mode,
        languageCode: passed.languageCode,
        format,
        candidateText: seeded.text,
        runModelChecks: true,
      });
    }
  };

  const seededGate = verify.data;
  const seededPlaceholder = seededGate ? isPlaceholderGate(seededGate) : false;

  return (
    <section aria-labelledby="naive-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="naive-h" className="text-base font-semibold">Naive vs. verified</h3>
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" role="switch" checked={on} onChange={toggle} disabled={!ready || !seeded} className="size-4 accent-[var(--lm-accent)]" />
          Show what a single planted error looks like
        </label>
      </div>
      {!ready ? (
        <p className="text-sm text-muted-foreground">Available once a text has passed automated checks on the server.</p>
      ) : !seeded ? (
        <p className="text-sm text-muted-foreground">
          No sourced negation word or direction word appears in this text, so no seeded error can be planted.
        </p>
      ) : null}

      {on && seeded && passed ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-md border-2 border-dashed border-lm-severity/60 p-3">
            <p className="text-xs font-semibold text-lm-severity">{COPY.seededLabel}</p>
            <p className="text-xs text-muted-foreground">{seeded.description}</p>
            <p lang={passed.languageCode} className="rounded bg-lm-raised p-2 text-sm whitespace-pre-wrap">{seeded.text}</p>
            <div aria-live="polite" className="space-y-2">
            {verify.isPending ? (
              <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 aria-hidden className="size-4 animate-spin" /> Running the real checks on the seeded text…
              </p>
            ) : verify.isError ? (
              <ErrorState error={verify.error} title="The check could not run" />
            ) : seededGate && seededPlaceholder ? (
              <LimitationNote>Placeholder response: the server returned sample data, not a real check, so no result is shown.</LimitationNote>
            ) : seededGate ? (
              <>
                <StatusPill status={seededGate.status} />
                <CheckRows checks={seededGate.checks.filter((c) => c.status === "fail" || c.status === "warn")} compact />
              </>
            ) : null}
            </div>
          </div>
          <div className="space-y-2 rounded-md border border-lm-pass/50 p-3">
            <p className="text-xs font-semibold text-lm-pass">Verified text</p>
            <p className="text-xs text-muted-foreground">The text exactly as it passed.</p>
            <p lang={passed.languageCode} className="rounded bg-lm-raised p-2 text-sm whitespace-pre-wrap">{passed.candidateText}</p>
            <StatusPill status={passed.status} />
          </div>
        </div>
      ) : null}
    </section>
  );
}
