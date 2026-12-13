# Who Else Works on This (Prior Art)

We found no free tool that takes a live National Weather Service alert, estimates who inside the warning area has potential language-access needs and which languages they speak, composes the alert inside phone-alert character limits, and runs an open verification gate with a published miss rate.

| Existing effort | What it does | What it leaves open |
| --- | --- | --- |
| **NWS + LILT AI translation** | Translates selected NWS products (Spanish, Chinese, Vietnamese, Samoan, French and others) across 30+ forecast offices for websites and weather radio. | Not used for cell phone WEA alerts (GAO-26-107680). No public verification gate for character-limited alerts. Automated translations paused in April 2025 when the contract lapsed before resuming after renewal. |
| **FCC multilingual WEA templates** | Official human translations for 18 alert types in 13 written languages (Arabic, Chinese Simplified & Traditional, French, German, Haitian Creole, Hindi, Italian, Korean, Portuguese, Russian, Spanish, Tagalog, Vietnamese) plus English and ASL video. | Carriers are not required to support them until **June 12, 2028** (FCC DA 25-1078). Optional for alerting authorities. Fixed boilerplate with 4 slots (`[SENDING AGENCY]`, `[LOCATION]`, `[TIME]`, `[URL]`). Shown only in the phone's default language. Leaves out languages such as Bengali (~73,098 estimated speakers with potential language-access needs inside the Hurricane Ida NYC warning polygon). |
| **Futuri BEACON** | Commercial AI translation and geo-targeting for languages chosen by officials. | Commercial black box; no published verification gate accuracy or miss rate. |
| **Everbridge, AlertMedia** | Machine translation built into commercial mass-notification suites. | Translation only; no open, auditable proof that protective actions and negations survived compression. |
| **Guidehouse research (2024)** | Explored AI drafting of emergency alerts within 90- and 360-character limits. | Research study, not a public operational checking tool; no multilingual verification gate. |
| **University of Illinois / AIES study (2026)** | Peer-reviewed academic study of the NWS AI translation program ("From Binary to Bilingual"). | Research evaluation, not a live composing and verification tool. |
| **Human translation agencies** | High-quality professional human translation. | Not real-time during fast-moving emergencies and not free for small counties or community groups. |
