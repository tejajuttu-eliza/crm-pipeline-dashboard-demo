const STAGE_ORDER = ["Qualified", "Discovery", "Proposal", "Negotiation", "Closed Won"];
const DEMO_TODAY = "2026-05-28";
const DAY_IN_MS = 86_400_000;

const HEALTH_RISK = {
  Healthy: 0,
  Watch: 12,
  "At Risk": 24
};

const HEALTH_EXPOSURE_RATE = {
  Healthy: 0,
  Watch: 0.15,
  "At Risk": 0.3
};

const PRIORITY_TIERS = [
  { tier: "Critical", threshold: 300000 },
  { tier: "High", threshold: 150000 },
  { tier: "Medium", threshold: 50000 },
  { tier: "Low", threshold: 0 }
];

export function enrichOpportunities(data, options = {}) {
  return asArray(data?.opportunities)
    .map((opportunity) => {
      const account = findAccount(data, opportunity.accountId);
      const riskReasons = dealRiskReasons(opportunity, account, options);
      const riskScore = scoreDealRisk(opportunity, account, options);
      return {
        ...opportunity,
        account,
        weightedAmount: weightedAmount(opportunity),
        riskScore,
        riskReasons,
        riskLabel: riskLabel(riskScore),
        forecastCategory: forecastCategory(opportunity, riskScore)
      };
    })
    .sort((a, b) => b.riskScore - a.riskScore || toNumber(b.amount) - toNumber(a.amount));
}

export function rankAccountPriorities(data, owner = "all", options = {}) {
  const accounts = asArray(data?.accounts);
  const visibleAccounts = owner === "all" ? accounts : accounts.filter((account) => account.owner === owner);
  const opportunities = asArray(data?.opportunities);
  const tasks = asArray(data?.tasks);

  return visibleAccounts
    .map((account) => {
      const openOpportunities = opportunities
        .filter((opportunity) => opportunity.accountId === account.id)
        .filter(isOpenOpportunity)
        .map((opportunity) => enrichOpportunity(opportunity, account, options));

      const openOpportunityValue = openOpportunities.reduce(
        (sum, opportunity) => sum + toNumber(opportunity.amount),
        0
      );
      const weightedOpenOpportunityValue = openOpportunities.reduce(
        (sum, opportunity) => sum + opportunity.weightedAmount,
        0
      );
      const healthAdjustedArrExposure = Math.round(toNumber(account.arr) * healthExposureRate(account.health));
      const financialExposure = openOpportunityValue + healthAdjustedArrExposure;
      const highestRiskOpportunity = highestRisk(openOpportunities);
      const highestOpportunityRiskScore = highestRiskOpportunity?.riskScore ?? 0;
      const openTasks = tasks.filter((task) => task.accountId === account.id && task.status === "open");
      const overdueOpenTasks = openTasks.filter((task) => isOverdue(task.dueDate, options));
      const overdueOpenTaskCount = overdueOpenTasks.length;
      const riskUrgencyBoost = Math.min(highestOpportunityRiskScore, 75) * 1000;
      const overdueTaskBoost = Math.min(overdueOpenTaskCount, 3) * 30000;
      const priorityValue = financialExposure + riskUrgencyBoost + overdueTaskBoost;

      return {
        accountId: account.id,
        id: account.id,
        name: account.name ?? "",
        accountName: account.name ?? "",
        owner: account.owner ?? "",
        health: account.health ?? "",
        arr: toNumber(account.arr),
        industry: account.industry ?? "",
        segment: account.segment ?? "",
        renewalDate: account.renewalDate ?? "",
        openOpportunityCount: openOpportunities.length,
        openOpportunityValue,
        weightedOpenOpportunityValue,
        weightedOpportunityValue: weightedOpenOpportunityValue,
        healthAdjustedArrExposure,
        financialExposure,
        highestOpportunityRiskScore,
        highestOpportunityRiskOpportunityId: highestRiskOpportunity?.id ?? null,
        highestOpportunityRiskOpportunityName: highestRiskOpportunity?.name ?? null,
        highestOpportunityRiskLabel: highestRiskOpportunity ? highestRiskOpportunity.riskLabel : "Low",
        highestRiskOpportunityId: highestRiskOpportunity?.id ?? null,
        highestRiskOpportunityName: highestRiskOpportunity?.name ?? null,
        highestRiskOpportunityLabel: highestRiskOpportunity ? highestRiskOpportunity.riskLabel : "Low",
        openTaskCount: openTasks.length,
        overdueOpenTaskCount,
        riskUrgencyBoost,
        overdueTaskBoost,
        priorityValue,
        tier: priorityTier(priorityValue),
        priorityTier: priorityTier(priorityValue),
        reasons: accountPriorityReasons({
          account,
          openOpportunities,
          financialExposure,
          highestRiskOpportunity,
          riskUrgencyBoost,
          overdueOpenTasks,
          overdueTaskBoost
        })
      };
    })
    .sort(compareAccountPriority);
}

