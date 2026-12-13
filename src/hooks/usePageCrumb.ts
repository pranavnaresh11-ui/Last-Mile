"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useShellStore } from "@/stores/shell";

/**
 * Names the last breadcrumb for the current page, e.g. the warning's event instead of its long NWS id.
 * Pass null while the data is loading; the id-based crumb shows until then.
 */
export function usePageCrumb(label: string | null | undefined): void {
  const pathname = usePathname() ?? "";
  const setCrumbOverride = useShellStore((s) => s.setCrumbOverride);
  useEffect(() => {
    if (!label) return;
    setCrumbOverride({ pathname, label });
    return () => setCrumbOverride(null);
  }, [label, pathname, setCrumbOverride]);
}
