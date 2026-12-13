import { cn } from "cn";

/**
 * Page scaffolding for every screen inside the shell.
 *
 *   <Page>
 *     <PageHeader title="Incident Command" description="..." actions={...} />
 *     <PageBody>...</PageBody>
 *   </Page>
 *
 * The shell's <main> scrolls; Page fills it. Use <PageBody width="full" padded={false}> for
 * full-bleed workspaces (map, design canvas) and "reading" for long-form text.
 */
export function Page({ className, children, fill = false }: { className?: string; children: React.ReactNode; /** Fill the viewport height (map, editor). */ fill?: boolean }) {
  return <div className={cn("flex min-h-full flex-col", fill && "h-full", className)}>{children}</div>;
}

const WIDTH = {
  content: "max-w-content",
  reading: "max-w-reading",
  full: "max-w-none",
} as const;

export function PageBody({
  width = "content",
  padded = true,
  className,
  children,
}: {
  width?: keyof typeof WIDTH;
  padded?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("w-full flex-1", WIDTH[width], padded && "px-4 py-5 sm:px-6 sm:py-6", className)}>{children}</div>;
}

export interface PageHeaderProps {
  /** Rendered as the page's only h1. */
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Small label above the title, e.g. the incident's hazard. */
  eyebrow?: React.ReactNode;
  /** Badges after the title: DemoBadge, StatusBadge. */
  badges?: React.ReactNode;
  /** Metadata row under the description: use <PageMeta> items. */
  meta?: React.ReactNode;
  /** Right-aligned actions. */
  actions?: React.ReactNode;
  /** Tabs or filters attached to the bottom edge of the header. */
  children?: React.ReactNode;
  className?: string;
}

/** Compact header: title, one line of description, metadata, actions. One h1 per page lives here. */
export function PageHeader({ title, description, eyebrow, badges, meta, actions, children, className }: PageHeaderProps) {
  return (
    <header className={cn("border-b border-hairline", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-4 pt-5 pb-4 sm:px-6">
        <div className="min-w-0 space-y-1.5">
          {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="text-lg leading-6 font-semibold tracking-[-0.01em] text-ink">{title}</h1>
            {badges}
          </div>
          {description ? <p className="max-w-reading text-[0.8125rem] leading-5 text-steel">{description}</p> : null}
          {meta ? <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-0.5 text-xs text-steel">{meta}</dl> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children ? <div className="px-4 sm:px-6">{children}</div> : null}
    </header>
  );
}

/** One label/value pair in a PageHeader meta row. Set mono for ids and timestamps. */
export function PageMeta({ label, children, mono = false }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-steel/80">{label}</dt>
      <dd className={cn("text-ink", mono && "mono text-[0.6875rem]")}>{children}</dd>
    </div>
  );
}
