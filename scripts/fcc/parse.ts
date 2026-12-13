import fs from "node:fs";
import path from "node:path";
import mammoth from "mammoth";

const FCC_DOCX_URL =
  "https://www.fcc.gov/sites/default/files/FillableAlertTemplates-WEA-MultilingualOrder.docx";

const HEADING_TO_LANGUAGE: Array<[RegExp, string]> = [
  [/English\s+Templates/i, "en"],
  [/Arabic\s+Templates/i, "ar"],
  [/Chinese\s*\(Simplified\)\s*Templates/i, "zh-Hans"],
  [/Chinese\s*\(Traditional\)\s*Templates/i, "zh-Hant"],
  [/French\s+Templates/i, "fr"],
  [/German\s+Templates/i, "de"],
  [/Haitian\s+Creole\s+Templates/i, "ht"],
  [/Hindi\s+Templates/i, "hi"],
  [/Italian\s+Templates/i, "it"],
  [/Korean\s+Templates/i, "ko"],
  [/Portuguese\s+Templates/i, "pt"],
  [/Russian\s+Templates/i, "ru"],
  [/Spanish\s+Templates/i, "es"],
  [/Tagalog\s+Templates/i, "tl"],
  [/Vietnamese\s+Templates/i, "vi"],
];

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function toAlertTypeKey(title: string): string {
  const normalized = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

  // Align keys with Build Spec Section 8.1 mapping where shorter canonical keys are named
  const aliases: Record<string, string> = {
    severe_thunderstorm_warning: "severe_thunderstorm",
    snow_squall_warning: "snow_squall",
    dust_storm_warning: "dust_storm",
    hurricane_warning: "hurricane",
    storm_surge_warning: "storm_surge",
    extreme_wind_warning: "extreme_wind",
  };
  return aliases[normalized] ?? normalized;
}

function extractSlots(text: string): string[] {
  const matches = [...text.matchAll(/\[([A-Z0-9 _-]+)\]/g)].map((m) => m[1]!.trim());
  return [...new Set(matches)];
}

function countGraphemes(text: string): number {
  const seg = new Intl.Segmenter("en", { granularity: "grapheme" });
  return [...seg.segment(text.normalize("NFC"))].length;
}

export interface FccTemplateRecord {
  alertTypeKey: string;
  fccTitle: string;
  language: string;
  text: string;
  slots: string[];
  /** Set when the FCC source row is wrong for its label (B-004). Loaders exclude such rows from the answer key. */
  sourceIssue?: string;
}

/** The uppercase hazard phrase right after the "[SENDING AGENCY]:" prefix, e.g. "UNA EMERGENCIA POR TORNADO". */
function hazardPhrase(text: string): string | null {
  const m = text.replace(/\[[^\]]*\]/g, " ").match(/\p{Lu}[\p{Lu}\p{M}]+(?:[ \u00A0]+\p{Lu}[\p{Lu}\p{M}]*)+/u);
  return m ? m[0].replace(/\s+/g, " ") : null;
}

