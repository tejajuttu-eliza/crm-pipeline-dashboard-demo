# Priority Engine Implementation Review

## Current Read

Mission Control should add deterministic account-level ranking on top of the existing opportunity-level CRM logic. The reusable calculation belongs in `src/crm.js`, with `src/main.js` limited to rendering and owner-filter event wiring.

Current source constraints:

- `data/crm.json` has all V1 inputs needed for account priority: account ARR, account health, opportunity amount/probability/close date/risk inputs, and task due dates/status.
- `scoreDealRisk()` already produces deterministic opportunity risk, but it includes account health in the opportunity score.
- `summarizePipeline()` and `filterByOwner()` establish the current owner-filter convention: owner filters are account-owner based, and `"all"` means no filter.
- Date semantics are fixed to `2026-05-28` inside private helper logic. DEM-1 should document that as a deliberate demo-date decision before DEM-2 depends on urgency signals.

## Recommended API Shape

Add one exported function to `src/crm.js`:

```js
export function rankAccountPriorities(data, owner = "all", options = {}) {
  const today = options.today ?? "2026-05-28";
  // returns ranked account priority records
}
```

`options.today` should exist for unit tests and future demo-date changes, but default to the DEM-1 fixed demo date. Keep the function pure: no network calls, no mutation of `data`, no UI formatting dependencies.

Each returned item should have this shape:

```js
{
  accountId: "acct-101",
  accountName: "Northstar Bank",
  owner: "Maya Chen",
  health: "At Risk",
  arr: 420000,
  openOpportunityValue: 185000,
  weightedOpenOpportunityValue: 101750,
  healthAdjustedArrExposure: 126000,
  financialExposure: 311000,
  highestOpportunityRiskScore: 52,
  highestOpportunityRiskLabel: "High",
  highestRiskOpportunityId: "opp-201",
  overdueTaskCount: 0,
  openTaskCount: 1,
  priorityValue: 363000,
  priorityTier: "Critical",
  reasons: [
    {
      code: "OPEN_PIPELINE",
      message: "$185,000 open pipeline is attached to this account.",
      sourceIds: ["opp-201"]
    }
  ]
}
```

Do not return only preformatted strings. Numeric fields are needed for tests, sorting, summaries, and future UI variants. Reason messages can be display-ready, but they should be backed by stable `code` values and source IDs.

## Formula

Use financial exposure as the base, then add capped urgency boosts:

```text
healthAdjustedArrExposure = round(account.arr * healthExposureRate)
financialExposure = openOpportunityValue + healthAdjustedArrExposure
riskUrgencyBoost = min(highestOpportunityRiskScore, 75) * 1000
overdueTaskBoost = min(overdueTaskCount, 3) * 30000
priorityValue = financialExposure + riskUrgencyBoost + overdueTaskBoost
```

Health exposure rates from DEM-2:

| Health | Rate |
| --- | ---: |
| Healthy | 0% |
| Watch | 15% |
| At Risk | 30% |

Caps:

- Risk urgency boost caps at `75,000`, even if the opportunity risk score reaches 100.
- Overdue task boost caps at `90,000`, equivalent to three overdue open tasks.
- Unknown health should use `0%` and add a validation reason only if the UI needs to show data quality.
- Missing ARR should be treated as `0`, not `NaN`.

Recommended `priorityTier` thresholds:

| Tier | Rule |
| --- | --- |
| Critical | `priorityValue >= 300000` |
| High | `priorityValue >= 150000` |
| Medium | `priorityValue >= 50000` |
| Low | otherwise |

These tiers are intentionally separate from opportunity `riskLabel`. A low-risk account can still rank high through financial exposure, and a high-risk small account should not automatically outrank a high-exposure enterprise account.

## Deterministic Tie Breaks

Sort account priority records by:

1. `priorityValue` descending.
2. `financialExposure` descending.
3. `highestOpportunityRiskScore` descending.
4. `overdueTaskCount` descending.
5. `accountName` ascending with `localeCompare`.
6. `accountId` ascending with `localeCompare`.

Document this exact order in DEM-1 and test it in DEM-2 with a small synthetic fixture.

## Reason Strings

Use reason codes plus plain-English messages. Recommended codes:

- `OPEN_PIPELINE`: account has open opportunity value.
- `HEALTH_ARR_EXPOSURE`: account health puts ARR at risk.
- `HIGH_DEAL_RISK`: highest opportunity risk is High or Critical.
- `OVERDUE_TASKS`: open tasks are overdue as of the demo date.
- `NO_OPEN_OPPORTUNITIES`: account has no open opportunities but may still rank through ARR exposure.
- `LOW_EXPOSURE`: account has little or no calculated exposure.

Reason selection rules:

- Always include `OPEN_PIPELINE` when `openOpportunityValue > 0`.
- Include `HEALTH_ARR_EXPOSURE` when `healthAdjustedArrExposure > 0`.
- Include `HIGH_DEAL_RISK` when `highestOpportunityRiskScore >= 45`.
- Include `OVERDUE_TASKS` when `overdueTaskCount > 0`.
- Include `NO_OPEN_OPPORTUNITIES` when an account has no opportunities.
- Include `LOW_EXPOSURE` only when no stronger reason exists.

## Owner Filter Behavior

`rankAccountPriorities(data, owner)` should filter accounts first:

- `"all"` returns every account.
- A named owner returns only accounts where `account.owner === owner`.
- Unknown owner returns `[]`.
- Accounts without opportunities should still be returned if they match the owner filter, because health-adjusted ARR exposure can be meaningful without open pipeline.
- Opportunity and task aggregation should only include records attached to included account IDs.

This matches existing dashboard semantics: owner filters are account-owner filters, not opportunity-owner or task-owner filters.

## Empty and Missing Data Behavior

