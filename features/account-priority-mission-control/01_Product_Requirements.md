# Product Requirements Document

## 1. Overview

### Feature Name

Pipeline Pulse Mission Control

### Summary

Mission Control helps a sales manager identify accounts with the greatest financial exposure and urgency, understand the evidence behind the ranking, and inspect the context needed for a next action.

### Background

The dashboard currently sorts opportunities by deal risk but renders accounts in fixture order. It shows risk without a clear account-level priority queue. This feature adds deterministic account priority, visible evidence, and an operational mission-control interface while preserving the local-first demo architecture.

## 2. Goals

### Business Goals

- Put the most consequential accounts at the top of the review workflow.
- Make the manager's first decision and supporting evidence obvious in one scan.
- Demonstrate a disciplined, explainable feature workflow suitable for the Vapi workshop.

### User Goals

- Filter a book by owner and see every affected surface update consistently.
- Understand dollars at stake, urgency, account health, opportunity risk, and overdue work without decoding a black-box score.
- Select an account or deal and inspect related contacts, tasks, activities, and opportunities.

### Non-Goals

- CRM writeback, automated outreach, authentication, or external integrations.
- Dynamic real-world dates, production data freshness, or backend redesign.
- Opaque AI scoring, generated recommendations, UI frameworks, chart libraries, or a build step.
- Decorative science-fiction effects that do not communicate operational state.

## 3. Users and Use Cases

### Primary Users

- Sales managers reviewing the full book or a single owner's book.
- Account executives preparing an account review.
- Revenue operations validating deterministic pipeline logic.

### Core User Flow

1. The user opens Mission Control on the All owners view.
2. The user scans telemetry and the ranked Priority Targets queue.
3. The user selects the top account and reviews its evidence and account intelligence.
4. The user scans the Opportunity Radar in Mission priority, Financial impact, or Risk order.
5. The user makes a human sales decision outside the application.

## 4. V1 Scope

| Dimension | V1 Definition | Deferred |
| --- | --- | --- |
| Decision | Which account deserves attention first | Automated action selection |
| Data | Local accounts, opportunities, tasks, contacts, activities | External CRM data |
| Ranking | Deterministic financial exposure and urgency | Learned or AI ranking |
| UI | Priority Targets, account intelligence, Opportunity Radar | Forecasting charts and collaboration workflows |
| Authority | Human review and action | Writeback or customer communication |

## 5. Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Rank visible accounts with deterministic, explainable priority data. | Must |
| FR-2 | Apply the owner filter to telemetry, targets, intelligence, radar, and tasks. | Must |
| FR-3 | Show rank, dollars at stake, tier, health, risk, task signals, and reason text for every target. | Must |
| FR-4 | Let keyboard users select targets and opportunities. | Must |
| FR-5 | Show selected-account profile, contacts, tasks, activities, and related opportunities. | Must |
| FR-6 | Provide Mission priority, Financial impact, and Risk radar sorts with documented tie breaks. | Must |
| FR-7 | Render useful empty states for sparse account context and no owner-filter matches. | Must |
| FR-8 | Use a dark operational mission-control visual system that remains accessible and responsive. | Must |

## 6. Data and Decision Logic

### Source of Truth

| Field Group | Source | Notes |
| --- | --- | --- |
| Accounts, opportunities, contacts, tasks, activities | data/crm.json via /api/crm | Local synthetic demo fixture |
| Opportunity risk and forecast | src/crm.js | Existing deterministic logic |
| Account priority | New src/crm.js helper | V1 decision-support output |

### Priority Calculation

    healthAdjustedArrExposure = round(account.arr * healthExposureRate)
    financialExposure = openOpportunityValue + healthAdjustedArrExposure
    riskUrgencyBoost = min(highestOpportunityRiskScore, 75) * 1000
    overdueTaskBoost = min(overdueOpenTaskCount, 3) * 30000
    priorityValue = financialExposure + riskUrgencyBoost + overdueTaskBoost

Health exposure rates are Healthy 0%, Watch 15%, and At Risk 30%. Priority tiers are Critical at 300000+, High at 150000+, Medium at 50000+, and Low below that.

Tie breaks are priority value, financial exposure, highest opportunity risk, overdue task count, account name, then account ID. The default demo date is 2026-05-28; tests may inject another date.

### Explainability

Account priority returns raw values and reason objects with stable codes, messages, and source IDs. Opportunity risk also exposes reason metadata for stale activity, missing next step, low contact coverage, close-date pressure, large amount, and account health. Account health and opportunity risk must remain visibly distinct.

## 7. UX Requirements

- Command header: product identity, owner selector, and filtered-book context.
- Telemetry strip: Open Pipeline, Weighted Pipeline, Critical Deals, and Overdue Tasks.
- Priority Targets: ranked, selectable accounts with visible evidence.
- Account Intelligence: profile, contacts, tasks, activities, and related opportunity context.
- Opportunity Radar: dense deal rows and explicit active sort mode.
- Near-black neutral panels, restrained cyan telemetry, amber warning, coral critical, text labels, visible focus, and no decorative radar animation or glow effects.
- Desktop, tablet, and 320px mobile layouts must maintain readable controls and no horizontal page scroll.

## 8. Acceptance Criteria

- The fixture ranks accounts in deterministic order: acct-101, acct-103, acct-105, acct-102, acct-104.
- Northstar displays financial exposure 311000, priority value 363000, and Critical tier; Atlas displays one overdue task and High tier.
- Changing owner updates all affected surfaces and clears stale selection.
- Every high or critical account/deal exposes textual evidence, not just a color or score.
- Keyboard selection, focus visibility, reduced motion, sparse data, 1440px desktop, 860px tablet, 390px mobile, and 200% zoom are verified.
- npm test, npm run dev, /api/health, and /api/crm pass the release gates.

## 9. Open Decisions

- Whether the fixed demo date remains a V1 assumption or moves to fixture-configured data after the demo.
- Whether Financial impact sorts by amount or weighted amount; V1 uses amount first with weighted amount as a tie breaker.
- Whether the next feature should add deterministic deal-rescue actions after the priority workflow is stable.
