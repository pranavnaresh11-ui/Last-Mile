/**
 * Acknowledgement link payload (Planned item "Delivery tracking", local preview).
 *
 * The checked text travels in the URL fragment (#...), which browsers never send to a server, so the
 * link works without a database and Last Mile never receives it. The page id is the export's text hash
 * (SHA-256 of the NFC text, the same as the verification record's textHash), so the page can show whether
 * the text in the link still matches. That proves only that the text was not changed after the link was
 * made, not that Last Mile checked it: the verification record is the proof of the check.
 */
import { z } from "zod";
import { hashText } from "@/core/gate/status";

export const LOCAL_ONLY = "Local preview only: no delivery data is collected.";

export const AckPayloadSchema = z.object({
  v: z.literal(1),
  /** The exported, checked text. */
  t: z.string().min(1).max(2000),
  /** Language code, e.g. "bn". */
  l: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]+)?$/),
  /** Alert id, or null. */
  a: z.string().max(300).nullable(),
  /** Format (channel) the text was checked for. */
  f: z.string().max(20),
  /** exportedAt from the verification record. */
  e: z.string().max(40),
});
export type AckPayload = z.infer<typeof AckPayloadSchema>;

/** Same hash as the verification record's textHash. */
export { hashText };

function toB64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function encodePayload(p: AckPayload): string {
  return toB64Url(new TextEncoder().encode(JSON.stringify(p)));
}

export function decodePayload(fragment: string): AckPayload | null {
  const raw = fragment.startsWith("#") ? fragment.slice(1) : fragment;
  if (!raw) return null;
  try {
    const json: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(fromB64Url(raw)));
    const parsed = AckPayloadSchema.safeParse(json);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const isTextHash = (id: string) => /^[0-9a-f]{64}$/.test(id);

/** Path plus fragment for an export's acknowledgement page. */
export function ackPath(textHash: string, p: AckPayload): string {
  return `/ack/${textHash}#${encodePayload(p)}`;
}

export type AckIntegrity = "match" | "mismatch" | "missing";

/** Whether the text in the link hashes to the id in the path. */
export function checkIntegrity(id: string, p: AckPayload | null): AckIntegrity {
  if (!p) return "missing";
  return hashText(p.t) === id.toLowerCase() ? "match" : "mismatch";
}
