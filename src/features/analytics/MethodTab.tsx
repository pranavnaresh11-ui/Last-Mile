"use client";

import { ExternalLink } from "lucide-react";
import { COPY } from "@/contracts";
import { ModelName } from "@/components/common/ModelName";
import { DetailList, DetailRow, Panel, PanelBody, PanelHeader, Section } from "@/components/common/Panel";
import { Inl, Markdown } from "@/features/honesty/Markdown";
import { parseInline } from "@/features/honesty/mdParse";
import { useHealth } from "@/hooks/api";
import { linkLabel, linkifyCodeUrls, methodParts, parseSources, type SourceEntry } from "./content";

export interface MethodContent {
  method: string | null;
  competitors: string | null;
  sources: string | null;
}

function Missing({ what }: { what: string }) {
  return <p className="text-[0.8125rem] text-steel">{what} has not been written yet.</p>;
}

function SourceItem({ s }: { s: SourceEntry }) {
  return (
    <li className="space-y-1 py-2.5">
      <p className="text-[0.8125rem] leading-5">
        {s.href ? (
          <a href={s.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-baseline gap-1 font-medium text-ink underline decoration-steel/50 underline-offset-2 hover:decoration-signal">
            {s.title}
            <ExternalLink aria-hidden className="size-3 shrink-0 self-center text-steel" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : (
          <span className="font-medium text-ink">{s.title}</span>
        )}
      </p>
      {s.description ? (
        <p className="text-xs leading-5 text-steel">
          <Inl nodes={parseInline(linkifyCodeUrls(s.description))} />
        </p>
      ) : null}
      {s.notes.map((n) => (
        <p key={n} className="text-xs leading-5 break-words text-steel">
          <Inl nodes={parseInline(linkifyCodeUrls(n))} />
        </p>
      ))}
      {s.moreLinks.length > 0 ? (
        <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
          {s.moreLinks.map((href) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-steel underline decoration-steel/40 underline-offset-2 hover:text-ink">
                {linkLabel(href)}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {s.accessed ? <p className="mono text-[0.6875rem] text-steel/80">Accessed {s.accessed}</p> : null}
    </li>
  );
}

/** The former Honesty Center: what the test measures first, one limitations list, prior art, sources, then engineering detail. */
export function MethodTab({ content, measured }: { content: MethodContent; measured: boolean }) {
  const parts = methodParts(content.method);
  const groups = parseSources(content.sources);
  const models = useHealth().data?.models;
  const sourceCount = groups.reduce((n, g) => n + g.entries.length, 0);
  return (
    <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <aside aria-label="At a glance" className="space-y-4 lg:sticky lg:top-4 lg:order-last">
        <Panel>
          <PanelHeader as="h2" title="At a glance" />
          <PanelBody className="space-y-3">
            <DetailList>
              <DetailRow label="Test run">{measured ? "On record" : "Not measured yet"}</DetailRow>
              <DetailRow label="Generator now"><ModelName id={models?.generator} fallback="Not configured" /></DetailRow>
              <DetailRow label="Verifier now"><ModelName id={models?.verifier} fallback="Not configured" /></DetailRow>
              <DetailRow label="Sources listed" mono>{sourceCount > 0 ? sourceCount : "n/a"}</DetailRow>
            </DetailList>
            <p className="text-xs leading-5 text-steel">{COPY.neverSends}</p>
          </PanelBody>
        </Panel>
        <nav aria-label="On this page" className="hidden text-[0.8125rem] lg:block">
          <p className="eyebrow mb-1.5">On this page</p>
          <ul className="space-y-1 border-l border-hairline">
            {[
              ["#plan-h", "What the test lab measures"],
              ["#cannot-h", "What this cannot do"],
              ["#others-h", "Who else works on this"],
              ["#sources-h", "Sources"],
              ["#engineers", "For engineers"],
            ].map(([href, label]) => (
              <li key={href}>
                <a href={href} className="-ml-px block border-l border-transparent pl-3 text-steel transition-colors duration-fast hover:border-signal hover:text-ink">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="max-w-reading min-w-0 space-y-10">
      <Section id="plan-h" title="What the test lab measures" description="The test plan, before any result.">
        {parts.testPlan ? <Markdown source={parts.testPlan} shift={1} /> : <Missing what="The test plan" />}
      </Section>

      <Section id="cannot-h" title="What this cannot do">
        <ul className="list-disc space-y-1.5 pl-5 text-[0.8125rem] leading-6 text-steel marker:text-steel/60">
          {COPY.limitations.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </Section>

      <Section id="others-h" title="Who else works on this">
        {content.competitors ? <Markdown source={content.competitors} dropTitle shift={1} /> : <Missing what="The comparison table" />}
      </Section>

      <Section id="sources-h" title="Sources" description="Each title opens the source.">
        {groups.length > 0 ? (
          <div className="space-y-5">
            {groups.map((g) => (
              <div key={g.heading}>
                <h3 className="eyebrow">{g.heading}</h3>
                <ul className="divide-y divide-hairline">
                  {g.entries.map((s) => (
                    <SourceItem key={s.title} s={s} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : content.sources ? (
          <Markdown source={content.sources} dropTitle shift={1} />
        ) : (
          <Missing what="The sources list" />
        )}
      </Section>

      <details id="engineers" className="group scroll-mt-4 rounded-xl border border-hairline bg-panel">
        <summary className="cursor-pointer px-4 py-3 text-[0.8125rem] font-medium text-ink">
          For engineers: how the pipeline works
          <span className="ml-2 font-normal text-steel">Data tables, counting rules and the two check layers</span>
        </summary>
        <div className="space-y-4 border-t border-hairline px-4 py-4">
          <p className="rounded-lg border border-hairline bg-well px-3 py-2 text-xs leading-5 text-steel">
            Models on this server right now: generator <span className="text-ink"><ModelName id={models?.generator} fallback="not configured" /></span>, verifier{" "}
            <span className="text-ink"><ModelName id={models?.verifier} fallback="not configured" /></span>. If the text below names different models, this line and each result&apos;s own record
            are the ones to trust.
          </p>
          {parts.engineering.length > 0 ? (
            parts.engineering.map((s) => (
              <div key={s.title} className="space-y-2">
                <h3 className="text-[0.8125rem] font-medium text-ink">{s.title.charAt(0) + s.title.slice(1).toLowerCase()}</h3>
                <Markdown source={s.body} shift={2} />
              </div>
            ))
          ) : (
            <Missing what="The method summary" />
          )}
        </div>
      </details>
      </div>
    </div>
  );
}
