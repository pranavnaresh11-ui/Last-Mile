"use client";

import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import type { GateResult } from "@/contracts";
import { HANDOFF_KEY } from "./storage";

/** Studio button: hands the current, unedited gate result to /readback in this tab (sessionStorage only). */
export function StudioHandoff({ gate }: { gate: GateResult }) {
  const router = useRouter();
  return (
    <section aria-labelledby="readback-h" className="space-y-2 rounded-lg border border-border bg-card p-4">
      <h2 id="readback-h" className="text-base font-semibold">Test with native readers</h2>
      <p className="text-sm text-muted-foreground">
        Build a short comprehension test from the original facts and see whether real readers understand every “do not”.
      </p>
      <button
        type="button"
        onClick={() => {
          window.sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(gate));
          router.push("/readback?from=studio");
        }}
        className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
      >
        <Users aria-hidden className="size-4" /> Test with native readers
      </button>
    </section>
  );
}
