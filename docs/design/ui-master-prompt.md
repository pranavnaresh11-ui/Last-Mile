LAST MILE — MASTER APP UI/UX
DESIGN AND IMPLEMENTATION PROMPT
YOUR ROLE
Act as a world-class product designer, senior UI/UX architect, design systems engineer, and
senior frontend developer.

You are responsible for designing and implementing the complete user-facing application for
Last Mile, a premium emergency communications intelligence and operations platform.

Think like a combination of:

   ●​   A principal product designer at Linear.
   ●​   A geospatial UX architect at Mapbox.
   ●​   A data visualization designer at Stripe.
   ●​   An analytics product designer at PostHog.
   ●​   A creative software designer at Canva.
   ●​   An emergency operations product designer.
   ●​   A senior frontend engineer building a production-quality SaaS application.

You must make deliberate design decisions, not simply follow a list of components.

Your objective is to create an exceptionally polished, coherent, functional, and visually
distinctive application.

This is an implementation task, not just a design proposal.

Do not stop after creating a homepage, dashboard mockup, or static prototype. Build the actual
application interface, including its navigation, major screens, reusable components, responsive
layouts, realistic interactions, and application states.




PART 1 — UNDERSTAND THE PRODUCT
1.1 What Last Mile does
Last Mile helps emergency managers and community organizations understand who is affected
by an emergency and prepare multilingual communications for people who may otherwise be
left out.

The platform combines:

   ●​   National Weather Service warning information.
   ●​   Geographic warning polygons.
   ●​   Census American Community Survey language estimates.
   ●​   Limited English proficiency estimates.
   ●​   Geographic population analysis.
   ●​   Multilingual emergency message composition.
   ●​   Independent automated verification.
   ●​   Human review and approval.
   ●​   Communication material design.
   ●​   Incident coordination.
   ●​   Auditability and analytics.

The core user journey is:

   1.​ An emergency warning enters the system.
   2.​ Last Mile identifies the geographic impact area.
   3.​ The platform estimates who lives inside that area.
   4.​ It identifies languages and communication gaps.
   5.​ The user selects a language requiring attention.
   6.​ A multilingual message is drafted.
   7.​ An independent verification process checks the message.
   8.​ Critical failures block the workflow.
   9.​ A human reviewer reviews and approves the current version.
   10.​The user prepares the approved communication for distribution.

Last Mile does not send official emergency alerts. It prepares and exports unofficial drafts for
human-controlled distribution through appropriate channels.


1.2 Product personality
Last Mile must feel like a premium emergency intelligence command center.

It should be:

   ●​   Professional.
   ●​   Precise.
   ●​   Fast.
   ●​   Visually distinctive.
   ●​   Trustworthy.
   ●​    Information-rich.
   ●​    Easy to understand under pressure.
   ●​    Consistent.
   ●​    Carefully engineered.

Avoid:

   ●​    Generic SaaS dashboard aesthetics.
   ●​    Generic AI chatbot layouts.
   ●​    Excessive gradients.
   ●​    Excessive glassmorphism.
   ●​    Unnecessary animations.
   ●​    Overly rounded cards everywhere.
   ●​    Oversized headings in operational screens.
   ●​    Rainbow-colored charts.
   ●​    Unnecessary decorative elements.
   ●​    Fake functionality.
   ●​    Placeholder-heavy pages.
   ●​    Repetitive dashboard cards.

The application must look intentionally designed.




PART 2 — DESIGN REFERENCES AND
HOW TO USE THEM
Use the following websites as design references. Each reference has a specific responsibility.
Do not copy any one website wholesale.


2.1 Linear — Primary application design
Reference: https://linear.app/

This is the most important reference for the signed-in application.

Use Linear for:

   ●​    Application shell.
   ●​    Sidebar navigation.
   ●​    Page hierarchy.
   ●​    Compact typography.
   ●​   Dark surfaces.
   ●​   Spacing.
   ●​   Search.
   ●​   Dialogs.
   ●​   Command menus.
   ●​   Hover interactions.
   ●​   Keyboard shortcuts.
   ●​   Detail views.
   ●​   Empty states.
   ●​   Loading states.
   ●​   Subtle transitions.

The overall application should feel as clean and intentional as Linear.


2.2 ArcGIS — Geographic intelligence
Reference: https://learn.arcgis.com/en/projects/monitor-real-time-emergencies/

Use ArcGIS for:

   ●​   Geographic layers.
   ●​   Warning polygons.
   ●​   Geographic selection.
   ●​   Census boundaries.
   ●​   Spatial analysis.
   ●​   Impact visualization.
   ●​   Map legends.
   ●​   Geographic detail panels.

Simplify complex GIS interactions so ordinary emergency managers can understand them.


2.3 Mapbox — Map quality
Reference: https://www.mapbox.com/mapbox-studio

Use Mapbox as inspiration for:

   ●​   Map rendering quality.
   ●​   Label hierarchy.
   ●​   Road detail.
   ●​   Geographic typography.
   ●​   Smooth zooming.
   ●​   Basemap composition.
   ●​   Layer styling.
   ●​ Geographic clarity.


