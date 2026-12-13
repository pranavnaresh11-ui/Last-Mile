/**
 * Only genuinely unbuilt future capabilities remain here (spec 16.11).
 * Completed features (Coverage matrix, Translator scoreboard, More exports, Flyer design studio,
 * Preparedness library, After-action reports, Translation memory, Multi-agency review, HumanReadback,
 * Tract uncertainty map, NY age/disability measures, Overlapping alerts, Delivery preview links,
 * rules-only SourceGuard, and Incident timeline) have been removed from Planned and are live.
 */
export const PLANNED: { name: string; line: string }[] = [
  {
    name: "Second back-translator",
    line: "Server-side wiring for a third independent model family to run a second back-translation remains planned.",
  },
  {
    name: "Hosted accounts, agency roles, and shared database",
    line: "User login, multi-agency approval queues, shared cross-device translation memory, server-side delivery receipts, historical token re-verification, and hosted HumanReadback recruitment remain planned.",
  },
  {
    name: "Nationwide age and disability measures",
    line: "Expanding tract-level age and disability estimates beyond New York State to all US states and territories remains planned.",
  },
  {
    name: "Server-side SourceGuard model check",
    line: "Adding server-enforced, model-backed source-consistency checks on top of the current rules-only SourceGuard remains planned.",
  },
  {
    name: "Non-FCC language preparedness drills",
    line: "Native-reviewed preparedness drills for languages without official federal templates (such as Bengali) remain planned.",
  },
];

export const LIVE_BUILT: { href: string; name: string; summary: string }[] = [
  { href: "/coverage", name: "Coverage matrix", summary: "Alert-type by language matrix across official FCC templates and sourced glossaries." },
  { href: "/scoreboard", name: "Translator scoreboard", summary: "Per-language verification catch rates and rules-only vs. full-gate comparison." },
  { href: "/prepare/library", name: "Preparedness library & drills", summary: "Official FCC template browser and timed practice drills." },
  { href: "/memory", name: "Translation memory", summary: "Browser-local reuse of verified alert phrases inside the Studio." },
  { href: "/review", name: "Multi-agency review", summary: "File-based review packages, comments, and sign-off records." },
  { href: "/report", name: "After-action reports", summary: "Event summaries built from exported verification records." },
  { href: "/readback", name: "HumanReadback", summary: "Comprehension check forms and printable sheets for native readers." },
];
