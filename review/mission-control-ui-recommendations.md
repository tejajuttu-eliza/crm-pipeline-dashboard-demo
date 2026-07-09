# Mission Control UI Recommendations

## Current Read

Pipeline Pulse CRM is currently a static client-side dashboard with a simple header, owner filter, four metric cards, an account-health list, and opportunity cards. The relevant source boundaries are:

- `index.html` owns the static shell: header, metrics section, account panel, and opportunity panel.
- `src/main.js` owns client state, CRM data loading, owner filtering, and DOM rendering.
- `src/crm.js` owns deterministic sales logic: risk scoring, forecast category, owner summaries, pipeline summaries, and account snapshots.
- `src/styles.css` owns the visual system and responsive behavior.
- `data/crm.json` already includes accounts, opportunities, contacts, tasks, and activities that can support Priority Targets, selected-account intelligence, and the Opportunity Radar without adding external services.

This memo is grounded in the provided Linear descriptions for DEM-3, DEM-4, and DEM-5.

## Target Information Architecture

The dashboard should feel like a sales mission-control surface, not a decorative space theme. The primary job is to help a sales manager answer three questions in one scan:

1. Which accounts need attention?
2. Why is the selected account or deal risky?
3. What should the team do next?

Recommended IA:

- **Command Header**: product name, owner selector, filtered book context, and compact status line. Keep this fixed at the top only on desktop if vertical space remains usable; avoid sticky behavior on mobile.
- **Telemetry Strip**: four current metrics, renamed and grouped as operational telemetry: Open Pipeline, Weighted Pipeline, Critical Deals, Overdue Tasks.
- **Mission Grid**:
  - **Priority Targets** on the left: ranked accounts with dollars at stake, priority tier, health/risk state, and explainability reasons.
  - **Selected Account Intelligence** in the center: health, ARR, renewal, contacts, open tasks, recent activity, and risk explanation for the currently selected account.
  - **Opportunity Radar** on the right: scan-friendly opportunity rows with mission-priority, financial-impact, and risk sort modes.

Interaction model:

- Owner filter remains global and affects metrics, target list, selected account, opportunity radar, and tasks consistently.
- Selecting an account updates the intelligence panel and narrows/highlights related opportunities.
- Selecting an opportunity updates the selected account if needed and exposes the deal-specific risk reasons.
- Empty states should be explicit: no accounts, no opportunities, no open tasks, no recent activity.
- The page should remain useful with only keyboard input: tab to owner filter, target list, opportunity list, and details actions; arrow keys may enhance list navigation but must not be the only path.

## Visual System Direction

Use a polished dark instrument-panel language with restrained spacecraft cues:

- Background: use near-black neutral panels, not a saturated blue theme. Recommended tokens: `--bg: #080d12`, `--panel: #101820`, `--panel-strong: #17232d`, `--line: #29404d`, `--text: #eef7fb`, `--muted: #92a7b2`.
- Telemetry: cyan should identify live metrics and selected/navigation state, for example `--telemetry: #58d7f7`, but should not flood the whole UI.
- Warnings and critical states: amber for warning/attention, coral for critical, with text labels and shape/border changes so status remains understandable without color alone.
- Surfaces: flat instrument panels with 1px technical dividers, subtle inset/outer borders, stable dimensions, and 6-8px radii. Avoid nested cards. The current `metrics article`, `.account-row`, and `.opportunity-card` treatment should become denser command panels and rows.
- Typography: keep system sans. Use compact labels, tabular numbers for telemetry, and clear hierarchy. Do not use oversized hero typography; this is an operational tool.
- Motion: use only functional transitions for selection/focus, and disable nonessential animation under `prefers-reduced-motion: reduce`.
- Spacecraft references: use terms like `Command`, `Telemetry`, `Target`, and `Radar` sparingly in headings and labels. Do not add stars, planets, orbital rings, glow blobs, fake terminal text, or animated radar sweeps unless they communicate real state.
- Status colors: preserve semantic colors for critical/high/medium/low and healthy/watch/at-risk. Color cannot be the only cue; labels and icons/text must carry the meaning.
- Accessibility: maintain visible focus states, minimum 4.5:1 contrast for normal text, and a non-color signal for selected rows and risk severity.

