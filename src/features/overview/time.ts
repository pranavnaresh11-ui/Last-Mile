/** One timestamp format for the Overview: Eastern Time, always marked "ET". */
const TZ = "America/New_York";

const DATE_TIME = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
const DATE_TIME_YEAR = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
const CLOCK = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
const DAY = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: TZ });
const YEAR = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: TZ });

function parse(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d : null;
}

/** "Dec 13, 9:41 AM ET". The year is added when it is not the current year ("Sep 1, 2021, 9:28 PM ET"). */
export function etDateTime(value: string | Date | null | undefined, now: Date = new Date()): string | null {
  const d = parse(value);
  if (!d) return null;
  const sameYear = YEAR.format(d) === YEAR.format(now);
  return `${(sameYear ? DATE_TIME : DATE_TIME_YEAR).format(d)} ET`;
}

/** "9:41 AM ET" */
export function etClock(value: string | Date | null | undefined): string | null {
  const d = parse(value);
  return d ? `${CLOCK.format(d)} ET` : null;
}

/** "Sun, Dec 13, 2026" */
export function etDay(value: string | Date | null | undefined): string | null {
  const d = parse(value);
  return d ? DAY.format(d) : null;
}

/** "6 min ago", "2 h ago", "3 days ago": for sample activity, which has no wall-clock time. */
export function minutesAgoLabel(minutes: number): string {
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${Math.round(minutes)} min ago`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return `${Math.round(minutes / (24 * 60))} days ago`;
}
