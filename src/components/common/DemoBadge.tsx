import { cn } from "cn";

/**
 * The DEMO DATA label. Put it next to anything that comes from src/demo/** (sample organization, people,
 * notifications, review assignments, activity) and next to the Hurricane Ida replay.
 * Signal Orange per the palette. The text is always visible: never rely on color or a tooltip alone.
 */
export function DemoBadge({ className, children = "DEMO DATA", size = "sm" }: { className?: string; children?: React.ReactNode; size?: "xs" | "sm" }) {
  return (
    <span
      data-slot="demo-badge"
      className={cn(
        "inline-flex shrink-0 items-center rounded-[4px] border border-signal/45 bg-signal/10 font-semibold tracking-[0.06em] whitespace-nowrap text-signal uppercase",
        size === "xs" ? "h-4 px-1 text-[0.6875rem]" : "h-[1.125rem] px-1.5 text-[0.6875rem]",
        className,
      )}
    >
      {children}
    </span>
  );
}