## Priority Targets Behavior

The target list should replace the passive account-health list with a manager-prioritized Priority Targets queue.

Target row contents:

- Rank.
- Account name and owner.
- Dollars at stake: account ARR plus visible open opportunity amount, with the exact definition documented in code and UI copy.
- Priority tier, such as `Mission Critical`, `Watch`, or `Stable`, derived from deterministic account/opportunity/task signals.
- Health label.
- Highest related opportunity risk label.
- Count of open tasks and overdue tasks for the account.
- Explainability reasons for the rank, such as critical deal, overdue high-priority task, at-risk account health, renewal soon, or large open amount.
- Selection state.

Sorting:

1. Accounts with critical/high opportunities.
2. Accounts with overdue high-priority tasks.
3. Accounts with at-risk/watch health.
4. Higher dollars at stake.
5. Earlier renewal date.

Filtering:

- Global owner filter controls visible targets.
- When filtered owner has no accounts, show a real empty state and clear selected account.
- Default selected account should be the first visible target after sorting.
- Target rank should be recomputed within the filtered owner book so the visible top target is explainable.

Implementation ownership:

- Keep sorting/ranking helpers in `src/crm.js` if reused or tested.
- Keep DOM creation and selection state in `src/main.js`.
- Use `button` elements or focusable rows with `aria-selected` inside a listbox/tablist pattern. A plain clickable `article` is not enough.
- Do not use hardcoded fixture-specific UI logic; all rank, tier, and reasons should come from data and deterministic helpers.

## Selected Account Intelligence

The selected-account panel is the main upgrade from a basic dashboard to mission control.

Required content:

- Account profile: industry, segment, owner, health, ARR, renewal date.
- Related opportunity summary: total open amount, weighted amount, highest risk, forecast mix.
- Related opportunities for the selected account, not only account metadata.
- Contact coverage: contacts with influence labels and last-contact age.
- Tasks: open tasks with due date, priority, and overdue state.
- Activity: latest activity summary and date.
- Explanation: concise reasons the account or selected opportunity needs attention.

Behavior:

- Selecting a target updates this panel without changing the owner filter.
- Selecting an opportunity updates the panel to that opportunity's account.
- The panel should distinguish account health from opportunity risk, per product rules.
- Missing contacts/tasks/activities should render as explicit empty states, not blank sections.

Implementation notes:

- `accountSnapshot(data, accountId)` already provides the correct data grouping for contacts, tasks, and activities.
- Deal-risk explanations should be generated from the same inputs as `scoreDealRisk`; avoid duplicating unexplained magic thresholds in `src/main.js`.
- DEM-4 should add tests around account ranking, priority-tier assignment, dollars-at-stake rollups, selected-account rollups, and any deterministic explanation helper.

## Opportunity Radar Behavior

The radar should be a dense ranked deal list, not a literal animated radar or card gallery.

Opportunity row contents:

- Opportunity name.
- Account name.
- Risk label and numeric score.
- Forecast category.
- Stage, amount, weighted amount, probability, and close date.
- Next step.
- Risk reasons: stale activity, missing next step, low contact coverage, close-date pressure, large amount, account health.

Ranking:

- Default sort is `Mission priority`: align opportunity ordering with account ranking, then deal urgency/risk, so the radar supports the Priority Targets view.
- Add `Financial impact`: sort by amount or weighted amount, with the selected definition visible in the control label or tooltip.
- Add `Risk`: sort by risk score, then close-date pressure and amount.
- All ordering must be deterministic with explicit tie-breakers.
- Owner filter must still affect the radar.
- If an account is selected, show either all filtered opportunities with related ones visually emphasized, or provide an explicit `Selected account` toggle. Do not silently hide unrelated deals without clear state.

Interaction:

