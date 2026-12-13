import { cn } from "cn";

/**
 * How a draft would look on a phone. Graphite device, Off-White message text.
 * Always labeled UNOFFICIAL DRAFT (or SIMULATED): Last Mile never sends alerts.
 *
 * `text` is what fits; `overflow` is what a phone would cut off (compute both with truncateToLimit from
 * @/core/limits). Set `lang` to the draft's language code so screen readers and fonts switch correctly.
 */
export function MessagePreview({
  text,
  overflow,
  lang,
  dir,
  label = "Message preview",
  heading = "Emergency alert",
  draftLabel = "UNOFFICIAL DRAFT",
  simulated = false,
  footer,
  className,
}: {
  text: string;
  overflow?: string;
  lang?: string;
  dir?: "ltr" | "rtl" | "auto";
  /** Accessible name of the figure. */
  label?: string;
  heading?: string;
  draftLabel?: string;
  /** Preparedness scenarios: adds a dashed outline and the SIMULATED label. */
  simulated?: boolean;
  /** Caption content under the device, e.g. a CharCounter. */
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <figure aria-label={label} className={cn("mx-auto w-full max-w-[18.5rem]", className)}>
      <div className={cn("rounded-[1.75rem] border bg-well p-2.5", simulated ? "border-dashed border-steel/60" : "border-hairline")}>
        <div aria-hidden className="mx-auto mb-2.5 h-1 w-12 rounded-full bg-hairline" />
        <div className="min-h-44 rounded-[1.125rem] border border-hairline bg-canvas p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.6875rem] font-semibold tracking-[0.08em] text-steel uppercase">{heading}</p>
            <span className="rounded-[4px] border border-hazard/45 bg-hazard/10 px-1 text-[0.6875rem] leading-4 font-semibold tracking-[0.06em] whitespace-nowrap text-hazard">
              {simulated ? "SIMULATED" : draftLabel}
            </span>
          </div>
          {text ? (
            <p lang={lang} dir={dir} className="mt-2 text-sm leading-[1.45] break-words whitespace-pre-wrap text-ink">
              {text}
            </p>
          ) : (
            <p className="mt-2 text-sm leading-[1.45] text-steel">No text yet.</p>
          )}
          {overflow ? (
            <>
              <div role="separator" aria-label="Cut-off point" className="my-2 border-t border-dashed border-crimson" />
              <p lang={lang} dir={dir} className="text-sm leading-[1.45] break-words whitespace-pre-wrap text-steel line-through decoration-crimson/70">
                {overflow}
              </p>
            </>
          ) : null}
        </div>
      </div>
      {overflow || footer ? (
        <figcaption className="mt-2 space-y-1.5">
          {overflow ? <p className="text-center text-xs font-medium text-crimson">A phone would cut this off.</p> : null}
          {footer}
        </figcaption>
      ) : null}
    </figure>
  );
}
