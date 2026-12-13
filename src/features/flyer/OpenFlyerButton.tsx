"use client";

import { useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import type { ExportResult } from "@/contracts";
import { FLYER_HANDOFF_KEY, handoffFromExport } from "./logic";

/** Shown in the export panel after a ready flyer-format export: hands the text and token to the flyer page (this tab only). */
export function OpenFlyerButton({ result, token, candidateText, mode }: { result: ExportResult; token: string; candidateText: string; mode: "live" | "demo" }) {
  const router = useRouter();
  const handoff = handoffFromExport(result, token, candidateText, mode);
  if (!handoff) return null;
  return (
    <button
      type="button"
      onClick={() => {
        try {
          window.sessionStorage.setItem(FLYER_HANDOFF_KEY, JSON.stringify(handoff));
        } catch {
          // Storage unavailable: the flyer page will show NOT CHECKED, which is the safe outcome.
        }
        router.push(`/translate/${encodeURIComponent(handoff.alertId)}/flyer?mode=${mode}`);
      }}
      className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3 text-sm"
    >
      <Printer aria-hidden className="size-4" /> Open flyer print layout
    </button>
  );
}
