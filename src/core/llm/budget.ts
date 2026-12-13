/**
 * Spec 13.4 budget guard. Best-effort and per server instance (serverless instances do not share
 * memory), so the human must also set a spend limit on the Gemini API key (RUNBOOK).
 */

export const LIVE_GENERATION_OFF_MESSAGE = "Live generation is turned off in this public demo.";
export const DAILY_CAP_REASON = "model check skipped: daily model call budget reached";
export const RATE_LIMIT_MESSAGE = "Too many model requests from this address. Try again in a few minutes.";

export interface BudgetEnv {
  [key: string]: string | undefined;
  LIVE_GENERATION?: string;
  MODEL_CHECKS?: string;
  DAILY_MODEL_CALL_CAP?: string;
}

export function liveGenerationEnabled(env: BudgetEnv = process.env): boolean {
  return (env.LIVE_GENERATION ?? "off").trim().toLowerCase() === "on";
}

/** MODEL_CHECKS defaults to on; the key check is separate (createLlmClientFromEnv). */
export function modelChecksEnabled(env: BudgetEnv = process.env): boolean {
  return (env.MODEL_CHECKS ?? "on").trim().toLowerCase() !== "off";
}

export function dailyCap(env: BudgetEnv = process.env): number {
  const n = Number.parseInt(env.DAILY_MODEL_CALL_CAP ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : 300;
}

export type BudgetDecision =
  | { ok: true }
  | { ok: false; code: "budget_exhausted"; message: string }
  | { ok: false; code: "rate_limited"; message: string };

export class BudgetExceededError extends Error {
  constructor(
    readonly code: "budget_exhausted" | "rate_limited",
    message: string,
  ) {
    super(message);
    this.name = "BudgetExceededError";
  }
}

export interface BudgetGuardOptions {
  cap: number;
  perIpLimit?: number; // default 20
  windowMs?: number; // default 10 minutes
  now?: () => number;
}

const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export class BudgetGuard {
  private day: string;
  private used = 0;
  private readonly hits = new Map<string, number[]>();
  private readonly perIpLimit: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(private readonly opts: BudgetGuardOptions) {
    this.perIpLimit = opts.perIpLimit ?? 20;
    this.windowMs = opts.windowMs ?? 10 * 60 * 1000;
    this.now = opts.now ?? Date.now;
    this.day = utcDay(this.now());
  }

  private rollDay(): void {
    const today = utcDay(this.now());
    if (today !== this.day) {
      this.day = today;
      this.used = 0;
    }
  }

  remainingToday(): number {
    this.rollDay();
    return Math.max(0, this.opts.cap - this.used);
  }

  /** Check without consuming. `clientKey` is the caller's IP (x-forwarded-for) or null for scripts. */
  check(clientKey: string | null): BudgetDecision {
    this.rollDay();
    if (this.used >= this.opts.cap) return { ok: false, code: "budget_exhausted", message: DAILY_CAP_REASON };
    if (clientKey) {
      const cutoff = this.now() - this.windowMs;
      const recent = (this.hits.get(clientKey) ?? []).filter((t) => t > cutoff);
      this.hits.set(clientKey, recent);
      if (recent.length >= this.perIpLimit) return { ok: false, code: "rate_limited", message: RATE_LIMIT_MESSAGE };
    }
    return { ok: true };
  }

  /** Consume one model call or throw BudgetExceededError. */
  consume(clientKey: string | null): void {
    const d = this.check(clientKey);
    if (!d.ok) throw new BudgetExceededError(d.code, d.message);
    this.used += 1;
    if (clientKey) {
      const list = this.hits.get(clientKey) ?? [];
      list.push(this.now());
      this.hits.set(clientKey, list);
    }
  }
}

/** First address in x-forwarded-for, else null. */
export function clientKeyFromHeaders(headers: Headers): string | null {
  const xff = headers.get("x-forwarded-for");
  const first = xff?.split(",")[0]?.trim();
  return first || headers.get("x-real-ip") || null;
}

let shared: BudgetGuard | null = null;
/** Process-wide guard for server routes. */
export function sharedBudget(): BudgetGuard {
  shared ??= new BudgetGuard({ cap: dailyCap() });
  return shared;
}