export function sortOpportunities(opportunities, mode = "mission-priority") {
  const comparator = opportunitySortComparator(mode);
  return [...asArray(opportunities)].sort(comparator);
}

export function dealRiskReasons(opportunity, account, options = {}) {
  const reasons = [];
  const lastActivityDays = toNumber(opportunity?.lastActivityDays);

  if (lastActivityDays >= 21) {
    addRiskReason(reasons, "stale_activity", 30, `No activity for ${lastActivityDays} days.`, [
      "lastActivityDays"
    ], opportunity);
  } else if (lastActivityDays >= 14) {
    addRiskReason(reasons, "stale_activity", 18, `No activity for ${lastActivityDays} days.`, [
      "lastActivityDays"
    ], opportunity);
  } else if (lastActivityDays >= 7) {
    addRiskReason(reasons, "stale_activity", 8, `No activity for ${lastActivityDays} days.`, [
      "lastActivityDays"
    ], opportunity);
  }

  if (Object.hasOwn(opportunity ?? {}, "nextStep") && !safeText(opportunity?.nextStep).trim()) {
    addRiskReason(reasons, "missing_next_step", 24, "No next step is recorded.", ["nextStep"], opportunity);
  }

  if (Object.hasOwn(opportunity ?? {}, "contactCoverage") && toNumber(opportunity?.contactCoverage) < 2) {
    addRiskReason(reasons, "low_contact_coverage", 16, "Fewer than two contacts are covered.", [
      "contactCoverage"
    ], opportunity);
  }

  if (daysUntil(opportunity?.closeDate, options) <= 21 && opportunity?.stage !== "Negotiation") {
    addRiskReason(reasons, "close_date_pressure", 12, "Close date is within 21 days before negotiation.", [
      "closeDate",
      "stage"
    ], opportunity);
  }

  if (toNumber(opportunity?.amount) >= 100000) {
    addRiskReason(reasons, "large_amount", 10, "Deal amount is at least 100000.", ["amount"], opportunity);
  }

  const healthRisk = HEALTH_RISK[account?.health] ?? 0;
  if (healthRisk > 0) {
    addRiskReason(
      reasons,
      "account_health",
      healthRisk,
      `Account health is ${account.health}.`,
      ["account.health"],
      account
    );
  }

  return reasons;
}

export function scoreDealRisk(opportunity, account, options = {}) {
  return Math.min(
    dealRiskReasons(opportunity, account, options).reduce((sum, reason) => sum + reason.points, 0),
    100
  );
}

export function riskLabel(score) {
  if (score >= 70) return "Critical";
  if (score >= 45) return "High";
  if (score >= 20) return "Medium";
  return "Low";
}

export function forecastCategory(opportunity, riskScore) {
  if (riskScore >= 70) return "At Risk";
  if (opportunity.stage === "Negotiation" && opportunity.probability >= 65) return "Commit";
  if (opportunity.probability >= 45) return "Best Case";
  return "Pipeline";
}

