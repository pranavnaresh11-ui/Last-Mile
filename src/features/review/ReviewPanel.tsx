"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import type { Format, VerificationRecord } from "@/contracts";
import { isEdited, isPlaceholderGate, type StudioState } from "@/features/studio/logic";
import { attachRecord, newReview, reviewKey, subjectFromGate, withSubject, NO_ACCOUNTS_LABEL } from "./logic";
import { ReviewWorkspace } from "./ReviewWorkspace";
import { useStoredReview } from "./useReview";

/**
 * Multi-agency review inside the Studio, for the text the server last checked. Stored in this browser per
 * alert, language and format; shared by downloading the review file. It never opens export.
 */
export function ReviewPanel({
  state,
  alertId,
  languageCode,
  format,
  exportRecord,
}: {
  state: StudioState;
  alertId: string;
  languageCode: string;
  format: Format;
  exportRecord: VerificationRecord | null;
}) {
  const gate = state.gate && !isPlaceholderGate(state.gate) && !isEdited(state) && state.gate.format === format ? state.gate : null;
  const [stored, save] = useStoredReview(reviewKey(alertId, languageCode, format));
  const file = useMemo(() => {
    if (!gate) return null;
    const subject = subjectFromGate(gate);
    const now = gate.checkedAt;
    return stored ? withSubject(stored, subject, now) : newReview(subject, now);
  }, [gate, stored]);

  // Attach the server's export record for this exact text to the review (approval trail + record travel together).
  useEffect(() => {
    if (!file || !exportRecord) return;
    const r = attachRecord(file, exportRecord, new Date().toISOString());
    if (r.ok && r.file !== file) save(r.file);
  }, [file, exportRecord, save]);

  return (
    <section aria-labelledby="review-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="review-h" className="text-base font-semibold">Multi-agency review</h2>
        <Link href="/review" className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">
          Open a review file someone sent you
        </Link>
      </div>
      {file ? (
        <ReviewWorkspace file={file} onChange={save} fromFile={false} />
      ) : (
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>{state.gate && isEdited(state) ? "The text was edited. Check the edited text to review it." : "Review opens once the server has checked this text."}</p>
          <p>{NO_ACCOUNTS_LABEL}</p>
        </div>
      )}
    </section>
  );
}
