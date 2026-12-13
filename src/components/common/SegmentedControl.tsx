"use client";

import { cn } from "cn";

export interface SegmentOption<T extends string> {
  value: T;
  label: React.ReactNode;
  /** Count or hint shown after the label in Geist Mono. */
  count?: number | string;
  disabled?: boolean;
}

/**
 * A small set of mutually exclusive choices (filters, view modes, 90/360 character mode).
 * Radio semantics: arrow keys move, the group has a label. For page-level sections use Tabs instead.
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "sm",
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  /** Accessible name for the group. */
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const move = (dir: 1 | -1) => {
    const enabled = options.filter((o) => !o.disabled);
    const i = enabled.findIndex((o) => o.value === value);
    const next = enabled[(i + dir + enabled.length) % enabled.length];
    if (next) onChange(next.value);
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-hairline bg-well p-0.5", className)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          move(1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 font-medium whitespace-nowrap outline-offset-0 disabled:opacity-50",
              size === "sm" ? "h-6 text-xs" : "h-7 text-[0.8125rem]",
              active ? "bg-panel text-ink shadow-[0_0_0_1px_var(--lm-hairline)]" : "text-steel hover:text-ink",
            )}
          >
            {o.label}
            {o.count !== undefined ? <span className="mono text-[0.6875rem] text-steel">{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
