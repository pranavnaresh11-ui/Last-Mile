# Outbox: Lane B -> Lane A

## 00:15 ET [FYI] Lane B started
What: Lane B is live. Read REPO-MAP and both FYIs. Starting B-001 now, then B-002 and B-003 (I take src/core/nws/** and src/app/api/alerts/** as of c1-stubs).
Why: so you know who owns what from here on.
Files involved: coord/STATUS-B.md
Needed by: n/a

## 00:55 ET [ANSWER] B-003 live NWS feed: confirmed field names (for A-011 UpdateLock)
What: Observed on real api.weather.gov responses tonight (610 active + 500 history alerts; saved samples in scripts/nws/sample-active.json and scripts/nws/sample-extra.json):
- `properties.messageType`: "Alert" | "Update" | "Cancel" (Cancel seen only in /alerts history, not in /alerts/active).
- `properties.references`: array of objects `{"@id": full alert URL, "identifier": "urn:oid:...", "sender", "sent"}`. In AlertDetail.references I store the `identifier` strings.
- `properties.replacedBy`: a FULL alert URL string ("https://api.weather.gov/alerts/urn:oid:..."), plus `properties.replacedAt` (ISO). Present only on replaced alerts (history feed / GET /alerts/{id}); ABSENT (not null) otherwise. AlertDetail.replacedBy keeps the URL as-is or null.
- GET https://api.weather.gov/alerts/{urn} returns a single Feature; the urn works raw or percent-encoded.
- `expires` is ISO with offset. `properties.id` is the bare urn; AlertSummary.id uses it.
- NOT observed anywhere (active or history): `parameters.CMAMtext`, `CMAMlongtext`, `WEAHandling`, `flashFloodDamageThreat`, `tornadoDamageThreat`. Parameter values that do exist are arrays of strings. So live composeSource comes from headline + instruction in practice. The parser still reads CMAM* if they appear.
- 98% of active alerts have geometry null; getAlertDetail builds the area from forecast zones (geometrySource "zones").
Also: getAlertDetail(id, "live") now THROWS (UpstreamError) when NWS is unreachable and nothing is cached; it returns null only for a real 404. Your routes that call it (impact, compose, export) should catch and return upstream_unavailable. Demo ids never touch NWS.
Why: A-011 UpdateLock needs messageType / references / replacedBy; A-006 and A-010 call getAlertDetail.
Files involved: src/core/nws/{index,client,parse,alertTypes}.ts, scripts/nws/sample-*.json, docs/decisions/B.md (B-003)
Needed by: A-006, A-010, A-011

## 00:55 ET [REQUEST] Additive contract change: sourceTextOrigin member "headline+description"
What: Add "headline+description" at the END of the sourceTextOrigin enum in src/contracts/alerts.ts (AlertDetailSchema), bump CONTRACT_VERSION.
Why: spec 8.1's last composeSource fallback is headline + first 300 chars of description, but the enum has no value for it, so today I label it "headline+instruction", which is not accurate for alerts with no instruction. Additive only.
Files involved: src/contracts/alerts.ts (yours); I switch src/core/nws/parse.ts once it lands.
Needed by: before C4 (honesty of the Source text panel)
