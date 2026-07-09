import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  accountSnapshot,
  dealRiskReasons,
  enrichOpportunities,
  filterByOwner,
  forecastCategory,
  rankAccountPriorities,
  riskLabel,
  scoreDealRisk,
  sortOpportunities,
  summarizeOwners,
  summarizePipeline
} from "../src/crm.js";

const fixture = JSON.parse(readFileSync(new URL("../data/crm.json", import.meta.url), "utf8"));

const data = {
  accounts: [
    {
      id: "acct-a",
      name: "Enterprise Co",
      owner: "Maya Chen",
      health: "At Risk",
      arr: 400000
    },
    {
      id: "acct-b",
      name: "Healthy Co",
      owner: "Jordan Lee",
      health: "Healthy",
      arr: 90000
    }
  ],
  opportunities: [
    {
      id: "opp-a",
      accountId: "acct-a",
      name: "Expansion",
      stage: "Discovery",
      amount: 150000,
      probability: 40,
      closeDate: "2026-06-10",
      nextStep: "",
      lastActivityDays: 28,
      contactCoverage: 1
    },
    {
      id: "opp-b",
      accountId: "acct-b",
      name: "Automation",
      stage: "Negotiation",
      amount: 50000,
      probability: 70,
      closeDate: "2026-06-20",
      nextStep: "Send final pricing",
      lastActivityDays: 3,
      contactCoverage: 3
    }
  ],
  contacts: [
    {
      id: "contact-a",
      accountId: "acct-a",
      name: "Alex Buyer"
    }
  ],
  tasks: [
    {
      id: "task-a",
      accountId: "acct-a",
      dueDate: "2026-05-20",
      status: "open"
    },
    {
      id: "task-b",
      accountId: "acct-b",
      dueDate: "2026-06-01",
      status: "open"
    }
  ],
  activities: [
    {
      id: "activity-a",
      accountId: "acct-a",
      summary: "No sponsor confirmed."
    }
  ]
};

function priorityFor(priorities, accountId) {
  return priorities.find((priority) => priority.accountId === accountId);
}

function reasonFor(record, code) {
  return record.reasons.find((reason) => reason.code === code);
}

function riskReasonSummary(reasons) {
  return reasons.map(({ code, points, sourceFields }) => ({ code, points, sourceFields }));
}

describe("scoreDealRisk", () => {
  it("scores stale, high-value deals with missing next steps as critical risk", () => {
    const score = scoreDealRisk(data.opportunities[0], data.accounts[0]);

    assert.equal(score, 100);
    assert.equal(riskLabel(score), "Critical");
  });

  it("keeps active negotiation deals low risk", () => {
    const score = scoreDealRisk(data.opportunities[1], data.accounts[1]);

    assert.equal(riskLabel(score), "Low");
  });
});

