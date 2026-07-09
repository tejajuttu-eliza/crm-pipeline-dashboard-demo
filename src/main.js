import * as crmHelpers from "./crm.js";

const DEFAULT_RADAR_SORT = "mission-priority";
const RADAR_SORTS = [
  { value: "mission-priority", label: "Mission priority" },
  { value: "financial-impact", label: "Financial impact" },
  { value: "risk", label: "Risk" }
];

const state = {
  crm: null,
  owner: "all",
  selectedAccountId: null,
  selectedOpportunityId: null,
  radarSort: DEFAULT_RADAR_SORT
};

const elements = {
  ownerFilter: document.querySelector("#owner-filter"),
  opportunityList: document.querySelector("#opportunity-list"),
  resultCount: document.querySelector("#result-count"),
  accountList: document.querySelector("#account-list"),
  intelligenceRegion: document.querySelector(".intelligence-region"),
  intelligenceStatus: document.querySelector(".intelligence-region .status-chip"),
  radarHeading: document.querySelector(".radar-heading"),
  metricOpen: document.querySelector("#metric-open"),
  metricWeighted: document.querySelector("#metric-weighted"),
  metricCritical: document.querySelector("#metric-critical"),
  metricOverdue: document.querySelector("#metric-overdue")
};

let intelligenceBody = document.querySelector(".intelligence-placeholder");
let radarControls = null;

async function loadCrm() {
  const response = await fetchCrmData();
  state.crm = await response.json();
  populateOwnerFilter(state.crm);
  render();
}

async function fetchCrmData() {
  const response = await fetch("/api/crm");
  if (response.ok) return response;

  return fetch("data/crm.json");
}

function populateOwnerFilter(data) {
  const owners = crmHelpers.summarizeOwners(data);

  for (const owner of owners) {
    const option = document.createElement("option");
    option.value = owner;
    option.textContent = owner;
    elements.ownerFilter.append(option);
  }
}

function render() {
  const view = buildViewModel();

  reconcileSelection(view);
  const reconciledView = buildViewModel();
  renderMetrics(view.metrics);
  renderAccounts(reconciledView.priorities);
  renderIntelligence(reconciledView);
  renderRadarControls();
  renderOpportunities(reconciledView.opportunities);
}

function buildViewModel() {
  const priorities = crmHelpers.rankAccountPriorities(state.crm, state.owner);
  const prioritiesByAccount = new Map(priorities.map((priority, index) => [priority.accountId, { ...priority, rank: index + 1 }]));
  const opportunities = sortRadarOpportunities(
    crmHelpers
      .filterByOwner(crmHelpers.enrichOpportunities(state.crm), state.owner)
      .map((opportunity) => ({
        ...opportunity,
        accountPriority: prioritiesByAccount.get(opportunity.accountId)?.priorityValue ?? 0,
        accountPriorityRank: prioritiesByAccount.get(opportunity.accountId)?.rank ?? Number.MAX_SAFE_INTEGER
      })),
    state.radarSort
  );

  return {
    metrics: crmHelpers.summarizePipeline(state.crm, state.owner),
    priorities,
    prioritiesByAccount,
    opportunities
  };
}

function reconcileSelection(view) {
  const visibleAccountIds = new Set(view.priorities.map((priority) => priority.accountId));
  const visibleOpportunityIds = new Set(view.opportunities.map((opportunity) => opportunity.id));

  if (!visibleAccountIds.has(state.selectedAccountId)) {
    state.selectedAccountId = view.priorities[0]?.accountId ?? null;
    state.selectedOpportunityId = null;
  }

  const selectedOpportunity = view.opportunities.find((opportunity) => opportunity.id === state.selectedOpportunityId);
  if (
    !visibleOpportunityIds.has(state.selectedOpportunityId) ||
    (selectedOpportunity && selectedOpportunity.accountId !== state.selectedAccountId)
  ) {
    state.selectedOpportunityId = null;
  }
}

function renderMetrics(metrics) {
  elements.metricOpen.textContent = `$${formatCompact(metrics.openPipeline)}`;
  elements.metricWeighted.textContent = `$${formatCompact(metrics.weightedPipeline)}`;
  elements.metricCritical.textContent = metrics.criticalDeals;
  elements.metricOverdue.textContent = metrics.overdueTasks;
}

