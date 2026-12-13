import { ChevronDown } from "lucide-react";
import { cn } from "cn";

/**
 * A native <select> styled to the palette (Graphite well, hairline border). Use it for short option lists
 * inside tables and settings rows: it keeps the platform's keyboard and screen-reader behaviour.
 * Always give it a label (a <Field>, a <label> or aria-label).
 */
export function NativeSelect({ className, wrapperClassName, children, ...props }: React.ComponentProps<"select"> & { wrapperClassName?: string }) {
  return (
    <span className={cn("relative inline-flex min-w-0 max-w-full", wrapperClassName)}>
      <select
        data-slot="native-select"
        className={cn(
          "h-8 w-full min-w-0 appearance-none truncate rounded-lg border border-hairline bg-well pr-7 pl-2.5 text-[0.8125rem] text-ink outline-none hover:border-steel/50 focus-visible:border-signal focus-visible:ring-3 focus-visible:ring-signal/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-crimson",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-steel" />
    </span>
  );
}
