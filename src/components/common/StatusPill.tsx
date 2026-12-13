import { COPY, type GateStatus } from "@/contracts";
import { cn } from "cn";

export type PillStatus = GateStatus | "not_checked_edited" | "not_checked";

// A plain label with a small square marker: the words carry the status (never colour alone, 16.1).
const PILL: Record<PillStatus, { label: string; marker: string; text: string }> = {
  passed_automated: { label: COPY.statusLabels.passed_automated, marker: "bg-lm-pass", text: "text-foreground" },
  failed: { label: COPY.statusLabels.failed, marker: "bg-lm-severity", text: "text-lm-severity" },
  needs_human: { label: COPY.statusLabels.needs_human, marker: "bg-lm-warning", text: "text-foreground" },
  not_checked_edited: { label: "Not checked (edited)", marker: "bg-lm-neutral", text: "text-muted-foreground" },
  not_checked: { label: "Not checked yet", marker: "bg-lm-neutral", text: "text-muted-foreground" },
};

/** Gate status as a word with a status marker. Wrap in aria-live where it changes. */
export function StatusPill({ status, className }: { status: PillStatus; className?: string }) {
  const { label, marker, text } = PILL[status];
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-sm border border-border px-2 py-0.5 text-sm font-medium", text, className)}>
      <span aria-hidden className={cn("size-2 rounded-[1px]", marker)} />
      {label}
    </span>
  );
}
