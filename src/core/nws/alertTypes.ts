/**
 * Map NWS event names to the FCC's canonical WEA template keys (data/fcc/templates.json).
 * Pure and isomorphic. Lane B owns both this mapping and the FCC key names (spec 8.1, 8.4).
 */

/** The 18 canonical alertTypeKeys found in data/fcc/templates.json (B-004 verifies they match). */
export const FCC_ALERT_TYPE_KEYS = [
  "911_outage_alert",
  "avalanche_warning",
  "boil_water_advisory",
  "dust_storm",
  "earthquake_warning",
  "extreme_wind",
  "fire_warning",
  "flash_flood_emergency",
  "flash_flood_warning",
  "hazardous_materials_warning",
  "hurricane",
  "severe_thunderstorm",
  "snow_squall",
  "storm_surge",
  "test_alert",
  "tornado_emergency",
  "tornado_warning",
  "tsunami_warning",
] as const;
export type FccAlertTypeKey = (typeof FCC_ALERT_TYPE_KEYS)[number];

/** NWS event name -> FCC key, for the NWS products that have an FCC WEA template (spec 8.1). */
const EVENT_TO_KEY: Record<string, FccAlertTypeKey> = {
  "Tornado Warning": "tornado_warning",
  "Flash Flood Warning": "flash_flood_warning",
  "Severe Thunderstorm Warning": "severe_thunderstorm",
  "Snow Squall Warning": "snow_squall",
  "Dust Storm Warning": "dust_storm",
  "Hurricane Warning": "hurricane",
  "Storm Surge Warning": "storm_surge",
  "Extreme Wind Warning": "extreme_wind",
  "Tsunami Warning": "tsunami_warning",
};

export interface EmergencyInputs {
  event: string;
  /** NWS parameters (values are arrays of strings). */
  parameters: Record<string, unknown>;
  headline: string | null;
  description: string | null;
}

function firstParam(parameters: Record<string, unknown>, key: string): string | null {
  const v = parameters[key];
  if (Array.isArray(v) && typeof v[0] === "string") return v[0];
  return typeof v === "string" ? v : null;
}

/**
 * True for Flash Flood Emergency / Tornado Emergency tags. Spec 8.1 uses the damage-threat
 * parameters (CATASTROPHIC). Those parameters were not observed in tonight's live feed, so we
 * also accept the emergency phrase NWS writes in the headline or description
 * ("FLASH FLOOD EMERGENCY", "TORNADO EMERGENCY"). Logged in docs/decisions/B.md.
 */
export function isEmergency({ event, parameters, headline, description }: EmergencyInputs): boolean {
  const text = `${headline ?? ""}\n${description ?? ""}`.toUpperCase();
  if (event === "Flash Flood Warning") {
    return (
      firstParam(parameters, "flashFloodDamageThreat")?.toUpperCase() === "CATASTROPHIC" || text.includes("FLASH FLOOD EMERGENCY")
    );
  }
  if (event === "Tornado Warning") {
    return firstParam(parameters, "tornadoDamageThreat")?.toUpperCase() === "CATASTROPHIC" || text.includes("TORNADO EMERGENCY");
  }
  return false;
}

/** FCC template key for an NWS alert, or null when no FCC WEA template type matches. */
export function alertTypeKeyFor(inputs: EmergencyInputs): FccAlertTypeKey | null {
  const base = EVENT_TO_KEY[inputs.event];
  if (!base) return null;
  if (isEmergency(inputs)) {
    if (base === "flash_flood_warning") return "flash_flood_emergency";
    if (base === "tornado_warning") return "tornado_emergency";
  }
  return base;
}
