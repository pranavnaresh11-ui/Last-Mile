import { cn } from "cn";

/** Marks unbuilt features. Never pair it with a working button (AGENTS.md 7.10). */
export function PlannedTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded border border-dashed border-lm-neutral px-1.5 text-[0.7rem] font-semibold tracking-wide text-muted-foreground uppercase",
        className,
      )}
    >
      Planned
    </span>
  );
}
