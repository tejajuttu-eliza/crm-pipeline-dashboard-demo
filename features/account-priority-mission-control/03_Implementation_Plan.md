# Implementation Plan

## 1. Outcome

Ship Pipeline Pulse Mission Control as an explainable account-priority dashboard. The implementation adds no external dependencies and keeps business logic deterministic, test-first, and separate from browser rendering.

## 2. Delivery Sequence

    DEM-1 Specify contract and acceptance criteria
      -> DEM-2 Account-priority engine
      -> DEM-3 Mission Control shell
      -> DEM-7 Opportunity risk explanations

    DEM-2 + DEM-3 -> DEM-4 Priority Targets and selection state
    DEM-4 -> DEM-8 Selected-account intelligence
    DEM-2 + DEM-3 + DEM-7 -> DEM-5 Opportunity Radar
    DEM-5 + DEM-8 -> DEM-6 Release validation and demo rehearsal

## 3. Work Plan

### Phase 1: Contract and Foundations

| Linear | Scope | Definition of Done |
| --- | --- | --- |
| DEM-1 | Create the feature PRD, technical requirements, and implementation plan. | Formula, tiers, tie breaks, fixture expectations, V1 boundaries, date semantics, and QA matrix are locked. |
| DEM-2 | Implement rankAccountPriorities() test-first. | Unit tests cover components, reason objects, owner filters, sparse data, ties, and existing behavior. |
| DEM-3 | Build the structural shell and design system. | Mission regions, responsive layout, focus, status labels, and reduced-motion styles exist without new business logic. |
| DEM-7 | Add opportunity risk reason metadata. | Reason points reconcile with risk scores and are safe for partial fixture data. |

### Phase 2: Manager Workflow

| Linear | Scope | Definition of Done |
| --- | --- | --- |
| DEM-4 | Render Priority Targets and selected-target state. | Owner changes, keyboard selection, rank reasons, and stale-selection reset behavior are verified. |
| DEM-8 | Render account intelligence. | Contacts, tasks, activities, opportunities, health, and empty states remain in sync with selected account. |
| DEM-5 | Render the Opportunity Radar and three sort modes. | Sorts are deterministic, reason metadata is visible, and selecting a deal syncs account context. |

### Phase 3: Release Gate

| Linear | Scope | Definition of Done |
| --- | --- | --- |
| DEM-6 | Validate and rehearse. | Tests, API smoke, responsive/a11y matrix, SQLite reseed path, and a 30-second top-target demo story pass. |

## 4. Implementation Branches

1. codex/mission-control-docs for DEM-1.
2. codex/account-priority-engine for DEM-2.
3. codex/mission-control-shell for DEM-3.
4. codex/opportunity-risk-explanations for DEM-7.
5. codex/priority-targets for DEM-4.
6. codex/account-intelligence for DEM-8.
7. codex/opportunity-radar for DEM-5.
8. codex/mission-control-release-qa for DEM-6.

DEM-2, DEM-3, and DEM-7 can proceed in parallel after DEM-1. All later branches rebase on their explicit prerequisites; do not combine the shell, priority engine, and radar work in one PR.

## 5. Validation Matrix

| Change Type | Required Checks |
| --- | --- |
| Logic or sort helper | npm test and git diff --check |
| Shell or interactive UI | Above plus npm run dev and browser verification |
| API/fixture behavior | Above plus /api/health, /api/crm, fresh SQLite seed and existing SQLite path |
| Release candidate | All owner filters, target/radar selection, empty states, keyboard, reduced motion, 1440px/860px/390px, 200% zoom, console check, demo rehearsal |

## 6. Integration Rules

- Preserve the four existing pipeline metrics and current forecast/risk behavior unless a ticket explicitly changes them.
- Keep calculation thresholds and reason text in src/crm.js; src/main.js renders returned data and handles browser state.
- Use reason codes and source IDs, not fixture-specific text, to explain priority and risk.
- Keep account health and opportunity risk separate in UI labels and copy.
- Do not merge a feature branch without its targeted tests and the relevant browser validation.

## 7. Rollback

Revert the ticket-specific branch or PR in reverse dependency order. Logic, shell, targets, intelligence, radar, and validation changes remain isolated enough to roll back without changing the local backend contract.
