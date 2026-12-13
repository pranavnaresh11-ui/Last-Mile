"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Building2, CornerDownLeft, FileText, History, Languages, MessageSquareText, Search, SearchX, TriangleAlert, User, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DemoBadge } from "@/components/common/DemoBadge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { queryKeys } from "@/hooks/api";
import { api } from "@/lib/client/api";
import { useShellStore } from "@/stores/shell";
import { cn } from "cn";
import { DEMO_GROUPS, buildCommandItems, filterCommandItems, type CommandItem } from "./commandItems";
import { NAV_ICONS } from "./nav";

const ENTITY_ICONS: Record<Exclude<CommandItem["icon"], keyof typeof NAV_ICONS>, LucideIcon> = {
  warning: TriangleAlert,
  replay: History,
  message: MessageSquareText,
  language: Languages,
  person: User,
  org: Building2,
  action: Zap,
  page: FileText,
};

function iconFor(icon: CommandItem["icon"]): LucideIcon {
  return icon in NAV_ICONS ? NAV_ICONS[icon as keyof typeof NAV_ICONS] : ENTITY_ICONS[icon as keyof typeof ENTITY_ICONS];
}

/**
 * Global command search (Cmd/Ctrl+K). Searches real things first: screens, the Hurricane Ida replay, live
 * National Weather Service alerts, supported languages and their draft workspaces. Sample people and
 * organizations are listed in their own groups, labeled DEMO DATA.
 */
export function CommandMenu() {
  const open = useShellStore((s) => s.commandOpen);
  const setOpen = useShellStore((s) => s.setCommandOpen);
  const toggleSidebar = useShellStore((s) => s.toggleSidebar);
  const setShortcutsOpen = useShellStore((s) => s.setShortcutsOpen);
  const incident = useShellStore((s) => s.currentIncident);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Fetched only while the menu is open; both share the app's query cache.
  const alertsQ = useQuery({ queryKey: queryKeys.alerts("live"), queryFn: ({ signal }) => api.alerts("live", signal), enabled: open, staleTime: 60_000 });
  const languagesQ = useQuery({ queryKey: queryKeys.languages(), queryFn: ({ signal }) => api.languages(signal), enabled: open, staleTime: 10 * 60_000 });

  const items = useMemo(
    () =>
      buildCommandItems({
        alerts: alertsQ.data?.alerts ?? [],
        languages: languagesQ.data?.languages ?? [],
        incident: { id: incident.id, title: incident.title, mode: incident.dataMode === "demo" ? "demo" : "live" },
      }),
    [alertsQ.data, languagesQ.data, incident],
  );
  const results = useMemo(() => filterCommandItems(items, query), [items, query]);
  const activeIndex = Math.min(active, Math.max(0, results.length - 1));

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setActive(0);
  };

  const run = (item: CommandItem | undefined) => {
    if (!item) return;
    close();
    if (item.action === "toggle-sidebar") toggleSidebar();
    else if (item.action === "shortcuts") setShortcutsOpen(true);
    else if (item.href) router.push(item.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(results.length ? (activeIndex + 1) % results.length : 0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(results.length ? (activeIndex - 1 + results.length) % results.length : 0);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(Math.max(0, results.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(results[activeIndex]);
    }
  };

  const liveNote = alertsQ.isPending && open ? "Loading live warnings" : alertsQ.isError ? "Live warnings could not be loaded" : alertsQ.data && (alertsQ.data.stale || alertsQ.data.dataMode !== "live") ? `Warnings: ${alertsQ.data.dataMode} data` : null;

  let lastGroup: string | null = null;
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DialogContent showCloseButton={false} className="top-[12vh] max-h-[76vh] translate-y-0 gap-0 overflow-hidden border border-hairline bg-panel p-0 shadow-modal sm:max-w-[40rem]">
        <DialogTitle className="sr-only">Search Last Mile</DialogTitle>
        <DialogDescription className="sr-only">Search screens, incidents, warnings, messages, languages and team members. Use the arrow keys to move and Enter to open.</DialogDescription>
        <div className="flex items-center gap-2.5 border-b border-hairline px-3.5">
          <Search aria-hidden className="size-4 shrink-0 text-steel" />
          <input
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-activedescendant={results[activeIndex] ? `command-${results[activeIndex].id}` : undefined}
            aria-autocomplete="list"
            aria-label="Search Last Mile"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search incidents, warnings, languages, people…"
            className="h-12 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-steel/80"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div ref={listRef} id="command-results" role="listbox" aria-label="Search results" className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
              <SearchX aria-hidden className="size-5 text-steel" />
              <p className="text-[0.8125rem] font-medium text-ink">Nothing matches &ldquo;{query}&rdquo;</p>
              <p className="max-w-sm text-xs leading-4 text-steel">Search covers screens, the Ida replay, live National Weather Service warnings, supported languages and the sample team.</p>
            </div>
          ) : (
            results.map((item, i) => {
              const Icon = iconFor(item.icon);
              const header = item.group !== lastGroup ? item.group : null;
              lastGroup = item.group;
              const selected = i === activeIndex;
              return (
                <div key={item.id} role="presentation">
                  {header ? (
                    <p role="presentation" className="flex items-center gap-2 px-2 pt-2.5 pb-1">
                      <span className="eyebrow">{header}</span>
                      {DEMO_GROUPS.has(item.group) ? <DemoBadge size="xs" /> : null}
                    </p>
                  ) : null}
                  <div
                    id={`command-${item.id}`}
                    role="option"
                    aria-selected={selected}
                    data-index={i}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(item)}
                    className={cn("flex min-h-9 cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-[0.8125rem]", selected ? "bg-well text-ink" : "text-ink")}
                  >
                    <Icon aria-hidden className={cn("size-4 shrink-0", item.icon === "warning" ? "text-crimson" : "text-steel")} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate">{item.label}</span>
                        {item.demo ? <DemoBadge size="xs" /> : null}
                      </span>
                      {item.hint ? (
                        <span lang={item.hintLang} className="block truncate text-xs text-steel">
                          {item.hint}
                        </span>
                      ) : null}
                    </span>
                    {item.tag ? <span className="mono shrink-0 text-[0.6875rem] text-steel">{item.tag}</span> : null}
                    {selected ? <CornerDownLeft aria-hidden className="size-3.5 shrink-0 text-steel" /> : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-hairline px-3.5 py-2 text-[0.6875rem] text-steel">
          <p className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> move
            </span>
            <span className="flex items-center gap-1">
              <Kbd>↵</Kbd> open
            </span>
          </p>
          <p aria-live="polite">{liveNote ?? `${results.length} result${results.length === 1 ? "" : "s"}`}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
