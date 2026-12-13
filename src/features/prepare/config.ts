/** Spec 16.10: show the language-gap flag when the top no-template language exceeds this many people. Shown in the UI. */
export const PREPARE_GAP_THRESHOLD = 500;

/**
 * Hazards a scenario can use. Each one is an alert type with an official English FCC template
 * (data/fcc/templates.json), so the sample warning is real template text, never invented wording.
 */
export const HAZARDS = [
  { key: "flash_flood_warning", label: "Flash flood warning", short: "Flash flood" },
  { key: "flash_flood_emergency", label: "Flash flood emergency", short: "Flood emergency" },
  { key: "tornado_warning", label: "Tornado warning", short: "Tornado" },
  { key: "severe_thunderstorm", label: "Severe thunderstorm warning", short: "Thunderstorm" },
  { key: "hurricane", label: "Hurricane warning", short: "Hurricane" },
  { key: "storm_surge", label: "Storm surge warning", short: "Storm surge" },
  { key: "extreme_wind", label: "Extreme wind warning", short: "Extreme wind" },
] as const;
export type HazardKey = (typeof HAZARDS)[number]["key"];

export const hazardLabel = (key: string): string => HAZARDS.find((h) => h.key === key)?.label ?? key.replaceAll("_", " ");

/** The two hazards the first Preparedness build offered (spec 16.10); kept for its tests. */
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

export interface PresetArea {
  id: string;
  /** Used as the scenario's area name (the [LOCATION] slot of the sample warning). */
  name: string;
  hint: string;
  vertices: [number, number][];
}

/** Made-up practice areas (plain boxes and one five-corner shape). None of them is a real warning polygon. */
export const PRESET_AREAS: PresetArea[] = [
  { id: "western-queens", name: "Western Queens", hint: "Jackson Heights to Flushing", vertices: SAMPLE_AREA },
  {
    id: "south-brooklyn",
    name: "South Brooklyn shoreline",
    hint: "Bensonhurst to Sheepshead Bay",
    vertices: [
      [-74.02, 40.572],
      [-73.93, 40.572],
      [-73.915, 40.6],
      [-73.94, 40.625],
      [-74.015, 40.62],
    ],
  },
  {
    id: "lower-manhattan",
    name: "Lower Manhattan",
    hint: "Battery Park to 14th Street",
    vertices: [
      [-74.02, 40.7],
      [-73.972, 40.708],
      [-73.971, 40.735],
      [-74.011, 40.742],
    ],
  },
];

export const DEFAULT_SCENARIO = {
  name: "Untitled scenario",
  hazard: "flash_flood_warning" as HazardKey,
  areaName: "Drawn area",
  until: "9:00 PM",
  /** Drill convention: the sender slot says EXERCISE so the sample warning cannot be mistaken for a real one. */
  sender: "EXERCISE",
};

/** localStorage key for saved scenarios (this browser only; there are no accounts). */
export const SCENARIO_STORAGE_KEY = "last-mile-prepare-scenarios";
export const MAX_SAVED_SCENARIOS = 12;

export const STEPS = [
  { key: "scenario", label: "Scenario" },
  { key: "impact", label: "Impact" },
  { key: "languages", label: "Languages" },
  { key: "message", label: "Message" },
  { key: "outcome", label: "Outcome" },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];
