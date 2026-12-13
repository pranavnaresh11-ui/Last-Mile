"use client";

import { createContext, useContext } from "react";
import { ArrowRight } from "lucide-react";
import type { Format, GateStatus } from "@/contracts";
import { Avatar } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { StatusBadge } from "@/components/common/StatusBadge";
import type { DemoMember } from "@/demo";
import { demoRole } from "@/demo";
import { cn } from "cn";
import { GATE_SHORT, GATE_STATUS_KIND, gateWord, shortHash, type IncidentTabId } from "./logic";

/** Tab navigation for anything inside the incident workspace. */
export interface IncidentNav {
  go: (tab: IncidentTabId, message?: { languageCode: string; format: Format }) => void;
  href: (tab: IncidentTabId, message?: { languageCode: string; format: Format }) => string;
}

const NavContext = createContext<IncidentNav | null>(null);
export const IncidentNavProvider = NavContext.Provider;

export function useIncidentNav(): IncidentNav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useIncidentNav must be used inside the incident workspace");
  return nav;
}

/** A text button that jumps to another tab of the workspace. */
export function TabJump({ tab, message, children, className }: { tab: IncidentTabId; message?: { languageCode: string; format: Format }; children: React.ReactNode; className?: string }) {
  const nav = useIncidentNav();
  return (
    <a
      href={nav.href(tab, message)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        nav.go(tab, message);
      }}
      className={cn("inline-flex items-center gap-1 rounded text-xs font-medium text-steel hover:text-ink", className)}
    >
      {children}
      <ArrowRight aria-hidden className="size-3" />
    </a>
  );
}

/** A text hash, shortened, in Geist Mono. The full value is in the title. */
export function Hash({ value, className }: { value: string | null | undefined; className?: string }) {
  if (!value) return <span className={cn("text-steel", className)}>none</span>;
  return (
    <span title={`sha256 ${value}`} className={cn("mono text-[0.6875rem] text-steel", className)}>
      {shortHash(value)}
    </span>
  );
}

/** A sample person: avatar, name, optional role. Always carries the DEMO DATA label unless the group heading already does. */
export function Person({ member, detail = "none", labeled = true, size = "sm", className }: { member: DemoMember; detail?: "none" | "title" | "role"; labeled?: boolean; size?: "xs" | "sm" | "md"; className?: string }) {
  const sub = detail === "title" ? member.title : detail === "role" ? demoRole(member.role)?.name : null;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <Avatar initials={member.initials} size={size} />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[0.8125rem] leading-5 text-ink">{member.name}</span>
          {labeled ? <DemoBadge size="xs" /> : null}
        </span>
        {sub ? <span className="block truncate text-xs leading-4 text-steel">{sub}</span> : null}
      </span>
    </span>
  );
}

/** The gate status as the server reported it. Sage only for a real "Passed automated checks". */
export function GateBadge({ status, short = false, variant = "badge" }: { status: GateStatus; short?: boolean; variant?: "badge" | "inline" }) {
  return (
    <StatusBadge status={GATE_STATUS_KIND[status]} variant={variant}>
      {short ? GATE_SHORT[status] : gateWord(status)}
    </StatusBadge>
  );
}

/** Translated text with its language tag, so screen readers and fonts treat it correctly. */
export function Translated({ lang, children, className }: { lang: string; children: React.ReactNode; className?: string }) {
  return (
    <span lang={lang} dir="auto" className={className}>
      {children}
    </span>
  );
}

export function downloadText(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** A small callout. Tone sets the border and icon color; the words carry the meaning. */
export function Callout({ tone, icon, title, children, className, id }: { tone: "crimson" | "hazard" | "neutral" | "sage"; icon: React.ReactNode; title: React.ReactNode; children?: React.ReactNode; className?: string; id?: string }) {
  const tones = {
    crimson: "border-crimson/40 bg-glow [&_[data-icon]]:text-crimson",
    hazard: "border-hazard/35 bg-hazard/[0.07] [&_[data-icon]]:text-hazard",
    sage: "border-sage/35 bg-sage/[0.07] [&_[data-icon]]:text-sage",
    neutral: "border-hairline bg-well/60 [&_[data-icon]]:text-steel",
  } as const;
  return (
    <div id={id} className={cn("flex gap-2.5 rounded-lg border px-3 py-2.5", tones[tone], className)}>
      <span data-icon className="mt-0.5 shrink-0 [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0 space-y-1 text-[0.8125rem] leading-5">
        <p className="font-medium text-ink">{title}</p>
        {children ? <div className="text-steel">{children}</div> : null}
      </div>
    </div>
  );
}

/** "This is kept in this browser tab" line used wherever sample workflow state is shown. */
export function SessionScopeNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs leading-[1.125rem] text-steel", className)}>
      There are no accounts yet. The people are sample data and what you do here is kept in this browser tab only. Every action is written to the timeline.
    </p>
  );
}
