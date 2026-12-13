import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

/** Skeleton rows for lists and tables while data loads. Announces itself as busy. */
export function LoadingRows({ rows = 5, className, label = "Loading" }: { rows?: number; className?: string; label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={cn("divide-y divide-hairline", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-2.5">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="h-3.5" style={{ width: `${38 + ((i * 17) % 34)}%` }} />
          <Skeleton className="ml-auto h-3.5 w-16" />
        </div>
      ))}
    </div>
  );
}

/** Skeleton for a text block (headers, detail panels). */
export function LoadingLines({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className={cn("space-y-2", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className="h-3.5" style={{ width: `${92 - i * 14}%` }} />
      ))}
    </div>
  );
}
