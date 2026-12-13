/**
 * Remaining unbuilt or partial capabilities (originally spec 16.11).
 * Fully built items (Coverage matrix, More exports, Tract uncertainty map, Overlapping alerts)
 * have been removed. Each entry below states honestly what works today and what is still planned.
 */
export const PLANNED: { name: string; line: string }[] = [
  {
    name: "SourceGuard (server enforcement)",
    line: "Rules-only SourceGuard panels now run on the alert and Break-it pages; server-side gate enforcement and model-based source checks remain planned.",
  },
  {
    name: "Second back-translator",
    line: "The Verification Center panel shows when a third model family is not configured; server-side wiring for a second independent back-translation remains planned.",
  },
  {
    name: "Translation memory (shared server store)",
    line: "Browser-only translation memory works at /memory and in the Studio; shared server-backed memory across devices and agencies remains planned.",
  },
  {
    name: "Multi-agency review (accounts and roles)",
    line: "File-based review packages work at /review and in the Studio; user accounts, agency roles, and hosted approval queues remain planned.",
  },
  {
    name: "Delivery tracking (server-side receipts)",
    line: "Browser-local acknowledgement preview links work at /ack/[id] without collecting data; server-side delivery and read tracking remain planned.",
  },
  {
    name: "After-action reports (historical token verification)",
    line: "After-action reports work from exported records at /report; server-side re-verification of historical HMAC tokens remains planned.",
  },
  {
    name: "Age and disability measures (nationwide)",
    line: "New York State tract age and disability measures are live on the alert page; nationwide coverage remains planned.",
  },
  {
    name: "HumanReadback (hosted at scale)",
    line: "File-based reader forms and printable sheets work at /readback; hosted multi-reader recruitment and server response collection remain planned.",
  },
  {
    name: "Flyer design studio (precomputed demo passes)",
    line: "Printable bilingual flyers with server re-check and QR codes work at /alerts/[id]/flyer; precomputed demo flyer passes remain planned (live passes require API keys).",
  },
  {
    name: "Preparedness library (non-FCC language drills)",
    line: "FCC template library and drills work at /prepare/library; drills for languages without official FCC templates (such as Bengali) remain planned.",
  },
  {
    name: "Translator scoreboard (cross-vendor live runs)",
    line: "The scoreboard page works at /scoreboard once harness metrics exist; automated multi-vendor live benchmarks remain planned.",
  },
];
