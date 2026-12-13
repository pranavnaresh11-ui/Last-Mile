import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { StatusBadge, type StatusKind } from "@/components/common/StatusBadge";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import { FORMAT_LABEL, joinFormats, shortReason, type Story } from "./messages";

export interface MetricsHeadline {
  languageName: string;
  caught: string;
  falseAlarms: string | null;
}

function LanguageName({ name, nativeName, code }: { name: string; nativeName: string | null; code: string }) {
  return (
    <>
      {name}
      {nativeName && nativeName !== name ? (
        <>
          {" "}
          <span lang={code} className="font-normal text-steel">
            {nativeName}
          </span>
        </>
      ) : null}
    </>
  );
}

function Step({
  n,
  href,
  status,
  statusText,
  title,
  children,
  action,
  testId,
}: {
  n: number;
  href: string;
  status: StatusKind;
  statusText: string;
  title: React.ReactNode;
  children: React.ReactNode;
  action: string;
  testId: string;
}) {
  return (
    <li data-testid={testId} className="relative flex min-w-0 flex-col bg-panel">
      <Link href={href} className="group/step flex min-w-0 flex-col gap-2.5 px-4 pt-4 pb-3 transition-colors duration-fast hover:bg-well/50 focus-visible:z-10 focus-visible:outline-offset-[-2px] sm:px-5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="mono text-[0.6875rem] text-steel">{String(n).padStart(2, "0")}</span>
          <StatusBadge status={status}>{statusText}</StatusBadge>
        </span>
        <h3 className="text-[0.9375rem] leading-5 font-medium text-ink">{title}</h3>
        <span className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-ink">
          {action}
          <ArrowRight aria-hidden className="size-3.5 text-steel transition-transform duration-fast group-hover/step:translate-x-0.5 group-hover/step:text-ink motion-reduce:transition-none" />
        </span>
      </Link>
      <details className="group/how mt-auto px-4 pb-4 sm:px-5">
        <summary className="cursor-pointer text-[0.8125rem] font-medium text-steel hover:text-ink">See how</summary>
        <p className="mt-2 text-[0.8125rem] leading-5 text-steel">{children}</p>
      </details>
    </li>
  );
}

/**
 * The replay in three steps: one draft passes, another is blocked and here is the failed check, and here
 * is how often the checks themselves miss. Which language passes is whatever the server's results say.
 */
export function StoryStrip({ story, problem, metrics, incidentId, className }: { story: Story; problem: string | null; metrics: MetricsHeadline[]; incidentId: string; className?: string }) {
  const { pass, blocked } = story;
  const first = metrics[0];
  return (
    <section aria-labelledby="story-h" className={className}>
      <h2 id="story-h" className="eyebrow mb-2">
        The replay in three steps
      </h2>
      <ol className={cn("grid gap-px overflow-hidden rounded-xl border border-hairline bg-hairline md:grid-cols-3")}>
        {pass ? (
          <Step
            n={1}
            testId="story-pass"
            href={routes.translate(incidentId, { lang: pass.language.code, format: pass.lead.format, mode: "demo" })}
            status="pass"
            statusText="Passed automated checks"
            title={
              <>
                <LanguageName {...pass.language} /> clears the checks
              </>
            }
            action={`Open the ${pass.language.name} draft`}
          >
            {pass.formats.length === 1 ? `The ${FORMAT_LABEL[pass.lead.format].toLowerCase()} draft` : `${pass.formats.length} drafts (${joinFormats(pass.formats)})`} passed every check that ran, and
            the server signed an export token. A person still reads it before it is shared.
          </Step>
        ) : (
          <Step
            n={1}
            testId="story-pass"
            href={routes.translateIndex({ incident: incidentId })}
            status={problem ? "could_not_run" : "not_checked"}
            statusText={problem ? "Could not load" : "No pass to show"}
            title="No draft has passed"
            action="Open Translation & Verification"
          >
            {problem ?? "None of the replay drafts passed the automated checks, so none can be exported."}
          </Step>
        )}

        {blocked ? (
          <Step
            n={2}
            testId="story-blocked"
            href={routes.translate(incidentId, { lang: blocked.language.code, format: blocked.lead.format, mode: "demo" })}
            status="blocked"
            statusText="Export blocked"
            title={
              <>
                <LanguageName {...blocked.language} /> is stopped
              </>
            }
            action="See the failed checks"
          >
            <span className="font-medium text-ink">Why: </span>
            {blocked.reason ? (
              <>
                the check &ldquo;{blocked.reason.label}&rdquo; failed on the {FORMAT_LABEL[blocked.lead.format].toLowerCase()} draft. {shortReason(blocked.reason.reason)}
              </>
            ) : (
              <>the {FORMAT_LABEL[blocked.lead.format].toLowerCase()} draft did not pass the automated checks.</>
            )}
          </Step>
        ) : (
          <Step
            n={2}
            testId="story-blocked"
            href={routes.breakIt()}
            status="not_checked"
            statusText="Nothing blocked"
            title="See a block happen"
            action="Break a translation yourself"
          >
            {problem ?? "No replay draft is blocked right now. Plant an error in a translation and watch the checks stop it."}
          </Step>
        )}

        <Step
          n={3}
          testId="story-miss-rate"
          href={routes.analytics()}
          status={first ? "info" : "not_checked"}
          statusText={first ? "Measured" : "Not measured yet"}
          title="How often the checks miss"
          action="Open Analytics & Testing"
        >
          {first ? (
            <>
              {first.languageName}: {first.caught}
              {first.falseAlarms ? ` ${first.falseAlarms}` : ""}
            </>
          ) : (
            "We will publish every miss; test run pending. No catch rate is shown until the seeded-error run has finished."
          )}
        </Step>
      </ol>
    </section>
  );
}