describe("rankAccountPriorities", () => {
  it("ranks all fixture accounts by default mission priority", () => {
    const priorities = rankAccountPriorities(fixture);

    assert.deepEqual(
      priorities.map((priority) => priority.accountId),
      ["acct-101", "acct-103", "acct-105", "acct-102", "acct-104"]
    );
  });

  it("computes Northstar financial exposure, priority value, and tier", () => {
    const northstar = priorityFor(rankAccountPriorities(fixture), "acct-101");

    assert.equal(northstar.accountName, "Northstar Bank");
    assert.equal(northstar.owner, "Maya Chen");
    assert.equal(northstar.health, "At Risk");
    assert.equal(northstar.arr, 420000);
    assert.equal(northstar.openOpportunityValue, 185000);
    assert.equal(northstar.weightedOpportunityValue, 101750);
    assert.equal(northstar.healthAdjustedArrExposure, 126000);
    assert.equal(northstar.financialExposure, 311000);
    assert.equal(northstar.highestOpportunityRiskScore, 52);
    assert.equal(northstar.highestRiskOpportunityId, "opp-201");
    assert.equal(northstar.openTaskCount, 1);
    assert.equal(northstar.overdueOpenTaskCount, 0);
    assert.equal(northstar.priorityValue, 363000);
    assert.equal(northstar.priorityTier, "Critical");
    assert.deepEqual(
      northstar.reasons.map((reason) => reason.code),
      ["financial_exposure", "opportunity_risk_urgency"]
    );
    assert.deepEqual(reasonFor(northstar, "financial_exposure").sourceIds, ["acct-101", "opp-201"]);
    assert.deepEqual(reasonFor(northstar, "opportunity_risk_urgency").sourceIds, ["opp-201"]);
  });

  it("computes Atlas health-adjusted ARR exposure, overdue work, priority value, and tier", () => {
    const atlas = priorityFor(rankAccountPriorities(fixture), "acct-103");

    assert.equal(atlas.accountName, "Atlas Health");
    assert.equal(atlas.openOpportunityValue, 140000);
    assert.equal(atlas.weightedOpportunityValue, 49000);
    assert.equal(atlas.healthAdjustedArrExposure, 46500);
    assert.equal(atlas.financialExposure, 186500);
    assert.equal(atlas.highestOpportunityRiskScore, 68);
    assert.equal(atlas.highestRiskOpportunityId, "opp-203");
    assert.equal(atlas.openTaskCount, 1);
    assert.equal(atlas.overdueOpenTaskCount, 1);
    assert.equal(atlas.priorityValue, 284500);
    assert.equal(atlas.priorityTier, "High");
    assert.deepEqual(
      atlas.reasons.map((reason) => reason.code),
      ["financial_exposure", "opportunity_risk_urgency", "overdue_open_tasks"]
    );
    assert.deepEqual(reasonFor(atlas, "overdue_open_tasks").sourceIds, ["task-402"]);
  });

  it("filters priority targets by owner and returns none for unknown owners", () => {
    assert.deepEqual(
      rankAccountPriorities(fixture, "Maya Chen").map((priority) => priority.accountId),
      ["acct-101", "acct-103"]
    );
    assert.deepEqual(
      rankAccountPriorities(fixture, "Jordan Lee").map((priority) => priority.accountId),
      ["acct-105", "acct-102"]
    );
    assert.deepEqual(rankAccountPriorities(fixture, "Unknown Owner"), []);
  });

  it("uses account name and then account ID as deterministic tie breakers", () => {
    const tieData = {
      accounts: [
        { id: "acct-z", name: "Zulu Health", owner: "Maya Chen", health: "Healthy", arr: 0 },
        { id: "acct-b", name: "Alpha Health", owner: "Maya Chen", health: "Healthy", arr: 0 },
        { id: "acct-a", name: "Alpha Health", owner: "Maya Chen", health: "Healthy", arr: 0 }
      ],
      opportunities: [],
      tasks: []
    };

    assert.deepEqual(
      rankAccountPriorities(tieData).map((priority) => priority.accountId),
      ["acct-a", "acct-b", "acct-z"]
    );
  });

  it("handles sparse data, missing relation arrays, and missing task dates safely", () => {
    const sparseData = {
      accounts: [{ id: "acct-sparse", name: "Sparse Account", owner: "Sam Rivera", health: "Healthy" }],
      tasks: [{ id: "task-no-date", accountId: "acct-sparse", status: "open" }]
    };

    const [priority] = rankAccountPriorities(sparseData);

    assert.equal(priority.accountId, "acct-sparse");
    assert.equal(priority.arr, 0);
    assert.equal(priority.openOpportunityValue, 0);
    assert.equal(priority.weightedOpportunityValue, 0);
    assert.equal(priority.healthAdjustedArrExposure, 0);
    assert.equal(priority.financialExposure, 0);
    assert.equal(priority.highestOpportunityRiskScore, 0);
    assert.equal(priority.highestRiskOpportunityId, null);
    assert.equal(priority.openTaskCount, 1);
    assert.equal(priority.overdueOpenTaskCount, 0);
    assert.equal(priority.priorityValue, 0);
    assert.equal(priority.priorityTier, "Low");
    assert.deepEqual(priority.reasons, []);
  });
});

