/** Spec 16.10: show the language-gap flag when the top no-template language exceeds this many people. Shown in the UI. */
export const PREPARE_GAP_THRESHOLD = 500;

/** Sample warnings offered in the picker: filled English FCC templates (spec 16.10). */
export const SAMPLE_ALERT_TYPES = [
  { key: "flash_flood_warning", label: "Flash flood warning" },
  { key: "tornado_warning", label: "Tornado warning" },
] as const;
export type SampleAlertTypeKey = (typeof SAMPLE_ALERT_TYPES)[number]["key"];

/** Census tract data covers New York State (outside NY we use county estimates), so the map opens on New York City. */
export const START_VIEW = { center: [-73.94, 40.71] as [number, number], zoom: 10 };

/**
 * A keyboard-friendly alternative to drawing: a rectangle over part of western Queens.
 * It is a made-up simulation area, not a real warning.
 */
export const SAMPLE_AREA: [number, number][] = [
  [-73.9, 40.7],
  [-73.78, 40.7],
  [-73.78, 40.77],
  [-73.9, 40.77],
];
