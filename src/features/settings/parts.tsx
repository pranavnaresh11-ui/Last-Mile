import { StatusBadge } from "@/components/common/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";
import { SERVICE_STATUS, type ServiceRow, type ServiceState } from "./logic";

/** A group of rows under a small heading. Rows are separated by hairlines; no card. */
export function SettingsGroup({ title, description, badge, id, children, className }: { title: string; description?: React.ReactNode; badge?: React.ReactNode; id: string; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("border-b border-hairline py-5 last:border-b-0", className)}>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 id={id} className="text-[0.8125rem] font-medium text-ink">
          {title}
        </h3>
        {badge}
      </div>
      {description ? <p className="max-w-2xl text-xs leading-[1.125rem] text-steel">{description}</p> : null}
      <div className="mt-2 divide-y divide-hairline/70">{children}</div>
    </section>
  );
}

/** One setting: what it is on the left, its control or value on the right. Stacks on phones. */
export function SettingRow({ label, description, children, htmlFor, align = "center" }: { label: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode; htmlFor?: string; align?: "center" | "start" }) {
  const Label = htmlFor ? "label" : "p";
  return (
    <div className={cn("flex flex-col gap-x-6 gap-y-2 py-3 sm:flex-row sm:justify-between", align === "center" ? "sm:items-center" : "sm:items-start")}>
      <div className="min-w-0 sm:max-w-md">
        <Label htmlFor={htmlFor} className="block text-[0.8125rem] text-ink">
          {label}
        </Label>
        {description ? <p className="mt-0.5 text-xs leading-[1.125rem] text-steel">{description}</p> : null}
      </div>
      {children ? <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2 sm:justify-end">{children}</div> : null}
    </div>
  );
}

export function ServiceStatus({ state }: { state: ServiceState }) {
  if (state === "checking") {
    return (
      <span aria-busy="true">
        <Skeleton className="h-5 w-24" />
        <span className="sr-only">Checking</span>
      </span>
    );
  }
  const { kind, label } = SERVICE_STATUS[state];
  return <StatusBadge status={kind}>{label}</StatusBadge>;
}

/** A service or data source as a record: name, status, what the status means, and the facts the server reported. */
export function ServiceCard({ row, badge, children }: { row: ServiceRow; badge?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <article data-service={row.id} data-state={row.state} className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <div className="min-w-0">
          <h4 className="flex flex-wrap items-center gap-2 text-[0.8125rem] font-medium text-ink">
            {row.name} {badge}
          </h4>
          <p className="max-w-xl text-xs leading-[1.125rem] text-steel">{row.purpose}</p>
        </div>
        <ServiceStatus state={row.state} />
      </div>
      <p className="mt-2 max-w-2xl text-[0.8125rem] leading-5 text-ink">{row.summary}</p>
      {row.facts.length > 0 ? <FactList facts={row.facts} /> : null}
      {children}
    </article>
  );
}

export function FactList({ facts, className }: { facts: { label: string; value: React.ReactNode; mono?: boolean; title?: string }[]; className?: string }) {
  return (
    <dl className={cn("mt-2.5 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-[11rem_minmax(0,1fr)]", className)}>
      {facts.map((f) => (
        <div key={f.label} className="contents">
          <dt className="text-steel">{f.label}</dt>
          <dd title={f.title} className={cn("min-w-0 break-words text-ink", f.mono && "mono")}>
            {f.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A plain statement that something is not available, with the reason. Never styled as an integration. */
export function UnavailableRow({ name, reason, label = "Not built" }: { name: string; reason: string; label?: string }) {
  return (
    <div className="flex flex-col gap-x-6 gap-y-1.5 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 sm:max-w-xl">
        <p className="text-[0.8125rem] text-ink">{name}</p>
        <p className="mt-0.5 text-xs leading-[1.125rem] text-steel">{reason}</p>
      </div>
      <StatusBadge status="not_checked">{label}</StatusBadge>
    </div>
  );
}