export function summarizePipeline(data, owner = "all") {
  const opportunities = filterByOwner(enrichOpportunities(data), owner);
  const openTasks = filterTasksByOwner(data, owner).filter((task) => task.status === "open");

  return {
    openPipeline: opportunities.reduce((sum, opportunity) => sum + toNumber(opportunity.amount), 0),
    weightedPipeline: opportunities.reduce((sum, opportunity) => sum + opportunity.weightedAmount, 0),
    criticalDeals: opportunities.filter((opportunity) => opportunity.riskLabel === "Critical").length,
    overdueTasks: openTasks.filter((task) => isOverdue(task.dueDate)).length
  };
}

export function summarizeOwners(data) {
  return [...new Set(asArray(data?.accounts).map((account) => account.owner))].sort();
}

export function filterByOwner(opportunities, owner) {
  if (owner === "all") return opportunities;
  return opportunities.filter((opportunity) => opportunity.account?.owner === owner);
}

export function accountSnapshot(data, accountId) {
  const account = findAccount(data, accountId);
  return {
    account,
    contacts: asArray(data?.contacts).filter((contact) => contact.accountId === accountId),
    tasks: asArray(data?.tasks).filter((task) => task.accountId === accountId),
    activities: asArray(data?.activities).filter((activity) => activity.accountId === accountId)
  };
}

export function stageIndex(stage) {
  return STAGE_ORDER.indexOf(stage);
}

function findAccount(data, accountId) {
  return asArray(data?.accounts).find((account) => account.id === accountId);
}

function filterTasksByOwner(data, owner) {
  if (owner === "all") return asArray(data?.tasks);
  const accountIds = new Set(
    asArray(data?.accounts)
      .filter((account) => account.owner === owner)
      .map((account) => account.id)
  );
  return asArray(data?.tasks).filter((task) => accountIds.has(task.accountId));
}

function enrichOpportunity(opportunity, account, options) {
  const riskScore = scoreDealRisk(opportunity, account, options);
  return {
    ...opportunity,
    account,
    weightedAmount: weightedAmount(opportunity),
    riskScore,
    riskReasons: dealRiskReasons(opportunity, account, options),
    riskLabel: riskLabel(riskScore),
    forecastCategory: forecastCategory(opportunity, riskScore)
  };
}

function weightedAmount(opportunity) {
  return Math.round(toNumber(opportunity?.amount) * (toNumber(opportunity?.probability) / 100));
}

function isOpenOpportunity(opportunity) {
  const status = safeText(opportunity?.status).toLowerCase();
  if (status && status !== "open") return false;
  return !["Closed Won", "Closed Lost"].includes(opportunity?.stage);
}

function highestRisk(opportunities) {
  return [...opportunities].sort(
    (a, b) =>
      b.riskScore - a.riskScore ||
      toNumber(b.amount) - toNumber(a.amount) ||
      compareStrings(a.name, b.name) ||
      compareStrings(a.id, b.id)
  )[0];
}

function priorityTier(priorityValue) {
  return PRIORITY_TIERS.find((tier) => priorityValue >= tier.threshold).tier;
}

function compareAccountPriority(a, b) {
  return (
    b.priorityValue - a.priorityValue ||
    b.financialExposure - a.financialExposure ||
    b.highestOpportunityRiskScore - a.highestOpportunityRiskScore ||
    b.overdueOpenTaskCount - a.overdueOpenTaskCount ||
    compareStrings(a.name, b.name) ||
    compareStrings(a.accountId, b.accountId)
  );
}

function opportunitySortComparator(mode) {
  if (mode === "financial-impact") return compareOpportunityFinancialImpact;
  if (mode === "risk") return compareOpportunityRisk;
  return compareOpportunityMissionPriority;
}

function compareOpportunityMissionPriority(a, b) {
  return (
    compareNumbersDescending(parentPriorityValue(a), parentPriorityValue(b)) ||
    compareNumbersDescending(toNumber(a?.riskScore), toNumber(b?.riskScore)) ||
    compareNumbersDescending(toNumber(a?.amount), toNumber(b?.amount)) ||
    compareStrings(a?.name, b?.name) ||
    compareStrings(a?.id, b?.id)
  );
}

