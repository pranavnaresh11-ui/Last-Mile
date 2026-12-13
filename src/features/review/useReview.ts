"use client";

import { parseJson, useBrowserValue } from "@/features/memory/browserStore";
import { IDENTITY_KEY, ParticipantSchema, parseStoredReview, RoleSchema, type Participant, type ReviewFile } from "./logic";

/** A draft identity: may be incomplete while the user types. Validated when used. */
export interface IdentityDraft {
  name: string;
  role: Participant["role"];
  agency: string;
}

const EMPTY_ID: IdentityDraft = { name: "", role: "reviewer", agency: "" };

const parseIdentity = (raw: string | null): IdentityDraft => {
  const v = parseJson(raw);
  if (!v || typeof v !== "object") return EMPTY_ID;
  const o = v as Record<string, unknown>;
  const role = RoleSchema.safeParse(o.role);
  return {
    name: typeof o.name === "string" ? o.name.slice(0, 80) : "",
    role: role.success ? role.data : "reviewer",
    agency: typeof o.agency === "string" ? o.agency.slice(0, 120) : "",
  };
};

/** The self-declared reviewer identity for this browser (no account). */
export function useIdentity(): [IdentityDraft, (next: IdentityDraft) => boolean] {
  return useBrowserValue<IdentityDraft>(IDENTITY_KEY, parseIdentity, EMPTY_ID);
}

export function completeIdentity(d: IdentityDraft): Participant | null {
  const r = ParticipantSchema.safeParse(d);
  return r.success ? r.data : null;
}

const parseReview = (raw: string | null) => parseStoredReview(parseJson(raw));

/** The review stored in this browser under `key` (null key: none yet). */
export function useStoredReview(key: string | null): [ReviewFile | null, (next: ReviewFile | null) => boolean] {
  return useBrowserValue<ReviewFile | null>(key, parseReview, null);
}
