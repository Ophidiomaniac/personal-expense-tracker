const profileFields = [
  "currentBalance",
  "currentInvested",
  "monthlySalary",
  "inflationRate",
  "salaryIncrementRate",
  "expenseGrowthRate",
  "investmentReturnRate",
];

const categories = {
  income: ["Salary", "Family", "Gift", "Refund", "Other"],
  expense: ["Rent", "Travel", "Food", "Shopping", "Utilities", "Medical", "Family", "Other"],
  investment: ["Sweep", "FD", "Mutual funds", "Stocks / Index", "Gold", "Other"],
};

const chartPalette = {
  grid: "#d9e2dc",
  axisText: "#5d6b65",
  networth: "#2563eb",
  income: "#059669",
  expense: "#dc2626",
  investment: "#7c3aed",
  tooltip: "#17211d",
  guide: "rgba(37, 99, 235, 0.28)",
  slices: [
    "#0f766e",
    "#2563eb",
    "#f97316",
    "#7c3aed",
    "#db2777",
    "#16a34a",
    "#ca8a04",
    "#0891b2",
    "#be123c",
    "#4f46e5",
  ],
};

let state = {
  profile: {},
  accounts: [],
  transactions: [],
};

let mainChartState = {
  rows: [],
  metric: "networth",
  points: [],
  hoverIndex: null,
};

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function uid() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatMoney(value) {
  return money.format(Math.round(Number(value) || 0));
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function loadState() {
  const response = await fetch("/api/state");
  if (!response.ok) {
    window.location.href = "/login";
    return;
  }
  state = await response.json();
  renderAll();
}

async function saveState() {
  await fetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  });
}

function accountById(id) {
  return state.accounts.find((account) => account.id === id);
}

function accountName(id) {
  return accountById(id)?.name || id;
}

function cashAccounts() {
  return state.accounts.filter((account) => account.kind === "cash");
}

function investmentAccounts() {
  return state.accounts.filter((account) => account.kind === "investment");
}

function totals() {
  const cash = cashAccounts().reduce((sum, account) => sum + Number(account.balance || 0), 0);
  const invested = investmentAccounts().reduce((sum, account) => sum + Number(account.balance || 0), 0);
  return { cash, invested, total: cash + invested };
}

function applyTransactionToAccounts(tx, direction = 1) {
  const account = accountById(tx.account);
  if (!account) return;
  const amount = Number(tx.amount || 0) * direction;
  if (tx.type === "income") account.balance = Number(account.balance || 0) + amount;
  if (tx.type === "expense") account.balance = Number(account.balance || 0) - amount;
  if (tx.type === "investment") {
    account.balance = Number(account.balance || 0) + amount;
    const bank = accountById("bank");
    if (bank) bank.balance = Number(bank.balance || 0) - amount;
  }
}

function syncProfileFromAccountSetup() {
  const bank = accountById("bank");
  const mf = accountById("mutual_funds");
  if (bank) bank.balance = Number(state.profile.currentBalance || 0);
  if (mf && Number(state.profile.currentInvested || 0) > 0) {
    const currentInvestmentTotal = investmentAccounts().reduce((sum, account) => sum + Number(account.balance || 0), 0);
    if (currentInvestmentTotal === 0) mf.balance = Number(state.profile.currentInvested || 0);
  }
}

function renderProfile() {
  profileFields.forEach((field) => {
    document.getElementById(field).value = state.profile[field] ?? 0;
  });
}

function renderMetrics() {
  const currentTotals = totals();
  const startOfMonth = today().slice(0, 7);
  const monthSpend = state.transactions
    .filter((tx) => tx.type === "expense" && tx.date.slice(0, 7) === startOfMonth)
    .reduce((sum, tx) => sum + Number(tx.amount), 0);

  document.getElementById("totalMoney").textContent = formatMoney(currentTotals.total);
  document.getElementById("cashTotal").textContent = formatMoney(currentTotals.cash);
  document.getElementById("investmentTotal").textContent = formatMoney(currentTotals.invested);
  document.getElementById("monthSpend").textContent = formatMoney(monthSpend);
}

function renderTransactionForm() {
  const type = document.getElementById("txType").value;
  const categorySelect = document.getElementById("txCategory");
  const accountSelect = document.getElementById("txAccount");
  categorySelect.innerHTML = categories[type].map((category) => `<option value="${category}">${category}</option>`).join("");

  const accounts = type === "investment" ? investmentAccounts() : state.accounts;
  accountSelect.innerHTML = accounts.map((account) => `<option value="${account.id}">${account.name}</option>`).join("");
}

