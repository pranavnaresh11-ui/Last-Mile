import { cn } from "cn";

type HeadingTag = "h2" | "h3" | "h4";

/**
 * An elevated surface (Charcoal Slate, hairline border, 10px radius). Use it for things that are
 * objects on the page: an inspector, a table, a preview. Do not wrap every section in one:
 * prefer <Section> (heading + whitespace) for plain content groups.
 */
export function Panel({ className, children, ...props }: React.ComponentProps<"section">) {
  return (
    <section data-slot="panel" className={cn("flex min-w-0 flex-col rounded-xl border border-hairline bg-panel", className)} {...props}>
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  description,
  actions,
  badges,
  as: Tag = "h2",
  id,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  badges?: React.ReactNode;
  /** Heading level: keep the page outline in order (h1 > h2 > h3). */
  as?: HeadingTag;
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-hairline px-4 py-2.5", className)}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Tag id={id} className="text-[0.9375rem] leading-5 font-semibold text-ink">
            {title}
          </Tag>
          {badges}
        </div>
        {description ? <p className="text-xs leading-4 text-steel">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </div>
  );
}

export function PanelBody({ className, flush = false, ...props }: React.ComponentProps<"div"> & { /** No padding: for tables and lists that run edge to edge. */ flush?: boolean }) {
  return <div className={cn("min-w-0 flex-1", !flush && "p-4", className)} {...props} />;
}

export function PanelFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-4 py-2 text-xs text-steel", className)} {...props} />;
}

/** A plain content group: heading, optional actions, hairline. No card. */
export function Section({
  title,
  description,
  actions,
  as: Tag = "h2",
  id,
  className,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  as?: HeadingTag;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-hairline pb-2">
        <div className="min-w-0">
          <Tag id={id} className="text-[0.9375rem] leading-5 font-semibold text-ink">
            {title}
          </Tag>
          {description ? <p className="text-xs leading-4 text-steel">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Label/value rows for detail panels (Stripe-style record). */
export function DetailList({ className, ...props }: React.ComponentProps<"dl">) {
  return <dl className={cn("divide-y divide-hairline text-[0.8125rem]", className)} {...props} />;
}

export function DetailRow({ label, children, mono = false }: { label: React.ReactNode; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-steel">{label}</dt>
      <dd className={cn("min-w-0 text-right break-words text-ink", mono && "mono text-xs")}>{children}</dd>
    </div>
  );
}