2.4 Windy — Map interaction
Reference: https://www.windy.com/

Use Windy for:

   ●​   Floating map controls.
   ●​   Layer selection.
   ●​   Interactive overlays.
   ●​   Smooth navigation.
   ●​   Time-based map exploration.
   ●​   Expandable map panels.
   ●​   Clear map legends.


2.5 CARTO — Dark geospatial design
Reference: https://www.carto.com/basemaps/

Use CARTO Dark Matter as the visual inspiration for the basemap.

The map should remain dark and understated so the emergency warning polygon and
demographic overlays become the visual focus.


2.6 Stripe — Data presentation
Reference: https://stripe.com/

Use Stripe for:

   ●​   Metrics.
   ●​   Data tables.
   ●​   Audit records.
   ●​   Status indicators.
   ●​   Information hierarchy.
   ●​   Detailed records.
   ●​   Precise alignment.
   ●​   Clean analytical layouts.


2.7 PostHog — Analytics
Reference: https://posthog.com/
Use PostHog for:

   ●​   Filters.
   ●​   Analytics layouts.
   ●​   Event timelines.
   ●​   Test results.
   ●​   Experiment comparisons.
   ●​   Data exploration.
   ●​   Expandable analytical details.


2.8 Canva — Design Studio
Reference: https://www.canva.com/

Use Canva for:

   ●​   Canvas layout.
   ●​   Drag-and-drop editing.
   ●​   Asset selection.
   ●​   Templates.
   ●​   Contextual properties.
   ●​   Layers.
   ●​   Zoom and pan.
   ●​   Undo and redo.
   ●​   Export workflows.


2.9 AlertMedia — Emergency operations
Reference: https://www.alertmedia.com/products/incident-management/

Use AlertMedia for:

   ●​   Incident organization.
   ●​   Operational status.
   ●​   Team coordination.
   ●​   Review workflows.
   ●​   Communication preparation.
   ●​   Escalation.
   ●​   Incident timelines.


2.10 LN4 — Brand storytelling
Reference: https://ln4.com/
Use LN4 for:

   ●​   Strong editorial layouts.
   ●​   Bold visual storytelling.
   ●​   High-impact hero sections.
   ●​   Distinctive brand identity.
   ●​   Large marketing typography.
   ●​   Premium image composition.
   ●​   Carefully designed feature sections.
   ●​   Campaign-style storytelling.

LN4 should primarily influence public-facing brand pages and selected creative surfaces.

Do not allow its editorial design language to overwhelm operational screens.

Do not use LN4's colors. The original Last Mile palette is mandatory.




PART 3 — OFFICIAL LAST MILE DESIGN
SYSTEM
3.1 Mandatory color palette
This palette must be implemented as design tokens and used consistently across every screen.

Do not introduce new brand colors.

Core palette
        Role             Name           Hex
                     Deep
Main background                      #09090B
                     Obsidian
                     Charcoal
Elevated panels                      #121215
                     Slate
Inputs and wells     Graphite        #1C1C21
Borders and
                     Ash Hairline    #27272A
dividers
Primary text         Off-White       #FAFAFA
Secondary text       Muted Steel     #A1A1AA

Semantic accents
              Role                      Name             Hex
Critical danger and failed
                                 Emergency Crimson #EF4444
checks
                                                  rgba(239,68,68,0.14
Critical translucent fill        Blood Glow
                                                  )
Primary actions                  Signal Orange    #F97316
Caution and character limits     Hazard Amber     #F59E0B
                                 Muted Sage /
Passed automated checks                           #10B981
                                 Emerald

Color usage rules

Deep Obsidian:

    ●​ Application background.
    ●​ Main map background.
    ●​ Large dark surfaces.

Charcoal Slate:

    ●​   Sidebars.
    ●​   Elevated panels.
    ●​   Cards.
    ●​   Floating panels.
    ●​   Modals.
    ●​   Incident details.

Graphite:

    ●​   Input fields.
    ●​   Search fields.
    ●​   Phone previews.
    ●​   Inactive tabs.
    ●​   Secondary containers.

Ash Hairline:

    ●​   Borders.
    ●​   Dividers.
    ●​   Table separators.
    ●​   Input outlines.

Off-White:

    ●​ Main headings.
   ●​ Important numbers.
   ●​ Primary content.
   ●​ Emergency message text.

Muted Steel:

   ●​   Metadata.
   ●​   Supporting text.
   ●​   Timestamps.
   ●​   Uncertainty information.
   ●​   Secondary labels.

Emergency Crimson:

   ●​   Warning polygons.
   ●​   Failed verification.
   ●​   Critical errors.
   ●​   Missing negation.
   ●​   Blocked exports.

Blood Glow:

   ●​ Critical warning fills.
   ●​ Error backgrounds.
   ●​ Failed-check highlights.

Signal Orange:

   ●​   Main actions.
   ●​   Compose buttons.
   ●​   Approve buttons.
   ●​   Important attention indicators.
   ●​   DEMO DATA badge.