function renderTransactions() {
  const tbody = document.getElementById("transactionRows");
  const rows = state.transactions
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tx) => `
      <tr>
        <td>${tx.date}</td>
        <td>${tx.type}</td>
        <td>${tx.category}</td>
        <td>${accountName(tx.account)}</td>
        <td>${formatMoney(tx.amount)}</td>
        <td>${tx.note || ""}</td>
        <td><button class="delete-btn" data-delete="${tx.id}" type="button">Delete</button></td>
      </tr>
    `);
  tbody.innerHTML = rows.join("") || `<tr><td colspan="7">No entries yet.</td></tr>`;
}

function renderAccounts() {
  const list = document.getElementById("accountList");
  list.innerHTML = state.accounts.map((account) => `
    <article class="account-card">
      <label>${account.name}
        <input data-account-balance="${account.id}" type="number" step="100" value="${Number(account.balance || 0)}">
      </label>
      <p class="muted">${account.kind}</p>
    </article>
  `).join("");
}

function bucketKey(date, mode) {
  const d = new Date(`${date}T00:00:00`);
  if (mode === "daily") return date;
  if (mode === "weekly") {
    const start = new Date(d);
    start.setDate(d.getDate() - d.getDay());
    return start.toISOString().slice(0, 10);
  }
  return date.slice(0, 7);
}

function groupedSeries(mode) {
  const sorted = state.transactions.slice().sort((a, b) => a.date.localeCompare(b.date));
  const grouped = new Map();
  let runningNetWorth = totals().total;
  sorted.slice().reverse().forEach((tx) => {
    if (tx.type === "income") runningNetWorth -= Number(tx.amount);
    if (tx.type === "expense") runningNetWorth += Number(tx.amount);
  });

  sorted.forEach((tx) => {
    const key = bucketKey(tx.date, mode);
    if (!grouped.has(key)) grouped.set(key, { label: key, income: 0, expense: 0, investment: 0, networth: runningNetWorth });
    const item = grouped.get(key);
    item[tx.type] += Number(tx.amount);
    if (tx.type === "income") runningNetWorth += Number(tx.amount);
    if (tx.type === "expense") runningNetWorth -= Number(tx.amount);
    item.networth = runningNetWorth;
  });

  if (grouped.size === 0) {
    const current = totals().total;
    grouped.set(today().slice(0, mode === "monthly" ? 7 : 10), { label: "Today", income: 0, expense: 0, investment: 0, networth: current });
  }
  return Array.from(grouped.values());
}

function categoryTotals(type) {
  const data = new Map();
  state.transactions.filter((tx) => tx.type === type).forEach((tx) => {
    data.set(tx.category, (data.get(tx.category) || 0) + Number(tx.amount));
  });
  return Array.from(data.entries()).map(([label, value]) => ({ label, value }));
}

function metricLabel(metric) {
  if (metric === "networth") return "Total money";
  if (metric === "income") return "Income";
  if (metric === "expense") return "Spend";
  if (metric === "investment") return "Investment";
  return metric;
}

function metricColor(metric) {
  return chartPalette[metric] || chartPalette.networth;
}

function drawLineChart(canvas, rows, metric, hoverIndex = null) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const pad = { top: 20, right: 24, bottom: 44, left: 74 };
  ctx.clearRect(0, 0, width, height);
  ctx.font = "13px system-ui";
  ctx.fillStyle = chartPalette.axisText;

  const values = rows.map((row) => row[metric]);
  const max = Math.max(...values, 1) * 1.12;
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - (value / max) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index),
    y: y(row[metric]),
    label: row.label,
    value: row[metric],
  }));

  ctx.strokeStyle = chartPalette.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const yy = y((max / 4) * i);
    ctx.beginPath();
    ctx.moveTo(pad.left, yy);
    ctx.lineTo(width - pad.right, yy);
    ctx.stroke();
    ctx.fillText(formatMoney((max / 4) * i), 8, yy + 4);
  }

  ctx.strokeStyle = metricColor(metric);
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();

  rows.forEach((row, index) => {
    if (index % Math.ceil(rows.length / 6 || 1) === 0 || index === rows.length - 1) {
      ctx.fillStyle = chartPalette.axisText;
      ctx.fillText(row.label, x(index) - 18, height - 16);
    }
  });

  if (hoverIndex !== null && points[hoverIndex]) {
    drawChartTooltip(ctx, width, points[hoverIndex], metric);
  }

  return points;
}

