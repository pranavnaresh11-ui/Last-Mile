"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { NAV_ITEMS } from "@/lib/routes";
import { useShellStore } from "@/stores/shell";

const GENERAL: { keys: string[]; label: string }[] = [
  { keys: ["⌘", "K"], label: "Search everything (Ctrl K on Windows and Linux)" },
  { keys: ["["], label: "Collapse or expand the sidebar" },
  { keys: ["?"], label: "Show this list" },
  { keys: ["Esc"], label: "Close a menu or dialog" },
];

/** The keyboard shortcuts the shell really handles (see AppShell). */
export function ShortcutsDialog() {
  const open = useShellStore((s) => s.shortcutsOpen);
  const setOpen = useShellStore((s) => s.setShortcutsOpen);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="gap-0 border border-hairline p-0 shadow-modal sm:max-w-md">
        <DialogHeader className="border-b border-hairline px-4 py-3">
          <DialogTitle className="text-sm font-medium">Keyboard shortcuts</DialogTitle>
          <DialogDescription className="text-xs text-steel">Shortcuts are off while you type in a field.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[60vh] gap-5 overflow-y-auto px-4 py-4 sm:grid-cols-2">
          <section aria-labelledby="sc-general">
            <h3 id="sc-general" className="eyebrow pb-2">
              General
            </h3>
            <ul className="space-y-2">
              {GENERAL.map((s) => (
                <li key={s.label} className="flex items-start justify-between gap-3 text-[0.8125rem] text-ink">
                  <span className="text-steel">{s.label}</span>
                  <span className="flex shrink-0 gap-1">
                    {s.keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="sc-goto">
            <h3 id="sc-goto" className="eyebrow pb-2">
              Go to
            </h3>
            <ul className="space-y-2">
              {NAV_ITEMS.map((n) => (
                <li key={n.key} className="flex items-center justify-between gap-3 text-[0.8125rem]">
                  <span className="text-steel">{n.label}</span>
                  <span className="flex shrink-0 gap-1">
                    <Kbd>G</Kbd>
                    <Kbd>{n.shortcut.toUpperCase()}</Kbd>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