Recommended fallback behavior:

- No accounts after filtering: return `[]`; UI should show an empty Mission Control state for that owner.
- Missing `data.opportunities` or `data.tasks`: treat as empty arrays.
- Missing `account.arr`: use `0`.
- Missing or unknown `account.health`: use `0%` health exposure.
- Missing opportunity `amount` or `probability`: use `0` for that derived value.
- Missing task `dueDate`: do not count the task as overdue.
- Missing optional text fields should not throw. Current `scoreDealRisk()` uses `opportunity.nextStep.trim()`, so DEM-2 should either normalize opportunity input before calling it or harden `scoreDealRisk()` without changing complete-fixture behavior.

## Concrete Fixture Expectations

Using the current `data/crm.json` and fixed date `2026-05-28`, the expected all-owner order should be:

```js
["acct-101", "acct-103", "acct-105", "acct-102", "acct-104"]
```

Expected key values:

| Account | Open Opp Value | Weighted Opp Value | Health Exposure | Highest Risk | Overdue Tasks | Priority Value | Tier |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Northstar Bank | 185000 | 101750 | 126000 | 52 | 0 | 363000 | Critical |
| Atlas Health | 140000 | 49000 | 46500 | 68 | 1 | 284500 | High |
| Studio Finch | 18000 | 8100 | 3600 | 58 | 0 | 79600 | Medium |
| BrightCart | 68000 | 47600 | 0 | 0 | 0 | 68000 | Medium |
| Helio Robotics | 52000 | 13000 | 0 | 8 | 0 | 60000 | Medium |

Owner-filter expectations:

- `rankAccountPriorities(data, "Maya Chen").map((account) => account.accountId)` returns `["acct-101", "acct-103"]`.
- `rankAccountPriorities(data, "Jordan Lee").map((account) => account.accountId)` returns `["acct-105", "acct-102"]`.
- `rankAccountPriorities(data, "Sam Rivera").map((account) => account.accountId)` returns `["acct-104"]`.
- `rankAccountPriorities(data, "Unknown Owner")` returns `[]`.

## Required Test Cases

Add tests in `test/crm.test.js` before implementing `src/crm.js`:

1. Ranks all fixture accounts in the expected deterministic order.
2. Exposes Northstar fields exactly: `openOpportunityValue: 185000`, `healthAdjustedArrExposure: 126000`, `financialExposure: 311000`, `highestOpportunityRiskScore: 52`, `priorityValue: 363000`, `priorityTier: "Critical"`.
3. Exposes Atlas fields exactly: `openOpportunityValue: 140000`, `healthAdjustedArrExposure: 46500`, `overdueTaskCount: 1`, `priorityValue: 284500`, `priorityTier: "High"`.
4. Includes reason codes for Northstar: `OPEN_PIPELINE`, `HEALTH_ARR_EXPOSURE`, `HIGH_DEAL_RISK`.
5. Includes `OVERDUE_TASKS` for Atlas because `task-402` is open and due before `2026-05-28`.
6. Applies owner filters with the expected account ID lists above.
7. Includes an account with no opportunities and calculates health ARR exposure from account health.
8. Handles an empty owner result with `[]`.
9. Handles incomplete optional data without throwing: missing `tasks`, missing `opportunities`, missing `arr`, missing `health`, and missing task `dueDate`.
10. Preserves existing `scoreDealRisk()`, `forecastCategory()`, and `summarizePipeline()` expectations.

## DEM-1 Refinements Needed

DEM-1 should explicitly document:

- Function name and return shape for `rankAccountPriorities()`.
- The exact formula, caps, tier thresholds, and tie-break sequence above.
- The fixed demo date decision: default calculations use `2026-05-28`; tests may inject `options.today`.
- V1 boundaries from the ticket: no CRM writeback, no external services, no backend redesign, and no opaque AI scoring.
- Owner-filter behavior for accounts, opportunities, and tasks.
- Empty states for all owners, unknown owner, and accounts with no open opportunities.
- Explainability requirements with reason codes, messages, and source IDs.
- Accessibility expectation that priority tiers and reasons are text-visible and not color-only.

## DEM-2 Refinements Needed

DEM-2 should implement:

- Account aggregation in `src/crm.js`, not `src/main.js`.
- Unit tests first for the fixture values and edge cases listed above.
- A date helper that accepts the DEM-1 demo date instead of relying only on the current private `daysUntil()` constant.
- Input normalization around optional fields before calling existing risk logic.
- UI-independent reason metadata so rendering can change without rewriting priority logic.

DEM-2 should not:

- Change existing opportunity sort behavior in `enrichOpportunities()`.
- Reclassify existing forecast categories.
- Add backend or external service dependencies.
- Encode account-specific fixture exceptions to force the desired order.

## Risks in Current Date and Risk Semantics

- `daysUntil()` is private and hardcoded to `2026-05-28`. That is useful for demos but risky if Mission Control appears to calculate "current" urgency. DEM-1 should label the date as fixed demo time.
- Today in the real world is after several fixture close dates. If any code switches to `new Date()` without a deliberate fixture update, urgency and overdue tests will change sharply.
- `scoreDealRisk()` mixes account health into opportunity risk. The proposed priority formula also includes health-adjusted ARR exposure, so DEM-2 must avoid accidentally double-counting health as both risk urgency and ARR exposure without documenting it. The recommended formula accepts this because highest risk is an urgency proxy, but DEM-1 should call it out.
- `scoreDealRisk()` assumes `account` exists and `opportunity.nextStep` is a string. Missing account references or optional text fields can throw during priority aggregation unless DEM-2 normalizes inputs.
- Existing overdue task behavior only counts `status === "open"` through `summarizePipeline()`. Mission Control should use the same open-task convention to avoid inconsistent urgency counts.