function drawChartTooltip(ctx, width, point, metric) {
  const title = point.label;
  const value = `${metricLabel(metric)}: ${formatMoney(point.value)}`;
  ctx.save();
  ctx.strokeStyle = chartPalette.guide;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(point.x, 20);
  ctx.lineTo(point.x, 316);
  ctx.stroke();

  ctx.fillStyle = metricColor(metric);
  ctx.beginPath();
  ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = "12px system-ui";
  const tooltipWidth = Math.max(ctx.measureText(title).width, ctx.measureText(value).width) + 22;
  const tooltipHeight = 48;
  const tooltipX = Math.min(Math.max(10, point.x + 12), width - tooltipWidth - 10);
  const tooltipY = Math.max(12, point.y - tooltipHeight - 12);
  ctx.fillStyle = "rgba(23, 33, 29, 0.94)";
  roundRect(ctx, tooltipX, tooltipY, tooltipWidth, tooltipHeight, 8);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(title, tooltipX + 11, tooltipY + 19);
  ctx.fillText(value, tooltipX + 11, tooltipY + 37);
  ctx.restore();
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawDonut(canvas, items) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const legendWidth = Math.min(210, width * 0.48);
  const chartLeft = legendWidth + 18;
  const chartWidth = Math.max(120, width - chartLeft - 12);
  const cx = chartLeft + chartWidth / 2;
  const cy = height / 2 + 8;
  const radius = Math.min(chartWidth, height - 42) * 0.36;
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const colors = chartPalette.slices;
  ctx.clearRect(0, 0, width, height);
  if (!total) {
    ctx.fillStyle = "#65736d";
    ctx.fillText("No data yet", cx - 30, cy);
    return;
  }
  let start = -Math.PI / 2;
  items.forEach((item, index) => {
    const angle = (item.value / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, start, start + angle);
    ctx.closePath();
    ctx.fillStyle = colors[index % colors.length];
    ctx.fill();
    start += angle;
  });
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.58, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = "12px system-ui";
  items.slice(0, 5).forEach((item, index) => {
    const legendY = 20 + index * 24;
    const label = fitCanvasText(ctx, `${item.label}: ${formatMoney(item.value)}`, legendWidth - 34);
    ctx.fillStyle = colors[index % colors.length];
    ctx.fillRect(12, legendY - 10, 10, 10);
    ctx.fillStyle = "#17211d";
    ctx.fillText(label, 28, legendY);
  });
}

function fitCanvasText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 4 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

function renderCharts() {
  const mode = document.getElementById("rangeMode").value;
  const metric = document.getElementById("chartMetric").value;
  const rows = groupedSeries(mode);
  mainChartState.rows = rows;
  mainChartState.metric = metric;
  mainChartState.hoverIndex = null;
  mainChartState.points = drawLineChart(document.getElementById("mainChart"), rows, metric);
  drawDonut(document.getElementById("expenseChart"), categoryTotals("expense"));
  drawDonut(document.getElementById("investmentChart"), categoryTotals("investment"));
}

function monthlyAverage(type) {
  const matching = state.transactions.filter((tx) => tx.type === type);
  if (!matching.length) return type === "income" ? Number(state.profile.monthlySalary || 0) : 0;
  const months = new Set(matching.map((tx) => tx.date.slice(0, 7)));
  return matching.reduce((sum, tx) => sum + Number(tx.amount), 0) / Math.max(months.size, 1);
}

