import { badgeTooltip, supportBadge, SUPPORT_LABEL, type SupportBadge } from "@/core/metrics";
import { cn } from "cn";

/** The badge for a language code; no entry means no language config, which is "untested" by the 15.6 rule. */
export function badgeFor(badges: Record<string, SupportBadge>, code: string): SupportBadge {
  return badges[code] ?? supportBadge(null, null);
}

const STYLE = {
  tested: "border-lm-pass/50 text-lm-pass",
  partly_tested: "border-lm-warning/50 text-lm-warning",
  untested: "border-border text-muted-foreground",
} as const;

/** Small bordered badge; the tooltip lists which 15.6 conditions are met. The text says "not yet measured" when no run exists. */
export function SupportBadgeText({ badge, prefix }: { badge: SupportBadge; prefix?: string }) {
  return (
    <span
      title={badgeTooltip(badge)}
      className={cn("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs", STYLE[badge.level])}
    >
      {prefix ? <span className="text-muted-foreground">{prefix}</span> : null}
      {SUPPORT_LABEL[badge.level]}
      {!badge.measured && badge.level !== "untested" ? <span className="text-muted-foreground">· not yet measured</span> : null}
    </span>
  );
}