function renderAccounts(priorities) {
  if (priorities.length === 0) {
    elements.accountList.replaceChildren(
      placeholderRow("No priority targets", "This owner filter has no visible accounts or open pipeline context.")
    );
    return;
  }

  elements.accountList.replaceChildren(
    ...priorities.map((priority, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "account-row";
      button.style.color = "inherit";
      button.style.cursor = "pointer";
      button.style.textAlign = "left";
      button.style.width = "100%";
      button.setAttribute("aria-pressed", String(priority.accountId === state.selectedAccountId));
      button.setAttribute("aria-label", `Select ranked target ${index + 1}: ${priority.name}`);
      if (priority.accountId === state.selectedAccountId) {
        button.style.borderColor = "var(--focus)";
      }
      button.addEventListener("click", () => {
        state.selectedAccountId = priority.accountId;
        state.selectedOpportunityId = null;
        render();
      });

      const summary = document.createElement("div");
      summary.append(
        textElement("strong", `#${index + 1} ${priority.name}`),
        mutedLine(`${priority.owner} - ${priority.segment || "Unsegmented"} - ${priority.industry || "Unknown industry"}`),
        metricLine("Financial exposure", formatCurrency(priority.financialExposure)),
        metricLine("Priority value", formatCurrency(priority.priorityValue)),
        metricLine("Tasks", `${priority.overdueOpenTaskCount} overdue / ${priority.openTaskCount} open`),
        reasonList(priority.reasons)
      );

      const labels = document.createElement("div");
      labels.style.display = "grid";
      labels.style.justifyItems = "end";
      labels.style.gap = "8px";
      labels.append(
        chip(priority.priorityTier, `risk-${cssToken(priority.priorityTier)}`),
        chip(priority.health || "Unknown health", `health-${cssToken(priority.health || "unknown")}`),
        chip(`${priority.highestOpportunityRiskLabel} opp risk`, `risk-${cssToken(priority.highestOpportunityRiskLabel)}`)
      );

      button.append(summary, labels);
      return button;
    })
  );
}

function renderIntelligence(view) {
  ensureIntelligenceBody();

  if (!state.selectedAccountId) {
    elements.intelligenceStatus.textContent = "Standby";
    intelligenceBody.replaceChildren(
      textElement("p", "No target selected", "placeholder-kicker"),
      textElement("p", "Select a priority target or radar opportunity to inspect account context.")
    );
    return;
  }

  const priority = view.prioritiesByAccount.get(state.selectedAccountId);
  const snapshot = crmHelpers.accountSnapshot(state.crm, state.selectedAccountId);

  if (!snapshot.account) {
    elements.intelligenceStatus.textContent = "Unavailable";
    intelligenceBody.replaceChildren(
      textElement("p", "Account unavailable", "placeholder-kicker"),
      textElement("p", "The selected account is no longer visible in this owner scope.")
    );
    return;
  }

  const relatedOpportunities = view.opportunities.filter((opportunity) => opportunity.accountId === state.selectedAccountId);
  const openTasks = snapshot.tasks.filter((task) => task.status === "open");
  const overdueTaskIds = new Set(
    priority?.reasons.find((reason) => reason.code === "overdue_open_tasks")?.sourceIds ?? []
  );
  const overdueTasks = openTasks.filter((task) => overdueTaskIds.has(task.id));

  elements.intelligenceStatus.textContent = priority?.priorityTier ?? "Selected";
  intelligenceBody.replaceChildren(
    sectionBlock("Profile", [
      detailGrid([
        ["Account", snapshot.account.name],
        ["Owner", snapshot.account.owner],
        ["Health", snapshot.account.health],
        ["ARR", formatCurrency(snapshot.account.arr)],
        ["Renewal", formatDate(snapshot.account.renewalDate)]
      ])
    ]),
    sectionBlock("Priority exposure", [
      detailGrid([
        ["Financial exposure", formatCurrency(priority?.financialExposure ?? 0)],
        ["Priority value", formatCurrency(priority?.priorityValue ?? 0)],
        ["Open pipeline", formatCurrency(priority?.openOpportunityValue ?? 0)],
        ["Weighted pipeline", formatCurrency(priority?.weightedOpportunityValue ?? 0)],
        ["Opportunity risk", priority?.highestOpportunityRiskLabel ?? "Low"]
      ]),
      reasonList(priority?.reasons ?? [])
    ]),
    sectionBlock("Contacts", renderCollection(snapshot.contacts, renderContact, "No contacts captured for this account.")),
    sectionBlock("Open and overdue tasks", [
      renderTaskSummary(openTasks, overdueTasks),
      ...renderCollection(openTasks, (task) => renderTask(task, overdueTaskIds.has(task.id)), "No open tasks captured.")
    ]),
    sectionBlock("Recent activity", renderCollection(snapshot.activities, renderActivity, "No recent activity captured.")),
    sectionBlock(
      "Related opportunities",
      renderCollection(relatedOpportunities, renderOpportunityContext, "No open opportunities in this owner scope.")
    )
  );
}

