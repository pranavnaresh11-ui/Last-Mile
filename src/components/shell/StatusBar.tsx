"use client";

import { ShieldCheck } from "lucide-react";
import { COPY, CONTRACT_VERSION } from "@/contracts";
import { useHealth } from "@/hooks/api";

/**
 * Persistent footer strip: the never-sends statement on every screen, plus the build and data vintage
 * the server reports (real values from /api/health, shown only once loaded).
 */
export function StatusBar() {
  const health = useHealth().data;
  return (
    <footer className="flex min-h-[var(--lm-statusbar-height)] shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-0.5 border-t border-hairline bg-canvas px-3 py-1 text-[0.6875rem] leading-4 text-steel">
      <p className="flex min-w-0 items-start gap-1.5 sm:items-center">
        <ShieldCheck aria-hidden className="mt-px size-3 shrink-0 sm:mt-0" />
        <span>{COPY.neverSends}</span>
      </p>
      {health ? (
        <p className="mono hidden shrink-0 items-center gap-3 lg:flex">
          {health.dataVintage ? <span title="Census data vintage">{health.dataVintage}</span> : null}
          <span title="API contract version">contract v{CONTRACT_VERSION}</span>
          <span title="Build commit">build {health.buildSha.slice(0, 7)}</span>
        </p>
      ) : null}
    </footer>
  );
}
