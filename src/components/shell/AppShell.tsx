"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { NAV_ITEMS } from "@/lib/routes";
import { useShellStore } from "@/stores/shell";
import { cn } from "cn";
import { CommandMenu } from "./CommandMenu";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { SidebarContent } from "./Sidebar";
import { StatusBar } from "./StatusBar";
import { TopBar } from "./TopBar";

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.getAttribute("role") === "textbox";
}

/**
 * The signed-in application frame: collapsible sidebar, compact top bar, scrolling main area and status
 * strip. Every screen in src/app/(app) renders inside it. Pages never touch this file: they use
 * <Page>, <PageHeader>, <TopBarActions> and usePageCrumb.
 *
 * Keyboard: Cmd/Ctrl+K search, "[" sidebar, "?" shortcuts, "G" then a letter to go to a screen.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const collapsed = useShellStore((s) => s.sidebarCollapsed);
  const mobileNavOpen = useShellStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useShellStore((s) => s.setMobileNavOpen);
  const router = useRouter();
  const goPending = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Saved preferences (sidebar, organization, current incident) load after mount so server and client HTML match.
  useEffect(() => {
    void useShellStore.persist.rehydrate();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const state = useShellStore.getState();
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        state.setCommandOpen(!state.commandOpen);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || state.commandOpen) return;
      if (goPending.current) {
        clearTimeout(goPending.current);
        goPending.current = null;
        const item = NAV_ITEMS.find((n) => n.shortcut === e.key.toLowerCase());
        if (item) {
          e.preventDefault();
          router.push(item.href);
        }
        return;
      }
      if (e.key === "[") {
        e.preventDefault();
        state.toggleSidebar();
      } else if (e.key === "?") {
        e.preventDefault();
        state.setShortcutsOpen(true);
      } else if (e.key.toLowerCase() === "g" && !e.shiftKey) {
        goPending.current = setTimeout(() => {
          goPending.current = null;
        }, 1200);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <div className="flex h-dvh min-h-0 w-full overflow-hidden bg-canvas">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <aside
        aria-label="Sidebar"
        data-collapsed={collapsed}
        className={cn(
          "z-shell hidden shrink-0 border-r border-hairline bg-panel transition-[width] duration-base ease-lm md:block",
          collapsed ? "w-[var(--lm-sidebar-collapsed)]" : "w-[var(--lm-sidebar-width)]",
        )}
      >
        <SidebarContent collapsed={collapsed} />
      </aside>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" showCloseButton={false} className="w-[17rem] max-w-[85vw] gap-0 border-hairline bg-panel p-0 md:hidden">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">Screens, current incident, notifications and profile.</SheetDescription>
          <SidebarContent onNavigate={() => setMobileNavOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main id="main" tabIndex={-1} className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto outline-none">
          {children}
        </main>
        <StatusBar />
      </div>

      <CommandMenu />
      <ShortcutsDialog />
    </div>
  );
}
