"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsUpDown, FlaskConical, Languages, Map as MapIcon, PenTool, Plus, Search, Siren } from "lucide-react";
import { Avatar } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { StatusBadge, type StatusKind } from "@/components/common/StatusBadge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { DataMode } from "@/contracts";
import { DEMO_CURRENT_USER_ID, DEMO_ORGANIZATIONS, demoMember, demoOrg } from "@/demo";
import { DEMO_INCIDENT_ID, NAV_GROUPS, NAV_ITEMS, activeNav, routes, type NavItem } from "@/lib/routes";
import { useShellStore } from "@/stores/shell";
import { cn } from "cn";
import { NAV_ICONS } from "./nav";
import { NotificationCenter } from "./NotificationCenter";
import { UserMenu } from "./UserMenu";

const MODE_STATUS: Record<DataMode, StatusKind> = { live: "live", demo: "demo", stale: "stale", offline: "offline", simulation: "simulation" };

/** Organization switcher. The organizations are SAMPLE data and say so. */
function OrgSwitcher({ collapsed }: { collapsed: boolean }) {
  const orgId = useShellStore((s) => s.orgId);
  const setOrgId = useShellStore((s) => s.setOrgId);
  const org = demoOrg(orgId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={collapsed ? `${org.shortName} · DEMO DATA, switch organization` : undefined}
        title={collapsed ? `${org.shortName} · DEMO DATA` : undefined}
        className={cn(
          "flex min-w-0 items-center gap-2 rounded-md text-left outline-offset-0 hover:bg-well/70 aria-expanded:bg-well",
          collapsed ? "size-8 justify-center" : "h-10 flex-1 px-1.5",
        )}
      >
        <Avatar initials={org.initials} shape="square" size="sm" className={cn("border-signal/40 bg-signal/10 text-signal", collapsed && "border-dashed")} />
        {collapsed ? null : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem] leading-4 font-medium text-ink">{org.shortName}</span>
              <span className="mt-0.5 flex items-center gap-1.5">
                <DemoBadge size="xs" />
                <span className="truncate text-[0.6875rem] leading-4 text-steel">sample</span>
              </span>
            </span>
            <ChevronsUpDown aria-hidden className="size-3.5 shrink-0 text-steel" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between gap-2">
            Sample organizations <DemoBadge size="xs" />
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={orgId} onValueChange={(v) => setOrgId(String(v))}>
            {DEMO_ORGANIZATIONS.map((o) => (
              <DropdownMenuRadioItem key={o.id} value={o.id} className="items-start gap-2 py-1.5">
                <Avatar initials={o.initials} shape="square" size="sm" className="mt-0.5" />
                <span className="min-w-0">
                  <span className="block truncate text-[0.8125rem] text-ink">{o.name}</span>
                  <span className="block truncate text-xs text-steel">{o.kind}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLinkItem render={<Link href={routes.organization()} />}>Organization and team</DropdownMenuLinkItem>
        <p className="px-1.5 pt-1 pb-1.5 text-xs leading-4 text-steel">There is no sign-in in this build. These organizations are invented for the demonstration.</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Quick-create: every item opens a real workspace. */
export function QuickCreate({ collapsed = false }: { collapsed?: boolean }) {
  const incident = useShellStore((s) => s.currentIncident);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Create"
        title="Create"
        className={cn("flex size-8 shrink-0 items-center justify-center rounded-md bg-signal text-primary-foreground outline-offset-2 hover:bg-signal/85 aria-expanded:bg-signal/85", collapsed && "size-8")}
      >
        <Plus aria-hidden className="size-4" strokeWidth={2.25} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Start something</DropdownMenuLabel>
          <DropdownMenuLinkItem render={<Link href={routes.incidents({ mode: "live" })} />} className="items-start gap-2 py-1.5">
            <Siren aria-hidden className="mt-0.5 text-steel" />
            <span>
              <span className="block text-ink">Incident from a live warning</span>
              <span className="block text-xs text-steel">Pick an active National Weather Service alert</span>
            </span>
          </DropdownMenuLinkItem>
          <DropdownMenuLinkItem render={<Link href={routes.translate(incident.id, { format: "wea360", mode: incident.dataMode === "demo" ? "demo" : "live" })} />} className="items-start gap-2 py-1.5">
            <Languages aria-hidden className="mt-0.5 text-steel" />
            <span>
              <span className="block text-ink">Message draft</span>
              <span className="block text-xs text-steel">Write and check a translation for the current incident</span>
            </span>
          </DropdownMenuLinkItem>
          <DropdownMenuLinkItem render={<Link href={routes.prepare()} />} className="items-start gap-2 py-1.5">
            <FlaskConical aria-hidden className="mt-0.5 text-steel" />
            <span>
              <span className="block text-ink">Preparedness scenario</span>
              <span className="block text-xs text-steel">Draw an area and simulate a warning</span>
            </span>
          </DropdownMenuLinkItem>
          <DropdownMenuLinkItem render={<Link href={routes.studio()} />} className="items-start gap-2 py-1.5">
            <PenTool aria-hidden className="mt-0.5 text-steel" />
            <span>
              <span className="block text-ink">Design</span>
              <span className="block text-xs text-steel">Lay out a flyer or card in the Design Studio</span>
            </span>
          </DropdownMenuLinkItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLinkItem render={<Link href={routes.incident(DEMO_INCIDENT_ID, { mode: "demo" })} />} className="justify-between gap-2">
          Open the Hurricane Ida replay <DemoBadge size="xs" />
        </DropdownMenuLinkItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NavLink({ item, active, collapsed, onNavigate }: { item: NavItem; active: boolean; collapsed: boolean; onNavigate?: () => void }) {
  const Icon = NAV_ICONS[item.key];
  const className = cn(
    "group/nav relative flex h-8 items-center gap-2.5 rounded-md text-[0.8125rem] outline-offset-0 transition-colors",
    collapsed ? "w-8 justify-center" : "px-2",
    active ? "bg-well font-medium text-ink" : "text-steel hover:bg-well/60 hover:text-ink",
  );
  const content = (
    <>
      {active ? <span aria-hidden className={cn("absolute top-1.5 bottom-1.5 w-0.5 rounded-full bg-signal", collapsed ? "-left-2" : "-left-2")} /> : null}
      <Icon aria-hidden className={cn("size-4 shrink-0", active ? "text-ink" : "text-steel group-hover/nav:text-ink")} />
      <span className={collapsed ? "sr-only" : "truncate"}>{item.label}</span>
    </>
  );
  if (!collapsed) {
    return (
      <Link href={item.href} aria-current={active ? "page" : undefined} className={className} onClick={onNavigate}>
        {content}
      </Link>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<Link href={item.href} aria-current={active ? "page" : undefined} className={className} onClick={onNavigate} />}>{content}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {item.label}
        <Kbd className="border-background/20 bg-background/10 text-background">G</Kbd>
        <Kbd className="border-background/20 bg-background/10 text-background">{item.shortcut.toUpperCase()}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

/** The incident the team is working on. Defaults to the Hurricane Ida replay; incident pages update it. */
function CurrentIncident({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const incident = useShellStore((s) => s.currentIncident);
  const mode = incident.dataMode === "demo" ? "demo" : "live";
  const href = routes.incident(incident.id, { mode });
  const status = MODE_STATUS[incident.dataMode];
  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={<Link href={href} onClick={onNavigate} aria-label={`Current incident: ${incident.title}${incident.dataMode === "demo" ? " (DEMO DATA)" : ""}`} className="relative mx-auto flex size-8 items-center justify-center rounded-md border border-hairline bg-canvas text-crimson hover:bg-well" />}
        >
          <Siren aria-hidden className="size-4" />
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={10}>
          Current incident: {incident.title}
          {incident.dataMode === "demo" ? " · DEMO DATA" : ""}
        </TooltipContent>
      </Tooltip>
    );
  }
  return (
    <div data-slot="current-incident" className="mx-2 rounded-lg border border-hairline bg-canvas">
      <Link href={href} onClick={onNavigate} className="block rounded-t-lg px-2.5 pt-2 pb-2 outline-offset-0 hover:bg-well/40">
        <span className="flex items-center justify-between gap-2">
          <span className="eyebrow">Current incident</span>
          <StatusBadge status={status} size="sm" className="h-4 px-1 text-[0.6875rem] tracking-[0.04em] [&_svg]:hidden" />
        </span>
        <span className="mt-1.5 flex items-start gap-2">
          <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-crimson" />
          <span className="min-w-0">
            <span className="block truncate text-[0.8125rem] leading-5 font-medium text-ink">{incident.title}</span>
            {incident.area ? <span className="block truncate text-xs leading-4 text-steel">{incident.area}</span> : null}
          </span>
        </span>
      </Link>
      <div className="flex divide-x divide-hairline border-t border-hairline text-xs text-steel">
        <Link href={routes.map({ incident: incident.id, mode })} onClick={onNavigate} className="flex h-7 flex-1 items-center justify-center gap-1.5 rounded-bl-lg outline-offset-[-2px] hover:bg-well/50 hover:text-ink">
          <MapIcon aria-hidden className="size-3" /> Map
        </Link>
        <Link href={routes.translate(incident.id, { format: "wea360", mode })} onClick={onNavigate} className="flex h-7 flex-1 items-center justify-center gap-1.5 rounded-br-lg outline-offset-[-2px] hover:bg-well/50 hover:text-ink">
          <Languages aria-hidden className="size-3" /> Messages
        </Link>
      </div>
    </div>
  );
}

/**
 * Sidebar body, shared by the desktop rail and the mobile sheet.
 * `collapsed` shows icons only, with tooltips. `onNavigate` lets the mobile sheet close itself.
 */
export function SidebarContent({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname() ?? "/";
  const setCommandOpen = useShellStore((s) => s.setCommandOpen);
  const current = activeNav(pathname);
  const user = demoMember(DEMO_CURRENT_USER_ID);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("flex shrink-0 items-center gap-1.5 px-2", collapsed ? "flex-col pt-2" : "h-14")}>
        <OrgSwitcher collapsed={collapsed} />
        <QuickCreate collapsed={collapsed} />
      </div>

      <div className={cn("shrink-0 px-2", collapsed ? "pt-1.5" : "pb-1")}>
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            setCommandOpen(true);
          }}
          aria-label={collapsed ? "Search" : undefined}
          aria-keyshortcuts="Meta+K Control+K"
          title={collapsed ? "Search (⌘K)" : undefined}
          className={cn(
            "flex h-8 items-center gap-2 rounded-md border border-hairline bg-well text-[0.8125rem] text-steel outline-offset-0 hover:text-ink",
            collapsed ? "w-8 justify-center" : "w-full px-2",
          )}
        >
          <Search aria-hidden className="size-3.5 shrink-0" />
          {collapsed ? null : (
            <>
              <span className="flex-1 text-left">Search</span>
              <Kbd>⌘K</Kbd>
            </>
          )}
        </button>
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {NAV_GROUPS.map((group, gi) => (
          <div key={group.key} className={cn(gi > 0 && (collapsed ? "mt-2 border-t border-hairline pt-2" : "mt-4"))}>
            {collapsed ? null : <p className="eyebrow px-2 pb-1.5">{group.label}</p>}
            <ul className="space-y-0.5">
              {NAV_ITEMS.filter((n) => n.group === group.key).map((item) => (
                <li key={item.key}>
                  <NavLink item={item} active={current?.key === item.key} collapsed={collapsed} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 pb-2">
        <CurrentIncident collapsed={collapsed} onNavigate={onNavigate} />
      </div>

      <div className={cn("flex shrink-0 border-t border-hairline p-2", collapsed ? "flex-col items-center gap-1.5" : "items-center gap-1")}>
        <UserMenu variant={collapsed ? "avatar" : "row"} user={user} />
        <NotificationCenter side="right" />
      </div>
    </div>
  );
}
