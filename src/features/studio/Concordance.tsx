"use client";

import { Loader2 } from "lucide-react";
import type { AlertSummary, Format, LanguageConfig } from "@/contracts";
import type { FccTemplate } from "@/core/fcc/fill";
import { ErrorState } from "@/components/common/ErrorState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { StatusPill } from "@/components/common/StatusPill";
import { useVerify } from "@/hooks/api";
import { CheckRows } from "@/features/verification/CheckRows";
import { officialTranslation, wordOverlap } from "./officialTemplate";
import { isPlaceholderGate, shortHash } from "./logic";

/**
 * B-017: when the FCC has a human translation for this alert type and language, show it beside the
 * candidate and let the user run the same gate on it. Rendered only for such pairs.
 */
export function Concordance({
  templates,
  alert,
  mode,
  languageCode,
  languageName,
  config,
  format,
  candidate,
}: {
  templates: FccTemplate[];
  alert: Pick<AlertSummary, "id" | "alertTypeKey" | "senderName" | "areaDesc" | "expires">;
  mode: "live" | "demo";
  languageCode: string;
  languageName: string;
  config: LanguageConfig | null;
  format: Format;
  candidate: string;
}) {
  const verify = useVerify();
  const official = officialTranslation(templates, alert, languageCode);
  if (!official) return null;
  const overlap = candidate.trim() ? wordOverlap(official.text, candidate, config) : null;
  const result = verify.data;
  const placeholder = result ? isPlaceholderGate(result) : false;
  const tooLong = official.text.length > 2000;

  return (
    <section aria-labelledby="fcc-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
      <h2 id="fcc-h" className="text-base font-semibold">Official FCC human translation</h2>
      <p className="text-xs text-muted-foreground">
        The FCC&apos;s {languageName} template for &ldquo;{official.template.fccTitle}&rdquo;, filled with this alert&apos;s sender, area and expiry.
        It is shown beside your draft for comparison and was written by human translators.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="space-y-1">
          <figcaption className="text-xs font-medium text-muted-foreground">Official FCC translation</figcaption>
          <p lang={languageCode} className="rounded-md border border-border bg-background p-3 text-sm whitespace-pre-wrap">{official.text}</p>
        </figure>
        <figure className="space-y-1">
          <figcaption className="text-xs font-medium text-muted-foreground">Your draft</figcaption>
          <p lang={languageCode} className="rounded-md border border-border bg-background p-3 text-sm whitespace-pre-wrap">
            {candidate.trim() || <span className="text-muted-foreground">No draft yet.</span>}
          </p>
        </figure>
      </div>
      {overlap && overlap.share !== null ? (
        <p className="text-xs text-muted-foreground">
          Words shared with the official translation: {overlap.shared} of {overlap.total} ({Math.floor(overlap.share * 100)}%). A rough reading aid, not a check:
          different wording can still be correct.
        </p>
      ) : null}
      <button
        type="button"
        disabled={verify.isPending || tooLong}
        onClick={() =>
          verify.mutate({ alertId: alert.id, sourceText: null, mode, languageCode, format, candidateText: official.text, runModelChecks: true })
        }
        className="inline-flex h-8 items-center gap-2 rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-60"
      >
        {verify.isPending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
        Check the official translation with the same gate
      </button>
      {tooLong ? <LimitationNote>The official text is longer than the checker accepts (2,000 characters).</LimitationNote> : null}
      {verify.isError ? <ErrorState error={verify.error} title="The check could not run" /> : null}
      {result && placeholder ? (
        <LimitationNote>Placeholder response: the server returned sample data, not a real check. No result is shown.</LimitationNote>
      ) : null}
      <div aria-live="polite">
      {result && !placeholder ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <StatusPill status={result.status} />
            <span className="tabular text-xs text-muted-foreground">Text hash {shortHash(result.textHash)}</span>
          </div>
          <CheckRows checks={result.checks} compact />
        </div>
      ) : null}
      </div>
    </section>
  );
}