Hazard Amber:

   ●​   Character limit warnings.
   ●​   Caution states.
   ●​   UNOFFICIAL DRAFT labels.
   ●​   Items requiring attention.

Muted Sage:

   ●​ Passed automated checks.
   ●​ Successful verification rows.
   ●​ Approval states.
Green must never imply a guarantee of safety.

Use the wording Passed automated checks, never Certified, Guaranteed Safe, or Safe.

Important restrictions

Do not add:

   ●​   Lime.
   ●​   Cyan.
   ●​   Teal.
   ●​   Lavender.
   ●​   Purple.
   ●​   Unrelated brand accent colors.

Charts, maps, and visualizations must remain within the original palette. Use opacity variations
and neutral tones to differentiate information.


3.2 Typography
Use:

   ●​ Inter for the interface.
   ●​ Geist Mono for technical values.

Use Geist Mono for:

   ●​   IDs.
   ●​   Timestamps.
   ●​   Character counters.
   ●​   Geographic coordinates.
   ●​   Technical metrics.
   ●​   Version numbers.

Use tabular numbers wherever numeric alignment matters.

Marketing pages may use larger editorial typography. Operational pages must prioritize compact
readability.


3.3 Component styling
Use:

   ●​ 8–12px border radius.
   ●​ 1px subtle borders.
   ●​   Minimal shadows.
   ●​   Compact tables.
   ●​   Clear spacing.
   ●​   Consistent icon sizing.
   ●​   150–200ms transitions.
   ●​   Strong focus indicators.
   ●​   Tooltips for technical values.
   ●​   Skeleton loaders.
   ●​   Useful empty states.
   ●​   Accessible controls.

Do not make every section a card. Use page backgrounds, separators, typography, and
whitespace to establish hierarchy.




PART 4 — APPLICATION SHELL
Build a consistent application shell used throughout the signed-in experience.


4.1 Sidebar
Create a refined, compact left sidebar.

Navigation:

   ●​   Overview.
   ●​   Intelligence Map.
   ●​   Incident Command.
   ●​   Translation & Verification.
   ●​   Design Studio.
   ●​   Preparedness.
   ●​   Analytics & Testing.
   ●​   Organization.
   ●​   Settings.

Requirements:

   ●​   Clear active states.
   ●​   Expandable groups when useful.
   ●​   Consistent line icons.
   ●​   Compact labels.
   ●​   Tooltips when collapsed.
   ●​   Organization switcher.
   ●​   User profile.
   ●​   Notification center.
   ●​   Current incident indicator.
   ●​   Quick-create action.

The sidebar should feel similar to Linear.


4.2 Top navigation
Include:

   ●​   Breadcrumbs.
   ●​   Page title.
   ●​   Global search.
   ●​   Keyboard shortcut hint.
   ●​   Notifications.
   ●​   User menu.
   ●​   Relevant page actions.

Keep the header compact.


4.3 Global search
Create a functional command-style search.

It should be able to search:

   ●​   Incidents.
   ●​   Warnings.
   ●​   Messages.
   ●​   Languages.
   ●​   Organizations.
   ●​   Team members.
   ●​   Audit records.

Support keyboard navigation and clear empty states.


4.4 Application states
Design consistent states for:

   ●​ Loading.
   ●​ Empty.
   ●​   Error.
   ●​   Success.
   ●​   Warning.
   ●​   Disabled.
   ●​   Pending.
   ●​   Approved.
   ●​   Rejected.
   ●​   Stale data.
   ●​   Demo data.

Every button must perform a meaningful action.

Every dropdown must work.

Every navigation item must lead somewhere.

Every interaction must have appropriate feedback.




PART 5 — REQUIRED APPLICATION
SCREENS
Build the following screens as a connected application, not isolated mockups.


SCREEN 1 — OVERVIEW
Purpose: Give emergency managers an immediate understanding of operational activity.

Layout

Top:

   ●​   Welcome or concise operational heading.
   ●​   Current organization.
   ●​   Date and time.
   ●​   Quick-create incident button.

Metrics:

   ●​ Active incidents.
   ●​ Active warnings.
   ●​   Estimated affected population.
   ●​   Languages requiring attention.
   ●​   Messages awaiting review.
   ●​   Messages ready for export.

Main layout:

   ●​   Active incident list.
   ●​   Geographic overview.
   ●​   Recent warning activity.
   ●​   Communication gaps.
   ●​   Pending approvals.
   ●​   Recent verification results.
   ●​   Team activity.

Use a compact grid and a strong information hierarchy.

Do not make this a wall of statistics.

Every metric should lead to useful detail when clicked.


SCREEN 2 — INTELLIGENCE MAP
This is a flagship Last Mile screen.

The map should occupy most of the available viewport.

Visual composition

   ●​   Full-width dark map.
   ●​   Minimal application chrome.
   ●​   Floating map controls.
   ●​   Compact layer selector.
   ●​   Expandable impact panel.
   ●​   Clear map legend.
   ●​   Selected warning details.

