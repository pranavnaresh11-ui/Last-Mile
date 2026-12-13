/**
 * Only genuinely unbuilt future capabilities remain here (spec 16.11).
 * Completed features (Coverage matrix, Translator scoreboard, More exports, Flyer design studio,
 * Preparedness library, After-action reports, Translation memory, Multi-agency review, HumanReadback,
 * Tract uncertainty map, NY age/disability measures, Overlapping alerts, Delivery preview links,
 * rules-only SourceGuard, and Incident timeline) have been removed from Planned and are live.
 */
export const PLANNED: { name: string; line: string }[] = [
  {
    name: "Hosted accounts, agency roles, and shared database",
    line: "User login, multi-agency approval queues, shared cross-device translation memory, server-side delivery receipts, historical token re-verification, and hosted HumanReadback recruitment remain planned.",
  },
  {
    name: "Nationwide age and disability measures",
    line: "Expanding tract-level age and disability estimates beyond New York State to all US states and territories remains planned.",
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
  { href: "/check", name: "Advisory second reading", summary: "A third model family (gpt-oss-120b on Groq) back-translates the checked text (press Check it first). Advisory only: not part of the verdict, not measured." },
  { href: "/check", name: "Advisory source check", summary: "A model reviews the source alert for missing or contradictory instructions. Advisory only: not part of the verdict, not measured." },
  { href: "/prepare/library/drills", name: "Bengali practice drill", summary: "Practice with sourced Bengali glossary terms for a language with no FCC template. Not native-reviewed." },
];