describe("dealRiskReasons", () => {
  const healthyAccount = {
    id: "acct-risk",
    name: "Risk Fixture",
    owner: "Maya Chen",
    health: "Healthy",
    arr: 0
  };
  const baseOpportunity = {
    id: "opp-risk",
    accountId: "acct-risk",
    name: "Risk reason fixture",
    stage: "Proposal",
    amount: 50000,
    probability: 50,
    closeDate: "2026-08-30",
    nextStep: "Confirm buying process",
    lastActivityDays: 0,
    contactCoverage: 2
  };

  it("returns exact risk reason metadata for each documented trigger", () => {
    const cases = [
      {
        name: "stale activity",
        opportunity: { ...baseOpportunity, lastActivityDays: 21 },
        account: healthyAccount,
        expected: [{ code: "stale_activity", points: 30, sourceFields: ["lastActivityDays"] }]
      },
      {
        name: "missing next step",
        opportunity: { ...baseOpportunity, nextStep: "  " },
        account: healthyAccount,
        expected: [{ code: "missing_next_step", points: 24, sourceFields: ["nextStep"] }]
      },
      {
        name: "low contact coverage",
        opportunity: { ...baseOpportunity, contactCoverage: 1 },
        account: healthyAccount,
        expected: [{ code: "low_contact_coverage", points: 16, sourceFields: ["contactCoverage"] }]
      },
      {
        name: "close-date pressure outside negotiation",
        opportunity: { ...baseOpportunity, closeDate: "2026-06-10", stage: "Proposal" },
        account: healthyAccount,
        expected: [{ code: "close_date_pressure", points: 12, sourceFields: ["closeDate", "stage"] }]
      },
      {
        name: "large amount",
        opportunity: { ...baseOpportunity, amount: 100000 },
        account: healthyAccount,
        expected: [{ code: "large_amount", points: 10, sourceFields: ["amount"] }]
      },
      {
        name: "account health",
        opportunity: baseOpportunity,
        account: { ...healthyAccount, health: "At Risk" },
        expected: [{ code: "account_health", points: 24, sourceFields: ["account.health"] }]
      }
    ];

    for (const testCase of cases) {
      const reasons = dealRiskReasons(testCase.opportunity, testCase.account);

      assert.deepEqual(riskReasonSummary(reasons), testCase.expected, testCase.name);
      assert.ok(reasons.every((reason) => typeof reason.message === "string" && reason.message.length > 0));
      assert.equal(
        reasons.reduce((sum, reason) => sum + reason.points, 0),
        scoreDealRisk(testCase.opportunity, testCase.account),
        testCase.name
      );
    }
  });

  it("does not treat close-date pressure as a risk reason for negotiation deals", () => {
    const opportunity = { ...baseOpportunity, closeDate: "2026-06-10", stage: "Negotiation" };

    assert.deepEqual(dealRiskReasons(opportunity, healthyAccount), []);
    assert.equal(scoreDealRisk(opportunity, healthyAccount), 0);
  });

  it("reconciles fixture risk reason points with scoreDealRisk", () => {
    const accountsById = new Map(fixture.accounts.map((account) => [account.id, account]));

    for (const opportunity of fixture.opportunities) {
      const account = accountsById.get(opportunity.accountId);
      const reasons = dealRiskReasons(opportunity, account);
      const reasonPoints = reasons.reduce((sum, reason) => sum + reason.points, 0);

      assert.equal(reasonPoints, scoreDealRisk(opportunity, account), opportunity.id);
    }
  });

  it("exposes risk reason metadata through enriched opportunities", () => {
    const atlas = enrichOpportunities(fixture).find((opportunity) => opportunity.id === "opp-203");

    assert.equal(atlas.riskScore, 68);
    assert.deepEqual(riskReasonSummary(atlas.riskReasons), [
      { code: "stale_activity", points: 30, sourceFields: ["lastActivityDays"] },
      { code: "low_contact_coverage", points: 16, sourceFields: ["contactCoverage"] },
      { code: "large_amount", points: 10, sourceFields: ["amount"] },
      { code: "account_health", points: 12, sourceFields: ["account.health"] }
    ]);
  });

  it("handles sparse opportunity and account records safely", () => {
    assert.deepEqual(dealRiskReasons({ id: "opp-partial" }, { id: "acct-partial", health: "Healthy" }), []);
  });
});

describe("enrichOpportunities", () => {
  it("adds account, weighted amount, risk, and forecast details", () => {
    const opportunities = enrichOpportunities(data);

    assert.equal(opportunities[0].id, "opp-a");
    assert.equal(opportunities[0].account.name, "Enterprise Co");
    assert.equal(opportunities[0].weightedAmount, 60000);
    assert.equal(opportunities[0].forecastCategory, "At Risk");
  });
});