function renderRadarControls() {
  if (!radarControls) {
    radarControls = document.createElement("div");
    radarControls.style.display = "flex";
    radarControls.style.flexWrap = "wrap";
    radarControls.style.gap = "8px";
    elements.radarHeading.append(radarControls);
  }

  radarControls.replaceChildren(
    ...RADAR_SORTS.map((sort) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `status-chip ${state.radarSort === sort.value ? "status-critical" : "status-neutral"}`;
      button.textContent = sort.label;
      button.setAttribute("aria-pressed", String(state.radarSort === sort.value));
      button.addEventListener("click", () => {
        state.radarSort = sort.value;
        render();
      });
      return button;
    })
  );
}

function renderOpportunities(opportunities) {
  elements.resultCount.textContent = `${opportunities.length} deal${opportunities.length === 1 ? "" : "s"}`;

  if (opportunities.length === 0) {
    elements.opportunityList.replaceChildren(
      placeholderRow("No radar opportunities", "This owner filter has no open opportunities to review.")
    );
    return;
  }

  elements.opportunityList.replaceChildren(
    ...opportunities.map((opportunity) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "opportunity-card";
      card.style.color = "inherit";
      card.style.cursor = "pointer";
      card.style.textAlign = "left";
      card.style.width = "100%";
      card.setAttribute("aria-pressed", String(opportunity.id === state.selectedOpportunityId));
      card.setAttribute("aria-label", `Select opportunity ${opportunity.name}`);
      if (opportunity.id === state.selectedOpportunityId) {
        card.style.borderColor = "var(--focus)";
      }
      card.addEventListener("click", () => {
        state.selectedOpportunityId = opportunity.id;
        state.selectedAccountId = opportunity.accountId;
        render();
      });

      const topLine = document.createElement("div");
      topLine.className = "card-topline";
      topLine.append(
        chip(`${opportunity.riskLabel} risk`, `risk-${cssToken(opportunity.riskLabel)}`),
        chip(String(opportunity.riskScore), "score")
      );

      card.append(
        topLine,
        textElement("h3", opportunity.name),
        mutedLine(opportunity.account?.name ?? "Unknown account"),
        riskReasonText(opportunity),
        detailGrid([
          ["Forecast", opportunity.forecastCategory],
          ["Stage", opportunity.stage],
          ["Probability", `${opportunity.probability}%`],
          ["Amount", formatCurrency(opportunity.amount)],
          ["Weighted", formatCurrency(opportunity.weightedAmount)],
          ["Close", formatDate(opportunity.closeDate)],
          ["Next step", opportunity.nextStep || "No next step captured."]
        ])
      );

      return card;
    })
  );
}

function sortRadarOpportunities(opportunities, mode) {
  if (typeof crmHelpers.sortOpportunities === "function") {
    try {
      return crmHelpers.sortOpportunities(opportunities, mode);
    } catch {
      return locallySortRadarOpportunities(opportunities, mode);
    }
  }

  return locallySortRadarOpportunities(opportunities, mode);
}

function locallySortRadarOpportunities(opportunities, mode) {
  return [...opportunities].sort((a, b) => {
    if (mode === "financial-impact") {
      return (
        numberValue(b.amount) - numberValue(a.amount) ||
        numberValue(b.weightedAmount) - numberValue(a.weightedAmount) ||
        numberValue(b.riskScore) - numberValue(a.riskScore) ||
        compareText(a.name, b.name) ||
        compareText(a.id, b.id)
      );
    }

    if (mode === "risk") {
      return (
        numberValue(b.riskScore) - numberValue(a.riskScore) ||
        dateValue(a.closeDate) - dateValue(b.closeDate) ||
        numberValue(b.amount) - numberValue(a.amount) ||
        compareText(a.name, b.name) ||
        compareText(a.id, b.id)
      );
    }

    return (
      numberValue(b.accountPriority) - numberValue(a.accountPriority) ||
      numberValue(b.riskScore) - numberValue(a.riskScore) ||
      numberValue(b.amount) - numberValue(a.amount) ||
      compareText(a.name, b.name) ||
      compareText(a.id, b.id)
    );
  });
}

