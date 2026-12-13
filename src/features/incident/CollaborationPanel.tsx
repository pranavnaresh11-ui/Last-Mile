"use client";

import { useId, useState } from "react";
import { Lock, MessageSquare, MessageSquareWarning, UserPlus } from "lucide-react";
import type { Format } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { DEMO_CURRENT_USER_ID, demoMember, demoRole } from "@/demo";
import { useIncidentWorkspace, type EscalationLevel, type WorkspaceNote } from "@/stores/incidentWorkspace";
import { cn } from "cn";
import { FORMAT_LABEL, formatET } from "./logic";
import { Person, SessionScopeNote, TabJump } from "./parts";
import type { IncidentData } from "./useIncidentData";

const ESCALATION: { value: EscalationLevel; label: string }[] = [
  { value: "routine", label: "Routine" },
  { value: "elevated", label: "Elevated" },
  { value: "escalated", label: "Escalated" },
];

const ESCALATION_HELP: Record<EscalationLevel, string> = {
  routine: "Handled by the assigned team.",
  elevated: "The team is watching this closely.",
  escalated: "Raised to the incident lead for a decision.",
};

const NOTE_KIND = {
  comment: { label: "Comment", Icon: MessageSquare },
  note: { label: "Internal note", Icon: Lock },
  revision: { label: "Revision request", Icon: MessageSquareWarning },
} as const;

