# Pipeline Pulse Mission Control Delivery and QA Review

## Current read

The six DEM issues form a workable V1 delivery spine: requirements, deterministic account-priority logic, shell/visual system, Priority Targets/account intelligence, Opportunity Radar, then demo-readiness validation. The sequence matches the repo's architecture rules: product/technical docs first, reusable business logic in `src/crm.js`, browser rendering in `src/main.js`, fixture changes in `data/crm.json`, and logic tests in `test/crm.test.js`.

The main adjustment is not to add more visual scope; it is to reduce late integration risk. DEM-4 is doing two product jobs at once, DEM-5 is unnecessarily serialized behind all of DEM-4, and DEM-6 concentrates too much QA at the end. The safer plan is to keep the six issue names, but tighten definitions of done, move some verification gates into earlier tickets, and either split DEM-4 or track its two halves as explicit sub-issues.

## Slicing assessment

| Issue | Slicing review | Recommendation |
| --- | --- | --- |
| DEM-1: Define Mission Control feature requirements | Correct first slice. It creates the source of truth needed before logic/UI work. | Keep. Add explicit ranking examples for Northstar Bank, Atlas Health, and one low-priority account so DEM-2 tests are not reverse-engineered from vague prose. |
| DEM-2: Build explainable account-priority engine | Good logic slice. It can be built and tested without UI churn. | Keep. Require exported account-priority functions, stable tie-breaks, and reason objects/strings that UI can render without reinterpreting business rules. |
| DEM-3: Create Mission Control visual system and dashboard shell | Good parallel UI foundation after DEM-1, but risky if it rewrites all markup before data contracts are clear. | Keep. Restrict it to layout regions, design tokens, responsive behavior, focus/reduced-motion states, and placeholder-compatible structure. No ranking or selection behavior should land here. |
| DEM-4: Implement Priority Targets and account intelligence | Valuable but too broad: ranked target list, selection state, account detail, owner synchronization, and empty states can hide regressions. | Prefer split into DEM-4A Priority Targets list and DEM-4B Account Intelligence detail. If Linear must keep one issue, make these two acceptance subsections with separate QA gates. |
| DEM-5: Rebuild Opportunity Radar and sorting interactions | Correct feature slice, but current dependency on DEM-4 over-serializes work. It mostly needs DEM-2 ranking outputs and DEM-3 shell styles. | Change dependency to DEM-2 + DEM-3. Keep a final integration dependency on DEM-4 only for selected-account highlighting or cross-panel synchronization if that is in scope. |
| DEM-6: Validate Mission Control accessibility and demo readiness | Correct final release gate, but insufficient as the only QA ticket. | Keep as final sign-off. Move ticket-level QA expectations into DEM-2 through DEM-5 so DEM-6 verifies, not discovers, major defects. |

## Proposed issue boundaries and dependencies

Recommended dependency graph:

```text
DEM-1
  -> DEM-2
  -> DEM-3
DEM-2 + DEM-3
  -> DEM-4A Priority Targets list
  -> DEM-5 Opportunity Radar
DEM-4A
  -> DEM-4B Account Intelligence detail
DEM-4B + DEM-5
  -> DEM-6 Demo readiness
```

If the team keeps exactly six issues, use this dependency graph instead:

```text
DEM-1
  -> DEM-2
  -> DEM-3
DEM-2 + DEM-3
  -> DEM-4
  -> DEM-5
DEM-4 + DEM-5
  -> DEM-6
```

Definition of done changes:

- DEM-1 is done only when it contains the account-priority formula, sample calculations, tie-breaks, owner-filter semantics, empty states, fixed demo-date decision, and non-goals.
- DEM-2 is done only when account-priority outputs are test-covered and UI-ready: financial components, priority value, tier, reasons, and deterministic sort key.
- DEM-3 is done only when the shell supports all required regions without layout shift at desktop and mobile widths, and focus/reduced-motion styles exist.
- DEM-4 is done only when rank list, selected account state, account detail, empty states, and owner-filter synchronization are each manually verified.
- DEM-5 is done only when all sort modes are deterministic, explainable, owner-filter aware, and preserve existing risk/forecast fields.
- DEM-6 is done only after automated tests, local API smoke, desktop/mobile browser checks, keyboard checks, reduced-motion checks, console checks, and demo runbook readback pass.

## Release and PR strategy

Use small branches/PRs in delivery order:

1. `codex/mission-control-docs`: DEM-1 only. Commit feature folder docs from the template. No production code.
2. `codex/account-priority-engine`: DEM-2 only. Tests first, then `src/crm.js` and fixture updates if required.
3. `codex/mission-control-shell`: DEM-3 only. `index.html` and `src/styles.css`; minimal `src/main.js` changes only if DOM ids require it.
4. `codex/priority-targets`: DEM-4A/DEM-4. Priority list and account detail wiring.
5. `codex/opportunity-radar`: DEM-5. Opportunity list treatment and sort controls.
6. `codex/mission-control-release-qa`: DEM-6. Verification notes, runbook, and any final non-functional fixes.

Merge sequence should follow the dependency graph. DEM-2 and DEM-3 can proceed in parallel after DEM-1, but DEM-4 and DEM-5 should rebase on both before integration. Do not combine the shell overhaul with ranking logic; that makes visual regressions and business-logic regressions hard to isolate.

## Verification gates

Automated checks:

