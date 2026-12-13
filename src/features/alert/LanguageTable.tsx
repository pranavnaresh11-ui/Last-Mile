"use client";

import Link from "next/link";
import { useState } from "react";
import { CircleCheck, Clock, TriangleAlert } from "lucide-react";
import { estimateLabel } from "@/components/common/EstimateText";
import type { LanguageEstimate } from "@/contracts";
import { cn } from "cn";
import type { SupportBadge } from "@/core/metrics";
import { badgeFor, SupportBadgeText } from "@/features/support/SupportBadgeText";
import { FLAG_TEXT, languageFlag, splitMethodLabel } from "./labels";

const FLAG_STYLE = {
  phone_alerts: { Icon: CircleCheck, className: "text-muted-foreground" },
  fcc_template: { Icon: Clock, className: "text-muted-foreground" },
  no_template: { Icon: TriangleAlert, className: "font-semibold text-lm-warning" },
} as const;

const INITIAL_ROWS = 12;

/** Languages with precomputed demo drafts (DEMO DATA): only these open with a ready verdict in demo mode. */
const DEMO_DRAFT_LANGS = new Set(["bn", "vi"]);

function studioHref(alertId: string, code: string, mode: "live" | "demo") {
  return `/alerts/${encodeURIComponent(alertId)}/studio?lang=${encodeURIComponent(code)}&format=wea360&mode=${mode}`;
}

export function LanguageTable({
  languages,
  alertId,
  mode,
  support,
}: {
  languages: LanguageEstimate[];
  alertId: string;
  mode: "live" | "demo";
  support: Record<string, SupportBadge>;
}) {
  const [showAll, setShowAll] = useState(false);
  if (languages.length === 0) return <p className="text-sm text-muted-foreground">No language data for this area.</p>;
  const draftLangs = mode === "demo" ? languages.filter((l) => l.supportedByLastMile && DEMO_DRAFT_LANGS.has(l.code)) : [];
  return (
    <section aria-labelledby="langs-h" className="space-y-2">
      <h2 id="langs-h" className="text-base font-semibold">Languages in this warning area</h2>
      <p className="text-xs text-muted-foreground">
        People 5 and older who speak English less than &ldquo;very well&rdquo;, by language spoken at home. Estimates with 90% ranges.
      </p>
      {draftLangs.length > 0 ? (
        <p className="text-sm">
          Start with a checked demo draft:{" "}
          {draftLangs.map((l, i) => (
            <span key={l.code}>
              {i > 0 ? ", " : null}
              <Link href={studioHref(alertId, l.code, mode)} className="text-lm-accent underline-offset-2 hover:underline">
                {l.name}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
      <ol className="divide-y divide-border rounded-lg border border-border">
        {(showAll ? languages : languages.slice(0, INITIAL_ROWS)).map((l, i) => {
          const flag = languageFlag(l);
          const { Icon, className } = FLAG_STYLE[flag];
          const split = splitMethodLabel(l.splitMethod);
          return (
            <li
              key={l.code}
              className={cn("flex flex-col gap-2 p-3 sm:flex-row sm:items-center", flag === "no_template" && "bg-lm-warning/5")}
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  <span className="tabular mr-2 text-muted-foreground">{i + 1}.</span>
                  {l.name}
                  {l.isGroup ? <span className="ml-1 text-xs font-normal text-muted-foreground">(Census group)</span> : null}
                </p>
                <p className="tabular text-sm text-muted-foreground">
                  {estimateLabel(l.estimate)}
                  {split ? <span className="ml-1 text-xs">({split})</span> : null}
                </p>
                <p className={cn("mt-0.5 inline-flex items-center gap-1 text-xs", className)}>
                  <Icon aria-hidden className="size-3.5" />
                  {FLAG_TEXT[flag]}
                </p>
                <p className="mt-1">
                  <SupportBadgeText badge={badgeFor(support, l.code)} prefix="Support:" />
                </p>
              </div>
              <div className="shrink-0">
                {l.supportedByLastMile ? (
                  <>
                  <Link
                    href={studioHref(alertId, l.code, mode)}
                    className={cn(
                      "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium",
                      mode === "demo" && !DEMO_DRAFT_LANGS.has(l.code)
                        ? "border border-border bg-background hover:bg-muted"
                        : "bg-primary text-primary-foreground hover:bg-primary/85",
                    )}
                  >
                    Write alert in {l.name}
                  </Link>
                  {mode === "demo" && DEMO_DRAFT_LANGS.has(l.code) ? (
                    <span className="mt-1 block text-xs text-muted-foreground sm:text-right">Checked demo draft ready</span>
                  ) : null}
                  </>
                ) : (
                  <span className="block max-w-56 text-xs text-muted-foreground sm:text-right">Not yet supported: no sourced word lists</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {languages.length > INITIAL_ROWS ? (
        <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="text-sm text-lm-accent underline-offset-2 hover:underline">
          {showAll ? "Show fewer languages" : `Show all ${languages.length} languages`}
        </button>
      ) : null}
    </section>
  );
}
