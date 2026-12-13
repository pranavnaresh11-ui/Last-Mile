import fs from "node:fs";
import path from "node:path";

const NWS_URL = "https://api.weather.gov/alerts/active?status=actual";
const USER_AGENT =
  process.env.NWS_USER_AGENT || "(LastMile hackathon, pranav.naresh11@gmail.com)";

interface NwsFeature {
  id?: string;
  type: "Feature";
  geometry: unknown;
  properties: Record<string, unknown>;
}

interface NwsCollection {
  type: "FeatureCollection";
  features: NwsFeature[];
  title?: string;
  updated?: string;
}

async function main() {
  const res = await fetch(NWS_URL, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/geo+json",
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`NWS fetch failed: ${res.status} ${res.statusText}`);

  const data = (await res.json()) as NwsCollection;
  const features = data.features ?? [];

  // Prefer alerts with polygon geometry, WEA/CMAM parameters, or references so the 10-alert sample is rich
  const scored = [...features].sort((a, b) => {
    const score = (f: NwsFeature) => {
      const p = f.properties ?? {};
      const params = (p.parameters as Record<string, unknown> | undefined) ?? {};
      let s = 0;
      if (f.geometry) s += 4;
      if (params.CMAMlongtext || params.CMAMtext) s += 8;
      if (params.WEAHandling) s += 4;
      if (Array.isArray(p.references) && p.references.length > 0) s += 2;
      if (p.replacedBy) s += 2;
      if (p.severity === "Extreme" || p.severity === "Severe") s += 3;
      return s;
    };
    return score(b) - score(a);
  });

  const sample: NwsCollection = {
    type: "FeatureCollection",
    title: data.title,
    updated: data.updated,
    features: scored.slice(0, 10),
  };

  const outPath = path.join(process.cwd(), "scripts", "nws", "sample-active.json");
  fs.writeFileSync(outPath, JSON.stringify(sample, null, 2) + "\n", "utf8");

  // Audit actual field names across all active alerts
  const topKeys = new Set<string>();
  const paramKeys = new Set<string>();
  const messageTypes = new Set<string>();
  let withGeom = 0;
  let withCmamShort = 0;
  let withCmamLong = 0;
  let withRefs = 0;
  let withReplacedBy = 0;
  let withWeaHandling = 0;
  let withFlashThreat = 0;
  let withTornadoThreat = 0;

  for (const f of features) {
    if (f.geometry) withGeom++;
    const p = f.properties ?? {};
    for (const k of Object.keys(p)) topKeys.add(k);
    if (typeof p.messageType === "string") messageTypes.add(p.messageType);
    if (Array.isArray(p.references) && p.references.length > 0) withRefs++;
    if (p.replacedBy) withReplacedBy++;
    const params = (p.parameters as Record<string, unknown> | undefined) ?? {};
    for (const k of Object.keys(params)) paramKeys.add(k);
    if (params.CMAMtext) withCmamShort++;
    if (params.CMAMlongtext) withCmamLong++;
    if (params.WEAHandling) withWeaHandling++;
    if (params.flashFloodDamageThreat) withFlashThreat++;
    if (params.tornadoDamageThreat) withTornadoThreat++;
  }

  console.log(`Total live active alerts: ${features.length} (saved 10 to ${outPath})`);
  console.log("Summary:", {
    withGeom,
    withCmamShort,
    withCmamLong,
    withRefs,
    withReplacedBy,
    withWeaHandling,
    withFlashThreat,
    withTornadoThreat,
    messageTypes: [...messageTypes],
  });
  console.log(
    "Relevant properties keys present:",
    ["messageType", "references", "replacedBy", "replacedAt", "sent", "effective", "expires", "affectedZones", "parameters"].filter(
      (k) => topKeys.has(k),
    ),
  );
  console.log(
    "Relevant parameter keys present:",
    [...paramKeys].filter((k) => /CMAM|WEA|Threat|EAS|VTEC|SAME|NWSheadline/i.test(k)),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
