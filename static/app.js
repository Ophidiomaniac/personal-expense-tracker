const profileFields = [
  "currentBalance",
  "monthlySalary",
];

const categories = {
  income: ["Salary", "Family", "Gift", "Investment return", "Refund", "Other"],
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
  portfolioLogs: [],
};

let mainChartState = {
  rows: [],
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
  normalizeClientState();
  if (applyMaturedFDs()) await saveState();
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

function investmentAccounts() {
  return state.accounts.filter((account) => account.kind === "investment");
}

function bankAccount() {
  return accountById("bank");
}

function totals() {
  const bank = Number(bankAccount()?.balance || 0);
  const invested = investmentAccounts().reduce((sum, account) => sum + Number(account.balance || 0), 0);
  const returns = investmentAccounts().reduce((sum, account) => sum + Number(account.returns || 0), 0);
  return { bank, invested, returns, total: bank + invested };
}

function syncInvestmentBalance(account) {
  if (account.kind !== "investment") return;
  account.principal = Number(account.principal ?? account.balance ?? 0);
  account.returns = Number(account.returns || 0);
  account.returns = Math.max(account.returns, -account.principal);
  account.balance = account.principal + account.returns;
}

function normalizeClientState() {
  state.accounts = (state.accounts || []).filter((account) => account.id !== "cash");
  state.accounts.forEach((account) => {
    if (account.kind === "cash") account.kind = account.id === "bank" ? "bank" : "investment";
    syncInvestmentBalance(account);
  });
  state.portfolioLogs = state.portfolioLogs || [];
}

function applyTransactionToAccounts(tx, direction = 1) {
  const account = accountById(tx.account);
  if (!account) return;
  const amount = Number(tx.amount || 0) * direction;
  if (tx.type === "income") account.balance = Number(account.balance || 0) + amount;
  if (tx.type === "expense") account.balance = Number(account.balance || 0) - amount;
  if (tx.type === "investment") {
    account.principal = Number(account.principal || 0) + amount;
    syncInvestmentBalance(account);
    const bank = bankAccount();
    if (bank) bank.balance = Number(bank.balance || 0) - amount;
  }
}

function syncProfileFromAccountSetup() {
  const bank = bankAccount();
  if (bank) bank.balance = Number(state.profile.currentBalance || 0);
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
  document.getElementById("bankTotal").textContent = formatMoney(currentTotals.bank);
  document.getElementById("investmentTotal").textContent = formatMoney(currentTotals.invested);
  document.getElementById("returnTotal").textContent = formatMoney(currentTotals.returns);
  document.getElementById("monthSpend").textContent = formatMoney(monthSpend);
}

function renderTransactionForm() {
  const type = document.getElementById("txType").value;
  const categorySelect = document.getElementById("txCategory");
  const accountSelect = document.getElementById("txAccount");
  categorySelect.innerHTML = categories[type].map((category) => `<option value="${category}">${category}</option>`).join("");

  const accounts = type === "investment" ? investmentAccounts() : state.accounts.filter((account) => account.id === "bank");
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
      <h3>${account.name}</h3>
      ${account.kind === "investment" ? `
        <label>Invested principal
          <input data-account-principal="${account.id}" type="number" step="100" value="${Number(account.principal || 0)}">
        </label>
        <label>Current profit / loss
          <input data-account-returns="${account.id}" type="number" step="100" value="${Number(account.returns || 0)}">
        </label>
        ${account.id === "fd" ? `
          <label>Maturity date
            <input data-account-maturity="${account.id}" type="date" value="${account.maturityDate || ""}">
          </label>
        ` : ""}
        <p class="muted">Current value ${formatMoney(account.balance || 0)}</p>
      ` : `
        <label>Balance
          <input data-account-balance="${account.id}" type="number" step="100" value="${Number(account.balance || 0)}">
        </label>
        <p class="muted">Bank account</p>
      `}
    </article>
  `).join("");
}

function renderPortfolioLogs() {
  const tbody = document.getElementById("portfolioLogRows");
  const rows = (state.portfolioLogs || [])
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((log) => `
      <tr>
        <td>${log.date}</td>
        <td>${log.type === "return" ? "Current return" : log.type === "sale" ? "Sale" : "FD maturity"}</td>
        <td>${accountName(log.account)}</td>
        <td>${formatMoney(log.amount)}</td>
        <td>${formatMoney(log.profit || 0)}</td>
        <td>${log.note || ""}</td>
      </tr>
    `);
  tbody.innerHTML = rows.join("") || `<tr><td colspan="6">No return or sale logs yet.</td></tr>`;
}

function applyMaturedFDs() {
  const fd = accountById("fd");
  const bank = bankAccount();
  if (!fd || !bank || !fd.maturityDate || fd.matured) return false;
  if (fd.maturityDate > today()) return false;
  const maturityAmount = Number(fd.balance || 0);
  if (maturityAmount <= 0) return false;
  bank.balance = Number(bank.balance || 0) + maturityAmount;
  fd.principal = 0;
  fd.returns = 0;
  fd.balance = 0;
  fd.matured = true;
  state.portfolioLogs.push({
    id: uid(),
    date: today(),
    type: "fd_maturity",
    account: "fd",
    amount: maturityAmount,
    profit: 0,
    note: "FD matured and moved to bank",
  });
  return true;
}

function logCurrentReturn(event) {
  event.preventDefault();
  const account = accountById(document.getElementById("returnAccount").value);
  if (!account) return;
  const currentReturn = Number(document.getElementById("returnAmount").value || 0);
  account.returns = currentReturn;
  syncInvestmentBalance(account);
  state.portfolioLogs.push({
    id: uid(),
    date: document.getElementById("returnDate").value,
    type: "return",
    account: account.id,
    amount: account.balance,
    profit: currentReturn,
    note: document.getElementById("returnNote").value.trim(),
  });
  saveState().then(() => {
    event.target.reset();
    document.getElementById("returnDate").value = today();
    renderAll();
  });
}

function logStockSale(event) {
  event.preventDefault();
  const account = accountById(document.getElementById("sellAccount").value);
  const bank = bankAccount();
  if (!account || !bank) return;
  const saleAmount = Number(document.getElementById("sellAmount").value || 0);
  const bookedProfit = Number(document.getElementById("sellProfit").value || 0);
  const principalReduction = saleAmount - bookedProfit;
  account.principal = Math.max(0, Number(account.principal || 0) - principalReduction);
  account.returns = Number(account.returns || 0) - bookedProfit;
  if (Math.abs(account.returns) < 1) account.returns = 0;
  syncInvestmentBalance(account);
  bank.balance = Number(bank.balance || 0) + saleAmount;
  state.portfolioLogs.push({
    id: uid(),
    date: document.getElementById("sellDate").value,
    type: "sale",
    account: account.id,
    amount: saleAmount,
    profit: bookedProfit,
    note: document.getElementById("sellNote").value.trim(),
  });
  saveState().then(() => {
    event.target.reset();
    document.getElementById("sellDate").value = today();
    renderAll();
  });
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

const chartSeries = [
  { key: "networth", label: "Total money", color: chartPalette.networth },
  { key: "income", label: "Income", color: chartPalette.income },
  { key: "expense", label: "Spend", color: chartPalette.expense },
  { key: "investment", label: "Investment", color: chartPalette.investment },
];

function drawLineChart(canvas, rows, hoverIndex = null) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const pad = { top: 36, right: 24, bottom: 44, left: 74 };
  ctx.clearRect(0, 0, width, height);
  ctx.font = "13px system-ui";
  ctx.fillStyle = chartPalette.axisText;

  const values = rows.flatMap((row) => chartSeries.map((series) => row[series.key]));
  const max = Math.max(...values, 1) * 1.12;
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - (value / max) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index),
    y: y(row.networth),
    label: row.label,
    values: Object.fromEntries(chartSeries.map((series) => [series.key, row[series.key]])),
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

  chartSeries.forEach((series) => {
    ctx.strokeStyle = series.color;
    ctx.lineWidth = series.key === "networth" ? 3.5 : 2.7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    rows.forEach((row, index) => {
      const xx = x(index);
      const yy = y(row[series.key]);
      if (index === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    });
    ctx.stroke();
  });

  rows.forEach((row, index) => {
    if (index % Math.ceil(rows.length / 6 || 1) === 0 || index === rows.length - 1) {
      ctx.fillStyle = chartPalette.axisText;
      ctx.fillText(row.label, x(index) - 18, height - 16);
    }
  });

  if (hoverIndex !== null && points[hoverIndex]) {
    drawChartTooltip(ctx, width, points[hoverIndex], y);
  }

  drawChartLegend(ctx);

  return points;
}

function drawChartLegend(ctx) {
  ctx.font = "12px system-ui";
  let x = 78;
  chartSeries.forEach((series) => {
    ctx.fillStyle = series.color;
    ctx.fillRect(x, 14, 10, 10);
    ctx.fillStyle = chartPalette.axisText;
    ctx.fillText(series.label, x + 16, 24);
    x += ctx.measureText(series.label).width + 42;
  });
}

function drawChartTooltip(ctx, width, point, y) {
  const title = point.label;
  const lines = chartSeries.map((series) => ({
    label: series.label,
    color: series.color,
    value: point.values[series.key],
  }));
  ctx.save();
  ctx.strokeStyle = chartPalette.guide;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(point.x, 36);
  ctx.lineTo(point.x, 316);
  ctx.stroke();

  lines.forEach((line) => {
    ctx.fillStyle = line.color;
    ctx.beginPath();
    ctx.arc(point.x, y(line.value), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  ctx.font = "12px system-ui";
  const tooltipWidth = Math.max(...[title, ...lines.map((line) => `${line.label}: ${formatMoney(line.value)}`)].map((text) => ctx.measureText(text).width)) + 28;
  const tooltipHeight = 28 + lines.length * 18;
  const tooltipX = Math.min(Math.max(10, point.x + 12), width - tooltipWidth - 10);
  const tooltipY = Math.max(12, point.y - tooltipHeight - 12);
  ctx.fillStyle = "rgba(23, 33, 29, 0.94)";
  roundRect(ctx, tooltipX, tooltipY, tooltipWidth, tooltipHeight, 8);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(title, tooltipX + 11, tooltipY + 19);
  lines.forEach((line, index) => {
    const lineY = tooltipY + 39 + index * 18;
    ctx.fillStyle = line.color;
    ctx.fillRect(tooltipX + 11, lineY - 9, 8, 8);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`${line.label}: ${formatMoney(line.value)}`, tooltipX + 25, lineY);
  });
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
  const rows = groupedSeries(mode);
  mainChartState.rows = rows;
  mainChartState.hoverIndex = null;
  mainChartState.points = drawLineChart(document.getElementById("mainChart"), rows);
  drawDonut(document.getElementById("expenseChart"), categoryTotals("expense"));
  drawDonut(document.getElementById("investmentChart"), categoryTotals("investment"));
}

function renderAll() {
  renderProfile();
  renderMetrics();
  renderTransactionForm();
  renderTransactions();
  renderAccounts();
  renderCharts();
  renderPortfolioLogs();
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
    hoverIndex
  );
}

function bindEvents() {
  document.getElementById("txDate").value = today();
  document.getElementById("returnDate").value = today();
  document.getElementById("sellDate").value = today();
  document.getElementById("txType").addEventListener("change", renderTransactionForm);
  document.getElementById("rangeMode").addEventListener("change", renderCharts);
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
    document.querySelectorAll("[data-account-principal]").forEach((input) => {
      const account = accountById(input.dataset.accountPrincipal);
      if (account) account.principal = Number(input.value || 0);
    });
    document.querySelectorAll("[data-account-returns]").forEach((input) => {
      const account = accountById(input.dataset.accountReturns);
      if (account) account.returns = Number(input.value || 0);
    });
    document.querySelectorAll("[data-account-maturity]").forEach((input) => {
      const account = accountById(input.dataset.accountMaturity);
      if (account) {
        account.maturityDate = input.value;
        account.matured = false;
      }
    });
    state.accounts.forEach(syncInvestmentBalance);
    applyMaturedFDs();
    await saveState();
    renderAll();
  });

  document.getElementById("returnForm").addEventListener("submit", logCurrentReturn);
  document.getElementById("sellForm").addEventListener("submit", logStockSale);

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
