"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { ArrowUpRight, Download, History, RotateCcw, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { AvatarStack } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DetailList, DetailRow, Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { Timeline, type TimelineEntry } from "@/components/common/Timeline";
import { DataTable, dataTableColumns } from "@/components/data/DataTable";
import { Field, fieldAria } from "@/components/form/Field";
import { NativeSelect } from "@/components/form/NativeSelect";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_DEMO_ORG_ID, DEMO_ACTIVITY, DEMO_MEMBERS, DEMO_ORGANIZATIONS, demoOrg } from "@/demo";
import { useAlert, useAlerts } from "@/hooks/api";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import { cn } from "cn";
import { AUDIT_ACTION_LABEL, REQUEST_NOTE_MAX, auditToCsv, findMember, formatEt, minutesAgoLabel, type AuditAction, type AuditEntry } from "./logic";
import { useOrgStore } from "./store";
import { useOrg } from "./useOrg";

/** Saves text as a file from the browser. */
export function downloadText(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Shared incidents ---------- */

/** The sample organization that opened the replay workspace. */
const OWNER_ORG_ID = DEFAULT_DEMO_ORG_ID;

export function IncidentsTab() {
  const { org, roster, assignments } = useOrg();
  const unshared = useOrgStore((s) => s.unsharedOrgIds);
  const setShared = useOrgStore((s) => s.setShared);
  const alert = useAlert(DEMO_INCIDENT_ID, "demo");
  const live = useAlerts("live");
  const isOwner = org.id === OWNER_ORG_ID;
  const owner = demoOrg(OWNER_ORG_ID);
  const visible = isOwner || !unshared.includes(org.id);
  const others = DEMO_ORGANIZATIONS.filter((o) => o.id !== OWNER_ORG_ID);

  return (
    <div className="space-y-5">
      <Panel aria-labelledby="org-incidents">
        <PanelHeader
          id="org-incidents"
          title="Shared incidents"
          description="The warning is real: an archived National Weather Service warning, replayed. Which sample organizations can see its workspace is kept in this browser."
        />
        {!visible ? (
          <PanelBody>
            <EmptyState compact icon={Share2} title={`No incidents are shared with ${org.shortName}`}>
              {owner.shortName} stopped sharing the Hurricane Ida replay with this organization. Switch to {owner.shortName} to share it again.
            </EmptyState>
          </PanelBody>
        ) : alert.isPending ? (
          <PanelBody aria-busy="true" className="space-y-2">
            <Skeleton className="h-5 w-64" />
            <Skeleton className="h-4 w-96 max-w-full" />
            <Skeleton className="h-24 w-full" />
          </PanelBody>
        ) : alert.isError ? (
          <PanelBody>
            <ErrorState error={alert.error} title="Could not load the incident" />
          </PanelBody>
        ) : (
          <PanelBody className="grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-medium text-ink">Hurricane Ida replay: {alert.data.alert.event}</h3>
                <DemoBadge size="xs" />
              </div>
              <p className="mt-1 text-xs leading-[1.125rem] text-steel">{alert.data.alert.demoNote ?? "A saved National Weather Service warning."}</p>
              <DetailList className="mt-3">
                <DetailRow label="Area">{alert.data.alert.areaDesc}</DetailRow>
                <DetailRow label="Issued by">{alert.data.alert.senderName}</DetailRow>
                <DetailRow label="Issued" mono>
                  {formatEt(alert.data.alert.sent)}
                </DetailRow>
                <DetailRow label="Incident id" mono>
                  {alert.data.alert.id}
                </DetailRow>
                <DetailRow label={isOwner ? "Opened by" : "Shared by"}>{owner.name}</DetailRow>
              </DetailList>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href={routes.incident(DEMO_INCIDENT_ID, { mode: "demo" })} className={buttonVariants({ size: "sm" })}>
                  Open incident <ArrowUpRight aria-hidden />
                </Link>
                <Link href={routes.map({ incident: DEMO_INCIDENT_ID, mode: "demo" })} className={buttonVariants({ size: "sm", variant: "outline" })}>
                  Open on the map
                </Link>
                <Link href={routes.organization({ tab: "reviews" })} className={cn(buttonVariants({ size: "sm", variant: "ghost" }), "text-steel hover:text-ink")}>
                  {assignments.length} review {assignments.length === 1 ? "request" : "requests"}
                </Link>
              </div>
            </div>

            <div className="min-w-0 space-y-4 lg:border-l lg:border-hairline lg:pl-8">
              <div>
                <p className="eyebrow mb-1.5 flex items-center gap-2">
                  Team on this incident <DemoBadge size="xs" />
                </p>
                <div className="flex items-center gap-3">
                  <AvatarStack people={roster} max={6} />
                  <span className="text-xs text-steel">
                    {roster.length} {roster.length === 1 ? "person" : "people"} from {org.shortName}
                  </span>
                </div>
              </div>
              <div>
                <p className="eyebrow mb-1.5 flex items-center gap-2">
                  Shared with <DemoBadge size="xs" />
                </p>
                {isOwner ? (
                  <ul className="divide-y divide-hairline/70 rounded-lg border border-hairline">
                    {others.map((o) => {
                      const shared = !unshared.includes(o.id);
                      return (
                        <li key={o.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-[0.8125rem] text-ink">{o.name}</p>
                            <p className="text-xs text-steel">{shared ? "Can open the workspace and its drafts" : "Not shared"}</p>
                          </div>
                          <Switch
                            checked={shared}
                            aria-label={`Share the Hurricane Ida replay with ${o.shortName}`}
                            onCheckedChange={(on) => {
                              setShared(org.id, o.id, on, on ? `Hurricane Ida replay shared with ${o.shortName}.` : `Stopped sharing the Hurricane Ida replay with ${o.shortName}.`);
                              toast.success(on ? `Shared with ${o.shortName}` : `No longer shared with ${o.shortName}`, { description: "Saved in this browser only." });
                            }}
                          />
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-[0.8125rem] text-ink">
                    {owner.name} <span className="text-steel">shares this workspace with {org.shortName}. Only the owner can change sharing.</span>
                  </p>
                )}
              </div>
            </div>
          </PanelBody>
        )}
        <PanelFooter>
          <span>Sharing here is a sample of the workflow: with no accounts, it does not restrict what anyone can open.</span>
        </PanelFooter>
      </Panel>

      <section aria-labelledby="org-live" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline px-4 py-3">
        <div className="min-w-0">
          <h2 id="org-live" className="text-[0.8125rem] font-medium text-ink">
            Live warnings
          </h2>
          <p className="text-xs leading-[1.125rem] text-steel">
            {live.isPending
              ? "Checking the National Weather Service feed."
              : live.isError
                ? "The National Weather Service feed could not be read just now."
                : `${live.data.alerts.length} active ${live.data.alerts.length === 1 ? "warning" : "warnings"} in the National Weather Service feed${live.data.stale ? " (last saved copy)" : ""}, as of ${formatEt(live.data.fetchedAt)}.`}{" "}
            Live warnings are not assigned to an organization in this build.
          </p>
        </div>
        <Link href={routes.incidents({ mode: "live" })} className={buttonVariants({ size: "sm", variant: "outline" })}>
          Incident Command <ArrowUpRight aria-hidden />
        </Link>
      </section>
    </div>
  );
}

/* ---------- Activity ---------- */

type ActivityFilter = "all" | "people" | "system";

export function ActivityTab() {
  const { org, rosterData, preferences } = useOrg();
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const memberIds = useMemo(() => new Set(DEMO_MEMBERS.filter((m) => m.orgId === org.id).map((m) => m.id)), [org.id]);
  const mine = DEMO_ACTIVITY.filter((a) => (a.actorId === null ? preferences.showSystemActivity : memberIds.has(a.actorId)));
  const shown = mine.filter((a) => (filter === "all" ? true : filter === "people" ? a.actorId !== null : a.actorId === null)).sort((a, b) => a.minutesAgo - b.minutesAgo);
  const entries: TimelineEntry[] = shown.map((a) => ({
    id: a.id,
    title: a.summary,
    time: `${minutesAgoLabel(a.minutesAgo)} · sample`,
    actor: a.actorId ? (findMember(a.actorId, rosterData)?.name ?? "Former member") : "System",
    demo: true,
  }));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel aria-labelledby="org-activity">
        <PanelHeader
          id="org-activity"
          title="Organization activity"
          badges={<DemoBadge size="xs" />}
          description="An invented feed around the Hurricane Ida replay. It states who did what, never a check result."
          actions={
            <SegmentedControl<ActivityFilter>
              label="Filter activity"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All", count: mine.length },
                { value: "people", label: "People", count: mine.filter((a) => a.actorId !== null).length },
                { value: "system", label: "System", count: mine.filter((a) => a.actorId === null).length },
              ]}
            />
          }
        />
        <PanelBody>
          {entries.length === 0 ? (
            <EmptyState compact icon={History} title="No activity to show">
              {mine.length === 0 ? `The sample feed has no entries for ${org.shortName}.` : "Nothing matches this filter."}
            </EmptyState>
          ) : (
            <Timeline label="Organization activity" entries={entries} />
          )}
        </PanelBody>
      </Panel>
      <aside aria-labelledby="org-activity-real" className="self-start rounded-xl border border-hairline px-4 py-3.5">
        <h2 id="org-activity-real" className="text-[0.8125rem] font-medium text-ink">
          Looking for what really happened?
        </h2>
        <p className="mt-1 text-xs leading-[1.125rem] text-steel">
          This feed is sample data. The audit history lists the actions actually taken on this screen, with their times.
        </p>
        <Link href={routes.organization({ tab: "audit" })} className={cn(buttonVariants({ size: "sm", variant: "outline" }), "mt-3")}>
          Audit history
        </Link>
      </aside>
    </div>
  );
}

/* ---------- Audit history ---------- */

type AuditRow = AuditEntry & { time: string; actionLabel: string; actor: string };

const auditCol = dataTableColumns<AuditRow>();
const AUDIT_COLUMNS = [
  auditCol.accessor("at", { header: "Time (ET)", cell: ({ row }) => <time dateTime={row.original.at}>{row.original.time}</time>, meta: { mono: true, className: "whitespace-nowrap text-steel" } }),
  auditCol.accessor("actionLabel", { header: "Action", meta: { className: "whitespace-nowrap font-medium" } }),
  auditCol.accessor("summary", { header: "What changed", enableSorting: false, meta: { className: "min-w-72" } }),
  auditCol.accessor("actor", { header: "By", meta: { className: "whitespace-nowrap" } }),
  auditCol.accessor((r) => r.ref ?? "", { id: "ref", header: "Reference", enableSorting: false, meta: { mono: true, className: "max-w-48 truncate text-steel" } }),
];

export function AuditTab() {
  const { org, rosterData, preferences } = useOrg();
  const audit = useOrgStore((s) => s.audit);
  const hydrated = useOrgStore((s) => s.hydrated);
  const [action, setAction] = useState<AuditAction | "all">("all");
  const entries = useMemo(() => audit.filter((e) => e.orgId === org.id), [audit, org.id]);
  const rows: AuditRow[] = useMemo(
    () =>
      entries
        .filter((e) => action === "all" || e.action === action)
        .map((e) => ({ ...e, time: formatEt(e.at) ?? e.at, actionLabel: AUDIT_ACTION_LABEL[e.action], actor: `${findMember(e.actorId, rosterData)?.name ?? "Sample user"} (you)` })),
    [entries, action, rosterData],
  );
  const present = [...new Set(entries.map((e) => e.action))];

  const exportAudit = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const nameOf = (id: string) => findMember(id, rosterData)?.name ?? id;
    if (preferences.auditFormat === "json") downloadText(`last-mile-audit-${org.id}-${stamp}.json`, JSON.stringify({ note: "Actions recorded in one browser on the Last Mile Organization screen. Actors are sample users.", organization: org.id, entries }, null, 2), "application/json");
    else downloadText(`last-mile-audit-${org.id}-${stamp}.csv`, auditToCsv(entries, nameOf), "text/csv;charset=utf-8");
    toast.success(`Audit history exported as ${preferences.auditFormat.toUpperCase()}`, { description: `${entries.length} ${entries.length === 1 ? "entry" : "entries"}.` });
  };

  return (
    <Panel aria-labelledby="org-audit">
      <PanelHeader
        id="org-audit"
        title="Audit history"
        description="Every change made on this screen, as it happened. Recorded in this browser only: this build has no server audit log."
        actions={
          <Button size="sm" variant="outline" disabled={entries.length === 0} onClick={exportAudit}>
            <Download aria-hidden /> Export {preferences.auditFormat.toUpperCase()}
          </Button>
        }
      />
      <PanelBody flush>
        <DataTable
          label="Audit history"
          columns={AUDIT_COLUMNS}
          data={rows}
          getRowId={(r) => r.id}
          loading={!hydrated}
          searchable={entries.length > 0}
          searchPlaceholder="Filter audit entries"
          pageSize={15}
          toolbar={
            entries.length > 0 ? (
              <NativeSelect aria-label="Filter by action" value={action} onChange={(e) => setAction(e.target.value as AuditAction | "all")} wrapperClassName="w-full sm:w-56">
                <option value="all">All actions</option>
                {present.map((a) => (
                  <option key={a} value={a}>
                    {AUDIT_ACTION_LABEL[a]}
                  </option>
                ))}
              </NativeSelect>
            ) : undefined
          }
          empty={
            <EmptyState
              compact
              icon={History}
              title="No actions recorded yet"
              action={
                <Link href={routes.organization({ tab: "reviews" })} className={buttonVariants({ size: "sm", variant: "outline" })}>
                  Review assignments
                </Link>
              }
            >
              Change a role, request a review or record a decision and it is listed here with its time and the text version it applied to.
            </EmptyState>
          }
        />
      </PanelBody>
      <PanelFooter>
        <span>The actor is always the sample user, because there is no sign-in. Entries are real actions, kept to the most recent 200.</span>
      </PanelFooter>
    </Panel>
  );
}

/* ---------- Preferences ---------- */

const PreferencesSchema = z.object({
  requestNote: z.string().trim().max(REQUEST_NOTE_MAX, `Keep the note under ${REQUEST_NOTE_MAX} characters.`),
  auditFormat: z.enum(["csv", "json"]),
  showSystemActivity: z.boolean(),
});
type PreferencesForm = z.infer<typeof PreferencesSchema>;

export function PreferencesTab() {
  const { org, preferences } = useOrg();
  const hydrated = useOrgStore((s) => s.hydrated);
  const savePreferences = useOrgStore((s) => s.savePreferences);
  const resetWorkspace = useOrgStore((s) => s.resetWorkspace);
  const [confirming, setConfirming] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isDirty },
  } = useForm<PreferencesForm>({ resolver: zodResolver(PreferencesSchema), defaultValues: preferences });
  const note = useWatch({ control, name: "requestNote" });
  const showSystem = useWatch({ control, name: "showSystemActivity" });

  // Load the saved values once they are read, and again when the organization changes.
  useEffect(() => {
    reset(preferences);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the saved values change identity
  }, [hydrated, org.id, preferences.requestNote, preferences.auditFormat, preferences.showSystemActivity]);

  const submit = handleSubmit((v) => {
    savePreferences(org.id, v, `Preferences saved: audit export as ${v.auditFormat.toUpperCase()}, system activity ${v.showSystemActivity ? "shown" : "hidden"}, review note ${v.requestNote ? "set" : "empty"}.`);
    toast.success("Preferences saved", { description: "Kept in this browser for this organization." });
  });

  return (
    <div className="max-w-3xl space-y-8">
      <form onSubmit={submit} noValidate>
        <SettingsGroup title="Review requests" description="Used when someone on this team requests a review.">
          <Field id="pref-note" label="Default note to the reviewer" hint={`${note.trim().length} of ${REQUEST_NOTE_MAX} characters. Prefilled on a new review request.`} error={errors.requestNote?.message}>
            <Textarea id="pref-note" className="min-h-20 bg-well" {...register("requestNote")} {...fieldAria("pref-note", errors.requestNote?.message, true)} />
          </Field>
        </SettingsGroup>
        <SettingsGroup title="Audit history" description="How the export button on the audit history saves the file.">
          <Field id="pref-audit-format" label="Export format">
            <NativeSelect id="pref-audit-format" wrapperClassName="w-full sm:w-64" {...register("auditFormat")}>
              <option value="csv">CSV (spreadsheet)</option>
              <option value="json">JSON</option>
            </NativeSelect>
          </Field>
        </SettingsGroup>
        <SettingsGroup title="Activity feed" description="What the sample activity feed lists.">
          <label className="flex items-start justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-[0.8125rem] font-medium text-ink">Show system events</span>
              <span className="block text-xs leading-[1.125rem] text-steel">Entries with no person, such as the replay being loaded.</span>
            </span>
            <Switch checked={showSystem} onCheckedChange={(on) => setValue("showSystemActivity", on, { shouldDirty: true })} aria-label="Show system events in the activity feed" />
          </label>
        </SettingsGroup>
        <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
          <Button type="submit" size="sm" disabled={!isDirty}>
            Save preferences
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={!isDirty} onClick={() => reset(preferences)}>
            Discard changes
          </Button>
          <p className="text-xs text-steel">Saved for {org.shortName} in this browser.</p>
        </div>
      </form>

      <section aria-labelledby="org-reset" className="rounded-xl border border-crimson/30 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="org-reset" className="text-[0.8125rem] font-medium text-ink">
              Restore the sample workspace
            </h2>
            <p className="max-w-xl text-xs leading-[1.125rem] text-steel">Clears members you added or removed, role changes, review requests, decisions, sharing, these preferences and the audit history, for both sample organizations.</p>
          </div>
          <Button size="sm" variant="destructive" onClick={() => setConfirming(true)}>
            <RotateCcw aria-hidden /> Restore sample
          </Button>
        </div>
      </section>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Restore the sample workspace?</DialogTitle>
            <DialogDescription>Every local change on the Organization screen is cleared, including the audit history. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                resetWorkspace(org.id);
                setConfirming(false);
                toast.success("Sample workspace restored");
              }}
            >
              Restore sample
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** A settings row group: label and description on the left, controls on the right (stacked on phones). */
function SettingsGroup({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-x-8 gap-y-3 border-t border-hairline py-5 first:border-t-0 first:pt-0 sm:grid-cols-[14rem_minmax(0,1fr)]">
      <div>
        <legend className="float-left text-[0.8125rem] font-medium text-ink">{title}</legend>
        <p className="clear-both pt-1 text-xs leading-[1.125rem] text-steel">{description}</p>
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </fieldset>
  );
}