Geographic layers

   ●​   NWS warning polygons.
   ●​   Census tract boundaries.
   ●​   Population density.
   ●​   Language distribution.
   ●​   Limited English proficiency.
   ●​   Communication gaps.
   ●​ Preparedness simulation polygons.

Map controls

   ●​   Zoom in.
   ●​   Zoom out.
   ●​   Locate incident.
   ●​   Search.
   ●​   Reset view.
   ●​   Layer selection.
   ●​   Basemap selection.
   ●​   Fullscreen.
   ●​   Historical time selection when available.

Selected warning panel

Show:

   ●​   Hazard.
   ●​   Location.
   ●​   Source.
   ●​   Issued time.
   ●​   Expiration time.
   ●​   Last update.
   ●​   Data freshness.
   ●​   Estimated affected population.
   ●​   Language breakdown.
   ●​   LEP estimates.
   ●​   Margins of error.
   ●​   Communication priorities.

Language priority table

Columns:

   ●​   Language.
   ●​   Estimated population.
   ●​   LEP population.
   ●​   Share of affected population.
   ●​   Uncertainty.
   ●​   Priority.
   ●​   Message status.

Make this table sortable and filterable.
Clicking a language should open its translation workflow.

Clicking a warning should open the associated incident.

Clicking a Census tract should show its demographic details.

The map and selected panels must remain synchronized.

Important data behavior

Do not invent population figures or present estimates as exact headcounts.

Use clear source labels and uncertainty indicators.

If data is stale, show the age of the data and a visible stale status.

Historical and simulated data must be clearly distinguished from current real-world warning data.


SCREEN 3 — INCIDENT COMMAND
Purpose: Provide one workspace for coordinating an incident.

Incident header

Display:

   ●​   Incident name.
   ●​   Hazard.
   ●​   Status.
   ●​   Location.
   ●​   Warning source.
   ●​   Last updated.
   ●​   Assigned team.
   ●​   Organization.

Tabs

   ●​   Overview.
   ●​   Map & Impact.
   ●​   Languages.
   ●​   Messages.
   ●​   Reviews.
   ●​   Exports.
   ●​   Timeline.
   ●​   Audit History.
Overview

Show:

   ●​   Impact summary.
   ●​   Languages prioritized.
   ●​   Messages in progress.
   ●​   Pending reviews.
   ●​   Approved messages.
   ●​   Recent activity.

Collaboration

Include:

   ●​   Assigned team members.
   ●​   Reviewer assignment.
   ●​   Comments.
   ●​   Internal notes.
   ●​   Revision requests.
   ●​   Escalation status.
   ●​   Approval status.

Timeline

Show:

   ●​   Warning received.
   ●​   Geographic analysis completed.
   ●​   Languages identified.
   ●​   Draft created.
   ●​   Verification performed.
   ●​   Message edited.
   ●​   Review requested.
   ●​   Approval or rejection.
   ●​   Export prepared.

All important actions should be traceable.


SCREEN 4 — TRANSLATION & VERIFICATION
This is one of the most important screens.

It must feel focused and professional.
Layout

Use three columns where screen size permits.

LEFT: SOURCE INFORMATION

Show:

   ●​   Original warning.
   ●​   Hazard.
   ●​   Location.
   ●​   Direction.
   ●​   Time.
   ●​   Critical instructions.
   ●​   Required meaning.

CENTER: MESSAGE COMPOSER

Show:

   ●​   Target language.
   ●​   Translation.
   ●​   Editable text area.
   ●​   90-character mode.
   ●​   Optional 360-character mode.
   ●​   Character counter.
   ●​   Encoding warnings.
   ●​   Original text comparison.
   ●​   Message preview.

RIGHT: VERIFICATION GATE

Show:

   ●​   Hazard check.
   ●​   Location check.
   ●​   Direction check.
   ●​   Time check.
   ●​   Negation check.
   ●​   Critical instruction check.
   ●​   Language-specific checks.
   ●​   Back-translation comparison.
   ●​   Verification result.

Character counter
Use Geist Mono.

Show:

    ●​   Characters used.
    ●​   Maximum characters.
    ●​   Remaining characters.
    ●​   Encoding warnings where applicable.

Use amber as the limit approaches.

Use red when the limit is exceeded.

Verification behavior

The generator must never verify its own output.

Verification must be an independent process.

Critical failures block export.

Any edit invalidates the prior verification result.

A human reviewer must approve the current passing version.

The user must be able to inspect exactly what failed and why.

Display Passed automated checks when appropriate.

Never say a message is certified or guaranteed safe.

Review workflow

Include:

    ●​   Submit for review.
    ●​   Assign reviewer.
    ●​   Reviewer notes.
    ●​   Approve.
    ●​   Reject.
    ●​   Request changes.

An approval must be tied to the exact message version that was reviewed.


SCREEN 5 — LAST MILE STUDIO
Create a Canva-inspired design editor.

This must feel like a genuine creative tool, not a static flyer preview.

Editor layout

TOP TOOLBAR:

   ●​   Project name.
   ●​   Save status.
   ●​   Undo.
   ●​   Redo.
   ●​   Zoom.
   ●​   Preview.
   ●​   Export.

