import type { AlertSummary, LanguageInfo } from "@/contracts";
import { DEMO_MEMBERS, DEMO_ORGANIZATIONS, demoRole } from "@/demo";
import { DEMO_INCIDENT_ID, NAV_ITEMS, routes, type NavKey } from "@/lib/routes";

export type CommandGroup = "Go to" | "Incidents and warnings" | "Languages" | "Messages" | "Team" | "Organizations" | "Actions";

export const GROUP_ORDER: CommandGroup[] = ["Go to", "Incidents and warnings", "Languages", "Messages", "Team", "Organizations", "Actions"];

/** Groups whose entries are SAMPLE data from src/demo. The menu labels these groups DEMO DATA. */
export const DEMO_GROUPS: ReadonlySet<CommandGroup> = new Set<CommandGroup>(["Team", "Organizations"]);

export interface CommandItem {
  id: string;
  group: CommandGroup;
  label: string;
  /** Second line: area, role, native name. */
  hint?: string;
  /** Extra text to match on (ids, codes, English names). */
  keywords?: string;
  /** Navigates here on select. */
  href?: string;
  /** Runs instead of navigating (shell actions). */
  action?: "toggle-sidebar" | "shortcuts";
  /** Icon key: a nav key or one of the entity kinds. */
  icon: NavKey | "warning" | "replay" | "message" | "language" | "person" | "org" | "action" | "page";
  /** Marks a single entry as demo/replay data inside a real group (the Ida replay). */
  demo?: boolean;
  /** BCP-47 code for the hint when it is not English (native language names). */
  hintLang?: string;
  /** Small technical tag on the right (severity, code), in Geist Mono. */
  tag?: string;
}

export interface CommandSources {
  /** Live NWS alerts as returned by /api/alerts?mode=live. Empty while loading or unavailable. */
  alerts: AlertSummary[];
  /** Languages with sourced configs, from /api/languages. */
  languages: LanguageInfo[];
  /** The incident pinned in the sidebar: language and message entries open its workspace. */
  incident: { id: string; title: string; mode: "live" | "demo" };
}

const FORMAT_LABELS: { format: string; label: string }[] = [
  { format: "wea360", label: "Phone alert 360" },
  { format: "wea90", label: "Phone alert 90" },
  { format: "sms", label: "SMS" },
  { format: "radio", label: "Radio" },
  { format: "flyer", label: "Flyer" },
];

