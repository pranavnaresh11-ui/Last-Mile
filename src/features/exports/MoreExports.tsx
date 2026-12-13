"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, Download } from "lucide-react";
import type { ExportResult } from "@/contracts";
import { useAlert, useLanguages } from "@/hooks/api";
import {
  buildBanner,
  buildEmail,
  buildEml,
  buildSocial,
  MORE_EXPORT_LIMITS,
  moreExportFilename,
  moreExportSource,
  type Measured,
} from "./formats";

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
      className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3 text-sm"
    >
      {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      {copied ? "Copied" : label}
    </button>
  );
}

function DownloadButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3 text-sm">
      <Download aria-hidden className="size-4" /> {children}
    </button>
  );
}

function Count({ m, note }: { m: Measured; note: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      <span className={m.fits ? "tabular" : "tabular font-medium text-lm-severity"}>
        {m.count} of {m.limit} characters
      </span>{" "}
      · {note}
    </p>
  );
}

function TooLong() {
  return (
    <p role="status" className="rounded-md border border-lm-warning/60 p-2 text-sm text-lm-warning">
      Too long for this format. We never shorten checked text, so this format is not offered for it.
    </p>
  );
}

/**
 * Email, web banner and social post (planned item "More exports"). Rendered by the export panel only after the
 * server returned a ready export; everything here is derived from that response's record text, never retyped.
 */
export function MoreExports({ result, candidateText, mode }: { result: ExportResult; candidateText: string; mode: "live" | "demo" }) {
  const alertQ = useAlert(result.record?.alertId ?? null, mode);
  const langsQ = useLanguages();
  const code = result.record?.languageCode ?? "";
  const languageName = langsQ.data?.languages.find((l) => l.code === code)?.name ?? code;
  const alert = alertQ.data?.alert ?? null;
  const src = moreExportSource(result, candidateText, alert, languageName);
  if (!src) return null;
  if (alertQ.isPending) return <p className="text-sm text-muted-foreground">Preparing more export formats…</p>;

  const email = buildEmail(src);
  const banner = buildBanner(src);
  const social = buildSocial(src);

  return (
    <section aria-labelledby="more-exports-h" data-testid="more-exports" className="space-y-4 border-t border-border pt-4">
      <div>
        <h3 id="more-exports-h" className="text-base font-semibold">More export formats</h3>
        <p className="text-sm text-muted-foreground">
          Made from the exact text the server just re-checked, with the unofficial-draft line and the source link. Nothing here is sent anywhere.
        </p>
        {!src.sourceUrl ? <p className="text-sm text-lm-warning">This alert has no usable source link, so the formats say so instead.</p> : null}
      </div>

      <div className="space-y-2" data-testid="export-email">
        <h4 className="text-sm font-semibold">Email (unsent draft)</h4>
        <p className="text-sm">
          <span className="font-medium">Subject:</span> {email.subject}
        </p>
        <Count m={email.subjectMeasure} note={MORE_EXPORT_LIMITS.emailSubject.note} />
        <pre lang={src.languageCode} className="max-h-60 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs whitespace-pre-wrap">
          {email.body}
        </pre>
        <Count m={email.bodyMeasure} note={MORE_EXPORT_LIMITS.email.note} />
        {email.fits ? (
          <div className="flex flex-wrap gap-2">
            <CopyButton text={`Subject: ${email.subject}\n\n${email.body}`} label="Copy email" />
            <DownloadButton onClick={() => download(moreExportFilename(src.alertId, src.languageCode, "email", "eml"), buildEml(email), "message/rfc822")}>
              Download draft .eml
            </DownloadButton>
          </div>
        ) : (
          <TooLong />
        )}
      </div>

      <div className="space-y-2" data-testid="export-banner">
        <h4 className="text-sm font-semibold">Web banner (HTML snippet)</h4>
        <iframe
          title="Web banner preview"
          sandbox=""
          srcDoc={`<!doctype html><html lang="en"><body style="margin:8px">${banner.html}</body></html>`}
          className="h-56 w-full rounded-md border border-border bg-white"
        />
        <pre className="max-h-48 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs whitespace-pre-wrap">{banner.html}</pre>
        <Count m={banner.measure} note={MORE_EXPORT_LIMITS.banner.note} />
        {banner.measure.fits ? (
          <div className="flex flex-wrap gap-2">
            <CopyButton text={banner.html} label="Copy HTML" />
            <DownloadButton onClick={() => download(moreExportFilename(src.alertId, src.languageCode, "banner", "html"), banner.html, "text/html;charset=utf-8")}>
              Download .html
            </DownloadButton>
          </div>
        ) : (
          <TooLong />
        )}
      </div>

      <div className="space-y-2" data-testid="export-social">
        <h4 className="text-sm font-semibold">Social post</h4>
        <pre lang={src.languageCode} className="max-h-60 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs whitespace-pre-wrap">
          {social.text}
        </pre>
        <Count m={social.measure} note={MORE_EXPORT_LIMITS.social.note} />
        {social.measure.fits ? (
          <div className="flex flex-wrap gap-2">
            <CopyButton text={social.text} label="Copy post" />
            <DownloadButton onClick={() => download(moreExportFilename(src.alertId, src.languageCode, "social", "txt"), social.text, "text/plain;charset=utf-8")}>
              Download .txt
            </DownloadButton>
          </div>
        ) : (
          <TooLong />
        )}
      </div>
    </section>
  );
}
