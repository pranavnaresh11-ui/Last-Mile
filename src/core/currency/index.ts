// UpdateLock and export (BUILD_SPEC 13.2, 13.3). Pure: I/O is injected by the routes.
export {
  CURRENCY_REASONS,
  DEMO_PREFIX,
  EXPORTABLE_STATUSES,
  checkCurrency,
  demoCurrency,
  findReplacement,
  isDemoAlertId,
  isExpired,
  isExportable,
  liveCurrency,
  parseSimulate,
  type ActiveReference,
  type CurrencyDeps,
  type CurrencyStatus,
  type LiveAlertSnapshot,
  type Simulate,
} from "./currency";
export { EXPORT_REASONS, NOT_CHECKED_REASON, alertCurrentCheck, buildExportBody, runExport, type ExportDeps, type ExportSource } from "./export";
export { activeReferencesFetcher, alertSnapshotFetcher, type FetchLike } from "./nws";
