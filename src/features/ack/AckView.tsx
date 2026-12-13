"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Printer, ShieldAlert, ShieldCheck } from "lucide-react";
import { LimitationNote } from "@/components/common/LimitationNote";
import { PlannedTag } from "@/components/common/PlannedTag";
import { COPY } from "@/contracts";
import { absoluteTime } from "@/features/alerts/filter";
import { checkIntegrity, decodePayload, isTextHash, LOCAL_ONLY, type AckPayload } from "./payload";
import { encodeText } from "./qr";
import { QrSvg } from "./QrSvg";
import { addAck, browserStorage, clearAck, readAck, type AckRecord } from "./store";

function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function AckView({ id }: { id: string }) {
  const [state, setState] = useState<{ payload: AckPayload | null; href: string } | null>(null);
  const [record, setRecord] = useState<AckRecord>({ count: 0, lastAt: null });
  const [storageOk, setStorageOk] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const read = () => {
      setState({ payload: decodePayload(window.location.hash), href: window.location.href });
      const s = browserStorage();
      setStorageOk(s !== null);
      setRecord(readAck(s, id));
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [id]);

  const integrity = useMemo(() => (state ? checkIntegrity(id, state.payload) : null), [id, state]);
  const fitsQr = useMemo(() => (state ? encodeText(state.href) !== null : false), [state]);

  const tap = () => {
    const next = addAck(browserStorage(), id);
    if (next) setRecord(next);
    else setStorageOk(false);
  };

  const p = state?.payload ?? null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Acknowledgement link</h1>
        <p role="status" className="rounded-md border border-lm-demo/60 bg-lm-demo/10 p-3 text-sm" data-testid="ack-local-only">
          <span className="font-semibold">{LOCAL_ONLY}</span> Taps on this page are counted only in this browser. Last Mile has no
          database, cannot see who opened this link, and never sends alerts.
        </p>
      </header>

      {!isTextHash(id) ? (
        <p role="alert" className="rounded-md border border-lm-severity/60 p-3 text-sm text-lm-severity">
          This is not a valid acknowledgement link (the id should be the 64-character fingerprint of a checked export).
        </p>
      ) : state === null ? (
        <p className="text-sm text-muted-foreground">Reading the link…</p>
      ) : integrity === "missing" ? (
        <p role="alert" className="rounded-md border border-lm-warning/60 p-3 text-sm">
          This link has no message in it. Acknowledgement links carry the checked text after the # sign; open the full link made from
          a checked export.
        </p>
      ) : integrity === "mismatch" ? (
        <div role="alert" className="flex gap-2 rounded-md border border-lm-severity/60 bg-lm-severity/10 p-3 text-sm">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-lm-severity" />
          <p>
            <span className="font-semibold">The text in this link does not match its fingerprint.</span> It was changed after the link
            was made. Do not use it.
          </p>
        </div>
      ) : p ? (
        <>
          <section aria-labelledby="ack-msg-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
            <h2 id="ack-msg-h" className="text-base font-semibold">
              Message ({languageName(p.l)})
            </h2>
            <p className="text-xs font-semibold text-lm-warning">{COPY.exportHeader}</p>
            <p lang={p.l} dir="auto" className="text-lg leading-relaxed whitespace-pre-wrap" data-testid="ack-text">
              {p.t}
            </p>
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground" data-testid="ack-integrity">
              <ShieldCheck aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              <span>
                The text matches the fingerprint in this link (SHA-256 {id.slice(0, 12)}…), so it was not changed after the link was
                made. This does not prove it was checked: compare the fingerprint with the export&apos;s verification record (textHash).
              </span>
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <dt>Format</dt>
              <dd>{p.f}</dd>
              <dt>Exported</dt>
              <dd>{absoluteTime(p.e) ?? p.e}</dd>
              {p.a ? (
                <>
                  <dt>Alert</dt>
                  <dd className="break-all">
                    <Link className="underline" href={`/incidents/${encodeURIComponent(p.a)}${p.a.startsWith("demo-") ? "?mode=demo" : ""}`}>
                      {p.a}
                    </Link>
                  </dd>
                </>
              ) : null}
            </dl>
            <div className="flex flex-wrap items-center gap-3 print:hidden">
              <button
                type="button"
                onClick={tap}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground"
              >
                <Check aria-hidden className="size-4" /> I understood
              </button>
              <p aria-live="polite" className="text-sm" data-testid="ack-count">
                {storageOk
                  ? `Tapped ${record.count} time${record.count === 1 ? "" : "s"} in this browser${record.lastAt ? ` (last ${absoluteTime(record.lastAt)})` : ""}.`
                  : "This browser does not allow local storage, so taps cannot be counted here."}
              </p>
              {record.count > 0 ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline"
                  onClick={() => {
                    clearAck(browserStorage(), id);
                    setRecord({ count: 0, lastAt: null });
                  }}
                >
                  Clear this browser&apos;s count
                </button>
              ) : null}
            </div>
          </section>

          <section aria-labelledby="ack-share-h" className="space-y-3 rounded-lg border border-border p-4">
            <h2 id="ack-share-h" className="text-base font-semibold">
              Print or share this link
            </h2>
            <p className="text-sm text-muted-foreground">
              The message is inside the link after the # sign. Browsers do not send that part to any server, so Last Mile never receives
              it. Anyone with the link can read the message.
            </p>
            {fitsQr ? (
              <QrSvg text={state!.href} label="QR code for this acknowledgement link" className="size-64 max-w-full sm:size-80" />
            ) : (
              <LimitationNote>This link is too long for a QR code (more than 2,953 bytes). Share the link instead.</LimitationNote>
            )}
            <p className="text-xs break-all text-muted-foreground">{state!.href}</p>
            <div className="flex flex-wrap gap-2 print:hidden">
              <button
                type="button"
                onClick={() => void navigator.clipboard.writeText(state!.href).then(() => setCopied(true))}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3 text-sm"
              >
                {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
                {copied ? "Copied" : "Copy link"}
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3 text-sm">
                <Printer aria-hidden className="size-4" /> Print
              </button>
            </div>
          </section>
        </>
      ) : null}

      <section aria-labelledby="ack-planned-h" className="space-y-2 rounded-lg border border-dashed border-border p-4 print:hidden">
        <h2 id="ack-planned-h" className="flex items-center gap-2 text-base font-semibold">
          <PlannedTag /> Delivery and acknowledgement tracking
        </h2>
        <p className="text-sm text-muted-foreground">
          Not available yet. Counting real deliveries and acknowledgements across many phones needs carrier or IPAWS delivery data and a
          server database. Last Mile has neither, so this page only previews the flow in one browser.
        </p>
      </section>
    </div>
  );
}
