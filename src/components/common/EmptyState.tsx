import { Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";

/**
 * A useful empty state: say what is missing and what to do next. `action` should be a real link or button.
 * `compact` fits inside panels and table bodies.
 */
export function EmptyState({
  title,
  children,
  action,
  icon: Icon = Inbox,
  compact = false,
  className,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center text-center",
        compact ? "gap-1.5 px-4 py-8" : "gap-2 rounded-xl border border-dashed border-hairline px-6 py-12",
        className,
      )}
    >
      <span className="flex size-9 items-center justify-center rounded-lg border border-hairline bg-well">
        <Icon aria-hidden className="size-4 text-steel" />
      </span>
      <p className="mt-1 text-[0.8125rem] font-medium text-ink">{title}</p>
      {children ? <div className="max-w-md text-[0.8125rem] leading-5 text-steel">{children}</div> : null}
      {action ? <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}