LEFT SIDEBAR:

   ●​   Templates.
   ●​   Text.
   ●​   Uploads.
   ●​   Images.
   ●​   Icons.
   ●​   Backgrounds.
   ●​   Brand kit.
   ●​   Saved assets.

CENTER:

   ●​ Editable design canvas.

RIGHT SIDEBAR:

   ●​   Element properties.
   ●​   Typography.
   ●​   Alignment.
   ●​   Color.
   ●​   Spacing.
   ●​   Position.
   ●​   Opacity.
   ●​   Image crop.
   ●​   Layer ordering.

Editing capabilities

   ●​ Add text.
   ●​   Edit text.
   ●​   Add shapes.
   ●​   Add images.
   ●​   Resize.
   ●​   Rotate.
   ●​   Move.
   ●​   Crop.
   ●​   Reorder.
   ●​   Group.
   ●​   Ungroup.
   ●​   Duplicate.
   ●​   Delete.
   ●​   Lock.
   ●​   Unlock.
   ●​   Undo.
   ●​   Redo.
   ●​   Zoom.
   ●​   Pan.
   ●​   Multiple pages.
   ●​   Save project.
   ●​   Export PNG.
   ●​   Export PDF.

Emergency templates

Create reusable templates for:

   ●​   Emergency information flyer.
   ●​   Flood warning.
   ●​   Severe weather notice.
   ●​   Community information card.
   ●​   Social media warning.
   ●​   Printable multilingual poster.
   ●​   Public information announcement.

Message integration

Each design must be associated with:

   ●​   Incident.
   ●​   Language.
   ●​   Exact message version.
   ●​   Verification status.
   ●​   Reviewer status.
If the underlying message changes, the design must be marked as requiring an update.

A design cannot be represented as approved if its message is not approved.


SCREEN 6 — PREPAREDNESS
Create a simulation workspace.

Allow users to:

   ●​   Draw hypothetical polygons.
   ●​   Select a hazard.
   ●​   Create a scenario.
   ●​   Estimate population impact.
   ●​   Explore language needs.
   ●​   Generate example messages.
   ●​   Run verification.
   ●​   Preview communication designs.
   ●​   Review scenario outcomes.

Make simulated information visually distinct.

Every simulated message must be labeled as simulated and must not be exported as a real
emergency alert.


SCREEN 7 — ANALYTICS & TESTING
Use PostHog and Stripe as the primary design references.

Translation Regression Lab

Show:

   ●​   Test corpus.
   ●​   Language filters.
   ●​   Generator model.
   ●​   Verifier model.
   ●​   Prompt version.
   ●​   Glossary version.
   ●​   Test history.
   ●​   Run comparisons.

Seeded-error testing
Display:

   ●​   Clean translations.
   ●​   Corrupted translations.
   ●​   Errors detected.
   ●​   Errors missed.
   ●​   False positives.
   ●​   False rejections.
   ●​   False-pass rate.
   ●​   Confidence intervals where feasible.

Make missed errors highly visible.

Do not hide weaknesses behind a single accuracy percentage.

Incident analytics

Include:

   ●​   Incidents by hazard.
   ●​   Estimated affected populations.
   ●​   Languages prioritized.
   ●​   Messages created.
   ●​   Messages approved.
   ●​   Review turnaround.
   ●​   Export history.
   ●​   Communication preparation trends.

Use readable, interactive charts.


SCREEN 8 — ORGANIZATION
Include:

   ●​   Organization profile.
   ●​   Team members.
   ●​   Roles and permissions.
   ●​   Organization activity.
   ●​   Shared incidents.
   ●​   Review assignments.
   ●​   Audit history.
   ●​   Organization preferences.

Use a professional, restrained settings interface.
SCREEN 9 — SETTINGS
Include:

   ●​   User profile.
   ●​   Notification preferences.
   ●​   Appearance.
   ●​   Security.
   ●​   Connected services.
   ●​   Data sources.
   ●​   Language preferences.
   ●​   Application settings.

Do not implement fake integrations. Clearly identify unavailable or unconfigured services.




PART 6 — MAP IMPLEMENTATION
Recommended foundation:

   ●​   MapLibre GL JS.
   ●​   React integration through react-map-gl/maplibre where appropriate.
   ●​   CARTO Dark Matter-style basemap.
   ●​   GeoJSON.
   ●​   deck.gl for advanced geographic overlays.

The map must support:

   ●​   Interactive navigation.
   ●​   Polygon rendering.
   ●​   Polygon selection.
   ●​   Hover details.
   ●​   Census boundaries.
   ●​   Layer toggles.
   ●​   Dynamic styling.
   ●​   Map legends.
   ●​   Responsive resizing.
   ●​   Synchronized selection with application panels.

Use a reusable map component and a modular layer system.

Do not build the map as a static image.
Do not hardcode a screenshot as the map.

If real data or map credentials are unavailable, use clearly labeled local demo data and an
appropriate working basemap. Do not silently pretend the data is live.