/** Team, escalation, comments and internal notes for the incident. Sample people, real actions, session storage. */
export function CollaborationPanel({ data }: { data: IncidentData }) {
  const toggleAssignee = useIncidentWorkspace((s) => s.toggleAssignee);
  const setEscalation = useIncidentWorkspace((s) => s.setEscalation);
  const { workspace } = data;
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const esc = workspace.escalation;
  const escBy = demoMember(esc.byId);

  return (
    <Panel aria-labelledby="collab-h">
      <PanelHeader
        id="collab-h"
        title="Team"
        badges={<DemoBadge size="xs" />}
        description={`${data.org.shortName} · sample people`}
        actions={
          <Popover>
            <PopoverTrigger render={<Button size="xs" variant="outline" />}>
              <UserPlus aria-hidden /> Assign
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-0">
              <div className="border-b border-hairline px-3 py-2.5">
                <PopoverTitle className="flex items-center gap-2 text-[0.8125rem]">
                  Assign team members <DemoBadge size="xs" />
                </PopoverTitle>
                <PopoverDescription>Sample people from {data.org.shortName}.</PopoverDescription>
              </div>
              <ul className="max-h-72 overflow-y-auto p-1.5">
                {data.assignable.map((m) => {
                  const on = workspace.assigneeIds.includes(m.id);
                  return (
                    <li key={m.id}>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-well/70">
                        <input type="checkbox" className="size-3.5 shrink-0 accent-[var(--lm-signal)]" checked={on} onChange={() => toggleAssignee(data.id, m.id)} />
                        <Person member={m} detail="role" labeled={false} />
                      </label>
                    </li>
                  );
                })}
              </ul>
            </PopoverContent>
          </Popover>
        }
      />
      <PanelBody className="space-y-4">
        {data.team.length === 0 ? (
          <p className="text-[0.8125rem] text-steel">Nobody is assigned to this incident yet.</p>
        ) : (
          <ul className="space-y-2.5" aria-label="Assigned team members">
            {data.team.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3">
                <Person member={m} detail="title" labeled={false} />
                <span className="shrink-0 text-xs text-steel">{demoRole(m.role)?.name}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-2 border-t border-hairline pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-ink">Escalation</h3>
            <SegmentedControl label="Escalation status" value={esc.level} options={ESCALATION} onChange={(level) => { setEscalation(data.id, level, reason); setReason(""); }} />
          </div>
          <p className={cn("text-xs leading-[1.125rem]", esc.level === "escalated" ? "text-hazard" : "text-steel")}>
            {ESCALATION_HELP[esc.level]}
            {esc.note ? <span className="text-ink"> “{esc.note}”</span> : null}
            {esc.at ? (
              <span className="text-steel">
                {" "}
                Set <span className="mono text-[0.6875rem]">{formatET(esc.at, { year: false })}</span>
                {escBy ? ` as ${escBy.name} (sample)` : ""}.
              </span>
            ) : null}
          </p>
          <label htmlFor={reasonId} className="sr-only">
            Reason for the next escalation change (optional)
          </label>
          <Input id={reasonId} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Reason for the next change (optional)" className="h-7 text-xs md:text-xs" />
        </div>

        <SessionScopeNote className="border-t border-hairline pt-3" />
      </PanelBody>
    </Panel>
  );
}

/** Comments, internal notes and revision requests on the incident, with a composer. */
export function NotesPanel({ data, messageKey, textHash, className }: { data: IncidentData; /** Limit to one message and attach new notes to it. */ messageKey?: string; textHash?: string; className?: string }) {
  const addNote = useIncidentWorkspace((s) => s.addNote);
  const [kind, setKind] = useState<"comment" | "note">("comment");
  const [body, setBody] = useState("");
  const boxId = useId();
  const notes = data.workspace.notes.filter((n) => !messageKey || n.messageKey === messageKey);
  const author = demoMember(DEMO_CURRENT_USER_ID);

  const submit = () => {
    if (!body.trim()) return;
    addNote(data.id, { kind, body, messageKey, textHash });
    setBody("");
  };

  return (
    <Panel aria-labelledby={`${boxId}-h`} className={className}>
      <PanelHeader id={`${boxId}-h`} title="Comments and notes" badges={<DemoBadge size="xs" />} description={author ? `Posting as ${author.name}, a sample person` : undefined} />
      <PanelBody className="space-y-3">
        {notes.length === 0 ? (
          <p className="text-[0.8125rem] leading-5 text-steel">No comments, notes or revision requests yet.</p>
        ) : (
          <ul className="space-y-3" aria-label="Comments and notes">
            {notes.map((n) => (
              <NoteItem key={n.id} note={n} data={data} showMessage={!messageKey} />
            ))}
          </ul>
        )}
        <form
          className="space-y-2 border-t border-hairline pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={boxId} className="text-xs font-medium text-ink">
              Add a {kind === "comment" ? "comment" : "note"}
            </label>
            <SegmentedControl label="Kind of entry" value={kind} onChange={setKind} options={[{ value: "comment", label: "Comment" }, { value: "note", label: "Internal note" }]} />
          </div>
          <Textarea
            id={boxId}
            value={body}
            maxLength={500}
            rows={2}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
            }}
            placeholder={kind === "comment" ? "Share an update with the team" : "A note for the incident record"}
            className="min-h-14 text-[0.8125rem] md:text-[0.8125rem]"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="mono text-[0.6875rem] text-steel">{body.length}/500</span>
            <Button type="submit" size="sm" variant="outline" disabled={!body.trim()}>
              Add {kind === "comment" ? "comment" : "note"}
            </Button>
          </div>
        </form>
      </PanelBody>
    </Panel>
  );
}

function NoteItem({ note, data, showMessage }: { note: WorkspaceNote; data: IncidentData; showMessage: boolean }) {
  const author = demoMember(note.authorId);
  const { label, Icon } = NOTE_KIND[note.kind];
  const [languageCode, format] = note.messageKey ? (note.messageKey.split("|") as [string, Format]) : [null, null];
  return (
    <li className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {author ? <Person member={author} size="xs" /> : <span className="text-[0.8125rem] text-ink">Unknown</span>}
        <span className={cn("inline-flex items-center gap-1 text-[0.6875rem]", note.kind === "revision" ? "text-hazard" : "text-steel")}>
          <Icon aria-hidden className="size-3" />
          {label}
        </span>
        <time dateTime={note.at} className="mono ml-auto text-[0.6875rem] text-steel">
          {formatET(note.at, { year: false })}
        </time>
      </div>
      <p className="pl-7 text-[0.8125rem] leading-5 whitespace-pre-wrap text-ink">{note.body}</p>
      {showMessage && languageCode && format ? (
        <p className="pl-7">
          <TabJump tab="messages" message={{ languageCode, format }}>
            {data.languageName(languageCode)}, {FORMAT_LABEL[format]}
          </TabJump>
        </p>
      ) : null}
    </li>
  );
}