function ensureIntelligenceBody() {
  if (intelligenceBody) return;

  intelligenceBody = document.createElement("div");
  intelligenceBody.className = "intelligence-placeholder";
  elements.intelligenceRegion.append(intelligenceBody);
}

function sectionBlock(title, children) {
  const section = document.createElement("section");
  section.style.display = "grid";
  section.style.gap = "10px";
  section.style.padding = "0 0 14px";

  const heading = textElement("h3", title);
  heading.style.marginBottom = "0";
  section.append(heading, ...children);
  return section;
}

function detailGrid(items) {
  const list = document.createElement("dl");
  for (const [label, value] of items) {
    const group = document.createElement("div");
    group.append(textElement("dt", label), textElement("dd", value ?? "Not captured"));
    list.append(group);
  }
  return list;
}

function renderCollection(items, renderer, emptyText) {
  if (!items.length) return [mutedLine(emptyText)];
  return items.map(renderer);
}

function renderContact(contact) {
  return detailGrid([
    ["Name", contact.name],
    ["Role", contact.role],
    ["Influence", contact.influence],
    ["Last contacted", `${contact.lastContactedDays} days ago`]
  ]);
}

function renderTaskSummary(openTasks, overdueTasks) {
  return mutedLine(`${overdueTasks.length} overdue / ${openTasks.length} open tasks`);
}

function renderTask(task, isOverdue) {
  return detailGrid([
    ["Task", task.title],
    ["Due", formatDate(task.dueDate)],
    ["Priority", task.priority],
    ["Signal", isOverdue ? "Overdue open task" : "Open task"]
  ]);
}

function renderActivity(activity) {
  return detailGrid([
    ["Type", activity.type],
    ["Date", formatDate(activity.date)],
    ["Summary", activity.summary]
  ]);
}

function renderOpportunityContext(opportunity) {
  return detailGrid([
    ["Opportunity", opportunity.name],
    ["Risk", `${opportunity.riskLabel} (${opportunity.riskScore})`],
    ["Forecast", opportunity.forecastCategory],
    ["Amount", formatCurrency(opportunity.amount)],
    ["Close", formatDate(opportunity.closeDate)]
  ]);
}

function reasonList(reasons) {
  if (!reasons.length) return mutedLine("No priority reasons captured.");

  const list = document.createElement("ul");
  list.style.margin = "8px 0 0";
  list.style.paddingLeft = "18px";

  for (const reason of reasons) {
    list.append(textElement("li", reason.message));
  }

  return list;
}

function riskReasonText(opportunity) {
  const importantRisk = opportunity.riskLabel === "High" || opportunity.riskLabel === "Critical";
  const reasons = importantRisk ? opportunity.riskReasons ?? [] : [];

  if (!reasons.length) {
    return textElement("p", opportunity.nextStep || "No next step captured.", "message");
  }

  const paragraph = textElement(
    "p",
    reasons.map((reason) => reason.message).join(" "),
    "message"
  );
  return paragraph;
}

function placeholderRow(title, body) {
  const row = document.createElement("article");
  row.className = "placeholder-row";
  row.setAttribute("role", "status");

  const dot = document.createElement("span");
  const copy = document.createElement("div");
  copy.append(textElement("strong", title), textElement("p", body));
  row.append(dot, copy);
  return row;
}

function metricLine(label, value) {
  const line = document.createElement("span");
  line.textContent = `${label}: ${value}`;
  return line;
}

function mutedLine(text) {
  const line = document.createElement("span");
  line.textContent = text;
  return line;
}

function chip(text, className) {
  const label = document.createElement("span");
  label.className = className ? `status-chip ${className}` : "status-chip";
  label.textContent = text;
  return label;
}

function textElement(tag, text, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text ?? "";
  return element;
}

function formatCompact(value) {
  return Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1
  }).format(numberValue(value));
}

function formatCurrency(value) {
  return Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(numberValue(value));
}

function formatDate(value) {
  if (!value) return "Not captured";
  const [year, month, day] = String(value).split("-");
  if (!year || !month || !day) return value;
  return `${month}/${day}/${year}`;
}

function cssToken(value) {
  return String(value).toLowerCase().replaceAll(" ", "-");
}

function numberValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function dateValue(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY;
}

function compareText(a, b) {
  return String(a ?? "").localeCompare(String(b ?? ""), "en", { sensitivity: "base" });
}

elements.ownerFilter.addEventListener("change", (event) => {
  state.owner = event.target.value;
  render();
});

loadCrm();