- Opportunity selection should be keyboard reachable and should synchronize the selected account.
- Risk reasons should be visible by default for critical/high risk and expandable for lower-risk deals if space is tight.
- The result count should describe the active state, for example: `5 deals in Maya Chen's book` or `2 deals for Atlas Health`.

Implementation notes:

- `forecastCategory` is already computed by `enrichOpportunities`; surface it in the DOM.
- Add a deterministic `riskReasons(opportunity, account)` helper in `src/crm.js` before building explanatory UI.
- Add a deterministic opportunity sorter in `src/crm.js` once sort modes become business behavior.
- Keep any radar visualization CSS-based and static. Do not add canvas or animation for this feature unless a ticket explicitly requires it.

## Desktop And Mobile Layout

Desktop target:

- Use a three-column command grid at wide widths: `minmax(260px, 320px) minmax(360px, 1fr) minmax(340px, 460px)`.
- Telemetry remains a four-column strip above the mission grid.
- Keep panel headers aligned and compact; data density matters more than visual drama.
- Use stable min-height/aspect/row dimensions for telemetry and radar rows so changing labels, counts, and sort states do not shift the layout unexpectedly.
- Prevent fixed-height panels from hiding critical content. If scroll regions are used, only inner lists should scroll and they need visible focus retention.

Tablet target:

- Collapse to two columns: target list above/left and selected intelligence plus radar stacked or in tabs.
- Keep the owner filter and telemetry visible before detailed lists.

Mobile target:

- Single-column flow: command header, owner filter, telemetry, selected target summary, target list, account intelligence, opportunity radar.
- Do not rely on horizontal scrolling for cards, metrics, or tables.
- Buttons and selectable rows need at least 44px touch height.
- Long account/opportunity names must wrap without breaking layout.

Keyboard requirements:

- Owner filter is labeled and reachable.
- Account targets and opportunity cards expose visible focus.
- Selection state is announced with `aria-selected` or equivalent semantic state.
- Pressing Enter or Space on a target/opportunity changes selection.
- DOM order should match visual order on every breakpoint.

Reduced-motion requirements:

- Add a `@media (prefers-reduced-motion: reduce)` block before introducing transitions.
- Disable animated sweeps, pulsing glows, parallax, or continuously updating decorative effects.
- Selection and hover changes may be immediate under reduced motion.

## DOM And Component Ownership

Recommended DOM structure:

- `index.html`
  - Keep the static shell and landmark structure.
  - Restructure into command header, telemetry strip, target area, radar area, and account-intelligence region for DEM-3.
  - Add stable containers for `#target-list`, `#account-intelligence`, `#opportunity-radar`, and radar sort controls.
  - Keep headings in the HTML where they define page structure; render list contents from JS.
- `src/main.js`
  - Own UI state: selected owner, selected account ID, selected opportunity ID, and radar sort mode.
  - Split rendering into small functions: `renderTelemetry`, `renderTargets`, `renderAccountIntelligence`, `renderOpportunityRadar`.
  - Avoid embedding large anonymous HTML strings once sections become interactive; use element builders for selectable controls where event listeners and ARIA state matter.
- `src/crm.js`
  - Own deterministic helpers: account prioritization, dollars-at-stake rollups, priority tiers, account rollups, opportunity risk reasons, forecast summaries, and opportunity sort modes.
  - Keep thresholds testable and explainable.
- `src/styles.css`
  - Own dark instrument-panel tokens, technical dividers, stable row/panel sizing, focus states, responsive behavior, and reduced-motion overrides.
  - Define semantic design tokens, not feature-specific one-offs.

## DEM-3, DEM-4, And DEM-5 Refinements

- **DEM-3: Mission Control visual system and dashboard shell**
  - Restructure `index.html` into command header, telemetry strip, target area, radar area, and account-intelligence region.
  - Rebuild `src/styles.css` around dark instrument-panel tokens, cyan telemetry, amber warnings, coral critical states, technical dividers, visible focus states, stable dimensions, responsive desktop/mobile layouts, and reduced-motion handling.
  - Keep the existing owner control present in the command header.
  - Avoid external UI dependencies, bitmap assets, and any build step.
  - DEM-3 should not introduce account-ranking or radar-sort business behavior beyond stable containers and shell semantics.

