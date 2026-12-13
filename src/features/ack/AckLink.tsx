"use client";

import { QrCode } from "lucide-react";
import type { VerificationRecord } from "@/contracts";
import { ackPath, LOCAL_ONLY } from "./payload";

/** Link from a real, server-made export to its acknowledgement page (local preview). */
export function AckLink({ record }: { record: VerificationRecord }) {
  const href = ackPath(record.textHash, {
    v: 1,
    t: record.text,
    l: record.languageCode,
    a: record.alertId,
    f: record.channel,
    e: record.exportedAt,
  });
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <a href={href} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3">
        <QrCode aria-hidden className="size-4" /> Acknowledgement link and QR
      </a>
      <span className="text-xs text-muted-foreground">{LOCAL_ONLY}</span>
    </p>
  );
}
