import Link from "next/link";
import { PlannedTag } from "@/components/common/PlannedTag";
import { LIVE_BUILT, PLANNED } from "@/features/overview/planned";

export const metadata = { title: "Planned · Last Mile" };

export default function PlannedPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Planned</h1>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Only capabilities we have not built yet remain listed below.</summary>
          <p className="mt-1">Nothing on this page is a fake button.</p>
        </details>
      </header>

      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {PLANNED.map((p) => (
          <li key={p.name} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:gap-3">
            <PlannedTag className="shrink-0 self-start" />
            <p className="text-sm">
              <span className="font-medium">{p.name}.</span> {p.line}
            </p>
          </li>
        ))}
      </ul>

      <section aria-labelledby="now-live-h" className="space-y-2">
        <h2 id="now-live-h" className="text-base font-semibold">
          Completed and live
        </h2>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Previously planned capabilities now built and active</summary>
          <p className="mt-1">
            Plus overlapping alerts, tract uncertainty map, NY age/disability measures, rules-only SourceGuard, session timeline,
            flyer studio, more exports, and local acknowledgement links inside the alert and Studio workflows.
          </p>
        </details>
        <ul className="grid gap-2 sm:grid-cols-2">
          {LIVE_BUILT.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="block rounded-lg border border-border bg-card p-3 hover:border-lm-accent/60 hover:bg-muted/40"
              >
                <span className="block text-sm font-medium text-foreground">{item.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{item.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