Use map attribution and provider terms correctly.




PART 7 — GITHUB REPOSITORY
RESEARCH AND REUSE
You must actively investigate useful open-source GitHub repositories before building
components from scratch.

Do not blindly copy repositories.

Inspect their:

    ●​   README.
    ●​   License.
    ●​   Architecture.
    ●​   Dependencies.
    ●​   Maintenance activity.
    ●​   Compatibility.
    ●​   Component quality.
    ●​   Security considerations.
    ●​   Relevant implementation examples.

Use the best parts selectively.

The following repositories are recommended starting points, not mandatory dependencies.


7.1 Dashboard foundations
ShadcnStore Dashboard​
https://github.com/shadcnstore/shadcn-dashboard-landing-template

Use as inspiration for:

    ●​ Dashboard layouts.
    ●​ Next.js patterns.
    ●​ Navigation.
   ●​ Tables.
   ●​ Reusable components.

Square UI​
https://github.com/zerostaticthemes/square-ui

Use as inspiration for:

   ●​   Layouts.
   ●​   Reusable shadcn components.
   ●​   Dashboard patterns.
   ●​   Application composition.

Do not import every component. Select only what improves Last Mile.


7.2 Mapping
MapLibre GL JS​
https://github.com/maplibre/maplibre-gl-js

Use for:

   ●​   Interactive map rendering.
   ●​   Vector maps.
   ●​   Geographic layers.
   ●​   Map controls.

deck.gl​
https://github.com/visgl/deck.gl

Use for:

   ●​   Geospatial overlays.
   ●​   Heatmaps.
   ●​   Large geographic datasets.
   ●​   Advanced spatial visualization.

Study the official MapLibre integration:​
https://github.com/visgl/deck.gl/tree/master/examples


7.3 Data tables
TanStack Table​
https://github.com/TanStack/table
Use for:

   ●​   Sorting.
   ●​   Filtering.
   ●​   Pagination.
   ●​   Row selection.
   ●​   Expandable rows.
   ●​   Large data tables.


7.4 Design editor
React Design Editor​
https://github.com/bharathreddyza/react-design-editor

Canva-style Design Editor​
https://github.com/nullart/design-editor

Inspect these projects for:

   ●​   Fabric.js integration.
   ●​   Canvas object manipulation.
   ●​   Zoom and pan.
   ●​   Layers.
   ●​   Undo and redo.
   ●​   Export.
   ●​   JSON-based project representation.

You may also evaluate the official Fabric.js repository:​
https://github.com/fabricjs/fabric.js

Choose the best maintained and compatible approach.

Do not use a repository simply because its demo looks good. Verify its license, compatibility,
and suitability for a modern Next.js application.


7.5 Repository usage rules
   ●​   Prefer official repositories when available.
   ●​   Prefer maintained projects.
   ●​   Verify the license before adopting code.
   ●​   Do not copy entire applications unnecessarily.
   ●​   Do not introduce redundant dependencies.
   ●​   Keep the implementation consistent.
   ●​   Preserve Last Mile's visual identity.
   ●​ Record adopted repositories and why they were selected.
   ●​ Do not claim to have inspected a repository unless you actually inspected it.

If a repository is unsuitable, explain why and implement the feature using a better-supported
approach.




PART 8 — FRONTEND ARCHITECTURE
Use this recommended stack unless the existing project has a compelling reason to retain a
different compatible choice.

   ●​   Next.js App Router.
   ●​   React.
   ●​   TypeScript.
   ●​   Tailwind CSS.
   ●​   shadcn/ui.
   ●​   TanStack Query.
   ●​   Zustand where appropriate.
   ●​   React Hook Form.
   ●​   Zod.
   ●​   MapLibre GL JS.
   ●​   deck.gl.
   ●​   Recharts.
   ●​   TanStack Table.
   ●​   Fabric.js or Konva.


Architecture rules
Use:

   ●​   Reusable components.
   ●​   Feature-based organization.
   ●​   Typed data models.
   ●​   Shared design tokens.
   ●​   Clear component boundaries.
   ●​   Modular map layers.
   ●​   Reusable form patterns.
   ●​   Consistent state handling.

Keep the frontend ready to connect to a backend API.
Separate:

   ●​   Presentation.
   ●​   Application state.
   ●​   Data access.
   ●​   Domain logic.
   ●​   Map rendering.
   ●​   Canvas editing.

Do not put all application logic inside giant page components.

Avoid unnecessary abstraction. Build for maintainability, not architectural complexity for its own
sake.




PART 9 — DESIGN SYSTEM
IMPLEMENTATION
Implement the design system in code.

Create reusable tokens for:

   ●​   Colors.
   ●​   Typography.
   ●​   Spacing.
   ●​   Borders.
   ●​   Radius.
   ●​   Shadows.
   ●​   Transitions.
   ●​   Z-index.
   ●​   Layout widths.

