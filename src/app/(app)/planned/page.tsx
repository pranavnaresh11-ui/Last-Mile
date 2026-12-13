import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { PlannedTag } from "@/components/common/PlannedTag";
import { PLANNED } from "@/features/overview/planned";

export const metadata: Metadata = { title: "Planned" };

export default function PlannedPage() {
  return (
    <PageBody width="reading" className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Planned</h1>
      <p className="text-sm text-muted-foreground">Features we have not built. Nothing on this page works yet.</p>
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
    </PageBody>
  );
}
