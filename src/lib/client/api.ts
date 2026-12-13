/**
 * Typed browser client for every route in API (src/contracts/api.ts).
 * Every response is parsed with its contract schema; a mismatch is a bug and throws.
 * UI code talks to the server only through these functions (BUILD_SPEC 5.3).
 */
import type { z } from "zod";
import {
  API,
  AlertCurrencySchema,
  AlertDetailResponseSchema,
  AlertsResponseSchema,
  ApiErrorSchema,
  ComposeResultSchema,
  ExportResultSchema,
  GapSummarySchema,
  GateResultSchema,
  HealthResponseSchema,
  ImpactResultSchema,
  ImpactUnitsResponseSchema,
  LanguagesResponseSchema,
  type AlertCurrency,
  type AlertDetailResponse,
  type AlertsResponse,
  type ComposeRequestSchema,
  type ComposeResult,
  type DataMode,
  type ExportRequestSchema,
  type ExportResult,
  type GapSummary,
  type GateResult,
  type HealthResponse,
  type ImpactRequestSchema,
  type ImpactResult,
  type ImpactUnitsResponse,
  type LanguagesResponse,
  type VerifyRequestSchema,
} from "@/contracts";

export type ComposeInput = z.input<typeof ComposeRequestSchema>;
export type VerifyInput = z.input<typeof VerifyRequestSchema>;
export type ExportInput = z.input<typeof ExportRequestSchema>;
export type ImpactInput = z.input<typeof ImpactRequestSchema>;
export type AlertSimulation = "none" | "cancelled" | "updated";

/** Error codes from ApiErrorSchema, plus client-side failures. */
export type ApiClientErrorCode =
  | "bad_request"
  | "not_found"
  | "upstream_unavailable"
  | "budget_exhausted"
  | "rate_limited"
  | "internal"
  | "network"
  | "schema_mismatch"
  | "unknown";

export class ApiClientError extends Error {
  readonly code: ApiClientErrorCode;
  readonly status: number | null;

  constructor(code: ApiClientErrorCode, message: string, status: number | null) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

const KNOWN_CODES = new Set<string>([
  "bad_request",
  "not_found",
  "upstream_unavailable",
  "budget_exhausted",
  "rate_limited",
  "internal",
]);

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

let fetchImpl: FetchLike = (input, init) => fetch(input, init);

/** Test hook: replace fetch (unit tests run in node without a server). */
export function setFetchForTests(f: FetchLike | null): void {
  fetchImpl = f ?? ((input, init) => fetch(input, init));
}

async function request<T>(
  schema: z.ZodType<T>,
  url: string,
  init?: { method?: "GET" | "POST"; body?: unknown; signal?: AbortSignal },
): Promise<T> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: init?.method ?? "GET",
      headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init?.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError("network", "Could not reach the Last Mile server.", null);
  }

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new ApiClientError(
      res.ok ? "schema_mismatch" : "unknown",
      `The server sent a response that is not JSON (HTTP ${res.status}).`,
      res.status,
    );
  }

  if (!res.ok) {
    const apiErr = ApiErrorSchema.safeParse(json);
    if (apiErr.success) {
      const code = KNOWN_CODES.has(apiErr.data.error.code)
        ? (apiErr.data.error.code as ApiClientErrorCode)
        : "unknown";
      throw new ApiClientError(code, apiErr.data.error.message, res.status);
    }
    throw new ApiClientError("unknown", `Request failed with HTTP ${res.status}.`, res.status);
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(
      "schema_mismatch",
      `Response from ${url} did not match the contract: ${parsed.error.message}`,
      res.status,
    );
  }
  return parsed.data;
}

function withQuery(path: string, params: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

export const api = {
  alerts: (mode: "live" | "demo", signal?: AbortSignal): Promise<AlertsResponse> =>
    request(AlertsResponseSchema, withQuery(API.alerts, { mode }), { signal }),

  alert: (id: string, mode: DataMode, signal?: AbortSignal): Promise<AlertDetailResponse> =>
    request(AlertDetailResponseSchema, withQuery(API.alert(id), { mode }), { signal }),

  alertStatus: (id: string, simulate: AlertSimulation = "none", signal?: AbortSignal): Promise<AlertCurrency> =>
    request(AlertCurrencySchema, withQuery(API.alertStatus(id), { simulate }), { signal }),

  impact: (body: ImpactInput, signal?: AbortSignal): Promise<ImpactResult> =>
    request(ImpactResultSchema, API.impact, { method: "POST", body, signal }),

  impactUnits: (body: ImpactInput, signal?: AbortSignal): Promise<ImpactUnitsResponse> =>
    request(ImpactUnitsResponseSchema, API.impactUnits, { method: "POST", body, signal }),

  gapSummary: (signal?: AbortSignal): Promise<GapSummary> =>
    request(GapSummarySchema, API.gapSummary, { signal }),

  languages: (signal?: AbortSignal): Promise<LanguagesResponse> =>
    request(LanguagesResponseSchema, API.languages, { signal }),

  compose: (body: ComposeInput): Promise<ComposeResult> =>
    request(ComposeResultSchema, API.compose, { method: "POST", body }),

  verify: (body: VerifyInput): Promise<GateResult> =>
    request(GateResultSchema, API.verify, { method: "POST", body }),

  export: (body: ExportInput): Promise<ExportResult> =>
    request(ExportResultSchema, API.export, { method: "POST", body }),

  health: (signal?: AbortSignal): Promise<HealthResponse> =>
    request(HealthResponseSchema, API.health, { signal }),
};

/** Plain-language message for any error thrown by the client. */
export function describeError(err: unknown): string {
  if (err instanceof ApiClientError) {
    switch (err.code) {
      case "rate_limited":
        return "Too many checks from this connection. Wait a few minutes and try again.";
      case "budget_exhausted":
        return err.message || "Live generation is turned off in this public demo.";
      case "network":
        return "Could not reach the Last Mile server. Check your connection and try again.";
      case "upstream_unavailable":
        return err.message || "The National Weather Service did not respond. Try the Ida replay instead.";
      default:
        return err.message;
    }
  }
  return err instanceof Error ? err.message : "Something went wrong.";
}
