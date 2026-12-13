import { PlannedTag } from "@/components/common/PlannedTag";
import { PLANNED } from "@/features/overview/planned";

export default function PlannedPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Planned</h1>
      <p className="text-sm text-muted-foreground">
        Capabilities (or server/multi-user parts of capabilities) we have not built yet. Nothing on this page is a fake button.
      </p>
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
    </div>
  );
}
