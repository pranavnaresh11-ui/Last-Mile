"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Menu, PanelLeft, Search } from "lucide-react";
import { DataModeBadge } from "@/components/common/DataModeBadge";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DEMO_CURRENT_USER_ID, demoMember } from "@/demo";
import { crumbsFor } from "@/lib/routes";
import { useShellStore } from "@/stores/shell";
import { cn } from "cn";
import { NotificationCenter } from "./NotificationCenter";
import { TOPBAR_ACTIONS_ID } from "./TopBarActions";
import { UserMenu } from "./UserMenu";

function Breadcrumbs() {
  const pathname = usePathname() ?? "/";
  const override = useShellStore((s) => s.crumbOverride);
  const crumbs = crumbsFor(pathname);
  const last = crumbs[crumbs.length - 1];
  if (last && override && override.pathname === pathname && crumbs.length > 1) {
    last.label = override.label;
    last.mono = false;
  }
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1 text-[0.8125rem]">
        {crumbs.map((c, i) => {
          const isLast = i === crumbs.length - 1;
          return (
            <li key={`${c.label}-${i}`} className={cn("flex min-w-0 items-center gap-1", !isLast && "hidden shrink-0 sm:flex")}>
              {i > 0 ? <ChevronRight aria-hidden className="hidden size-3.5 shrink-0 text-steel/80 sm:block" /> : null}
              {c.href && !isLast ? (
                <Link href={c.href} className="rounded px-1 py-0.5 text-steel hover:bg-well hover:text-ink">
                  {c.label}
                </Link>
              ) : (
                <span aria-current={isLast ? "page" : undefined} className={cn("truncate px-1 font-medium text-ink", c.mono && "mono max-w-[16rem] text-xs font-normal")}>
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * Compact top bar: sidebar toggle, breadcrumbs (the last crumb is the page title), page actions slot,
 * global search with its shortcut hint, and the data-mode badge. On phones it also carries the
 * notification center and profile menu, because the sidebar is behind the menu button there.
 */
export function TopBar() {
  const collapsed = useShellStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useShellStore((s) => s.toggleSidebar);
  const setMobileNavOpen = useShellStore((s) => s.setMobileNavOpen);
  const setCommandOpen = useShellStore((s) => s.setCommandOpen);
  const user = demoMember(DEMO_CURRENT_USER_ID);

  return (
    <header className="z-shell flex h-[var(--lm-topbar-height)] shrink-0 items-center gap-2 border-b border-hairline bg-canvas px-2 sm:px-3">
      <button
        type="button"
        onClick={() => setMobileNavOpen(true)}
        aria-label="Open navigation"
        className="flex size-8 shrink-0 items-center justify-center rounded-md text-steel hover:bg-well hover:text-ink md:hidden"
      >
        <Menu aria-hidden className="size-4" />
      </button>
      <Tooltip>
        <TooltipTrigger
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-keyshortcuts="["
          className="hidden size-8 shrink-0 items-center justify-center rounded-md text-steel hover:bg-well hover:text-ink md:flex"
        >
          <PanelLeft aria-hidden className="size-4" />
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {collapsed ? "Expand sidebar" : "Collapse sidebar"} <Kbd className="border-background/20 bg-background/10 text-background">[</Kbd>
        </TooltipContent>
      </Tooltip>

      <Breadcrumbs />

      {/* Desktop only: on a phone the bar has no room, so essential actions also belong in the PageHeader. */}
      <div id={TOPBAR_ACTIONS_ID} className="flex shrink-0 items-center gap-1.5 empty:hidden max-md:hidden" />

      <button
        type="button"
        onClick={() => setCommandOpen(true)}
        aria-label="Search incidents, languages…"
        aria-keyshortcuts="Meta+K Control+K"
        className="flex h-8 shrink-0 items-center gap-2 rounded-md border border-hairline bg-well px-2 text-[0.8125rem] text-steel hover:text-ink max-lg:size-8 max-lg:justify-center max-lg:border-transparent max-lg:bg-transparent max-lg:px-0 max-lg:hover:bg-well lg:w-60"
      >
        <Search aria-hidden className="size-3.5 shrink-0 max-lg:size-4" />
        <span className="flex-1 truncate text-left max-lg:hidden">Search incidents, languages…</span>
        <Kbd className="max-lg:hidden">⌘K</Kbd>
      </button>

      <DataModeBadge />

      <div className="flex shrink-0 items-center md:hidden">
        <NotificationCenter />
        <UserMenu user={user} variant="avatar" />
      </div>
    </header>
  );
}
