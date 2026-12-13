"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { LimitationNote } from "@/components/common/LimitationNote";
import { SourceLink } from "@/components/common/SourceLink";
import { ALL, filterEntries, hazardOptions, languageOptions, prepareHref, textDir, type LibraryEntry } from "./logic";

const select = "h-9 rounded-md border border-border bg-background px-2 text-sm";

export interface LibraryViewProps {
  entries: LibraryEntry[];
  /** App language codes Last Mile can check (content/languages). */
  supported: { code: string; name: string }[];
  sourceUrl: string;
  retrievedAt: string;
}

export function LibraryView({ entries, supported, sourceUrl, retrievedAt }: LibraryViewProps) {
  const hazards = useMemo(() => hazardOptions(entries), [entries]);
  const languages = useMemo(() => languageOptions(entries), [entries]);
  const [hazard, setHazard] = useState<string>(ALL);
  const [language, setLanguage] = useState<string>("en");
  const [query, setQuery] = useState("");
  const shown = useMemo(() => filterEntries(entries, { hazard, language, query }), [entries, hazard, language, query]);
  const supportedCodes = useMemo(() => supported.map((s) => s.code), [supported]);
  const supportedNames = supported.map((s) => s.name).join(" and ");

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">Preparedness library</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          The FCC&rsquo;s official fill-in-the-blank phone-alert templates: {hazards.length} alert types in {languages.length} languages, as published. Open one in Preparedness Mode to draw an area and prepare a checked
          message before the next storm.
        </p>
        <p className="text-xs text-muted-foreground">
          Source: <SourceLink href={sourceUrl}>FCC multilingual WEA templates</SourceLink>, retrieved {retrievedAt}. Read only: this page shows the templates exactly as stored in the repo.
        </p>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/prepare/library/drills" className="inline-flex h-8 items-center rounded-md border border-border px-3 hover:bg-accent">
            Practice: keep the &ldquo;do not&rdquo; drill
          </Link>
          <Link href="/prepare" className="inline-flex h-8 items-center rounded-md border border-border px-3 hover:bg-accent">
            Back to Preparedness Mode
          </Link>
        </div>
      </header>

      <section aria-labelledby="filter-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 id="filter-h" className="text-base font-semibold">Filter</h2>
        <div className="flex flex-wrap gap-4">
          <label className="space-y-1 text-sm">
            <span className="block">Hazard</span>
            <select value={hazard} onChange={(e) => setHazard(e.target.value)} className={select}>
              <option value={ALL}>All hazards</option>
              {hazards.map((h) => (
                <option key={h.key} value={h.key}>
                  {h.title}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="block">Language</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className={select}>
              <option value={ALL}>All languages</option>
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="block">Search text</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} className={`${select} w-56`} placeholder="e.g. do not" />
          </label>
        </div>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          Showing {shown.length} of {entries.length} templates.
        </p>
        <LimitationNote>
          Preparedness Mode writes from English, so &ldquo;Open in Preparedness Mode&rdquo; always starts from the English template of the same hazard. Last Mile can check {supportedNames || "no languages yet"}; for those the language is
          preselected. The FCC translations shown here are the human reference, not Last Mile output.
        </LimitationNote>
      </section>

      {shown.length === 0 ? (
        <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">No template matches these filters.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" aria-label="Templates">
          {shown.map((e) => (
            <li key={e.id} className="space-y-2 rounded-lg border border-border bg-card p-4" data-template={e.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold">
                  {e.fccTitle} <span className="font-normal text-muted-foreground">· {e.languageName}</span>
                </h3>
                <span className="tabular text-xs text-muted-foreground">
                  {e.graphemes} characters as a template (placeholders unfilled)
                </span>
              </div>
              {e.sourceIssue ? (
                <p className="flex gap-2 text-xs text-lm-warning">
                  <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  FCC source issue: {e.sourceIssue}
                </p>
              ) : null}
              <p lang={e.language} dir={textDir(e.language)} className="rounded-md border border-border bg-background p-3 text-sm whitespace-pre-wrap">
                {e.text}
              </p>
              <Link
                href={prepareHref(e.alertTypeKey, e.language, supportedCodes)}
                className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/85"
                aria-label={`Open ${e.fccTitle} in Preparedness Mode`}
              >
                Open in Preparedness Mode
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