| Gate | Command | Required for |
| --- | --- | --- |
| Whitespace/diff hygiene | `git diff --check` | Every PR |
| Business logic | `npm test` | DEM-2, DEM-4, DEM-5, DEM-6 |
| Backend import smoke, if backend touched | `uv run python -m compileall backend` | Any backend/database change |
| Local runtime | `npm run dev` | DEM-3 through DEM-6 |
| API smoke while dev server runs | `curl http://127.0.0.1:5173/api/health` and `curl http://127.0.0.1:5173/api/crm` | DEM-4 through DEM-6 |

Manual QA matrix:

| Area | Cases |
| --- | --- |
| Owner filters | All owners, Maya Chen, Jordan Lee, Sam Rivera. Metrics, Priority Targets, Opportunity Radar, account detail, and tasks all update together. |
| Priority ranking | Northstar Bank and Atlas Health rank above lower-impact accounts for visible reasons. Healthy/low-exposure accounts do not get inflated priority. |
| Financial exposure | Open opportunity value, health-adjusted ARR exposure, priority value, tier, and reason text match the DEM-1 sample calculations. |
| Account intelligence | Selecting each visible account updates contacts, activities, tasks, opportunities, health, risk, and empty sections without stale data. |
| Opportunity Radar | Mission priority, Financial impact, and Risk sorts are deterministic; counts and ordering update after owner changes. |
| Empty and sparse data | Owner with one account, owner with no opportunities if fixture adds one, accounts without contacts/activities/tasks, and missing optional fields. |
| Accessibility | Keyboard selection, tab order, visible focus, native select usability, status text not color-only, readable contrast, reduced-motion behavior. |
| Responsive layout | Desktop around 1440px, tablet around 860px, mobile around 390px. No overlapping text, clipped controls, or unstable metric tiles. |
| Runtime | Fresh SQLite seed, existing `data/crm.sqlite`, static JSON fallback if `/api/crm` fails, no console-breaking errors. |
| Demo readiness | Reset to All owners, verify expected first-view story, run through top target explanation in under 30 seconds. |

## Data, API, and runtime risks

- The backend seeds `data/crm.sqlite` only when the accounts table is empty. Fixture changes in `data/crm.json` will not appear for someone with an existing SQLite file unless they delete or reseed `data/crm.sqlite`.
- The frontend falls back to `data/crm.json` only when `/api/crm` returns a non-OK response. Shape differences between SQLite output and JSON fixture can create bugs that tests miss.
- Dates are intentionally fixed in `src/crm.js` at `2026-05-28T00:00:00`. DEM-1 should document this as demo behavior; changing it will alter overdue task and close-date pressure results.
- Account health and opportunity risk are separate concepts. Priority reasons must avoid implying a healthy account is low priority if it has high financial exposure, or that an at-risk account has critical opportunity risk by default.
- The current UI uses `innerHTML` with fixture strings. The fixture is local and synthetic, but new rich reason text should still be rendered defensively or kept controlled.
- The no-build setup limits tooling. Avoid adding CSS preprocessors, UI packages, chart libraries, or browser test frameworks unless a separate project decision approves them.
- `stageIndex` currently exists but is unused. If Opportunity Radar adds stage-based sorting, define how unknown stages sort instead of relying on `-1` behavior.
- Current tests are pure JS business-logic tests. They do not cover DOM rendering, API shape, SQLite seeding, keyboard behavior, or responsive layout, so manual QA is a real release gate.

## DEM-specific refinements

### DEM-1

Add a table of sample ranking calculations using current fixture accounts:

- Northstar Bank: At Risk health, enterprise ARR, $185k open opportunity, stale activity, and overdue high-priority task.
- Atlas Health: Watch health, $140k open opportunity, low contact coverage, stale activity, and overdue sponsor task.
- BrightCart or Helio Robotics: healthy/lower urgency comparison case.

Also add explicit non-goals for authentication, CRM writeback, real CRM integrations, dynamic current-date behavior, and AI-generated scoring.

### DEM-2

Require one exported function such as `rankAccounts(data, owner = "all")` or a similarly named API. The output should include raw components, final priority value, tier, sort key, and display-ready reasons. Tests should cover all owners, each individual owner, tie-breaks, accounts with no opportunities, accounts with no contacts/tasks/activities, and preservation of existing `scoreDealRisk`, `forecastCategory`, and `summarizePipeline` behavior.

### DEM-3

Constrain the shell to structural regions and styling. It should not invent business rules or duplicate calculations in `src/main.js`. Acceptance should include desktop/mobile screenshots or notes, keyboard focus visibility, reduced-motion CSS, and no layout shift when counts or labels change.

### DEM-4

Split if possible. Priority Targets and account intelligence are both user-facing workflows. If kept together, require two review checkpoints: first for ranked target list and owner sync, second for selected-account detail and empty states. The selected account should reset predictably when changing owners and should never point to an account outside the active filter.

### DEM-5

Move it to depend on DEM-2 and DEM-3 instead of DEM-4 unless cross-panel selection is explicitly required. Define sort tie-breaks for Mission priority, Financial impact, and Risk. Preserve current forecast categories and risk labels, and add a visible reason for whichever ordering is active.

### DEM-6

Turn this into a release checklist and demo runbook, not a catch-all bug-finding phase. It should verify the exact local run path, the SQLite reseed note, All owners reset state, console cleanliness, owner-filter matrix, keyboard flow, desktop/mobile layouts, and a short demo script for explaining the top account's rank.

## Bottom line

The six-ticket plan is directionally right and appropriate for the repo. The delivery risk is late integration, not missing ambition. Tighten DEM-1 examples, keep DEM-2 logic isolated and test-first, keep DEM-3 structural, split or checkpoint DEM-4, unblock DEM-5 to run after DEM-2/DEM-3, and make DEM-6 a final sign-off gate backed by earlier ticket-level QA.
