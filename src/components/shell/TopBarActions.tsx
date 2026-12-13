"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

export const TOPBAR_ACTIONS_ID = "topbar-actions";

const subscribe = () => () => {};

/**
 * Puts page-specific actions into the top bar, next to search:
 *
 *   <TopBarActions><Button size="sm">Export</Button></TopBarActions>
 *
 * Keep it to one or two compact controls; the rest belongs in the PageHeader.
 * The slot is hidden below the md breakpoint, so never put the only copy of an essential action here.
 */
export function TopBarActions({ children }: { children: React.ReactNode }) {
  // The slot exists only in the browser, after the shell has rendered.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  if (!mounted) return null;
  const slot = document.getElementById(TOPBAR_ACTIONS_ID);
  return slot ? createPortal(children, slot) : null;
}
