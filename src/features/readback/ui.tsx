"use client";

import type { ReactNode } from "react";
import { cn } from "cn";

export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function downloadFile(name: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const btn =
  "inline-flex h-9 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted disabled:pointer-events-none disabled:opacity-50";
export const btnPrimary =
  "inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:pointer-events-none disabled:opacity-50";
export const field = "block w-full rounded-md border border-border bg-background p-2 text-sm";

export function Panel({ id, title, children, className }: { id: string; title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("space-y-3 rounded-lg border border-border bg-card p-4", className)}>
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The translated message, marked with its language so screen readers and fonts handle it. */
export function MessageText({ text, lang, className }: { text: string; lang: string; className?: string }) {
  return (
    <p
      lang={lang}
      dir="auto"
      className={cn("rounded-md border border-border bg-background p-3 text-lg leading-relaxed whitespace-pre-wrap", className)}
    >
      {text}
    </p>
  );
}