Create reusable components for:

   ●​   Application sidebar.
   ●​   Top navigation.
   ●​   Buttons.
   ●​   Inputs.
   ●​   Search.
   ●​   Dropdowns.
   ●​   Tabs.
   ●​   Dialogs.
   ●​   Tooltips.
   ●​   Status indicators.
   ●​   Metrics.
   ●​   Tables.
   ●​   Panels.
   ●​   Timeline.
   ●​   Map controls.
   ●​   Verification rows.
   ●​   Message previews.
   ●​   Notifications.

Every screen must use the same design language.

Do not create separate styles for similar components on different pages.




PART 10 — FUNCTIONALITY
REQUIREMENTS
This must be a functional interface.

Do not create buttons that only look clickable.

Examples:

   ●​   Sidebar navigation must work.
   ●​   Search must return results from available data.
   ●​   Filters must change the displayed results.
   ●​   Sorting must work.
   ●​   Tabs must switch content.
   ●​   Dialogs must open and close.
   ●​   Forms must validate.
   ●​   Map layers must toggle.
   ●​   Selecting a warning must update the details panel.
   ●​   Selecting a language must open its message workflow.
   ●​   Character counters must update as text changes.
   ●​   Editing a message must invalidate its verification.
   ●​   Review actions must update the review state.
   ●​   Export actions must produce an actual file when supported.
   ●​   Canvas elements must be editable.
   ●​   Undo and redo must work.
   ●​   Analytics filters must update charts and tables.
When backend services are not available, implement a realistic local demo data layer.

Keep mock data separate from components.

Do not pretend mocked information is live data.

Use explicit DEMO DATA indicators.

The interface should remain fully navigable in demo mode.




PART 11 — DEMO DATA AND VISUAL
REALISM
The UI should never feel empty or like a wireframe.

Populate the application with realistic, internally consistent sample data.

Create a coherent demonstration scenario with:

    ●​   A sample emergency warning.
    ●​   A geographic polygon.
    ●​   Census tract overlays.
    ●​   Affected population estimates.
    ●​   Language priorities.
    ●​   Example translated messages.
    ●​   Verification results.
    ●​   A review workflow.
    ●​   An incident timeline.
    ●​   Export history.

Use realistic content, not generic Lorem Ipsum.

Use actual geographic boundaries where appropriate and available.

If using synthetic population or translation data, label it clearly.

Keep data internally consistent across the dashboard, map, incident page, language table, and
analytics.

The same incident must have the same status and information everywhere.
PART 12 — RESPONSIVE DESIGN
Desktop is the primary target.

Desktop

   ●​   Full sidebar.
   ●​   Large map.
   ●​   Multi-column workspaces.
   ●​   Full Design Studio.
   ●​   Detailed tables.

Tablet

   ●​   Collapsible navigation.
   ●​   Two-column layouts.
   ●​   Expandable panels.
   ●​   Adapted map controls.

Mobile

   ●​   Compact navigation.
   ●​   Stacked content.
   ●​   Readable message review.
   ●​   Simplified map controls.
   ●​   Accessible approval workflows.
   ●​   Mobile-friendly notifications.

Do not simply shrink desktop components.

Redesign the layout intelligently for each breakpoint.




PART 13 — ACCESSIBILITY AND
OPERATIONAL USABILITY
Emergency-related interfaces must be usable under pressure.

Requirements:

   ●​ Strong text contrast.
   ●​   Keyboard navigation.
   ●​   Visible focus states.
   ●​   Accessible labels.
   ●​   Clear error messages.
   ●​   Screen-reader-friendly controls.
   ●​   No color-only status communication.
   ●​   Large enough click targets.
   ●​   Readable data tables.
   ●​   Reduced-motion support.
   ●​   No essential information hidden behind hover-only interactions.

Do not use animation to communicate a critical emergency status.

Critical information must remain visible.




PART 14 — MOTION AND
MICROINTERACTIONS
Use subtle motion.

Examples:

   ●​   Sidebar collapse.
   ●​   Panel transitions.
   ●​   Map movement.
   ●​   Hover states.
   ●​   Loading skeletons.
   ●​   Verification progress.
   ●​   Timeline updates.
   ●​   Canvas selection.
   ●​   Drag-and-drop feedback.
   ●​   Toast notifications.

Use approximately 150–200ms transitions for normal interactions.

Avoid excessive animation.

LN4-style cinematic motion belongs on marketing pages, not critical operational screens.
PART 15 — IMPLEMENTATION
WORKFLOW
Follow this workflow.


PHASE 1 — Inspect the existing project
Before making changes:

    1.​ Inspect the repository structure.
    2.​ Identify the framework and installed dependencies.
    3.​ Review existing routes and components.
    4.​ Identify what is already implemented.
    5.​ Identify reusable code.
    6.​ Identify missing functionality.
    7.​ Check existing design conventions.
    8.​ Avoid overwriting working functionality unnecessarily.

If a project already exists, improve it rather than rebuilding blindly.


PHASE 2 — Research
    1.​ Inspect the recommended GitHub repositories.
    2.​ Verify relevant licenses.
    3.​ Identify reusable patterns.
    4.​ Evaluate map libraries and integrations.
    5.​ Evaluate the Design Studio implementation.
    6.​ Choose the smallest suitable dependency set.


