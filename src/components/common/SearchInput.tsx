"use client";

import { Search, X } from "lucide-react";
import { cn } from "cn";

/** Search field with a clear button. Controlled. Always give it a label (visible elsewhere or via aria-label). */
export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
  label,
  className,
  inputClassName,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: string;
  onChange: (value: string) => void;
  /** Accessible name, e.g. "Search languages". */
  label: string;
  inputClassName?: string;
}) {
  return (
    <div className={cn("relative flex items-center", className)}>
      <Search aria-hidden className="pointer-events-none absolute left-2.5 size-3.5 text-steel" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className={cn(
          "h-8 w-full min-w-0 rounded-lg border border-hairline bg-well pr-7 pl-8 text-[0.8125rem] text-ink outline-none placeholder:text-steel/80 focus-visible:border-signal focus-visible:ring-3 focus-visible:ring-signal/25 [&::-webkit-search-cancel-button]:hidden",
          inputClassName,
        )}
        {...props}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-1.5 flex size-5 items-center justify-center rounded text-steel hover:bg-hairline hover:text-ink"
        >
          <X aria-hidden className="size-3" />
        </button>
      ) : null}
    </div>
  );
}
