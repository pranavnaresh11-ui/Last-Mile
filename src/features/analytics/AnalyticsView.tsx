"use client";

import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { PageBody, PageHeader, PageMeta } from "@/components/common/Page";
import { ModelName } from "@/components/common/ModelName";
import { TopBarActions } from "@/components/shell/TopBarActions";
import { buttonVariants } from "@/components/ui/button";
import { measuredLanguages } from "@/features/honesty/metricsView";
import { routes } from "@/lib/routes";
import { formatEt, shortSha } from "./format";
import { IncidentAnalytics } from "./IncidentAnalytics";
import { MethodTab, type MethodContent } from "./MethodTab";
import { TabStrip } from "./parts";
import type { AnalyticsTab } from "./tabs";
import type { LabData } from "./plan";
import { RegressionLab } from "./RegressionLab";

const TABS: { value: AnalyticsTab; label: string }[] = [
  { value: "lab", label: "Regression lab" },
  { value: "incidents", label: "Incident analytics" },
  { value: "method", label: "Method and limits" },
];

export function AnalyticsView({ lab, content, initialTab }: { lab: LabData; content: MethodContent; initialTab: AnalyticsTab }) {
  const [tab, setTab] = useState<AnalyticsTab>(initialTab);
  const measured = measuredLanguages(lab.metrics).length > 0;
  const m = measured ? lab.metrics : null;

  const select = (next: AnalyticsTab) => {
    setTab(next);
    // Keep the tab in the address so it can be linked and survives a reload, without a server round trip.
    const url = new URL(window.location.href);
    if (next === "lab") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  };

  const breakIt = (
    <Link href={routes.breakIt()} className={buttonVariants({ variant: "outline", size: "sm" })}>
      <FlaskConical aria-hidden />
      Break it yourself
    </Link>
  );

  return (
    <>
      <TopBarActions>{breakIt}</TopBarActions>
      <PageHeader
        title="Analytics and testing"
        description="How often the checks catch planted errors, how often they miss, and what they cannot do. Every number here is a real count from a test run or a live source."
        meta={
          m ? (
            <>
              <PageMeta label="Run" mono>{formatEt(m.runAt)}</PageMeta>
              <PageMeta label="Code" mono>{shortSha(m.gitSha)}</PageMeta>
              <PageMeta label="Generator"><ModelName id={m.modelIds.generator} fallback="not recorded" /></PageMeta>
              <PageMeta label="Verifier"><ModelName id={m.modelIds.verifier} fallback="not recorded" /></PageMeta>
            </>
          ) : (
            <PageMeta label="Test run">Not measured yet</PageMeta>
          )
        }
        actions={<span className="md:hidden">{breakIt}</span>}
        className="pb-0"
      >
        <TabStrip tabs={TABS} value={tab} onChange={select} label="Analytics sections" />
      </PageHeader>
      <PageBody>
        <div role="tabpanel" id={`analytics-panel-${tab}`} aria-labelledby={`analytics-tab-${tab}`}>
          {tab === "lab" ? <RegressionLab data={lab} /> : tab === "incidents" ? <IncidentAnalytics /> : <MethodTab content={content} measured={measured} />}
        </div>
      </PageBody>
    </>
  );
}
