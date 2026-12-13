/**
 * Rules-only protective-action cues for comparing overlapping alerts.
 *
 * Every phrase below is an English trigger already listed in content/must-preserve.json
 * (`enTriggers` of the item named in `itemIds`); tests/ui/overlap-actions.test.ts checks that.
 * Generic triggers from that file ("do not", "avoid", "away from", "emergency") are left out on
 * purpose: they match too much to say which way an instruction points.
 *
 * This is a word match, not a reading of meaning. A flagged conflict is a prompt for a person to
 * read both instructions, never a verdict.
 */

export type ActionGroup = "leave" | "shelter" | "go_high" | "go_low" | "no_travel";

export interface ActionCueRule {
  id: string;
  /** must-preserve.json item ids whose enTriggers contain every phrase in `phrases`. */
  itemIds: string[];
  label: string;
  groups: ActionGroup[];
  phrases: string[];
}

export const ACTION_CUE_RULES: ActionCueRule[] = [
  {
    id: "evacuate",
    itemIds: ["follow_evacuation", "evacuate_area"],
    label: "Evacuate",
    groups: ["leave"],
    phrases: ["evacuate", "evacuation"],
  },
  {
    id: "take_shelter",
    itemIds: ["take_cover"],
    label: "Take shelter or cover",
    groups: ["shelter"],
    phrases: ["take cover", "take shelter"],
  },
  {
    id: "stay_inside",
    itemIds: ["do_not_go_outside"],
    label: "Do not go outside",
    groups: ["shelter"],
    phrases: ["do not go outside"],
  },
  {
    id: "lowest_floor",
    itemIds: ["interior_room_or_basement"],
    label: "Go to a basement, interior room or lowest floor",
    groups: ["shelter", "go_low"],
    phrases: ["basement", "interior room", "lowest floor"],
  },
  {
    id: "higher_ground",
    itemIds: ["move_higher_ground"],
    label: "Move to higher ground",
    groups: ["go_high"],
    phrases: ["higher ground", "high ground"],
  },
  {
    id: "no_travel",
    itemIds: ["do_not_travel_or_drive"],
    label: "Do not travel or drive",
    groups: ["no_travel"],
    phrases: ["do not attempt to travel", "do not drive", "do not travel"],
  },
];

export interface ConflictRule {
  id: string;
  a: ActionGroup;
  b: ActionGroup;
  explain: string;
}

export const CONFLICT_RULES: ConflictRule[] = [
  { id: "leave_vs_shelter", a: "leave", b: "shelter", explain: "One alert says to evacuate; the other says to take shelter where you are." },
  { id: "high_vs_low", a: "go_high", b: "go_low", explain: "One alert says to move to higher ground; the other says to go to a basement or the lowest floor." },
  { id: "leave_vs_no_travel", a: "leave", b: "no_travel", explain: "One alert says to evacuate; the other says not to travel." },
];

export interface ActionCue {
  ruleId: string;
  label: string;
  groups: ActionGroup[];
  phrase: string;
  /** The sentence the phrase was found in, so a person can judge the match. */
  context: string;
}

export interface ActionConflict {
  ruleId: string;
  explain: string;
  /** Cue in the alert being viewed. */
  thisCue: ActionCue;
  /** Cue in the overlapping alert. */
  otherCue: ActionCue;
}

const normalize = (s: string) => s.replace(/[‘’]/g, "'").replace(/\s+/g, " ");
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function sentenceAround(text: string, index: number, length: number): string {
  const before = text.slice(0, index);
  const start = Math.max(before.lastIndexOf(". "), before.lastIndexOf("! "), before.lastIndexOf("? "), before.lastIndexOf("\n"));
  const rest = text.slice(index + length);
  const m = rest.search(/[.!?](\s|$)/);
  const end = m === -1 ? text.length : index + length + m + 1;
  const s = text.slice(start === -1 ? 0 : start + 1, end).trim();
  return s.length > 240 ? `${s.slice(0, 237)}...` : s;
}

/** Protective-action cues found in an English instruction text (first match per rule). */
export function findActionCues(text: string | null | undefined): ActionCue[] {
  if (!text) return [];
  const t = normalize(text);
  const cues: ActionCue[] = [];
  for (const rule of ACTION_CUE_RULES) {
    for (const phrase of rule.phrases) {
      const re = new RegExp(`(?<![\\p{L}])${escapeRe(phrase)}(?![\\p{L}])`, "iu");
      const m = re.exec(t);
      if (m) {
        cues.push({ ruleId: rule.id, label: rule.label, groups: rule.groups, phrase, context: sentenceAround(t, m.index, m[0].length) });
        break;
      }
    }
  }
  return cues;
}

/** Possible conflicts between two alerts' cues (each conflict rule reported once). */
export function findConflicts(thisCues: ActionCue[], otherCues: ActionCue[]): ActionConflict[] {
  const out: ActionConflict[] = [];
  for (const rule of CONFLICT_RULES) {
    let hit: ActionConflict | null = null;
    for (const x of thisCues) {
      for (const y of otherCues) {
        if ((x.groups.includes(rule.a) && y.groups.includes(rule.b)) || (x.groups.includes(rule.b) && y.groups.includes(rule.a))) {
          hit = { ruleId: rule.id, explain: rule.explain, thisCue: x, otherCue: y };
          break;
        }
      }
      if (hit) break;
    }
    if (hit) out.push(hit);
  }
  return out;
}
