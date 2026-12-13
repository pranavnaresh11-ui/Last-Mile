"use client";

import Link from "next/link";
import { Building2, ChartColumn, Keyboard, ListChecks, Settings } from "lucide-react";
import { Avatar } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { demoRole, type DemoMember } from "@/demo";
import { routes } from "@/lib/routes";
import { useShellStore } from "@/stores/shell";
import { cn } from "cn";

/**
 * Profile menu. The person is SAMPLE data (there is no sign-in in this build) and is labeled so.
 * "row" shows name and role (sidebar); "avatar" is the compact trigger (collapsed sidebar, phone top bar).
 */
export function UserMenu({ user, variant = "avatar" }: { user: DemoMember | null; variant?: "row" | "avatar" }) {
  const setShortcutsOpen = useShellStore((s) => s.setShortcutsOpen);
  if (!user) return null;
  const role = demoRole(user.role);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={variant === "avatar" ? `${user.name} · DEMO DATA, profile menu` : undefined}
        title={variant === "avatar" ? `${user.name} · DEMO DATA` : undefined}
        className={cn(
          "flex items-center gap-2 rounded-md text-left outline-offset-0 hover:bg-well/70 aria-expanded:bg-well",
          variant === "row" ? "h-10 min-w-0 flex-1 px-1.5" : "size-8 justify-center",
        )}
      >
        <Avatar initials={user.initials} size="sm" />
        {variant === "row" ? (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.8125rem] leading-4 font-medium text-ink">{user.name}</span>
            <span className="mt-0.5 flex items-center gap-1.5">
              <DemoBadge size="xs" />
              <span className="truncate text-[0.6875rem] leading-4 text-steel">{user.title}</span>
            </span>
          </span>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-64">
        <div className="flex items-start gap-2.5 px-1.5 py-1.5">
          <Avatar initials={user.initials} size="md" />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-ink">
              <span className="truncate">{user.name}</span> <DemoBadge size="xs" />
            </p>
            <p className="truncate text-xs text-steel">{role?.name ?? user.title}</p>
            <p className="mono truncate text-[0.6875rem] text-steel">{user.email}</p>
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLinkItem render={<Link href={routes.settings()} />}>
            <Settings aria-hidden className="text-steel" /> Settings
          </DropdownMenuLinkItem>
          <DropdownMenuLinkItem render={<Link href={routes.organization()} />}>
            <Building2 aria-hidden className="text-steel" /> Organization and team
          </DropdownMenuLinkItem>
          <DropdownMenuItem onClick={() => setShortcutsOpen(true)}>
            <Keyboard aria-hidden className="text-steel" /> Keyboard shortcuts
            <DropdownMenuShortcut>?</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLinkItem render={<Link href={routes.analytics()} />}>
            <ChartColumn aria-hidden className="text-steel" /> How often the checks miss
          </DropdownMenuLinkItem>
          <DropdownMenuLinkItem render={<Link href={routes.planned()} />}>
            <ListChecks aria-hidden className="text-steel" /> Planned features
          </DropdownMenuLinkItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <p className="px-1.5 py-1 text-xs leading-4 text-steel">Sample user. This build has no accounts or sign-in.</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