function renderPredictions() {
  const tbody = document.getElementById("predictionRows");
  const periods = [1, 3, 5, 10];
  const currentTotals = totals();
  const baseIncome = Math.max(Number(state.profile.monthlySalary || 0), monthlyAverage("income"));
  const baseExpense = monthlyAverage("expense");
  const baseInvestment = monthlyAverage("investment");
  const salaryGrowth = Number(state.profile.salaryIncrementRate || 0) / 100;
  const expenseGrowth = Number(state.profile.expenseGrowthRate || state.profile.inflationRate || 0) / 100;
  const returnRate = Number(state.profile.investmentReturnRate || 0) / 100;

  tbody.innerHTML = periods.map((years) => {
    const monthlyIncome = baseIncome * Math.pow(1 + salaryGrowth, years);
    const monthlyExpense = baseExpense * Math.pow(1 + expenseGrowth, years);
    const monthlyInvestment = baseInvestment * Math.pow(1 + salaryGrowth, years);
    let cash = currentTotals.cash;
    let invested = currentTotals.invested;
    for (let i = 0; i < years; i += 1) {
      cash += (monthlyIncome - monthlyExpense - monthlyInvestment) * 12;
      invested = invested * (1 + returnRate) + monthlyInvestment * 12;
    }
    return `
      <tr>
        <td>${years} year${years > 1 ? "s" : ""}</td>
        <td>${formatMoney(monthlyIncome)}</td>
        <td>${formatMoney(monthlyExpense)}</td>
        <td>${formatMoney(monthlyInvestment)}</td>
        <td>${formatMoney(cash)}</td>
        <td>${formatMoney(invested)}</td>
        <td>${formatMoney(cash + invested)}</td>
      </tr>
    `;
  }).join("");
}

function renderAll() {
  renderProfile();
  renderMetrics();
  renderTransactionForm();
  renderTransactions();
  renderAccounts();
  renderCharts();
  renderPredictions();
}

function switchTab(tabName) {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === tabName);
  });
  if (tabName === "overview") renderCharts();
}

function nearestChartPoint(mouseX) {
  if (!mainChartState.points.length) return null;
  let nearestIndex = 0;
  let nearestDistance = Infinity;
  mainChartState.points.forEach((point, index) => {
    const distance = Math.abs(point.x - mouseX);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });
  return nearestDistance <= 34 ? nearestIndex : null;
}

function redrawMainChartWithHover(hoverIndex) {
  const canvas = document.getElementById("mainChart");
  mainChartState.hoverIndex = hoverIndex;
  mainChartState.points = drawLineChart(
    canvas,
    mainChartState.rows,
    mainChartState.metric,
    hoverIndex
  );
}

function bindEvents() {
  document.getElementById("txDate").value = today();
  document.getElementById("txType").addEventListener("change", renderTransactionForm);
  document.getElementById("rangeMode").addEventListener("change", renderCharts);
  document.getElementById("chartMetric").addEventListener("change", renderCharts);
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });
  document.getElementById("mainChart").addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const mouseX = (event.clientX - rect.left) * scaleX;
    const hoverIndex = nearestChartPoint(mouseX);
    canvas.style.cursor = hoverIndex === null ? "default" : "crosshair";
    if (hoverIndex !== mainChartState.hoverIndex) {
      redrawMainChartWithHover(hoverIndex);
    }
  });
  document.getElementById("mainChart").addEventListener("mouseleave", (event) => {
    event.currentTarget.style.cursor = "default";
    if (mainChartState.hoverIndex !== null) {
      redrawMainChartWithHover(null);
    }
  });

  document.getElementById("saveProfile").addEventListener("click", async () => {
    profileFields.forEach((field) => {
      state.profile[field] = Number(document.getElementById(field).value || 0);
    });
    syncProfileFromAccountSetup();
    await saveState();
    renderAll();
  });

  document.getElementById("saveAccounts").addEventListener("click", async () => {
    document.querySelectorAll("[data-account-balance]").forEach((input) => {
      const account = accountById(input.dataset.accountBalance);
      if (account) account.balance = Number(input.value || 0);
    });
    await saveState();
    renderAll();
  });

  document.getElementById("transactionForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const tx = {
      id: uid(),
      date: document.getElementById("txDate").value,
      type: document.getElementById("txType").value,
      category: document.getElementById("txCategory").value,
      account: document.getElementById("txAccount").value,
      amount: Number(document.getElementById("txAmount").value || 0),
      note: document.getElementById("txNote").value.trim(),
    };
    state.transactions.push(tx);
    applyTransactionToAccounts(tx, 1);
    await saveState();
    event.target.reset();
    document.getElementById("txDate").value = today();
    renderAll();
  });

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-delete]");
    if (!button) return;
    const tx = state.transactions.find((item) => item.id === button.dataset.delete);
    if (!tx) return;
    applyTransactionToAccounts(tx, -1);
    state.transactions = state.transactions.filter((item) => item.id !== tx.id);
    await saveState();
    renderAll();
  });

  document.getElementById("exportJson").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "money-tracker-data.json";
    anchor.click();
    URL.revokeObjectURL(url);
  });
}

bindEvents();
loadState();