function compareOpportunityFinancialImpact(a, b) {
  return (
    compareNumbersDescending(toNumber(a?.amount), toNumber(b?.amount)) ||
    compareNumbersDescending(toNumber(a?.weightedAmount), toNumber(b?.weightedAmount)) ||
    compareNumbersDescending(toNumber(a?.riskScore), toNumber(b?.riskScore)) ||
    compareStrings(a?.name, b?.name) ||
    compareStrings(a?.id, b?.id)
  );
}

function compareOpportunityRisk(a, b) {
  return (
    compareNumbersDescending(toNumber(a?.riskScore), toNumber(b?.riskScore)) ||
    compareNumbersAscending(closeDateUrgency(a), closeDateUrgency(b)) ||
    compareNumbersDescending(toNumber(a?.amount), toNumber(b?.amount)) ||
    compareStrings(a?.name, b?.name) ||
    compareStrings(a?.id, b?.id)
  );
}

function parentPriorityValue(opportunity) {
  return firstNumber(opportunity?.priorityValue, opportunity?.parentPriorityValue);
}

function closeDateUrgency(opportunity) {
  return daysUntil(opportunity?.closeDate, { today: DEMO_TODAY });
}

function accountPriorityReasons({
  account,
  openOpportunities,
  financialExposure,
  highestRiskOpportunity,
  riskUrgencyBoost,
  overdueOpenTasks,
  overdueTaskBoost
}) {
  const reasons = [];

  if (financialExposure > 0) {
    reasons.push({
      code: "financial_exposure",
      value: financialExposure,
      message: `Financial exposure totals ${financialExposure}.`,
      sourceIds: [account.id, ...openOpportunities.map((opportunity) => opportunity.id)].filter(Boolean)
    });
  }

  if (riskUrgencyBoost > 0) {
    reasons.push({
      code: "opportunity_risk_urgency",
      value: riskUrgencyBoost,
      message: `Highest open opportunity risk contributes ${riskUrgencyBoost}.`,
      sourceIds: [highestRiskOpportunity?.id].filter(Boolean)
    });
  }

  if (overdueTaskBoost > 0) {
    reasons.push({
      code: "overdue_open_tasks",
      value: overdueTaskBoost,
      message: `${overdueOpenTasks.length} overdue open task(s) contribute ${overdueTaskBoost}.`,
      sourceIds: overdueOpenTasks.map((task) => task.id).filter(Boolean)
    });
  }

  return reasons;
}

function healthExposureRate(health) {
  return HEALTH_EXPOSURE_RATE[health] ?? 0;
}

function addRiskReason(reasons, code, points, message, sourceFields, source) {
  const currentScore = reasons.reduce((sum, reason) => sum + reason.points, 0);
  const appliedPoints = Math.min(points, Math.max(100 - currentScore, 0));
  if (appliedPoints === 0) return;

  reasons.push({
    code,
    points: appliedPoints,
    message,
    sourceFields,
    sourceIds: [source?.id].filter(Boolean)
  });
}

function daysUntil(dateString, options = {}) {
  const today = parseDate(options.today ?? DEMO_TODAY) ?? parseDate(DEMO_TODAY);
  const target = parseDate(dateString);
  if (!target) return Number.POSITIVE_INFINITY;
  return Math.ceil((target - today) / DAY_IN_MS);
}

function isOverdue(dateString, options = {}) {
  return daysUntil(dateString, options) < 0;
}

function parseDate(value) {
  if (value instanceof Date && !Number.isNaN(value.valueOf())) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }

  if (typeof value !== "string") return null;

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function safeText(value) {
  return typeof value === "string" ? value : "";
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function firstNumber(...values) {
  for (const value of values) {
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return 0;
}

function compareNumbersDescending(a, b) {
  if (a === b) return 0;
  return b - a;
}

function compareNumbersAscending(a, b) {
  if (a === b) return 0;
  return a - b;
}

function compareStrings(a, b) {
  return safeText(a).localeCompare(safeText(b), "en", { sensitivity: "base" });
}
