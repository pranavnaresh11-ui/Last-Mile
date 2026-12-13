import type { AlertDetail } from "@/contracts";

const ORIGIN_LABEL: Record<AlertDetail["sourceTextOrigin"], string> = {
  CMAMlongtext: "Long phone-alert text from the National Weather Service",
  CMAMtext: "Short phone-alert text from the National Weather Service",
  "headline+instruction": "Headline plus instructions from the National Weather Service alert",
  "headline+description": "Headline plus the start of the description from the National Weather Service alert (it has no instructions)",
  demo: "Verbatim text from the archived warning (historical replay)",
};

export function SourceTextPanel({ alert }: { alert: AlertDetail }) {
  return (
    <section aria-labelledby="src-h" className="space-y-2 rounded-lg border border-border bg-card p-4">
      <h2 id="src-h" className="text-base font-semibold">Original English text</h2>
      <p className="text-xs text-muted-foreground">{ORIGIN_LABEL[alert.sourceTextOrigin] ?? alert.sourceTextOrigin}. This is the text every translation is checked against.</p>
      <blockquote className="rounded-md border-l-4 border-lm-accent bg-lm-raised p-3 text-sm whitespace-pre-wrap">{alert.sourceText.composeSource}</blockquote>
      {alert.sourceText.description ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Full alert description</summary>
          <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{alert.sourceText.description}</p>
        </details>
      ) : null}
    </section>
  );
}
