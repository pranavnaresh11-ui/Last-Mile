import Link from "next/link";
import { CircleAlert, Layers, MapPin, Smartphone, Users } from "lucide-react";
import type { AlertSummary } from "@/contracts";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import { absoluteTime, isWeaType, relativeTime } from "./filter";

const SEVERITY_TONE: Record<string, string> = {
  Extreme: "border-lm-severity/60 bg-lm-severity/15 text-lm-severity",
  Severe: "border-lm-warning/60 bg-lm-warning/15 text-lm-warning",
  Moderate: "border-lm-accent/60 bg-lm-accent/15 text-lm-accent",
  Minor: "border-lm-neutral/60 bg-lm-neutral/15 text-foreground",
  Unknown: "border-lm-neutral/60 bg-lm-neutral/15 text-foreground",
};

function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs", className)}>{children}</span>
  );
}

const GEOMETRY_LABEL: Record<AlertSummary["geometrySource"], string> = {
  polygon: "Warning polygon",
  zones: "Area from forecast zones",
  none: "No map area",
};

const IMPACT_LABEL: Record<AlertSummary["impactAvailable"], string> = {
  tract: "Impact: tract level",
  county: "Impact: county level (lower precision)",
  none: "Impact not available yet",
};

export function AlertCard({
  alert,
  mode,
  now,
  overlaps,
}: {
  alert: AlertSummary;
  mode: "live" | "demo";
  now: Date;
  /** From /api/alerts/overlaps; undefined while loading or when it failed. */
  overlaps?: { confirmed: number; possible: number };
}) {
  const rel = relativeTime(alert.expires, now);
  const abs = absoluteTime(alert.expires);
  const href = routes.incident(alert.id, { mode: alert.dataMode === "demo" ? "demo" : mode });
  return (
    <li>
      <Link
        href={href}
        className="block rounded-lg border border-border bg-card p-4 transition-colors hover:border-lm-accent/60 hover:bg-lm-raised focus-visible:border-lm-accent"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-base font-semibold">{alert.event}</h3>
          <Chip className={cn("font-semibold", SEVERITY_TONE[alert.severity] ?? SEVERITY_TONE.Unknown)}>
            <CircleAlert aria-hidden className="size-3.5" />
            {alert.severity}
          </Chip>
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{alert.areaDesc}</p>
        <p className="mt-2 text-sm">
          {alert.expires ? (
            <>
              Expires <span className="font-medium">{rel}</span>
              <span className="text-muted-foreground"> ({abs})</span>
            </>
          ) : (
            <span className="text-muted-foreground">No expiry time given</span>
          )}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {isWeaType(alert) ? (
            <Chip className="border-lm-accent/50 text-lm-accent">
              <Smartphone aria-hidden className="size-3" /> Phone-alert type
            </Chip>
          ) : null}
          <Chip className="border-border text-muted-foreground">
            <MapPin aria-hidden className="size-3" /> {GEOMETRY_LABEL[alert.geometrySource]}
          </Chip>
          <Chip className={cn("border-border", alert.impactAvailable === "none" ? "text-muted-foreground" : "text-foreground")}>
            <Users aria-hidden className="size-3" /> {IMPACT_LABEL[alert.impactAvailable]}
          </Chip>
          {overlaps && overlaps.confirmed > 0 ? (
            <Chip className="border-lm-warning/50 text-lm-warning">
              <Layers aria-hidden className="size-3" /> Overlaps with {overlaps.confirmed} other alert{overlaps.confirmed === 1 ? "" : "s"}
            </Chip>
          ) : null}
        </div>
      </Link>
    </li>
  );
}
