"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Minus, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Avatar } from "@/components/common/Avatar";
import { DemoBadge } from "@/components/common/DemoBadge";
import { Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { DataTable, dataTableColumns } from "@/components/data/DataTable";
import { Field, fieldAria } from "@/components/form/Field";
import { NativeSelect } from "@/components/form/NativeSelect";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { LanguageInfo } from "@/contracts";
import { DEMO_CURRENT_USER_ID, DEMO_ROLES, demoRole, type DemoRoleId } from "@/demo";
import { useLanguages } from "@/hooks/api";
import { PERMISSION_COLUMNS, SAMPLE_EMAIL_PATTERN, initialsOf, removalBlocked, roleAllowsReview, roleChangeBlocked, roleCounts, type RosterMember } from "./logic";
import { useOrgStore } from "./store";
import { useOrg } from "./useOrg";

const ROLE_IDS = DEMO_ROLES.map((r) => r.id) as [DemoRoleId, ...DemoRoleId[]];

/* ---------- Members ---------- */

type Row = RosterMember & { roleName: string; languageNames: string };

export function MembersTab() {
  const { org, roster, assignments } = useOrg();
  const setRole = useOrgStore((s) => s.setRole);
  const removeMember = useOrgStore((s) => s.removeMember);
  const languages = useLanguages().data?.languages;
  const [roleFilter, setRoleFilter] = useState<DemoRoleId | "all">("all");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<RosterMember | null>(null);

  const rows: Row[] = useMemo(
    () =>
      roster
        .filter((m) => roleFilter === "all" || m.role === roleFilter)
        .map((m) => ({
          ...m,
          roleName: demoRole(m.role)?.name ?? m.role,
          languageNames: m.reviewLanguages.map((c) => languages?.find((l) => l.code === c)?.name ?? c).join(", "),
        })),
    [roster, roleFilter, languages],
  );

  const columns = useMemo(() => {
    const col = dataTableColumns<Row>();
    return [
      col.accessor("name", {
        header: "Name",
        cell: ({ row }) => {
          const m = row.original;
          return (
            <span className="flex min-w-44 items-center gap-2.5">
              <Avatar initials={m.initials} size="sm" />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-ink">
                  <span className="truncate">{m.name}</span>
                  {m.id === DEMO_CURRENT_USER_ID ? <span className="rounded border border-hairline bg-well px-1 text-[0.6875rem] leading-4 text-steel">You</span> : null}
                  {m.local ? <span className="rounded border border-hairline bg-well px-1 text-[0.6875rem] leading-4 text-steel">Added here</span> : null}
                </span>
                <span className="block truncate text-xs text-steel">{m.title}</span>
              </span>
            </span>
          );
        },
      }),
      col.accessor("roleName", {
        header: "Role",
        cell: ({ row }) => {
          const m = row.original;
          return (
            <NativeSelect
              aria-label={`Role for ${m.name}`}
              value={m.role}
              wrapperClassName="w-52"
              onChange={(e) => {
                const next = e.target.value as DemoRoleId;
                const blocked = roleChangeBlocked(roster, m.id, next);
                if (blocked) {
                  toast.error("Role not changed", { description: blocked });
                  return;
                }
                const nextName = demoRole(next)?.name ?? next;
                setRole(org.id, m.id, next, `${m.name}: role changed from ${m.roleName} to ${nextName}.`);
                toast.success(`${m.name} is now ${nextName}`, { description: "Saved in this browser only." });
              }}
            >
              {DEMO_ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </NativeSelect>
          );
        },
      }),
      col.accessor("languageNames", {
        header: "Reviews in",
        cell: ({ row }) => {
          const m = row.original;
          if (m.reviewLanguages.length === 0) return <span className="text-steel">None</span>;
          return (
            <span className="flex flex-wrap gap-1">
              {m.reviewLanguages.map((code) => {
                const l = languages?.find((x) => x.code === code);
                return (
                  <span key={code} className="inline-flex items-center gap-1 rounded-md border border-hairline bg-well px-1.5 text-xs leading-5 text-ink">
                    {l?.name ?? code}
                    {l ? (
                      <span lang={l.code} className="text-steel">
                        {l.nativeName}
                      </span>
                    ) : null}
                  </span>
                );
              })}
              {!roleAllowsReview(m.role) ? <span className="text-xs leading-5 text-steel">(role does not review)</span> : null}
            </span>
          );
        },
      }),
      col.accessor("email", { header: "Email", meta: { mono: true, className: "whitespace-nowrap text-steel" } }),
      col.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const m = row.original;
          return (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${m.name}`}
              title={`Remove ${m.name}`}
              className="text-steel hover:text-crimson"
              onClick={() => {
                const blocked = removalBlocked(roster, m.id, assignments, DEMO_CURRENT_USER_ID);
                if (blocked) {
                  toast.error(`${m.name} was not removed`, { description: blocked });
                  return;
                }
                setRemoving(m);
              }}
            >
              <Trash2 aria-hidden />
            </Button>
          );
        },
        meta: { align: "right" },
      }),
    ];
  }, [roster, assignments, languages, org.id, setRole]);

  return (
    <>
      <Panel aria-labelledby="org-members">
        <PanelHeader
          id="org-members"
          title={`Members of ${org.shortName}`}
          badges={<DemoBadge size="xs" />}
          description="Fictional people with example.org addresses. Changes are kept in this browser."
          actions={
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus aria-hidden /> Add member
            </Button>
          }
        />
        <PanelBody flush>
          <DataTable
            label="Members"
            columns={columns}
            data={rows}
            getRowId={(r) => r.id}
            searchable
            searchPlaceholder="Filter by name, role or language"
            initialSort={[{ id: "name", desc: false }]}
            density="default"
            toolbar={
              <NativeSelect aria-label="Filter by role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as DemoRoleId | "all")} wrapperClassName="w-full sm:w-52">
                <option value="all">All roles</option>
                {DEMO_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </NativeSelect>
            }
          />
        </PanelBody>
        <PanelFooter>
          <span>No invitation, email or message is sent to anyone: this build has no accounts and delivers nothing.</span>
        </PanelFooter>
      </Panel>

      <AddMemberDialog open={adding} onOpenChange={setAdding} languages={languages ?? []} />

      <Dialog open={removing !== null} onOpenChange={(o) => (o ? null : setRemoving(null))}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove {removing?.name}?</DialogTitle>
            <DialogDescription>They leave the sample roster in this browser. Restore the sample workspace under Preferences to bring everyone back.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!removing) return;
                removeMember(org.id, removing.id, `${removing.name} (${demoRole(removing.role)?.name ?? removing.role}) removed from ${org.shortName}.`);
                toast.success(`${removing.name} removed`, { description: "Saved in this browser only." });
                setRemoving(null);
              }}
            >
              Remove member
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------- Add member ---------- */

const MemberSchema = z.object({
  name: z.string().trim().min(2, "Enter the person's full name.").max(60, "Keep the name under 60 characters."),
  title: z.string().trim().min(2, "Enter a job title.").max(60, "Keep the title under 60 characters."),
  email: z.string().trim().regex(SAMPLE_EMAIL_PATTERN, "Use an example.org address. Sample people must not have a real address, and nothing is sent."),
  role: z.enum(ROLE_IDS),
  reviewLanguages: z.array(z.string()),
});
type MemberForm = z.infer<typeof MemberSchema>;

function AddMemberDialog({ open, onOpenChange, languages }: { open: boolean; onOpenChange: (open: boolean) => void; languages: LanguageInfo[] }) {
  const { org, roster } = useOrg();
  const addMember = useOrgStore((s) => s.addMember);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    control,
    formState: { errors },
  } = useForm<MemberForm>({ resolver: zodResolver(MemberSchema), defaultValues: { name: "", title: "", email: "", role: "language_reviewer", reviewLanguages: [] } });
  const role = useWatch({ control, name: "role" });
  const chosen = useWatch({ control, name: "reviewLanguages" });
  const reviews = roleAllowsReview(role);

  const submit = handleSubmit((v) => {
    if (roster.some((m) => m.email.toLowerCase() === v.email.toLowerCase())) {
      setError("email", { message: "Someone on this team already has that address." });
      return;
    }
    if (roleAllowsReview(v.role) && v.role === "language_reviewer" && v.reviewLanguages.length === 0) {
      setError("reviewLanguages", { message: "Choose at least one language this reviewer reads." });
      return;
    }
    const id = `m-local-${v.email.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const roleName = demoRole(v.role)?.name ?? v.role;
    addMember(
      { id, orgId: org.id, name: v.name, initials: initialsOf(v.name), title: v.title, role: v.role, reviewLanguages: roleAllowsReview(v.role) ? v.reviewLanguages : [], email: v.email.toLowerCase() },
      `${v.name} added to ${org.shortName} as ${roleName}.`,
    );
    toast.success(`${v.name} added as ${roleName}`, { description: "Saved in this browser only. No invitation was sent." });
    reset();
    onOpenChange(false);
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Add a member <DemoBadge size="xs" />
            </DialogTitle>
            <DialogDescription>Adds a sample person to {org.shortName} in this browser. No invitation is sent.</DialogDescription>
          </DialogHeader>
          <Field id="member-name" label="Full name" required error={errors.name?.message}>
            <Input id="member-name" autoComplete="off" {...register("name")} {...fieldAria("member-name", errors.name?.message)} />
          </Field>
          <Field id="member-title" label="Job title" required error={errors.title?.message}>
            <Input id="member-title" autoComplete="off" {...register("title")} {...fieldAria("member-title", errors.title?.message)} />
          </Field>
          <Field id="member-email" label="Email" required hint="Must end in example.org, an address that reaches nobody." error={errors.email?.message}>
            <Input id="member-email" type="email" autoComplete="off" placeholder="name@example.org" className="mono" {...register("email")} {...fieldAria("member-email", errors.email?.message, true)} />
          </Field>
          <Field id="member-role" label="Role" hint={demoRole(role)?.description} error={errors.role?.message}>
            <NativeSelect id="member-role" wrapperClassName="w-full" {...register("role")} {...fieldAria("member-role", errors.role?.message, true)}>
              {DEMO_ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {reviews ? (
            <fieldset className="space-y-1.5" aria-describedby={errors.reviewLanguages ? "member-langs-error" : undefined}>
              <legend className="text-xs font-medium text-ink">Languages they can review</legend>
              {languages.length === 0 ? (
                <p className="text-xs text-steel">The server has not returned the language list yet.</p>
              ) : (
                <div className="flex flex-wrap gap-x-4 gap-y-2 pt-0.5">
                  {languages.map((l) => {
                    const on = chosen.includes(l.code);
                    return (
                      <label key={l.code} className="flex items-center gap-2 text-[0.8125rem] text-ink">
                        <Checkbox checked={on} onCheckedChange={(c) => setValue("reviewLanguages", c ? [...chosen, l.code] : chosen.filter((x) => x !== l.code), { shouldValidate: true })} />
                        {l.name}{" "}
                        <span lang={l.code} className="text-steel">
                          {l.nativeName}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              {errors.reviewLanguages ? (
                <p id="member-langs-error" role="alert" className="text-xs font-medium text-crimson">
                  {errors.reviewLanguages.message}
                </p>
              ) : null}
            </fieldset>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Add member</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Roles and permissions ---------- */

export function RolesTab() {
  const { roster } = useOrg();
  const counts = roleCounts(roster);
  return (
    <div className="space-y-5">
      <Panel aria-labelledby="org-roles">
        <PanelHeader id="org-roles" title="Roles and permissions" badges={<DemoBadge size="xs" />} description="What each role is meant to do. The sample roles are fixed in this build." />
        <PanelBody flush className="overflow-x-auto">
          <table aria-label="Permissions by role" className="w-full min-w-[44rem] border-collapse text-left text-[0.8125rem]">
            <thead>
              <tr className="border-b border-hairline text-xs text-steel">
                <th scope="col" className="h-9 px-4 font-medium">
                  Role
                </th>
                <th scope="col" className="h-9 px-3 text-right font-medium">
                  Members
                </th>
                {PERMISSION_COLUMNS.map((p) => (
                  <th key={p.key} scope="col" title={p.detail} className="h-9 px-3 text-center font-medium whitespace-nowrap">
                    {p.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DEMO_ROLES.map((r) => (
                <tr key={r.id} className="border-b border-hairline/70 last:border-b-0">
                  <th scope="row" className="px-4 py-3 align-top font-normal">
                    <span className="block font-medium text-ink">{r.name}</span>
                    <span className="block max-w-72 text-xs leading-[1.125rem] text-steel">{r.description}</span>
                  </th>
                  <td className="mono px-3 py-3 text-right align-top text-xs text-ink">{counts[r.id]}</td>
                  {PERMISSION_COLUMNS.map((p) => {
                    const allowed = r.permissions[p.key];
                    return (
                      <td key={p.key} className="px-3 py-3 text-center align-top">
                        <span className={allowed ? "inline-flex items-center gap-1 text-xs text-ink" : "inline-flex items-center gap-1 text-xs text-steel/70"}>
                          {allowed ? <Check aria-hidden className="size-3.5" strokeWidth={2.5} /> : <Minus aria-hidden className="size-3.5" />}
                          {allowed ? "Yes" : "No"}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </PanelBody>
        <PanelFooter>
          <span>Roles describe the workflow. With no sign-in in this build they are not enforced as access control.</span>
        </PanelFooter>
      </Panel>

      <section aria-labelledby="org-rules" className="grid gap-x-8 gap-y-4 border-t border-hairline pt-5 sm:grid-cols-[14rem_minmax(0,1fr)]">
        <div>
          <h2 id="org-rules" className="text-[0.8125rem] font-medium text-ink">
            Rules that hold for every role
          </h2>
          <p className="mt-1 text-xs leading-[1.125rem] text-steel">These are enforced by the server or by this screen, whatever a role says.</p>
        </div>
        <ul className="divide-y divide-hairline/70 rounded-xl border border-hairline bg-panel text-[0.8125rem]">
          {[
            ["No export without a pass", "The server signs a token only for a draft that passed the automated checks, and export checks that token against the exact text."],
            ["An edit clears the checks", "Changing a draft clears its check result. The edited text has to be checked again before it can be exported."],
            ["Approval is for one exact text", "A reviewer's decision is stored with the hash of the text they read. If the text changes, the decision no longer applies."],
            ["A reviewer does not review their own request", "The person who asks for a review cannot be chosen as its reviewer."],
            ["Nothing is sent", "Last Mile prepares checked drafts for a human alert originator. It never issues or transmits an alert."],
          ].map(([title, body]) => (
            <li key={title} className="px-4 py-3">
              <p className="font-medium text-ink">{title}</p>
              <p className="mt-0.5 text-xs leading-[1.125rem] text-steel">{body}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