async function main() {
  const root = process.cwd();
  const rawDir = path.join(root, "data", "fcc", "raw");
  fs.mkdirSync(rawDir, { recursive: true });
  const docxPath = path.join(rawDir, "FillableAlertTemplates-WEA-MultilingualOrder.docx");

  if (!fs.existsSync(docxPath)) {
    console.log("Downloading FCC templates:", FCC_DOCX_URL);
    const res = await fetch(FCC_DOCX_URL, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });
    if (!res.ok) throw new Error(`FCC download failed: ${res.status}`);
    fs.writeFileSync(docxPath, Buffer.from(await res.arrayBuffer()));
  }

  const { value: html } = await mammoth.convertToHtml({ path: docxPath });
  const parts = html.split(/<table>/i);

  const templates: FccTemplateRecord[] = [];
  const languagesFound: string[] = [];
  const anomalies: string[] = [];

  for (let i = 1; i < parts.length; i++) {
    const beforeText = stripTags(parts[i - 1]!).slice(-120);
    const langMatch = HEADING_TO_LANGUAGE.find(([re]) => re.test(beforeText));
    if (!langMatch) {
      throw new Error(`Unrecognized language heading before table ${i}: "${beforeText}"`);
    }
    const language = langMatch[1];
    languagesFound.push(language);

    const tableHtml = parts[i]!.split(/<\/table>/i)[0] ?? "";
    const rows = [...tableHtml.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)];

    for (const rowMatch of rows) {
      const cells = [...rowMatch[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) =>
        stripTags(c[1]!),
      );
      if (cells.length < 2) continue;
      const fccTitle = cells[0]!;
      const text = cells[1]!;

      // Skip table header row
      if (fccTitle.toLowerCase() === "template" && text.toLowerCase().startsWith("template")) {
        continue;
      }
      if (!fccTitle || !text) {
        anomalies.push(`Empty cell in ${language}: title="${fccTitle}"`);
        continue;
      }

      const alertTypeKey = toAlertTypeKey(fccTitle);
      const slots = extractSlots(text);
      templates.push({ alertTypeKey, fccTitle, language, text, slots });
    }
  }

  // Validation against English baseline
  const enTemplates = templates.filter((t) => t.language === "en");
  const enKeys = new Set(enTemplates.map((t) => t.alertTypeKey));
  const enSlotsByKey = new Map(enTemplates.map((t) => [t.alertTypeKey, [...t.slots].sort().join(",")]));

  for (const lang of languagesFound) {
    const langTemplates = templates.filter((t) => t.language === lang);
    const langKeys = new Set(langTemplates.map((t) => t.alertTypeKey));
    for (const k of enKeys) {
      if (!langKeys.has(k)) {
        anomalies.push(`Missing alertTypeKey "${k}" in language "${lang}"`);
      }
    }
    for (const t of langTemplates) {
      const expectedSlots = enSlotsByKey.get(t.alertTypeKey);
      const actualSlots = [...t.slots].sort().join(",");
      if (expectedSlots !== undefined && actualSlots !== expectedSlots) {
        anomalies.push(
          `Slot difference for ${lang}/${t.alertTypeKey}: got [${actualSlots}] vs en [${expectedSlots}]`,
        );
      }
    }
  }

  // Content check (B-004): a "Warning" row must not carry the same hazard phrase as its "Emergency" row.
  // In the FCC Spanish table both "Tornado Warning" and "Tornado Emergency" rows say
  // "UNA EMERGENCIA POR TORNADO" with emergency wording: the source has no Spanish Tornado Warning text.
  // We keep the row verbatim but flag it so it is never used as a Tornado Warning reference.
  const PAIRS: Array<[string, string]> = [
    ["tornado_warning", "tornado_emergency"],
    ["flash_flood_warning", "flash_flood_emergency"],
  ];
  for (const lang of languagesFound) {
    for (const [warnKey, emerKey] of PAIRS) {
      const warn = templates.find((t) => t.language === lang && t.alertTypeKey === warnKey);
      const emer = templates.find((t) => t.language === lang && t.alertTypeKey === emerKey);
      if (!warn || !emer) continue;
      const pw = hazardPhrase(warn.text);
      if (pw && pw === hazardPhrase(emer.text)) {
        warn.sourceIssue = `FCC source row labeled "${warn.fccTitle}" contains the ${emer.fccTitle} text ("${pw}"); no ${lang} ${warn.fccTitle} text exists in the source. Excluded from the answer key.`;
        anomalies.push(`${lang}/${warnKey}: ${warn.sourceIssue}`);
      }
    }
  }

  const outTemplates = path.join(root, "data", "fcc", "templates.json");
  fs.writeFileSync(outTemplates, JSON.stringify(templates, null, 2) + "\n", "utf8");

  const summary = {
    sourceUrl: FCC_DOCX_URL,
    retrievedAt: new Date().toISOString().slice(0, 10),
    languageCount: languagesFound.length,
    languages: languagesFound,
    alertTypeCount: enTemplates.length,
    totalTemplates: templates.length,
    usableTemplates: templates.filter((t) => !t.sourceIssue).length,
    sourceIssues: templates.filter((t) => t.sourceIssue).map((t) => ({ language: t.language, alertTypeKey: t.alertTypeKey })),
    alertTypes: enTemplates.map((t) => ({
      alertTypeKey: t.alertTypeKey,
      fccTitle: t.fccTitle,
      slots: t.slots,
      englishGraphemes: countGraphemes(t.text),
      exceeds90: countGraphemes(t.text) > 90,
      exceeds360: countGraphemes(t.text) > 360,
    })),
    anomalies,
  };

  const outSummary = path.join(root, "data", "fcc", "summary.json");
  fs.writeFileSync(outSummary, JSON.stringify(summary, null, 2) + "\n", "utf8");

  console.log(`Parsed ${templates.length} templates across ${languagesFound.length} languages and ${enTemplates.length} alert types.`);
  console.log("English alert types & grapheme lengths:");
  for (const a of summary.alertTypes) {
    console.log(`  - ${a.alertTypeKey} (${a.fccTitle}): ${a.englishGraphemes} graphemes [slots: ${a.slots.join(", ")}]`);
  }
  console.log("Anomalies:", anomalies.length);
  for (const a of anomalies) console.log("  !", a);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
