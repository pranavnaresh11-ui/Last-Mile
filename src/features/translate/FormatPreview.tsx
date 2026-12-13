"use client";

import { Radio as RadioIcon } from "lucide-react";
import type { CharCount, Format } from "@/contracts";
import { truncateToLimit } from "@/core/limits";
import { MessagePreview } from "@/components/message/MessagePreview";
import { ReadAloud } from "@/features/studio/ReadAloud";
import { cn } from "cn";

/**
 * What the draft looks like in its channel. Phone formats get a handset with the exact cut-off; radio gets a
 * read-aloud script card (a phone would be the wrong picture); the flyer gets a sheet. Always UNOFFICIAL DRAFT.
 */
export function FormatPreview({
  text,
  format,
  lang,
  languageName,
  ttsLang,
  count,
  className,
}: {
  text: string;
  format: Format;
  lang: string;
  languageName: string;
  ttsLang: string | null;
  count: CharCount;
  className?: string;
}) {
  const { kept, cut } = truncateToLimit(text, format);

  if (format === "radio") {
    const over = count.limit !== null && count.measured > count.limit;
    return (
      <figure aria-label="Radio script" className={cn("mx-auto w-full max-w-md", className)}>
        <div className="rounded-xl border border-hairline bg-well">
          <div className="flex items-center justify-between gap-2 border-b border-hairline px-3.5 py-2">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.08em] text-steel uppercase">
              <RadioIcon aria-hidden className="size-3.5" /> Read-aloud script
            </p>
            <span className="rounded-[4px] border border-hazard/45 bg-hazard/10 px-1 text-[0.6875rem] leading-4 font-semibold tracking-[0.06em] whitespace-nowrap text-hazard">UNOFFICIAL DRAFT</span>
          </div>
          <div className="px-3.5 py-3">
            {kept ? (
              <p lang={lang} className="text-base leading-[1.7] break-words whitespace-pre-wrap text-ink">
                {kept}
              </p>
            ) : (
              <p className="text-sm text-steel">No script yet.</p>
            )}
            {cut ? (
              <>
                <div role="separator" aria-label="30 second mark" className="my-2.5 border-t border-dashed border-crimson" />
                <p lang={lang} className="text-base leading-[1.7] break-words whitespace-pre-wrap text-steel line-through decoration-crimson/70">
                  {cut}
                </p>
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-3.5 py-2">
            <p className={cn("mono text-xs", over ? "text-crimson" : "text-ink")}>
              {count.measured}
              <span className="text-steel"> / {count.limit} s estimated</span>
            </p>
            <p className="mono text-[0.6875rem] text-steel">{count.words} words</p>
          </div>
        </div>
        <figcaption className="mt-2.5 space-y-1.5">
          {cut ? <p className="text-xs font-medium text-crimson">The script runs past about 30 seconds: the struck-through part would not fit.</p> : null}
          <ReadAloud text={text} ttsLang={ttsLang} languageName={languageName} />
        </figcaption>
      </figure>
    );
  }

  if (format === "flyer") {
    return (
      <figure aria-label="Flyer text" className={cn("mx-auto w-full max-w-sm", className)}>
        <div className="rounded-lg border border-hairline bg-well p-2.5">
          <div className="min-h-64 rounded-[6px] border border-hairline bg-canvas px-5 py-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[0.6875rem] font-semibold tracking-[0.08em] text-steel uppercase">Flyer text</p>
              <span className="rounded-[4px] border border-hazard/45 bg-hazard/10 px-1 text-[0.6875rem] leading-4 font-semibold tracking-[0.06em] whitespace-nowrap text-hazard">UNOFFICIAL DRAFT</span>
            </div>
            {kept ? (
              <p lang={lang} className="mt-3 text-lg leading-[1.5] font-medium break-words whitespace-pre-wrap text-ink">
                {kept}
              </p>
            ) : (
              <p className="mt-3 text-sm text-steel">No text yet.</p>
            )}
            {cut ? (
              <>
                <div role="separator" aria-label="Cut-off point" className="my-2.5 border-t border-dashed border-crimson" />
                <p lang={lang} className="text-lg leading-[1.5] break-words whitespace-pre-wrap text-steel line-through decoration-crimson/70">
                  {cut}
                </p>
              </>
            ) : null}
          </div>
        </div>
        {cut ? <figcaption className="mt-2 text-center text-xs font-medium text-crimson">Longer than the 600 characters we allow for a one-page flyer.</figcaption> : null}
      </figure>
    );
  }

  return (
    <MessagePreview
      label="Phone preview"
      text={kept}
      overflow={cut || undefined}
      lang={lang}
      heading={format === "sms" ? "Text message" : "Emergency alert"}
      className={className}
    />
  );
}
