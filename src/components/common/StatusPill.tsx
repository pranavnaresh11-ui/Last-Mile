import { CircleCheck, CircleDashed, CircleX, TriangleAlert } from "lucide-react";
import { COPY, type GateStatus } from "@/contracts";
import { cn } from "cn";

export type PillStatus = GateStatus | "not_checked_edited" | "not_checked";

const PILL: Record<PillStatus, { label: string; Icon: typeof CircleCheck; className: string }> = {
  passed_automated: {
    label: COPY.statusLabels.passed_automated,
    Icon: CircleCheck,
    className: "border-lm-pass/60 bg-lm-pass/15 text-lm-pass",
  },
  failed: {
    label: COPY.statusLabels.failed,
    Icon: CircleX,
    className: "border-lm-severity/60 bg-lm-severity/15 text-lm-severity",
  },
  needs_human: {
    label: COPY.statusLabels.needs_human,
    Icon: TriangleAlert,
    className: "border-lm-warning/60 bg-lm-warning/15 text-lm-warning",
  },
  not_checked_edited: {
    label: "Not checked (edited)",
    Icon: CircleDashed,
    className: "border-lm-neutral/60 bg-lm-neutral/15 text-foreground",
  },
  not_checked: {
    label: "Not checked yet",
    Icon: CircleDashed,
    className: "border-lm-neutral/60 bg-lm-neutral/15 text-foreground",
  },
};

/** Gate status with icon and word, never color alone (16.1). Wrap in aria-live where it changes. */
export function StatusPill({ status, className }: { status: PillStatus; className?: string }) {
  const { label, Icon, className: tone } = PILL[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-semibold",
        tone,
        className,
      )}
    >
      <Icon aria-hidden className="size-4" />
      {label}
    </span>
  );
}
