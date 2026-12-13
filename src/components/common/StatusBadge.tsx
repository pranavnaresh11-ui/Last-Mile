import {
  Ban,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleMinus,
  CircleSlash,
  CircleX,
  Clock,
  FlaskConical,
  History,
  Info,
  MessageSquareWarning,
  PencilLine,
  Radio,
  ThumbsDown,
  ThumbsUp,
  TriangleAlert,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

/**
 * One status vocabulary for the whole app. Every status is an icon plus a word: never color alone.
 * Green ("sage") means a check passed or a person approved. It never means safe.
 */
export type StatusKind =
  | "pass"
  | "fail"
  | "warn"
  | "could_not_run"
  | "skipped"
  | "not_checked"
  | "pending"
  | "approved"
  | "rejected"
  | "changes_requested"
  | "blocked"
  | "draft"
  | "stale"
  | "demo"
  | "live"
  | "offline"
  | "simulation"
  | "info";

type Tone = "sage" | "crimson" | "hazard" | "signal" | "neutral";

export const STATUS_META: Record<StatusKind, { label: string; Icon: LucideIcon; tone: Tone }> = {
  pass: { label: "Passed", Icon: CircleCheck, tone: "sage" },
  fail: { label: "Failed", Icon: CircleX, tone: "crimson" },
  warn: { label: "Warning", Icon: TriangleAlert, tone: "hazard" },
  could_not_run: { label: "Could not run", Icon: CircleSlash, tone: "hazard" },
  skipped: { label: "Skipped", Icon: CircleMinus, tone: "neutral" },
  not_checked: { label: "Not checked", Icon: CircleDashed, tone: "neutral" },
  pending: { label: "Pending review", Icon: Clock, tone: "hazard" },
  approved: { label: "Approved", Icon: ThumbsUp, tone: "sage" },
  rejected: { label: "Rejected", Icon: ThumbsDown, tone: "crimson" },
  changes_requested: { label: "Changes requested", Icon: MessageSquareWarning, tone: "hazard" },
  blocked: { label: "Export blocked", Icon: Ban, tone: "crimson" },
  draft: { label: "Draft", Icon: PencilLine, tone: "neutral" },
  stale: { label: "Stale", Icon: History, tone: "hazard" },
  demo: { label: "DEMO DATA", Icon: CircleDot, tone: "signal" },
  live: { label: "Live", Icon: Radio, tone: "neutral" },
  offline: { label: "Offline", Icon: WifiOff, tone: "neutral" },
  simulation: { label: "SIMULATION", Icon: FlaskConical, tone: "neutral" },
  info: { label: "Note", Icon: Info, tone: "neutral" },
};

const TONE_TEXT: Record<Tone, string> = {
  sage: "text-sage",
  crimson: "text-crimson",
  hazard: "text-hazard",
  signal: "text-signal",
  neutral: "text-steel",
};

const TONE_BADGE: Record<Tone, string> = {
  sage: "border-sage/40 bg-sage/10 text-sage",
  crimson: "border-crimson/45 bg-glow text-crimson",
  hazard: "border-hazard/40 bg-hazard/10 text-hazard",
  signal: "border-signal/45 bg-signal/10 text-signal",
  neutral: "border-hairline bg-well text-ink",
};

export interface StatusBadgeProps {
  status: StatusKind;
  /** Overrides the default word, e.g. "Passed automated checks". Keep a word: no icon-only statuses. */
  children?: React.ReactNode;
  /** "badge": bordered chip. "inline": icon and colored word, for table cells and rows. */
  variant?: "badge" | "inline";
  size?: "sm" | "md";
  className?: string;
}

export function StatusBadge({ status, children, variant = "badge", size = "sm", className }: StatusBadgeProps) {
  const { label, Icon, tone } = STATUS_META[status];
  if (variant === "inline") {
    return (
      <span data-status={status} className={cn("inline-flex items-center gap-1.5 font-medium whitespace-nowrap", size === "sm" ? "text-xs" : "text-sm", TONE_TEXT[tone], className)}>
        <Icon aria-hidden className={size === "sm" ? "size-3.5" : "size-4"} />
        <span className={tone === "neutral" ? "text-ink" : undefined}>{children ?? label}</span>
      </span>
    );
  }
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border font-medium whitespace-nowrap",
        size === "sm" ? "h-5 px-1.5 text-[0.6875rem]" : "h-6 px-2 text-xs",
        TONE_BADGE[tone],
        status === "simulation" && "border-dashed border-steel/60",
        className,
      )}
    >
      <Icon aria-hidden className={size === "sm" ? "size-3" : "size-3.5"} />
      {children ?? label}
    </span>
  );
}

/** A bare status icon for dense rails (timeline, verification rows). Always pair it with text nearby. */
export function StatusIcon({ status, className }: { status: StatusKind; className?: string }) {
  const { Icon, tone } = STATUS_META[status];
  return <Icon aria-hidden className={cn("size-4 shrink-0", TONE_TEXT[tone], className)} />;
}
