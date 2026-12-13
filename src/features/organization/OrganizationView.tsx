"use client";

import Link from "next/link";
import { ArrowRight, ChevronsUpDown } from "lucide-react";
import { Avatar } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { PageBody, PageHeader, PageMeta } from "@/components/common/Page";
import { DetailList, DetailRow, Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DEMO_ORGANIZATIONS, demoRole } from "@/demo";
import { useLanguages } from "@/hooks/api";
import { routes } from "@/lib/routes";
import { useShellStore } from "@/stores/shell";
import { cn } from "cn";
import { ORG_TABS, eligibleReviewers, roleCounts, type OrgTab } from "./logic";
import { MembersTab, RolesTab } from "./MembersTab";
import { ActivityTab, AuditTab, IncidentsTab, PreferencesTab } from "./OrgTabs";
import { ReviewsTab } from "./ReviewsTab";
import { useOrgStore } from "./store";
import { useOrg, useOrgHydration } from "./useOrg";

/**
 * SCREEN 8: Organization. A restrained settings-style workspace.
 *
 * Sample (DEMO DATA, src/demo): the organizations, people, roles and starting review requests.
 * Real: each draft's automated-check result (/api/compose), the shared incident (/api/alerts),
 * the language list (/api/languages) and the audit history of actions taken in this browser.
 */
export function OrganizationView({ tab }: { tab: OrgTab }) {
  useOrgHydration();
  const { org, roster, assignments } = useOrg();
  const auditCount = useOrgStore((s) => s.audit.filter((e) => e.orgId === org.id).length);
  const counts: Partial<Record<OrgTab, number>> = { members: roster.length, reviews: assignments.length, audit: auditCount };

  return (
    <>
      <PageHeader
        title="Organization"
        badges={<DemoBadge />}
        description="Who is on the team, what each role does and who reviews which draft. The organization and its people are sample data; check results, the incident and the audit history are real."
        meta={
          <>
            <PageMeta label="Workspace">{org.name}</PageMeta>
            <PageMeta label="Type">{org.kind}</PageMeta>
            <PageMeta label="Id" mono>
              {org.id}
            </PageMeta>
          </>
        }
        actions={<OrgSwitch />}
      >
        <nav aria-label="Organization sections" className="-mb-px flex gap-1 overflow-x-auto">
          {ORG_TABS.map((t) => {
            const active = t.id === tab;
            const count = counts[t.id];
            return (
              <Link
                key={t.id}
                href={routes.organization({ tab: t.id === "overview" ? undefined : t.id })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-2 text-[0.8125rem] whitespace-nowrap outline-offset-[-2px]",
                  active ? "border-signal font-medium text-ink" : "border-transparent text-steel hover:text-ink",
                )}
              >
                {t.label}
                {count !== undefined ? <span className="mono rounded bg-well px-1 text-[0.6875rem] leading-4 text-steel">{count}</span> : null}
              </Link>
            );
          })}
        </nav>
      </PageHeader>
      <PageBody>
        {tab === "overview" ? <OverviewTab /> : null}
        {tab === "members" ? <MembersTab /> : null}
        {tab === "roles" ? <RolesTab /> : null}
        {tab === "reviews" ? <ReviewsTab /> : null}
        {tab === "incidents" ? <IncidentsTab /> : null}
        {tab === "activity" ? <ActivityTab /> : null}
        {tab === "audit" ? <AuditTab /> : null}
        {tab === "preferences" ? <PreferencesTab /> : null}
      </PageBody>
    </>
  );
}

