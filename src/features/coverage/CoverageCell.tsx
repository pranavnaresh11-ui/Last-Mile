import { BookOpen, FileText, Minus, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { CELL_LABEL, type CellStatus } from "./matrix";

const ICON = { fcc_template: FileText, template_flagged: TriangleAlert, glossary_only: BookOpen, none: Minus } as const;

// Blue/orange/gray only: green is reserved for checks that actually passed (design system 16.1).
const TONE: Record<CellStatus, string> = {
  fcc_template: "border-lm-accent/60 bg-lm-accent/10 text-foreground",
  template_flagged: "border-lm-warning/70 bg-lm-warning/10 text-foreground",
  glossary_only: "border-dashed border-lm-neutral text-foreground",
  none: "border-transparent text-muted-foreground",
};

/** Status chip: icon plus word, never color alone. */
export function StatusChip({ status, className }: { status: CellStatus; className?: string }) {
  const Icon = ICON[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs whitespace-nowrap", TONE[status], className)}>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {CELL_LABEL[status]}
    </span>
  );
}
