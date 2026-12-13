import type { Format } from "@/contracts";
import { truncateToLimit } from "@/core/limits";

/** Shows exactly what fits; the rest after a red line, struck through (spec 16.5.2). */
export function PhonePreview({ text, format, lang }: { text: string; format: Format; lang?: string }) {
  const { kept, cut } = truncateToLimit(text, format);
  return (
    <figure aria-label="Phone preview" className="mx-auto w-full max-w-[300px]">
      <div className="rounded-[2rem] border-4 border-zinc-700 bg-zinc-950 p-3 shadow-lg">
        <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-zinc-700" aria-hidden />
        <div className="min-h-48 rounded-xl bg-zinc-100 p-3 text-zinc-900">
          <p className="text-[0.7rem] font-bold tracking-wide text-zinc-600 uppercase">Emergency alert</p>
          {kept ? (
            <p lang={lang} className="mt-1 text-sm leading-snug break-words whitespace-pre-wrap">{kept}</p>
          ) : (
            <p className="mt-1 text-sm leading-snug text-zinc-600">No text yet.</p>
          )}
          {cut ? (
            <>
              <div className="my-2 border-t-2 border-red-600" role="separator" />
              <p lang={lang} className="text-sm leading-snug break-words whitespace-pre-wrap text-zinc-600 line-through decoration-red-600">{cut}</p>
            </>
          ) : null}
        </div>
      </div>
      {cut ? <figcaption className="mt-2 text-center text-sm font-medium text-lm-severity">A phone would cut this off.</figcaption> : null}
    </figure>
  );
}