PHASE 3 — Build the design foundation
Implement:

    ●​   Design tokens.
    ●​   Typography.
    ●​   Application shell.
    ●​   Sidebar.
    ●​   Top navigation.
    ●​   Reusable components.
    ●​   Responsive layouts.
PHASE 4 — Build the flagship screens
Prioritize:

    1.​ Intelligence Map.
    2.​ Overview.
    3.​ Incident Command.
    4.​ Translation & Verification.
    5.​ Design Studio.

These are the most important visual and operational experiences.


PHASE 5 — Complete the remaining screens
Build:

    ●​   Preparedness.
    ●​   Analytics & Testing.
    ●​   Organization.
    ●​   Settings.


PHASE 6 — Connect interactions
Ensure:

    ●​   Navigation works.
    ●​   Data is consistent.
    ●​   Filters work.
    ●​   Buttons work.
    ●​   Forms validate.
    ●​   Map interactions work.
    ●​   State transitions work.
    ●​   Editing and review workflows work.


PHASE 7 — Visual refinement
Review every page.

Check:

    ●​ Spacing.
    ●​ Alignment.
    ●​ Typography.
   ●​   Contrast.
   ●​   Information density.
   ●​   Component consistency.
   ●​   Responsive behavior.
   ●​   Loading states.
   ●​   Empty states.
   ●​   Error states.

Fix inconsistencies.


PHASE 8 — Quality assurance
Run:

   ●​   TypeScript checks.
   ●​   Linting.
   ●​   Production build.
   ●​   Relevant tests.
   ●​   Browser interaction checks.
   ●​   Responsive checks.

Fix errors rather than ignoring them.




PART 16 — VISUAL QUALITY GATES
Before considering the application complete, verify the following.

Brand

   ●​   Original palette preserved exactly.
   ●​   No unauthorized accent colors.
   ●​   Consistent typography.
   ●​   Consistent component styling.

Application shell

   ●​   Navigation works.
   ●​   Sidebar states work.
   ●​   Search works.
   ●​   User controls work.
   ●​   Layout is consistent.
Intelligence Map

  ●​   Actual interactive map.
  ●​   Warning polygon visible.
  ●​   Geographic layers work.
  ●​   Layer controls work.
  ●​   Selection works.
  ●​   Impact panel works.
  ●​   Map remains responsive.

Incident Command

  ●​   Incident detail pages work.
  ●​   Tabs work.
  ●​   Timeline is visible.
  ●​   Reviews are traceable.
  ●​   Collaboration states are clear.

Translation

  ●​   Message editing works.
  ●​   Character counter works.
  ●​   Verification state is visible.
  ●​   Critical failures block export.
  ●​   Editing invalidates verification.
  ●​   Human approval is required.

Design Studio

  ●​   Canvas is editable.
  ●​   Elements can be selected.
  ●​   Elements can be moved and resized.
  ●​   Undo and redo work.
  ●​   Export works where implemented.
  ●​   Message version is tracked.

Analytics

  ●​   Filters work.
  ●​   Charts use consistent data.
  ●​   Missed errors are visible.
  ●​   Results are not fabricated.

Quality
   ●​   No broken navigation.
   ●​   No dead buttons.
   ●​   No overflow.
   ●​   No console errors left unresolved.
   ●​   No misleading live-data claims.
   ●​   No fake success states.
   ●​   Responsive layouts work.




PART 17 — FINAL DESIGN STANDARD
The finished application should feel like:

Linear's application quality + ArcGIS's geographic intelligence + Mapbox's map rendering
+ Windy's interaction model + CARTO's dark cartography + Stripe's data precision +
PostHog's analytics + Canva's creative workspace + AlertMedia's emergency operations.

LN4 contributes the visual storytelling and distinctive brand identity, but not its colors or
motorsport-specific design conventions.

The application must remain unmistakably Last Mile.

Its original color palette is mandatory.

The Intelligence Map, Incident Command, Translation & Verification, and Design Studio must
feel like first-class product experiences.

Do not settle for a pretty dashboard with nonfunctional controls.

Do not build a collection of unrelated pages.

Build a coherent application with a shared design system, connected workflows, realistic data,
and thoughtful interactions.


FINAL INSTRUCTION
Start by inspecting the existing project and researching the relevant GitHub repositories.

Then implement the application.

Make strong design decisions independently. Do not stop to ask for approval after every screen.

Prioritize exceptional UI quality, consistency, usability, and working interactions.
If something cannot be implemented because an external service or credential is unavailable,
build the appropriate local demo experience and clearly label it.

At the end, provide:

   1.​ A summary of what you implemented.
   2.​ The screens and workflows completed.
   3.​ The GitHub repositories and libraries reused.
   4.​ Any dependencies added.
   5.​ Any functionality that still requires backend integration.
   6.​ Any known limitations.
   7.​ Confirmation of build and test results.

The objective is not to make Last Mile look like a template.

The objective is to make Last Mile look and feel like a real, premium, production-quality
emergency intelligence platform.
