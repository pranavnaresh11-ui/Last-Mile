# Operational Split: Fast-Onset vs. Longer-Fuse Alerts

Emergency managers rightly point out that a tornado warning can leave only a few minutes before impact — too little time for a multi-step live translation and review workflow. Last Mile splits operations by hazard lead time:

## 1. Fast-Onset Hazards (Tornado, Extreme Wind, Earthquake, Snow Squall)
- **When to use Last Mile:** **Before** the storm, inside **Preparedness Mode** (`/prepare`).
- **How it works:** Emergency managers and community relay organizations draw their jurisdiction or vulnerable corridor, identify languages with no FCC template (e.g., Bengali in NYC), and pre-compose and check core protective messages and emergency glossaries in advance so reviewed drafts are ready before sirens sound.
- **Safety boundary:** Preparedness Mode is always labeled **SIMULATION** and simulation drafts can never be exported as live alerts.

## 2. Longer-Fuse Hazards (Flash Flood, Hurricane, Storm Surge, Boil Water, Wildfire Evacuation)
- **When to use Last Mile:** During an active warning, through the **live compose, verify, and relay-pack workflow**.
- **How it works:** Pulls the active NWS warning, maps who inside the polygon has potential language-access needs, composes drafts for 360-character phone alerts (with 90-character legacy stress test), SMS, 30-second radio scripts, and flyers, runs deterministic rule checks plus independent back-translation verification, and requires human review plus **UpdateLock** currency verification before exporting an unofficial relay draft.

## Who Uses Last Mile
- **County and municipal emergency management offices** preparing multilingual drafts for secondary relay channels (SMS opt-in lists, community radio, neighborhood briefings).
- **Community-based organizations** relaying NWS warnings to immigrant communities via WhatsApp, WeChat, community radio, and local SMS lists.

*Last Mile never sends or transmits official alerts. It prepares checked drafts for a human alert originator, who must verify against the National Weather Service before sharing.*
