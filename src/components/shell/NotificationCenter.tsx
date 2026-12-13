"use client";

import Link from "next/link";
import { Bell, CheckCheck, CircleSlash, History, Info, MessageSquare, ShieldAlert, UserCheck, WifiOff, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { DEMO_NOTIFICATIONS, type DemoNotification } from "@/demo";
import { useHealth } from "@/hooks/api";
import { useDataModeStore } from "@/stores/dataMode";
import { useShellStore } from "@/stores/shell";
import { cn } from "cn";
import { systemNotices, type SystemNoticeIcon } from "./notices";

const NOTICE_ICON: Record<SystemNoticeIcon, LucideIcon> = { offline: WifiOff, stale: History, unavailable: CircleSlash, info: Info, warning: ShieldAlert };

const DEMO_ICON: Record<DemoNotification["kind"], LucideIcon> = {
  review_requested: UserCheck,
  warning_update: History,
  mention: MessageSquare,
};

function ago(minutes: number): string {
  return minutes < 60 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`;
}

function Item({ href, title, body, Icon, time, unread, onOpen }: { href: string; title: string; body: string; Icon: LucideIcon; time?: string; unread: boolean; onOpen: () => void }) {
  return (
    <li>
      <Link href={href} onClick={onOpen} className="flex gap-2.5 px-3 py-2.5 outline-offset-[-2px] hover:bg-well/60">
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-hairline bg-well">
          <Icon aria-hidden className="size-3.5 text-steel" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className={cn("text-[0.8125rem] leading-5", unread ? "font-medium text-ink" : "text-steel")}>{title}</span>
            {unread ? (
              <span className="mt-1.5 flex shrink-0 items-center">
                <span aria-hidden className="size-1.5 rounded-full bg-signal" />
                <span className="sr-only">Unread</span>
              </span>
            ) : null}
          </span>
          <span className="block text-xs leading-[1.125rem] text-steel">{body}</span>
          {time ? <span className="mono mt-0.5 block text-[0.6875rem] text-steel/80">{time}</span> : null}
        </span>
      </Link>
    </li>
  );
}

/**
 * Notification center. Two clearly separated sources:
 * "System" is real (server health and feed status); "Team" is SAMPLE activity from src/demo and labeled DEMO DATA.
 */
export function NotificationCenter({ side = "bottom" }: { side?: "bottom" | "right" }) {
  const [open, setOpen] = useState(false);
  const health = useHealth().data;
  const dataMode = useDataModeStore((s) => s.mode);
  const read = useShellStore((s) => s.readNotifications);
  const markRead = useShellStore((s) => s.markNotificationRead);
  const markAll = useShellStore((s) => s.markAllNotificationsRead);
  const system = useMemo(() => systemNotices(health, dataMode), [health, dataMode]);
  const allIds = useMemo(() => [...system.map((n) => n.id), ...DEMO_NOTIFICATIONS.map((n) => n.id)], [system]);
  const unread = allIds.filter((id) => !read.includes(id)).length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        title="Notifications"
        className="relative flex size-8 shrink-0 items-center justify-center rounded-md text-steel outline-offset-0 hover:bg-well/70 hover:text-ink aria-expanded:bg-well aria-expanded:text-ink"
      >
        <Bell aria-hidden className="size-4" />
        {unread > 0 ? (
          <span aria-hidden className="mono absolute top-0.5 right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-signal px-0.5 text-[0.6875rem] leading-none font-semibold text-primary-foreground">
            {unread}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent side={side} align={side === "right" ? "end" : "end"} className="w-[23rem] overflow-hidden p-0">
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2.5">
          <PopoverTitle>Notifications</PopoverTitle>
          <button
            type="button"
            onClick={() => markAll(allIds)}
            disabled={unread === 0}
            className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-xs text-steel hover:bg-well hover:text-ink disabled:pointer-events-none disabled:opacity-50"
          >
            <CheckCheck aria-hidden className="size-3.5" /> Mark all read
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <section aria-labelledby="notif-system">
            <h3 id="notif-system" className="eyebrow px-3 pt-2.5 pb-1">
              System
            </h3>
            {system.length === 0 ? (
              <p className="px-3 pb-2.5 text-xs text-steel">{health ? "The server reports nothing to flag." : "Checking server status."}</p>
            ) : (
              <ul className="divide-y divide-hairline/60">
                {system.map((n) => (
                  <Item
                    key={n.id}
                    href={n.href}
                    title={n.title}
                    body={n.body}
                    Icon={NOTICE_ICON[n.icon]}
                    unread={!read.includes(n.id)}
                    onOpen={() => {
                      markRead(n.id);
                      setOpen(false);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="notif-team" className="border-t border-hairline">
            <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1">
              <h3 id="notif-team" className="eyebrow">
                Team
              </h3>
              <DemoBadge size="xs" />
            </div>
            {DEMO_NOTIFICATIONS.length === 0 ? (
              <EmptyState compact title="No team notifications" />
            ) : (
              <ul className="divide-y divide-hairline/60">
                {DEMO_NOTIFICATIONS.map((n) => (
                  <Item
                    key={n.id}
                    href={n.href}
                    title={n.title}
                    body={n.body}
                    Icon={DEMO_ICON[n.kind]}
                    time={`${ago(n.minutesAgo)} · sample`}
                    unread={!read.includes(n.id)}
                    onOpen={() => {
                      markRead(n.id);
                      setOpen(false);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
        <p className="border-t border-hairline px-3 py-2 text-[0.6875rem] leading-4 text-steel">System notices come from the server. Team notifications are sample data; nothing is delivered to anyone.</p>
      </PopoverContent>
    </Popover>
  );
}
