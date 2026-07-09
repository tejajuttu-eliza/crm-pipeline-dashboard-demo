# Technical Requirements

## 1. Architecture Fit

| Area | Change |
| --- | --- |
| data/crm.json | Existing shape is sufficient for V1; add sparse-data cases only when tests need them. |
| src/crm.js | Add priority aggregation, risk explanations, account rollups, and deterministic radar sort helpers. |
| src/main.js | Add selected owner/account/opportunity/sort state and focused rendering functions. |
| index.html | Define command, telemetry, targets, intelligence, and radar landmarks. |
| src/styles.css | Add mission-control tokens, responsive layout, focus, and reduced-motion rules. |
| test/crm.test.js | Add unit coverage for every new business rule and sort. |

The application stays local-first: FastAPI serves local data and static files; browser JavaScript performs in-memory calculations. No external services or dependencies are allowed.

## 2. Business Logic Contracts

### Account Priority

    rankAccountPriorities(data, owner = "all", options = {})

The function is pure, does not mutate fixture data, defaults options.today to 2026-05-28, and returns data-only records. Each record includes account identity, owner, health, ARR, open and weighted opportunity value, health-adjusted ARR exposure, financial exposure, highest risk opportunity data, open and overdue task counts, priority value/tier, and reason objects.

### Opportunity Risk Explanations

    dealRiskReasons(opportunity, account, options = {})

Returns code, points, message, and sourceFields items. The total points must reconcile with scoreDealRisk() for complete fixture data. enrichOpportunities() exposes this metadata but preserves existing risk scores, labels, forecast categories, and current risk ordering.

### Radar Sorts

    sortOpportunities(opportunities, mode)

- mission-priority: parent account priority, risk, amount, name, ID.
- financial-impact: amount, weighted amount, risk, name, ID.
- risk: risk, close-date urgency, amount, name, ID.

All helper outputs must be deterministic and owner-filter agnostic; filtering happens before rendering or through a documented helper boundary.

## 3. UI State and Ownership

    {
      crm,
      owner: "all",
      selectedAccountId: null,
      selectedOpportunityId: null,
      radarSort: "mission-priority"
    }

- src/crm.js: calculations, aggregation, reason metadata, sorting.
- src/main.js: loading, state transitions, DOM construction, selected-state reset rules, and rendering.
- index.html: semantic landmarks and stable containers.
- src/styles.css: visual tokens and responsive behavior.

Changing owner must recompute priorities, select the first visible target or clear selection, update radar results, and never leave account context from another owner on screen. Selecting an opportunity selects or confirms its account.

## 4. Resilience and Accessibility

- Missing arrays are treated as empty; missing numeric inputs become zero; missing dates are not overdue; optional text must not throw.
- Interactive target and opportunity rows use native buttons or equivalent semantic controls with visible focus and selected state.
- Status always includes text. Target tier and opportunity risk are separate labels.
- The DOM order matches visual order at all breakpoints.
- Reduced motion disables nonessential transitions.
- Do not use innerHTML for interactive controls that require event listeners or ARIA state.

## 5. Test Requirements

Unit tests cover:

1. Fixture ranking and exact Northstar/Atlas values.
2. Owner filters, unknown owners, ties, missing arrays/fields, and accounts without opportunities.
3. Every risk-reason trigger and point reconciliation.
4. Tier assignment, reason codes, radar sort modes, and tie breaks.
5. No regression to existing deal risk, forecast, and pipeline summaries.

Manual tests cover API health/CRM responses, fresh versus existing SQLite seed behavior, All owners and each owner, target/opportunity selection, empty states, keyboard access, reduced motion, responsive layouts, console errors, and 200% zoom.

## 6. Compatibility and Risks

- The database seeds only when empty; fixture changes require a documented data/crm.sqlite reseed step.
- /api/crm and JSON fallback must keep compatible shapes.
- Existing opportunity risk includes account health; priority documentation must explain its role as urgency rather than silently double-counting it.
- Current stageIndex() returns -1 for unknown stages; any stage-based radar behavior must define unknown-stage ordering.
