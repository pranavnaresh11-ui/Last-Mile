// Signed verification token (BUILD_SPEC 13.1). Server-only: holds the signing secret.
import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { DataMode, Format, GateResult } from "@/contracts";
import { hashText } from "@/core/gate/status";

export const TOKEN_MAX_AGE_SECONDS = 6 * 60 * 60;
const MAX_TOKEN_BYTES = 4096;

export interface TokenPayload {
  v: 1;
  h: string;
  s: "passed_automated";
  a: string | null;
  av: string | null;
  l: string;
  f: Format;
  m: DataMode;
  mg: string | null;
  mv: string | null;
  t: number;
  bt: string | null;
  cs: { passed: number; total: number };
  ca: string;
}

let devSecret: Buffer | null = null;

/** The signing key, or null when it is missing in production (tokens are then refused). */
export function signingKey(env: { [k: string]: string | undefined } = process.env): Buffer | null {
  const raw = env.VERIFY_SIGNING_SECRET?.trim();
  if (raw) return Buffer.from(raw, "utf8");
  if (env.NODE_ENV === "production") return null;
  devSecret ??= randomBytes(32); // local dev only: tokens die with the process
  return devSecret;
}

export function signingAvailable(env: { [k: string]: string | undefined } = process.env): boolean {
  return signingKey(env) !== null;
}

const b64u = (buf: Buffer) => buf.toString("base64url");

function sign(body: string, key: Buffer): string {
  return b64u(createHmac("sha256", key).update(body).digest());
}

/** Issue a token for a passed gate result; null if not passed, no key, or too large. */
export function issueToken(gate: Omit<GateResult, "token" | "cached" | "precomputed">, mode: DataMode, key: Buffer | null = signingKey(), nowMs = Date.now()): string | null {
  if (gate.status !== "passed_automated" || !key) return null;
  const counted = gate.checks.filter((c) => c.status !== "skip");
  const payload: TokenPayload = {
    v: 1,
    h: gate.textHash,
    s: "passed_automated",
    a: gate.alertId,
    av: gate.alertVersion,
    l: gate.languageCode,
    f: gate.format,
    m: mode,
    mg: gate.modelIds.generator,
    mv: gate.modelIds.verifier,
    t: Math.floor(nowMs / 1000),
    bt: gate.backTranslation ? gate.backTranslation.slice(0, 600) : null,
    cs: { passed: counted.filter((c) => c.status === "pass").length, total: counted.length },
    ca: gate.checkedAt,
  };
  const body = b64u(Buffer.from(JSON.stringify(payload), "utf8"));
  const token = `${body}.${sign(body, key)}`;
  return token.length <= MAX_TOKEN_BYTES ? token : null;
}

export type TokenCheck = { ok: true; payload: TokenPayload } | { ok: false; reason: "malformed" | "signature" | "expired" | "text_changed" | "no_key" };

/** Constant-time signature check, age <= 6 h, and the text hash must match `candidateText`. */
export function verifyToken(token: string, candidateText: string, key: Buffer | null = signingKey(), nowMs = Date.now()): TokenCheck {
  if (!key) return { ok: false, reason: "no_key" };
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: "malformed" };
  const [body, sig] = parts as [string, string];
  const expected = Buffer.from(sign(body, key));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "signature" };
  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (payload.v !== 1 || payload.s !== "passed_automated" || typeof payload.t !== "number") return { ok: false, reason: "malformed" };
  const age = Math.floor(nowMs / 1000) - payload.t;
  if (age > TOKEN_MAX_AGE_SECONDS || age < -300) return { ok: false, reason: "expired" };
  if (payload.h !== hashText(candidateText)) return { ok: false, reason: "text_changed" };
  return { ok: true, payload };
}
