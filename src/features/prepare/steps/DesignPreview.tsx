"use client";

import { useState } from "react";
import type { Format } from "@/contracts";
import { countText, truncateToLimit } from "@/core/limits";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { MessagePreview } from "@/components/message/MessagePreview";
import { ReadAloud } from "@/features/studio/ReadAloud";
import { hazardLabel, type HazardKey } from "../config";
import { DRAFT_STATUS_LABEL, type DraftStatus } from "../logic";

export type PreviewKind = "phone" | "radio" | "flyer";

export const previewFor = (format: Format): PreviewKind => (format === "radio" ? "radio" : format === "flyer" ? "flyer" : "phone");

const PREVIEW_OPTIONS: { value: PreviewKind; label: string }[] = [
  { value: "phone", label: "Phone alert" },
  { value: "radio", label: "Radio script" },
  { value: "flyer", label: "Flyer" },
];

function Watermark() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
      <span className="-rotate-[24deg] text-[2.75rem] font-semibold tracking-[0.2em] whitespace-nowrap text-ink/[0.045] uppercase select-none">Simulated</span>
    </span>
  );
}

/**
 * How the simulated draft would look as a phone alert, a radio script or a flyer. Every design carries
 * the SIMULATED label and none of them can be downloaded: a simulation never leaves this screen as an alert.
 */
export function DesignPreview({
  text,
  format,
  lang,
  languageName,
  ttsLang,
  hazard,
  areaName,
  status,
}: {
  text: string;
  format: Format;
  lang: string;
  languageName: string;
  ttsLang: string | null;
  hazard: HazardKey;
  areaName: string;
  status: DraftStatus;
}) {
  const [chosen, setChosen] = useState<{ format: Format; kind: PreviewKind } | null>(null);
  // The preview follows the format tab until the person picks a design for that format.
  const kind = chosen && chosen.format === format ? chosen.kind : previewFor(format);
  const phoneFormat: Format = format === "wea90" || format === "sms" ? format : "wea360";
  const { kept, cut } = truncateToLimit(text, phoneFormat);
  const radio = countText(text, "radio");

  return (
    <div className="space-y-3">
      <SegmentedControl label="Design" value={kind} onChange={(k) => setChosen({ format, kind: k })} options={PREVIEW_OPTIONS} />
      {kind === "phone" ? (
        <MessagePreview text={kept} overflow={cut || undefined} lang={lang} simulated label="Phone preview" heading="Emergency alert" />
      ) : kind === "radio" ? (
        <figure aria-label="Radio script preview" className="relative overflow-hidden rounded-xl border border-dashed border-steel/60 bg-well/60 p-4">
          <Watermark />
          <figcaption className="flex flex-wrap items-center justify-between gap-2">
            <span className="eyebrow">Radio script · {languageName}</span>
            <span className="rounded-[4px] border border-hazard/45 bg-hazard/10 px-1 text-[0.6875rem] leading-4 font-semibold tracking-[0.06em] text-hazard">SIMULATED</span>
          </figcaption>
          {text.trim() ? (
            <p lang={lang} className="relative mt-3 text-base leading-7 whitespace-pre-wrap text-ink">
              {text}
            </p>
          ) : (
            <p className="relative mt-3 text-[0.8125rem] text-steel">No text yet.</p>
          )}
          <p className="mono relative mt-3 border-t border-hairline pt-2 text-[0.6875rem] text-steel">
            about {Math.round(radio.measured)} s read aloud (estimated){radio.limit !== null ? ` · target ${radio.limit} s` : ""} · {radio.words} words
          </p>
          <div className="relative mt-2">
            <ReadAloud text={text} ttsLang={ttsLang} languageName={languageName} />
          </div>
        </figure>
      ) : (
        <figure aria-label="Flyer preview" className="mx-auto w-full max-w-[19rem]">
          <div className="relative flex aspect-[8.5/11] flex-col overflow-hidden rounded-lg border border-dashed border-steel/60 bg-canvas">
            <Watermark />
            <div className="relative flex items-center justify-between gap-2 border-b border-hairline bg-well px-3 py-2">
              <span className="text-[0.6875rem] font-semibold tracking-[0.08em] text-ink uppercase">{hazardLabel(hazard)}</span>
              <span className="rounded-[4px] border border-hazard/45 bg-hazard/10 px-1 text-[0.6875rem] leading-4 font-semibold tracking-[0.06em] text-hazard">SIMULATED</span>
            </div>
            <div className="relative min-h-0 flex-1 overflow-hidden px-3 py-3">
              <p className="mono text-[0.6875rem] text-steel">{areaName || "Area not named"}</p>
              {text.trim() ? (
                <p lang={lang} className="mt-2 text-[0.9375rem] leading-[1.45] font-medium break-words whitespace-pre-wrap text-ink">
                  {text}
                </p>
              ) : (
                <p className="mt-2 text-[0.8125rem] text-steel">No text yet.</p>
              )}
            </div>
            <div className="relative border-t border-hairline px-3 py-2 text-[0.6875rem] leading-4 text-steel">
              <p>Practice design. Not a real warning. {DRAFT_STATUS_LABEL[status]}.</p>
            </div>
          </div>
        </figure>
      )}
      <p className="text-xs leading-4 text-steel">
        Design previews show the draft as it is typed. They cannot be downloaded from a simulation.
      </p>
    </div>
  );
}
