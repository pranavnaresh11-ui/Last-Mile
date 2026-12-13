/** Canonical UI and export strings. Both lanes import these. Do not retype them elsewhere. */
export const COPY = {
  productName: "Last Mile",
  tagline:
    "Checks that the life-saving instruction survives translation, inside phone-alert limits, and publishes how often its own checks miss.",
  exportHeader:
    "UNOFFICIAL DRAFT, prepared with Last Mile. Not an official alert. Verify against the National Weather Service before sharing.",
  statusLabels: {
    passed_automated: "Passed automated checks",
    failed: "Failed: export blocked",
    needs_human: "Needs human review",
  },
  impactDisclaimer:
    'Estimated population with potential language-access needs (speak English less than "very well"), from American Community Survey data. Estimates use area-weighted interpolation and assume people are spread evenly within each Census area. Ranges are 90% margins of error.',
  charLimitNote:
    "Phone alerts allow up to 360 characters. Some older network parts only carry 90 characters, and the FCC has proposed retiring that limit. We test both.",
  neverSends:
    "Last Mile never sends or transmits alerts. It prepares checked drafts for a human alert originator.",
  seededLabel: "Seeded test: this error was planted on purpose to show the check working.",
  simulatedLabel: "SIMULATED for demonstration. No real NWS message was changed.",
  limitations: [
    "Not a replacement for certified translators or official alert systems.",
    "Machine translation in lower-resource languages can be unreliable.",
    "Fluent text can hide subtle errors, and the checks can miss them. We publish every miss from our test lab.",
    "Our catch rate is measured on seeded errors in real alerts, not on naturally occurring mistranslations.",
    "Population figures are estimates from Census data with margins of error.",
    "Census data measures spoken English ability, not reading ability.",
    "Writing and checking use different model families (Gemini writes; Anthropic's Claude Sonnet 5.5 checks on this site, the same checker that produced our test-lab numbers; the code also supports OpenAI's open-weight gpt-oss-120b on Groq as the checker; each result records the model that answered). That reduces shared blind spots but does not remove them; the checks are still models, not a human reader.",
    "United States alerts only.",
    "Passing automated checks is not a guarantee of safety.",
  ],
  reviewerChecklist: [
    "Does the message name the same hazard?",
    "Does it still tell people what to do?",
    'Does every "do NOT" from the original still say do NOT?',
    "Are the places, directions and times the same?",
    "Is there anything added that the original did not say?",
  ],
} as const;