- **DEM-4: Priority Targets and account intelligence**
  - Turn the account list into ranked Priority Targets with rank, account, dollars at stake, priority tier, health/risk state, and explainability reasons.
  - Add keyboard-accessible account selection and keep selected-account context synchronized with the owner filter.
  - Use `accountSnapshot` plus related opportunities to render contacts, activities, tasks, and opportunities for the selected account.
  - Add useful empty states for owner filters with no visible records or selected accounts with missing related data.
  - Add deterministic helpers/tests for account ranking, priority tiers, dollars at stake, and explainability reasons.

- **DEM-5: Opportunity Radar and sorting interactions**
  - Replace opportunity cards with stable, scan-friendly radar rows.
  - Surface stage, probability, amount, weighted value, risk, forecast label, and next step.
  - Add sort modes for `Mission priority`, `Financial impact`, and `Risk`; `Mission priority` should be the default and should align with DEM-4 account ranking.
  - Preserve existing forecast and risk labels and ensure counts/sorts update with the owner filter.
  - Add deterministic sort helpers/tests so opportunity ordering is explainable and no current business metric regresses.

## Acceptance Criteria

These criteria should be verifiable in-browser after implementation:

- Loading the dashboard shows a command header, four telemetry metrics, target list, selected-account intelligence panel, and opportunity radar.
- The command header keeps the existing owner control.
- No external UI dependencies, bitmap assets, or build step are introduced.
- Changing the owner filter updates telemetry, target list, selected account, opportunity radar, and task counts consistently.
- On first load, the highest-priority visible account is selected automatically.
- The top Priority Target displays rank, dollars at stake, priority tier, health/risk state, and reason text that explains why it ranks first.
- Selecting an account updates account intelligence and visibly marks the selected target.
- Selecting an opportunity updates or confirms the selected account and exposes that deal's risk explanation.
- Critical/high risk opportunities show explicit reason text, not only color or score.
- Forecast category is visible for every opportunity.
- Opportunity radar sort modes exist for Mission priority, Financial impact, and Risk.
- Opportunity ordering is deterministic and visibly tied to the active sort mode.
- Account health and opportunity risk are presented as separate signals.
- Empty data states are visible for no contacts, no tasks, no activities, no opportunities, and no owner-filter matches.
- All selectable targets and opportunities can be reached and activated by keyboard.
- Focus state is visible against the selected and unselected row backgrounds.
- Mobile width at 320px has no horizontal page scroll and no overlapping text.
- Desktop width around 1440px shows the three operational regions without nested-card clutter.
- Controls and dynamic regions do not shift layout unexpectedly when filters, selections, counts, or sorts change.
- Long labels and next steps remain readable at desktop and mobile widths.
- Browser zoom at 200% preserves readable controls and does not truncate critical labels.
- `prefers-reduced-motion: reduce` disables nonessential animation.
- The UI uses semantic landmarks and labels that remain understandable with CSS disabled.
- Existing open pipeline, weighted pipeline, critical deal, overdue task, forecast, and risk label behavior does not regress.
- `npm test` passes for any new or changed CRM helper behavior.
- `npm run dev` loads the dashboard without console errors.

## Risks And Gaps

- A literal spacecraft aesthetic could degrade usability if it introduces decorative animation, low contrast, fake instrumentation, or dense novelty labels.
- Interactive selection can create state bugs unless owner filtering, selected account, and selected opportunity have clear reset rules.
- Risk explanations should be centralized with scoring logic; duplicating thresholds in `src/main.js` will make the UI harder to trust and test.
- Opportunity sort modes can regress user trust if `Mission priority`, `Financial impact`, and `Risk` are not defined with visible labels and deterministic tie-breakers.
- The current HTML-string rendering is acceptable for static cards but becomes fragile for keyboardable listbox/button behavior.
