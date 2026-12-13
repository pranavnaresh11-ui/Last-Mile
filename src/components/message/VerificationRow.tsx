import { ChevronRight } from "lucide-react";
import { STATUS_META, StatusIcon, type StatusKind } from "@/components/common/StatusBadge";
import { cn } from "cn";

export type VerificationRowStatus = Extract<StatusKind, "pass" | "fail" | "warn" | "skipped" | "could_not_run" | "not_checked" | "pending">;

const ROW_TONE: Partial<Record<VerificationRowStatus, string>> = {
  fail: "bg-glow",
  could_not_run: "bg-hazard/[0.06]",
};
const WORD_TONE: Record<VerificationRowStatus, string> = {
  pass: "text-sage",
  fail: "text-crimson",
  warn: "text-hazard",
  could_not_run: "text-hazard",
  skipped: "text-steel",
  not_checked: "text-steel",
  pending: "text-hazard",
};

/**
 * One check in the verification gate: icon, name, status word, the plain-language reason, optional detail.
 *
 * Map a contract CheckResult like this (features/verification/logic has couldNotRun and rowWord):
 *   status = couldNotRun(check) ? "could_not_run" : check.status === "skip" ? "skipped" : check.status
 * A "could not run" row is never shown as a pass. Only render "pass" for a row the server returned as pass.
 */
export function VerificationRow({
  status,
  label,
  word,
  reason,
  layer,
  children,
  defaultOpen = false,
  className,
}: {
  status: VerificationRowStatus;
  label: React.ReactNode;
  /** Status word; defaults to the shared vocabulary ("Passed", "Failed", "Could not run"...). */
  word?: string;
  /** Why it passed, failed or did not run. Always shown: failures must be inspectable. */
  reason?: React.ReactNode;
  /** Small tag, e.g. "Rule" or "AI check". */
  layer?: string;
  /** Expandable detail (compared facts, back-translation excerpt, raw detail). */
  children?: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  return (
    <li data-row-status={status} className={cn("px-3 py-2.5 text-[0.8125rem]", ROW_TONE[status], className)}>
      <div className="flex items-start gap-2.5">
        <StatusIcon status={status} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-medium text-ink">{label}</span>
            <span className={cn("text-xs font-semibold", WORD_TONE[status])}>{word ?? STATUS_META[status].label}</span>
            {layer ? <span className="ml-auto rounded-[4px] border border-hairline px-1 text-[0.6875rem] leading-4 tracking-wide text-steel uppercase">{layer}</span> : null}
          </p>
          {reason ? <p className="mt-0.5 leading-5 text-steel">{reason}</p> : null}
          {children ? (
            <details className="group/detail mt-1" open={defaultOpen}>
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-xs text-steel hover:text-ink [&::-webkit-details-marker]:hidden">
                <ChevronRight aria-hidden className="size-3 transition-transform duration-fast group-open/detail:rotate-90" />
                Details
              </summary>
              <div className="mt-1.5 rounded-lg border border-hairline bg-canvas p-2.5 text-xs leading-5 text-steel">{children}</div>
            </details>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/** The list wrapper for verification rows: hairline dividers inside one bordered group. */
export function VerificationList({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <ul aria-label={label} className={cn("divide-y divide-hairline overflow-hidden rounded-lg border border-hairline", className)}>
      {children}
    </ul>
  );
}