/** Same choice as the sidebar switcher: the whole shell follows it. */
function OrgSwitch() {
  const orgId = useShellStore((s) => s.orgId);
  const setOrgId = useShellStore((s) => s.setOrgId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-hairline bg-well px-2.5 text-[0.8125rem] font-medium text-ink outline-offset-0 hover:border-steel/50 aria-expanded:border-steel/50">
        Switch organization <ChevronsUpDown aria-hidden className="size-3.5 text-steel" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between gap-2">
            Sample organizations <DemoBadge size="xs" />
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={orgId} onValueChange={(v) => setOrgId(String(v))}>
            {DEMO_ORGANIZATIONS.map((o) => (
              <DropdownMenuRadioItem key={o.id} value={o.id} className="items-start gap-2 py-1.5">
                <Avatar initials={o.initials} shape="square" size="sm" className="mt-0.5" />
                <span className="min-w-0">
                  <span className="block truncate text-[0.8125rem] text-ink">{o.name}</span>
                  <span className="block truncate text-xs text-steel">{o.kind}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function OverviewTab() {
  const { org, roster, assignments } = useOrg();
  const incident = useShellStore((s) => s.currentIncident);
  const languages = useLanguages();
  const counts = roleCounts(roster);
  const reviewers = roster.filter((m) => demoRole(m.role)?.permissions.reviewMessages);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="space-y-5">
        <Panel aria-labelledby="org-profile">
          <PanelHeader id="org-profile" title="Organization profile" badges={<DemoBadge size="xs" />} />
          <PanelBody className="py-1">
            <div className="flex items-center gap-3 border-b border-hairline py-3">
              <Avatar initials={org.initials} shape="square" size="md" className="border-signal/40 bg-signal/10 text-signal" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{org.name}</p>
                <p className="truncate text-xs text-steel">{org.kind}</p>
              </div>
            </div>
            <DetailList>
              <DetailRow label="Short name">{org.shortName}</DetailRow>
              <DetailRow label="Jurisdiction">{org.jurisdiction}</DetailRow>
              <DetailRow label="Workspace id" mono>
                {org.id}
              </DetailRow>
              <DetailRow label="Sign-in">Not built: no accounts in this build</DetailRow>
              <DetailRow label="Current incident">
                <Link href={routes.incident(incident.id, { mode: incident.dataMode === "demo" ? "demo" : "live" })} className="inline-flex items-center gap-1 underline decoration-hairline underline-offset-4 hover:decoration-steel">
                  {incident.title}
                </Link>
              </DetailRow>
            </DetailList>
          </PanelBody>
          <PanelFooter>
            <span>A fictional organization. No real agency is represented, and the profile cannot be edited.</span>
          </PanelFooter>
        </Panel>

        <Panel aria-labelledby="org-team">
          <PanelHeader
            id="org-team"
            title="Team by role"
            badges={<DemoBadge size="xs" />}
            actions={
              <Link href={routes.organization({ tab: "members" })} className="inline-flex items-center gap-1 text-xs text-steel hover:text-ink">
                All members <ArrowRight aria-hidden className="size-3" />
              </Link>
            }
          />
          <PanelBody flush>
            <ul className="divide-y divide-hairline/70">
              {(Object.keys(counts) as (keyof typeof counts)[]).map((id) => {
                const role = demoRole(id);
                const people = roster.filter((m) => m.role === id);
                return (
                  <li key={id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[0.8125rem] text-ink">{role?.name}</p>
                      <p className="truncate text-xs text-steel">{people.length > 0 ? people.map((p) => p.name).join(", ") : "Nobody has this role"}</p>
                    </div>
                    <span className="mono text-xs text-steel">{counts[id]}</span>
                  </li>
                );
              })}
            </ul>
          </PanelBody>
        </Panel>
      </div>

      <Panel aria-labelledby="org-coverage" className="self-start">
        <PanelHeader
          id="org-coverage"
          title="Reviewer coverage by language"
          description="Languages are the ones the server can draft in. Reviewers are the sample team."
          actions={
            <Link href={routes.organization({ tab: "reviews" })} className="inline-flex items-center gap-1 text-xs text-steel hover:text-ink">
              Review assignments <ArrowRight aria-hidden className="size-3" />
            </Link>
          }
        />
        <PanelBody flush>
          {languages.isPending ? (
            <div className="space-y-2 p-4" aria-busy="true">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : languages.isError ? (
            <p className="p-4 text-[0.8125rem] text-crimson">Could not load the language list from the server, so coverage cannot be shown.</p>
          ) : (
            <table aria-label="Reviewer coverage by language" className="w-full border-collapse text-left text-[0.8125rem]">
              <thead>
                <tr className="border-b border-hairline text-xs text-steel">
                  <th scope="col" className="h-8 px-4 font-medium">
                    Language
                  </th>
                  <th scope="col" className="h-8 px-3 font-medium">
                    Reviewers <DemoBadge size="xs" className="ml-1 align-middle" />
                  </th>
                  <th scope="col" className="h-8 px-4 text-right font-medium">
                    Open requests
                  </th>
                </tr>
              </thead>
              <tbody>
                {languages.data.languages.map((l) => {
                  const who = eligibleReviewers(roster, l.code);
                  const open = assignments.filter((a) => a.languageCode === l.code).length;
                  return (
                    <tr key={l.code} className="border-b border-hairline/70 last:border-b-0">
                      <th scope="row" className="px-4 py-2.5 align-top font-normal">
                        <span className="text-ink">{l.name}</span>{" "}
                        <span lang={l.code} className="text-steel">
                          {l.nativeName}
                        </span>
                      </th>
                      <td className="px-3 py-2.5 align-top">
                        {who.length > 0 ? (
                          <span className="text-ink">{who.map((m) => m.name).join(", ")}</span>
                        ) : (
                          <StatusBadge status="warn" variant="inline">
                            No reviewer on this team
                          </StatusBadge>
                        )}
                      </td>
                      <td className="mono px-4 py-2.5 text-right align-top text-xs text-steel">{open}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </PanelBody>
        <PanelFooter>
          <span>
            {reviewers.length} of {roster.length} people on this team have a role that reviews drafts. A reviewer approves one exact draft text; an edit clears the approval.
          </span>
        </PanelFooter>
      </Panel>
    </div>
  );
}
