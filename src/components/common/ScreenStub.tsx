import Link from "next/link";
import { ArrowRight, Hammer } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { Page, PageBody, PageHeader } from "@/components/common/Page";

export interface StubLink {
  href: string;
  label: string;
  /** What the person gets there today. */
  note: string;
}

/**
 * The honest placeholder for a screen whose builder has not landed yet. It says so, promises nothing,
 * and points at the parts of the product that work today. Replace the whole page body when you build the screen.
 */
export function ScreenStub({ title, description, working }: { title: string; description: string; working: StubLink[] }) {
  return (
    <Page>
      <PageHeader title={title} description={description} />
      <PageBody width="reading" className="space-y-6">
        <EmptyState title="This screen is being built" icon={Hammer}>
          Nothing here works yet, and no sample results are shown in its place.
        </EmptyState>
        {working.length > 0 ? (
          <section aria-labelledby="stub-working" className="space-y-2">
            <h2 id="stub-working" className="eyebrow">
              Working today
            </h2>
            <ul className="divide-y divide-hairline rounded-xl border border-hairline bg-panel">
              {working.map((w) => (
                <li key={w.href}>
                  <Link href={w.href} className="group flex items-center justify-between gap-4 px-4 py-3 hover:bg-well/60">
                    <span className="min-w-0">
                      <span className="block text-[0.8125rem] font-medium text-ink">{w.label}</span>
                      <span className="block text-xs text-steel">{w.note}</span>
                    </span>
                    <ArrowRight aria-hidden className="size-4 shrink-0 text-steel transition-transform duration-fast group-hover:translate-x-0.5 group-hover:text-ink" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </PageBody>
    </Page>
  );
}
