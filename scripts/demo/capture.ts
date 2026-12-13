import fs from "node:fs";
import path from "node:path";
import { AlertDetailSchema, type AlertDetail } from "@/contracts";

const SBW_URL =
  "https://mesonet.agron.iastate.edu/api/1/vtec/sbw_interval.geojson?begints=2021-09-01T22:00:00Z&endts=2021-09-02T08:00:00Z&wfo=OKX&ph=FF";
const TARGET_PRODUCT_ID = "202109020128-KOKX-WGUS51-FFWOKX";
const TEXT_URL = `https://mesonet.agron.iastate.edu/api/1/nwstext/${TARGET_PRODUCT_ID}`;

function normalizeWhitespace(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function extractVerbatimSections(rawText: string) {
  const headlineMatch = rawText.match(/\.\.\.FLASH FLOOD EMERGENCY[^\r\n]+/);
  const untilMatch = rawText.match(/\*\s*(Until [^\r\n]+)/);
  const emergencySentenceMatch = rawText.match(
    /This is a FLASH FLOOD EMERGENCY[\s\S]*?SEEK HIGHER GROUND NOW!/,
  );
  const ctaSectionMatch = rawText.match(
    /PRECAUTIONARY\/PREPAREDNESS ACTIONS\.\.\.\s*([\s\S]*?)\n&&/,
  );

  const ctaParagraphs = (ctaSectionMatch?.[1] ?? "")
    .split(/\r?\n\r?\n/)
    .map(normalizeWhitespace)
    .filter(Boolean);

  const headline = normalizeWhitespace(
    headlineMatch?.[0]?.replace(/^\.\.\.|\.\.\.$/g, "") ??
      "FLASH FLOOD EMERGENCY FOR NEW YORK CITY METRO",
  );
  const untilLine = normalizeWhitespace(untilMatch?.[1] ?? "Until 1130 PM EDT.");
  const emergencySentence = normalizeWhitespace(
    emergencySentenceMatch?.[0] ?? "This is a FLASH FLOOD EMERGENCY for New York City Metro.",
  );

  // Verbatim call-to-action paragraphs (first two core protective paragraphs)
  const coreCta = ctaParagraphs.slice(0, 2).join(" ");
  const fullInstruction = ctaParagraphs.join("\n\n");

  const composeSource = `${emergencySentence} ${untilLine} ${coreCta}`.trim();

  return {
    headline,
    description: rawText.trim(),
    instruction: fullInstruction,
    composeSource,
  };
}

async function main() {
  const root = process.cwd();
  const rawDir = path.join(root, "data", "demo", "raw");
  fs.mkdirSync(rawDir, { recursive: true });

  console.log("Fetching IEM SBW GeoJSON:", SBW_URL);
  const sbwRes = await fetch(SBW_URL);
  if (!sbwRes.ok) throw new Error(`IEM SBW fetch failed: ${sbwRes.status}`);
  const sbwJson = (await sbwRes.json()) as {
    type: string;
    features: Array<{
      type: string;
      geometry: { type: "Polygon" | "MultiPolygon"; coordinates: unknown[] };
      properties: Record<string, unknown>;
    }>;
  };
  fs.writeFileSync(
    path.join(rawDir, "sbw-okx-ida-2021.geojson"),
    JSON.stringify(sbwJson, null, 2) + "\n",
    "utf8",
  );

  const feature = sbwJson.features.find(
    (f) => f.properties.product_id === TARGET_PRODUCT_ID,
  );
  if (!feature) {
    throw new Error(`Target product_id ${TARGET_PRODUCT_ID} not found in IEM response`);
  }

  console.log("Fetching IEM raw product text:", TEXT_URL);
  const textRes = await fetch(TEXT_URL);
  if (!textRes.ok) throw new Error(`IEM text fetch failed: ${textRes.status}`);
  const rawText = await textRes.text();
  fs.writeFileSync(path.join(rawDir, `${TARGET_PRODUCT_ID}.txt`), rawText, "utf8");

  const extracted = extractVerbatimSections(rawText);
  const retrievedDate = new Date().toISOString().slice(0, 10);

  const props = feature.properties;
  const sent = String(props.utc_issue ?? "2021-09-02T01:28:00Z");
  const expires = String(props.utc_expire ?? "2021-09-02T03:30:00Z");
  const areaDesc = String(
    props.locations ??
      "Bronx [NY], Kings [NY], New York (Manhattan) [NY], Queens [NY], Westchester [NY]",
  );

  const alert: AlertDetail = AlertDetailSchema.parse({
    id: "demo-ida-nyc-2021",
    version: sent,
    event: "Flash Flood Warning",
    alertTypeKey: "flash_flood_emergency",
    isEmergencyTag: true,
    headline: extracted.headline,
    severity: "Extreme",
    urgency: "Immediate",
    certainty: "Observed",
    areaDesc,
    senderName: "NWS New York NY",
    messageType: "Alert",
    sent,
    effective: sent,
    expires,
    geometrySource: "polygon",
    impactAvailable: "tract",
    dataMode: "demo",
    geometry: feature.geometry,
    sourceText: {
      weaShort: null,
      weaLong: null,
      headline: extracted.headline,
      description: extracted.description,
      instruction: extracted.instruction,
      composeSource: extracted.composeSource,
    },
    sourceTextOrigin: "demo",
    references: [],
    replacedBy: null,
    sourceUrl: TEXT_URL,
    demoNote: `Archived NWS warning from Sept 1, 2021 (Hurricane Ida remnants), retrieved from the Iowa Environmental Mesonet on ${retrievedDate}. Shown as a historical replay.`,
  });

  const outPath = path.join(root, "data", "demo", "alert.json");
  fs.writeFileSync(outPath, JSON.stringify(alert, null, 2) + "\n", "utf8");

  console.log("Wrote validated demo alert to:", outPath);
  console.log("composeSource:", alert.sourceText.composeSource);
  console.log("areaDesc:", alert.areaDesc);
  console.log("geometry type:", alert.geometry?.type);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
