import { z } from "zod";

export const ActionSchema = z.object({
  verb: z.string(), // base form, lowercase English, e.g. "move", "drive"
  object: z.string().nullable(), // e.g. "higher ground", "flooded roads"
  negated: z.boolean(), // true for prohibitions: "do not drive", "never enter", "avoid"
});
export type Action = z.infer<typeof ActionSchema>;

export const AlertFactsSchema = z.object({
  hazard: z.string(), // short English noun phrase, e.g. "flash flood"
  locations: z.array(z.string()), // place names as written in the source
  actions: z.array(ActionSchema),
  directions: z.array(z.string()), // e.g. "higher ground", "north", "inside"
  times: z.array(z.string()), // as written, e.g. "until 11:45 PM EDT"
  numbers: z.array(z.string()), // every digit-bearing token, e.g. "2", "11:45"
});
export type AlertFacts = z.infer<typeof AlertFactsSchema>;