/** Everything the command menu can find. Real sources first; sample entities are confined to DEMO_GROUPS. */
export function buildCommandItems({ alerts, languages, incident }: CommandSources): CommandItem[] {
  const items: CommandItem[] = [];

  for (const n of NAV_ITEMS) items.push({ id: `nav-${n.key}`, group: "Go to", label: n.label, hint: n.description, href: n.href, icon: n.key, keywords: n.short });
  items.push({ id: "nav-break-it", group: "Go to", label: "Break it / Check any translation", hint: "Plant an error and watch the checks respond", href: routes.breakIt(), icon: "page", keywords: "check test seeded" });
  items.push({ id: "nav-coverage", group: "Go to", label: "Coverage matrix", hint: "Language templates, glossaries, and sourcing status", href: routes.coverage(), icon: "page", keywords: "languages fcc matrix" });
  items.push({ id: "nav-scoreboard", group: "Go to", label: "Translator scoreboard", hint: "Measured catch rates by language and gate layer", href: routes.scoreboard(), icon: "page", keywords: "metrics benchmark" });
  items.push({ id: "nav-memory", group: "Go to", label: "Translation memory", hint: "Browser-local saved checked phrases", href: routes.memory(), icon: "page", keywords: "saved phrases" });
  items.push({ id: "nav-review", group: "Go to", label: "Review packages", hint: "File-based multi-agency review handoff", href: routes.review(), icon: "page", keywords: "approval package" });
  items.push({ id: "nav-readback", group: "Go to", label: "Human readback", hint: "Printable sheets and reader feedback forms", href: routes.readback(), icon: "page", keywords: "reader verification" });
  items.push({ id: "nav-report", group: "Go to", label: "After-action report", hint: "Exported verification records timeline", href: routes.report(), icon: "page", keywords: "audit export" });
  items.push({ id: "nav-library", group: "Go to", label: "FCC template library", hint: "Official multilingual WEA templates and drills", href: routes.library(), icon: "page", keywords: "fcc templates drills" });
  items.push({ id: "nav-planned", group: "Go to", label: "Planned features", hint: "What is not built yet", href: routes.planned(), icon: "page", keywords: "roadmap" });

  items.push({
    id: `incident-${DEMO_INCIDENT_ID}`,
    group: "Incidents and warnings",
    label: "Hurricane Ida replay: NYC Flash Flood Emergency",
    hint: "Archived National Weather Service warning, September 1, 2021",
    href: routes.incident(DEMO_INCIDENT_ID, { mode: "demo" }),
    icon: "replay",
    demo: true,
    keywords: "ida new york queens flash flood demo replay",
  });
  for (const a of alerts) {
    if (a.id === DEMO_INCIDENT_ID) continue;
    items.push({
      id: `incident-${a.id}`,
      group: "Incidents and warnings",
      label: a.event,
      hint: a.areaDesc,
      href: routes.incident(a.id, { mode: a.dataMode === "demo" ? "demo" : "live" }),
      icon: "warning",
      tag: a.severity,
      keywords: `${a.senderName} ${a.headline ?? ""} ${a.id}`,
      demo: a.dataMode === "demo",
    });
  }

  for (const l of languages) {
    items.push({
      id: `lang-${l.code}`,
      group: "Languages",
      label: l.name,
      hint: l.nativeName,
      hintLang: l.code,
      href: routes.translate(incident.id, { lang: l.code, format: "wea360", mode: incident.mode }),
      icon: "language",
      tag: l.code,
      keywords: `${l.script} translate ${l.code}`,
    });
    for (const f of FORMAT_LABELS) {
      items.push({
        id: `msg-${l.code}-${f.format}`,
        group: "Messages",
        label: `${l.name} · ${f.label}`,
        hint: `Draft workspace for ${incident.title}`,
        href: routes.translate(incident.id, { lang: l.code, format: f.format, mode: incident.mode }),
        icon: "message",
        tag: f.format,
        keywords: `${l.code} ${l.nativeName} draft message ${f.format}`,
      });
    }
  }

  for (const m of DEMO_MEMBERS) {
    items.push({ id: `member-${m.id}`, group: "Team", label: m.name, hint: `${m.title} · ${demoRole(m.role)?.name ?? m.role}`, href: routes.organization(), icon: "person", keywords: `${m.email} ${m.reviewLanguages.join(" ")}` });
  }
  for (const o of DEMO_ORGANIZATIONS) {
    items.push({ id: `org-${o.id}`, group: "Organizations", label: o.name, hint: o.kind, href: routes.organization(), icon: "org", keywords: o.shortName });
  }

  items.push({ id: "act-sidebar", group: "Actions", label: "Collapse or expand the sidebar", action: "toggle-sidebar", icon: "action", tag: "[" });
  items.push({ id: "act-shortcuts", group: "Actions", label: "Show keyboard shortcuts", action: "shortcuts", icon: "action", tag: "?" });
  return items;
}

const norm = (s: string) => s.toLocaleLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");

/** Per-group caps keep the list scannable; "Messages" only appears once the person types. */
const CAP_EMPTY: Partial<Record<CommandGroup, number>> = { "Go to": 9, "Incidents and warnings": 4, Messages: 0, Languages: 4, Team: 0, Organizations: 0, Actions: 2 };
const CAP_QUERY = 6;

/**
 * Case- and accent-insensitive match on every word of the query. Label matches rank above hint/keyword
 * matches; a label that starts with the query ranks first.
 */
export function filterCommandItems(items: CommandItem[], query: string): CommandItem[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  const out: CommandItem[] = [];
  for (const group of GROUP_ORDER) {
    const inGroup = items.filter((i) => i.group === group);
    if (words.length === 0) {
      out.push(...inGroup.slice(0, CAP_EMPTY[group] ?? CAP_QUERY));
      continue;
    }
    const scored: { item: CommandItem; score: number }[] = [];
    for (const item of inGroup) {
      const label = norm(item.label);
      const rest = norm(`${item.hint ?? ""} ${item.keywords ?? ""} ${item.tag ?? ""}`);
      if (!words.every((w) => label.includes(w) || rest.includes(w))) continue;
      const first = words[0] as string;
      const score = (label.startsWith(first) ? 0 : label.includes(first) ? 1 : 2) + (words.every((w) => label.includes(w)) ? 0 : 1);
      scored.push({ item, score });
    }
    scored.sort((a, b) => a.score - b.score);
    out.push(...scored.slice(0, CAP_QUERY).map((s) => s.item));
  }
  return out;
}