describe("sortOpportunities", () => {
  it("sorts mission priority by parent account priority, risk, amount, name, and ID without mutating input", () => {
    const opportunities = [
      { id: "opp-z", name: "Zulu", priorityValue: 200000, riskScore: 50, amount: 90000 },
      { id: "opp-b", name: "Alpha", parentPriorityValue: 200000, riskScore: 60, amount: 75000 },
      { id: "opp-a", name: "Alpha", parentPriorityValue: 200000, riskScore: 60, amount: 75000 },
      { id: "opp-c", name: "Cascade", priorityValue: 100000, riskScore: 95, amount: 250000 }
    ];
    const originalOrder = opportunities.map((opportunity) => opportunity.id);

    const sorted = sortOpportunities(opportunities, "mission-priority");

    assert.deepEqual(
      sorted.map((opportunity) => opportunity.id),
      ["opp-a", "opp-b", "opp-z", "opp-c"]
    );
    assert.deepEqual(
      opportunities.map((opportunity) => opportunity.id),
      originalOrder
    );
  });

  it("sorts financial impact by amount, weighted amount, risk, name, and ID", () => {
    const opportunities = [
      { id: "opp-low", name: "Low", amount: 50000, weightedAmount: 50000, riskScore: 90 },
      { id: "opp-z", name: "Zulu", amount: 100000, weightedAmount: 60000, riskScore: 40 },
      { id: "opp-b", name: "Alpha", amount: 100000, weightedAmount: 60000, riskScore: 45 },
      { id: "opp-a", name: "Alpha", amount: 100000, weightedAmount: 60000, riskScore: 45 },
      { id: "opp-weighted", name: "Weighted", amount: 100000, weightedAmount: 70000, riskScore: 10 }
    ];

    assert.deepEqual(
      sortOpportunities(opportunities, "financial-impact").map((opportunity) => opportunity.id),
      ["opp-weighted", "opp-a", "opp-b", "opp-z", "opp-low"]
    );
  });

  it("sorts risk by risk score, close-date urgency from the demo date, amount, name, and ID", () => {
    const opportunities = [
      { id: "opp-missing", name: "Missing", riskScore: 80, closeDate: "", amount: 400000 },
      { id: "opp-later", name: "Later", riskScore: 80, closeDate: "2026-06-30", amount: 300000 },
      { id: "opp-z", name: "Zulu", riskScore: 80, closeDate: "2026-06-05", amount: 50000 },
      { id: "opp-b", name: "Alpha", riskScore: 80, closeDate: "2026-06-05", amount: 100000 },
      { id: "opp-a", name: "Alpha", riskScore: 80, closeDate: "2026-06-05", amount: 100000 },
      { id: "opp-low", name: "Low", riskScore: 70, closeDate: "2026-05-20", amount: 900000 }
    ];

    assert.deepEqual(
      sortOpportunities(opportunities, "risk").map((opportunity) => opportunity.id),
      ["opp-a", "opp-b", "opp-z", "opp-later", "opp-missing", "opp-low"]
    );
  });

  it("falls back to mission priority for missing or unknown modes and handles sparse values safely", () => {
    const opportunities = [
      { id: "opp-missing", name: "Missing" },
      { id: "opp-priority", name: "Priority", priorityValue: "250000" },
      { id: "opp-parent", name: "Parent", parentPriorityValue: 250000, riskScore: "not numeric" }
    ];

    assert.deepEqual(
      sortOpportunities(opportunities, "unknown-mode").map((opportunity) => opportunity.id),
      ["opp-parent", "opp-priority", "opp-missing"]
    );
    assert.deepEqual(
      sortOpportunities(opportunities).map((opportunity) => opportunity.id),
      ["opp-parent", "opp-priority", "opp-missing"]
    );
  });
});

describe("forecastCategory", () => {
  it("classifies strong negotiation deals as commit", () => {
    assert.equal(forecastCategory(data.opportunities[1], 0), "Commit");
  });
});

describe("summarizePipeline", () => {
  it("summarizes pipeline and overdue tasks", () => {
    assert.deepEqual(summarizePipeline(data), {
      openPipeline: 200000,
      weightedPipeline: 95000,
      criticalDeals: 1,
      overdueTasks: 1
    });
  });

  it("can summarize one owner's book", () => {
    assert.deepEqual(summarizePipeline(data, "Jordan Lee"), {
      openPipeline: 50000,
      weightedPipeline: 35000,
      criticalDeals: 0,
      overdueTasks: 0
    });
  });
});

describe("owner and account helpers", () => {
  it("lists owners alphabetically", () => {
    assert.deepEqual(summarizeOwners(data), ["Jordan Lee", "Maya Chen"]);
  });

  it("filters enriched opportunities by owner", () => {
    const opportunities = enrichOpportunities(data);

    assert.deepEqual(
      filterByOwner(opportunities, "Maya Chen").map((opportunity) => opportunity.id),
      ["opp-a"]
    );
  });

  it("returns account context for meeting prep style features", () => {
    const snapshot = accountSnapshot(data, "acct-a");

    assert.equal(snapshot.account.name, "Enterprise Co");
    assert.equal(snapshot.contacts.length, 1);
    assert.equal(snapshot.tasks.length, 1);
    assert.equal(snapshot.activities.length, 1);
  });
});
