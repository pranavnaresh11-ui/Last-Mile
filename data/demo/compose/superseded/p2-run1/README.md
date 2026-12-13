# Run 1 on prompts p2 (09:35 ET, Claude Sonnet 5.5 checker), kept per the spec's retry rule

The served files in data/demo/compose/ are run 2 (10:18 ET): the same pipeline, prompts and checker, plus contract v6 fields (factMatches, blockedBy). Run 2 was started for R-B-5 (vi + flyer) and for the factMatches field (bn), before its outcome was known. Run 1 is kept here unedited.

The writer model (Gemini 3.5 flash-lite) gives a different draft each time, so the gate verdicts differ between runs:

| combo | run 1 (09:35) | run 2 (10:18, served) |
| --- | --- | --- |
| bn-wea360 | failed (dropped "turn around" / "into flood water") | passed_automated |
| bn-wea90 | failed | failed |
| bn-sms | failed | failed |
| bn-radio | failed | passed_automated |
| vi-wea360 | passed_automated | passed_automated |
| vi-wea90 | needs_human | failed (char_limit, glossary) |
| vi-sms | failed | failed |
| vi-radio | passed_automated | passed_automated |
| vi-flyer | (not run) | passed_automated |
| bn-flyer | (not run) | passed_automated |
