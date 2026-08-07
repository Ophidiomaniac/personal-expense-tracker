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
  grid: "rgba(148, 163, 184, 0.24)",
  axisText: "rgba(203, 213, 225, 0.78)",
  networth: "rgba(96, 165, 250, 0.92)",
  income: "rgba(52, 211, 153, 0.9)",
  expense: "rgba(248, 113, 113, 0.9)",
  investment: "rgba(168, 85, 247, 0.86)",
  tooltip: "rgba(15, 23, 42, 0.96)",
  guide: "rgba(148, 163, 184, 0.35)",
  sliceBorder: "rgba(15, 23, 42, 0.86)",
  donutHole: "#111827",
  labelText: "rgba(226, 232, 240, 0.9)",
  slices: [
    "rgba(45, 212, 191, 0.9)",
    "rgba(96, 165, 250, 0.9)",
    "rgba(251, 146, 60, 0.9)",
    "rgba(192, 132, 252, 0.9)",
    "rgba(244, 114, 182, 0.9)",
    "rgba(74, 222, 128, 0.9)",
    "rgba(250, 204, 21, 0.9)",
    "rgba(34, 211, 238, 0.9)",
    "rgba(248, 113, 113, 0.9)",
    "rgba(129, 140, 248, 0.9)",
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

let returnChartState = {
  rows: [],
  points: [],
  hoverIndex: null,
};

let expenseChartState = {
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

function formatCompactMoney(value) {
  const amount = Math.round(Number(value) || 0);
  const abs = Math.abs(amount);
  if (abs >= 1000000) return `₹${(amount / 1000000).toFixed(abs >= 10000000 ? 1 : 2)}m`;
  if (abs >= 100000) return `₹${Math.round(amount / 1000)}k`;
  return formatMoney(amount);
}

function localIsoDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function today() {
  return localIsoDate(new Date());
}

function latestLoggedDate() {
  const dates = [
    ...(state.transactions || []).map((item) => item.date),
    ...(state.portfolioLogs || []).map((item) => item.date),
  ].filter(Boolean).sort();
  return dates.length ? dates[dates.length - 1] : today();
}

function anchorDate() {
  const dates = [today(), latestLoggedDate()].sort();
  return dates[dates.length - 1];
}

async function loadState() {
  const response = await fetch("/api/state");
  if (!response.ok) {
    window.location.href = "/login";
    return;
  }
  state = await response.json();
  normalizeClientState();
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
    delete account.maturityDate;
    delete account.matured;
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
  const startOfMonth = anchorDate().slice(0, 7);
  const monthSpend = state.transactions
    .filter((tx) => tx.type === "expense" && tx.date.slice(0, 7) === startOfMonth)
    .reduce((sum, tx) => sum + Number(tx.amount), 0);

  document.getElementById("totalMoney").textContent = formatMoney(currentTotals.total);
  document.getElementById("bankTotal").textContent = formatMoney(currentTotals.bank);
  document.getElementById("investmentTotal").textContent = formatMoney(currentTotals.invested);
  document.getElementById("returnTotal").textContent = formatMoney(currentTotals.returns);
  document.getElementById("monthSpend").textContent = formatMoney(monthSpend);
  const expenseTabSpend = document.getElementById("expenseTabMonthSpend");
  if (expenseTabSpend) expenseTabSpend.textContent = `Current month ${formatMoney(monthSpend)}`;
}

function renderTransactionForm() {
  const type = document.getElementById("txType").value;
  const categorySelect = document.getElementById("txCategory");
  const accountSelect = document.getElementById("txAccount");
  categorySelect.innerHTML = categories[type].map((category) => `<option value="${category}">${category}</option>`).join("");

  const accounts = type === "investment" ? investmentAccounts() : state.accounts.filter((account) => account.id === "bank");
  accountSelect.innerHTML = accounts.map((account) => `<option value="${account.id}">${account.name}</option>`).join("");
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
        <td>${portfolioLogLabel(log.type)}</td>
        <td>${accountName(log.account)}</td>
        <td>${formatMoney(log.amount)}</td>
        <td>${formatMoney(log.profit || 0)}</td>
        <td>${log.note || ""}</td>
      </tr>
    `);
  tbody.innerHTML = rows.join("") || `<tr><td colspan="6">No return or sale logs yet.</td></tr>`;
}

function portfolioLogLabel(type) {
  return {
    return: "Current return",
    sale: "Sale",
    maturity: "Maturity",
    fd_payout: "FD monthly payout",
  }[type] || "Portfolio log";
}

function realizedReturnsFor(accountId) {
  return (state.portfolioLogs || [])
    .filter((log) => log.account === accountId && ["maturity", "fd_payout"].includes(log.type))
    .reduce((sum, log) => sum + Number(log.profit || 0), 0);
}

function renderInvestmentReturnCards() {
  const container = document.getElementById("investmentReturnCards");
  if (!container) return;
  container.innerHTML = investmentAccounts().map((account) => {
    const principal = Number(account.principal || 0);
    const currentReturn = Number(account.returns || 0);
    const realized = realizedReturnsFor(account.id);
    const totalReturn = currentReturn + realized;
    const returnPercent = principal ? (totalReturn / principal) * 100 : 0;
    return `
      <article class="return-card">
        <h3>${account.name}</h3>
        <p><span>Principal</span><strong>${formatMoney(principal)}</strong></p>
        <p><span>Returns</span><strong>${formatMoney(totalReturn)}</strong></p>
        <p><span>Return %</span><strong>${returnPercent.toFixed(2)}%</strong></p>
        <p><span>Final value</span><strong>${formatMoney(principal + totalReturn)}</strong></p>
      </article>
    `;
  }).join("");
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

function logMaturity(event) {
  event.preventDefault();
  const account = accountById(document.getElementById("maturityAccount").value);
  const bank = bankAccount();
  if (!account || !bank) return;
  const principal = Number(document.getElementById("maturityPrincipal").value || 0);
  const returnAmount = Number(document.getElementById("maturityReturn").value || 0);
  const date = document.getElementById("maturityDate").value;
  account.principal = Math.max(0, Number(account.principal || 0) - principal);
  syncInvestmentBalance(account);
  bank.balance = Number(bank.balance || 0) + principal + returnAmount;
  state.portfolioLogs.push({
    id: uid(),
    date,
    type: "maturity",
    account: account.id,
    amount: principal,
    profit: returnAmount,
    note: document.getElementById("maturityNote").value.trim(),
  });
  if (returnAmount > 0) {
    state.transactions.push({
      id: uid(),
      date,
      type: "income",
      category: "Investment return",
      account: "bank",
      amount: returnAmount,
      note: `Return from ${account.name} maturity`,
    });
  }
  saveState().then(() => {
    event.target.reset();
    document.getElementById("maturityDate").value = today();
    renderAll();
  });
}

function logFdPayout(event) {
  event.preventDefault();
  const account = accountById(document.getElementById("fdPayoutAccount").value);
  const bank = bankAccount();
  if (!account || !bank) return;
  const payout = Number(document.getElementById("fdPayoutAmount").value || 0);
  const date = document.getElementById("fdPayoutDate").value;
  bank.balance = Number(bank.balance || 0) + payout;
  state.portfolioLogs.push({
    id: uid(),
    date,
    type: "fd_payout",
    account: account.id,
    amount: payout,
    profit: payout,
    note: document.getElementById("fdPayoutNote").value.trim(),
  });
  state.transactions.push({
    id: uid(),
    date,
    type: "income",
    category: "Investment return",
    account: "bank",
    amount: payout,
    note: `Monthly payout from ${account.name}`,
  });
  saveState().then(() => {
    event.target.reset();
    document.getElementById("fdPayoutDate").value = today();
    renderAll();
  });
}

function bucketKey(date, mode) {
  const d = new Date(`${date}T00:00:00`);
  if (mode === "daily") return date;
  if (mode === "weekly") {
    const start = new Date(d);
    start.setDate(d.getDate() - d.getDay());
    return localIsoDate(start);
  }
  if (mode === "monthly") return date.slice(0, 7);
  return date.slice(0, 4);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addMonths(date, months) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

function formatDateKey(date, mode) {
  const iso = localIsoDate(date);
  return bucketKey(iso, mode);
}

function currentBucketDate(mode) {
  const date = new Date(`${anchorDate()}T00:00:00`);
  if (mode === "weekly") date.setDate(date.getDate() - date.getDay());
  if (mode === "monthly") date.setDate(1);
  if (mode === "yearly") {
    date.setMonth(0);
    date.setDate(1);
  }
  return date;
}

function bucketKeys(mode, count) {
  const keys = [];
  const end = currentBucketDate(mode);
  for (let i = count - 1; i >= 0; i -= 1) {
    let date;
    if (mode === "daily") date = addDays(end, -i);
    if (mode === "weekly") date = addDays(end, -i * 7);
    if (mode === "monthly") date = addMonths(end, -i);
    if (mode === "yearly") date = addMonths(end, -i * 12);
    keys.push(formatDateKey(date, mode));
  }
  return keys;
}

function pointCountFrom(id, fallback = 7) {
  const input = document.getElementById(id);
  const value = Number(input?.value || fallback);
  const normalized = Math.min(24, Math.max(1, value));
  if (input && Number(input.value) !== normalized) input.value = normalized;
  return normalized;
}

function pointCount() {
  return pointCountFrom("pointCount");
}

function selectedKeys(mode, count) {
  return new Set(bucketKeys(mode, count));
}

function compactDateLabel(label, mode) {
  let dateText = label;
  if (mode === "monthly") dateText = `${label}-01`;
  if (mode === "yearly") dateText = `${label}-01-01`;
  const parsed = new Date(`${dateText}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return label;
  return [
    String(parsed.getDate()).padStart(2, "0"),
    String(parsed.getMonth() + 1).padStart(2, "0"),
    String(parsed.getFullYear()).slice(-2),
  ].join("/");
}

function chartDateLabel(label, mode) {
  return label === bucketKey(anchorDate(), mode) ? compactDateLabel(anchorDate(), "daily") : compactDateLabel(label, mode);
}

function drawDateLabel(ctx, label, mode, x, y) {
  ctx.save();
  ctx.translate(x - 8, y);
  ctx.rotate(-Math.PI / 4);
  ctx.fillText(chartDateLabel(label, mode), 0, 0);
  ctx.restore();
}

function groupedSeries(mode, count = pointCount()) {
  const baselineReturns = returnBaselines();
  let bank = Number(bankAccount()?.balance || 0);
  const accountState = Object.fromEntries(investmentAccounts().map((account) => [
    account.id,
    {
      principal: Number(account.principal || 0),
      returns: baselineReturns[account.id] || 0,
    },
  ]));

  state.transactions.forEach((tx) => {
    const amount = Number(tx.amount || 0);
    if (tx.type === "income") bank -= amount;
    if (tx.type === "expense") bank += amount;
    if (tx.type === "investment") {
      bank += amount;
      if (accountState[tx.account]) accountState[tx.account].principal -= amount;
    }
  });
  (state.portfolioLogs || []).forEach((log) => {
    const amount = Number(log.amount || 0);
    const profit = Number(log.profit || 0);
    if (log.type === "sale") {
      bank -= amount;
      if (accountState[log.account]) {
        accountState[log.account].principal += amount - profit;
        accountState[log.account].returns += profit;
      }
    }
    if (log.type === "maturity") {
      bank -= amount;
      if (accountState[log.account]) accountState[log.account].principal += amount;
    }
  });

  const events = [];
  state.transactions.forEach((tx) => events.push({ ...tx, source: "transaction" }));
  (state.portfolioLogs || []).forEach((log) => events.push({ ...log, source: "portfolio" }));
  const sorted = events.sort((a, b) => a.date.localeCompare(b.date));
  const grouped = new Map();
  let income = 0;
  let expense = 0;
  const seededReturnAccounts = new Set();
  let totalPrincipal = () => Object.values(accountState).reduce((sum, account) => sum + Math.max(0, account.principal), 0);
  let totalReturns = () => Object.values(accountState).reduce((sum, account) => sum + account.returns, 0);

  sorted.forEach((event) => {
    const key = bucketKey(event.date, mode);
    const amount = Number(event.amount || 0);
    const profit = Number(event.profit || 0);
    if (event.source === "transaction" && event.type === "income") {
      income += amount;
      bank += amount;
    }
    if (event.source === "transaction" && event.type === "expense") {
      expense += amount;
      bank -= amount;
    }
    if (event.source === "transaction" && event.type === "investment") {
      bank -= amount;
      if (accountState[event.account]) {
        accountState[event.account].principal += amount;
        if (!seededReturnAccounts.has(event.account)) {
          accountState[event.account].returns = baselineReturns[event.account] || 0;
          seededReturnAccounts.add(event.account);
        }
      }
    }
    if (event.source === "portfolio" && event.type === "return" && accountState[event.account]) {
      accountState[event.account].returns = (baselineReturns[event.account] || 0) + profit;
    }
    if (event.source === "portfolio" && event.type === "sale" && accountState[event.account]) {
      accountState[event.account].principal = Math.max(0, accountState[event.account].principal - (amount - profit));
      accountState[event.account].returns -= profit;
      bank += amount;
    }
    if (event.source === "portfolio" && event.type === "maturity" && accountState[event.account]) {
      accountState[event.account].principal = Math.max(0, accountState[event.account].principal - amount);
      bank += amount;
    }
    const investment = totalPrincipal();
    grouped.set(key, { label: key, bank, income, expense, investment, networth: bank + investment + totalReturns() });
  });

  if (grouped.size === 0) {
    const current = totals().total;
    grouped.set(today().slice(0, mode === "monthly" ? 7 : 10), { label: "Today", bank: totals().bank, income: 0, expense: 0, investment: 0, networth: current });
  }
  const keys = bucketKeys(mode, count);
  let last = latestSnapshotBefore(grouped, keys[0]) || { bank: totals().bank, income: 0, expense: 0, investment: 0, networth: totals().total };
  return keys.map((key) => {
    if (grouped.has(key)) last = grouped.get(key);
    return { ...last, label: key };
  });
}

function categoryTotals(type, mode = null, count = null) {
  const keys = mode && count ? selectedKeys(mode, count) : null;
  const data = new Map();
  state.transactions.filter((tx) => {
    if (tx.type !== type) return false;
    if (!keys) return true;
    return keys.has(bucketKey(tx.date, mode));
  }).forEach((tx) => {
    data.set(tx.category, (data.get(tx.category) || 0) + Number(tx.amount));
  });
  return Array.from(data.entries()).map(([label, value]) => ({ label, value }));
}

function currentMonthCategoryTotals(type) {
  const month = anchorDate().slice(0, 7);
  const data = new Map();
  state.transactions.filter((tx) => tx.type === type && tx.date.slice(0, 7) === month).forEach((tx) => {
    data.set(tx.category, (data.get(tx.category) || 0) + Number(tx.amount));
  });
  return Array.from(data.entries()).map(([label, value]) => ({ label, value }));
}

function returnBaselines() {
  const latestLoggedReturn = {};
  (state.portfolioLogs || [])
    .filter((log) => log.type === "return")
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((log) => {
      latestLoggedReturn[log.account] = Number(log.profit || 0);
    });

  return Object.fromEntries(investmentAccounts().map((account) => [
    account.id,
    Number(account.returns || 0) - Number(latestLoggedReturn[account.id] || 0),
  ]));
}

function activeInvestmentIds() {
  const selected = Array.from(document.querySelectorAll(".investment-toggle:checked")).map((input) => input.value);
  return selected.length ? selected : investmentAccounts().map((account) => account.id);
}

function investmentValueSeries(selectedIds, mode, count = pointCount()) {
  const accountIds = investmentAccounts().map((account) => account.id);
  const selectedSet = new Set(selectedIds);
  const baselineReturns = returnBaselines();
  const accountState = Object.fromEntries(investmentAccounts().map((account) => [
    account.id,
    {
      principal: Number(account.principal || 0),
      returns: baselineReturns[account.id] || 0,
      realizedReturns: 0,
    },
  ]));
  const events = [];

  state.transactions.forEach((tx) => {
    if (tx.type === "investment" && accountState[tx.account]) {
      events.push({ date: tx.date, type: "investment", account: tx.account, amount: Number(tx.amount || 0), profit: 0 });
    }
  });
  (state.portfolioLogs || []).forEach((log) => {
    if (accountState[log.account]) {
      events.push({ date: log.date, type: log.type, account: log.account, amount: Number(log.amount || 0), profit: Number(log.profit || 0) });
    }
  });

  events.sort((a, b) => a.date.localeCompare(b.date));
  events.forEach((event) => {
    const account = accountState[event.account];
    if (!account) return;
    if (event.type === "investment") account.principal -= event.amount;
    if (event.type === "sale") {
      account.principal += event.amount - event.profit;
      account.returns += event.profit;
    }
    if (event.type === "maturity") account.principal += event.amount;
  });

  const grouped = new Map();

  events.forEach((event) => {
    const account = accountState[event.account];
    if (event.type === "investment") account.principal += event.amount;
    if (event.type === "return") account.returns = (baselineReturns[event.account] || 0) + event.profit;
    if (event.type === "sale") {
      account.principal = Math.max(0, account.principal - (event.amount - event.profit));
      account.returns -= event.profit;
      account.returns = Math.max(account.returns, -account.principal);
    }
    if (event.type === "maturity") {
      account.principal = Math.max(0, account.principal - event.amount);
      account.realizedReturns += event.profit;
    }
    if (event.type === "fd_payout") account.realizedReturns += event.profit;
    const snapshot = accountIds.filter((id) => selectedSet.has(id)).reduce((sum, id) => {
      const item = accountState[id] || { principal: 0, returns: 0, realizedReturns: 0 };
      sum.principal += item.principal;
      sum.returns += item.returns + item.realizedReturns;
      return sum;
    }, { principal: 0, returns: 0 });
    const key = bucketKey(event.date, mode);
    grouped.set(key, {
      label: key,
      principal: snapshot.principal,
      returns: snapshot.returns,
      final: snapshot.principal + snapshot.returns,
    });
  });

  if (!grouped.size) {
    const snapshot = accountIds.filter((id) => selectedSet.has(id)).reduce((sum, id) => {
      const account = accountById(id);
      sum.principal += Number(account?.principal || 0);
      sum.returns += Number(account?.returns || 0);
      return sum;
    }, { principal: 0, returns: 0 });
    const key = bucketKey(today(), mode);
    grouped.set(key, {
      label: key,
      principal: snapshot.principal,
      returns: snapshot.returns,
      final: snapshot.principal + snapshot.returns,
    });
  }

  const keys = bucketKeys(mode, count);
  let last = latestSnapshotBefore(grouped, keys[0]) || { principal: 0, returns: 0, final: 0 };
  return keys.map((key) => {
    if (grouped.has(key)) last = grouped.get(key);
    return { ...last, label: key };
  });
}

function expenseTrendRows(mode, count, cumulative) {
  const keys = bucketKeys(mode, count);
  const grouped = new Map(keys.map((key) => [key, 0]));
  state.transactions
    .filter((tx) => tx.type === "expense")
    .forEach((tx) => {
      const key = bucketKey(tx.date, mode);
      if (grouped.has(key)) grouped.set(key, grouped.get(key) + Number(tx.amount || 0));
    });

  let running = 0;
  return keys.map((key) => {
    const amount = grouped.get(key) || 0;
    running += amount;
    return { label: key, amount, expense: cumulative ? running : amount };
  });
}

function latestSnapshotBefore(grouped, firstKey) {
  const rows = Array.from(grouped.values())
    .filter((row) => row.label < firstKey)
    .sort((a, b) => a.label.localeCompare(b.label));
  return rows[rows.length - 1];
}

const chartSeries = [
  { key: "networth", label: "Total money", color: chartPalette.networth },
  { key: "bank", label: "Bank balance", color: "rgba(34, 211, 238, 0.88)" },
  { key: "income", label: "Income", color: chartPalette.income },
  { key: "expense", label: "Spend", color: chartPalette.expense },
  { key: "investment", label: "Investment", color: chartPalette.investment },
];

function activeChartSeries() {
  const selected = Array.from(document.querySelectorAll(".series-toggle:checked")).map((input) => input.value);
  return chartSeries.filter((series) => selected.includes(series.key));
}

function drawLineChart(canvas, rows, hoverIndex = null, mode = "daily") {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const pad = { top: 36, right: 36, bottom: 64, left: 74 };
  ctx.clearRect(0, 0, width, height);
  ctx.font = "13px system-ui";
  ctx.fillStyle = chartPalette.axisText;

  const seriesToDraw = activeChartSeries().length ? activeChartSeries() : chartSeries;
  const values = rows.flatMap((row) => seriesToDraw.map((series) => row[series.key]));
  const max = Math.max(...values, 1) * 1.12;
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - (value / max) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index),
    y: y(row.networth),
    label: chartDateLabel(row.label, mode),
    values: Object.fromEntries(seriesToDraw.map((series) => [series.key, row[series.key]])),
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

  seriesToDraw.forEach((series) => {
    ctx.strokeStyle = series.color;
    ctx.lineWidth = series.key === "networth" ? 2.2 : 1.7;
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
      ctx.font = "10px system-ui";
      drawDateLabel(ctx, row.label, mode, x(index), height - 22);
    }
  });

  if (hoverIndex !== null && points[hoverIndex]) {
    drawChartTooltip(ctx, width, points[hoverIndex], y, seriesToDraw);
  }

  drawChartLegend(ctx, seriesToDraw);

  return points;
}

function drawChartLegend(ctx, seriesToDraw) {
  ctx.font = "12px system-ui";
  let x = 78;
  seriesToDraw.forEach((series) => {
    ctx.fillStyle = series.color;
    ctx.fillRect(x, 14, 10, 10);
    ctx.fillStyle = chartPalette.axisText;
    ctx.fillText(series.label, x + 16, 24);
    x += ctx.measureText(series.label).width + 42;
  });
}

function drawChartTooltip(ctx, width, point, y, seriesToDraw) {
  const title = point.label;
  const lines = seriesToDraw.map((series) => ({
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

function drawDonut(canvas, items, options = {}) {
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
    ctx.strokeStyle = chartPalette.sliceBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    start += angle;
  });
  ctx.fillStyle = chartPalette.donutHole;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = chartPalette.sliceBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = "12px system-ui";
  items.slice(0, 5).forEach((item, index) => {
    const legendY = 20 + index * 24;
    const percent = total ? (item.value / total) * 100 : 0;
    const amount = options.compactAmounts ? formatCompactMoney(item.value) : formatMoney(item.value);
    const label = fitCanvasText(ctx, `${item.label}: ${amount} (${percent.toFixed(1)}%)`, legendWidth - 34);
    ctx.fillStyle = colors[index % colors.length];
    ctx.fillRect(12, legendY - 10, 10, 10);
    ctx.fillStyle = chartPalette.labelText;
    ctx.fillText(label, 28, legendY);
  });
}

const returnSeries = [
  { key: "principal", label: "Invested amount", color: chartPalette.investment, dashed: true },
  { key: "returns", label: "Profit / loss", color: chartPalette.income },
  { key: "final", label: "Final amount", color: chartPalette.networth },
];

function drawReturnChart(canvas, rows, hoverIndex = null, mode = "daily") {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const pad = { top: 36, right: 36, bottom: 64, left: 74 };
  ctx.clearRect(0, 0, width, height);
  ctx.font = "13px system-ui";

  const values = rows.flatMap((row) => returnSeries.map((series) => row[series.key]));
  const max = Math.max(...values, 1) * 1.12;
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1);
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - ((value - min) / span) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index),
    y: y(row.final),
    label: chartDateLabel(row.label, mode),
    values: Object.fromEntries(returnSeries.map((series) => [series.key, row[series.key]])),
  }));

  ctx.strokeStyle = chartPalette.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const value = min + (span / 4) * i;
    const yy = y(value);
    ctx.beginPath();
    ctx.moveTo(pad.left, yy);
    ctx.lineTo(width - pad.right, yy);
    ctx.stroke();
    ctx.fillStyle = chartPalette.axisText;
    ctx.fillText(formatMoney(value), 8, yy + 4);
  }

  returnSeries.forEach((series) => {
    ctx.strokeStyle = series.color;
    ctx.lineWidth = series.key === "final" ? 2.2 : 1.7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash(series.dashed ? [8, 7] : []);
    ctx.beginPath();
    rows.forEach((row, index) => {
      const xx = x(index);
      const yy = y(row[series.key]);
      if (index === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  });

  rows.forEach((row, index) => {
    if (index % Math.ceil(rows.length / 6 || 1) === 0 || index === rows.length - 1) {
      ctx.fillStyle = chartPalette.axisText;
      ctx.font = "10px system-ui";
      drawDateLabel(ctx, row.label, mode, x(index), height - 22);
    }
  });

  ctx.font = "12px system-ui";
  let legendX = 78;
  returnSeries.forEach((series) => {
    ctx.fillStyle = series.color;
    if (series.dashed) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = series.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(legendX, 19);
      ctx.lineTo(legendX + 16, 19);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillRect(legendX, 14, 10, 10);
    }
    ctx.fillStyle = chartPalette.axisText;
    ctx.fillText(series.label, legendX + 22, 24);
    legendX += ctx.measureText(series.label).width + 42;
  });

  if (hoverIndex !== null && points[hoverIndex]) {
    drawChartTooltip(ctx, width, points[hoverIndex], y, returnSeries);
  }

  return points;
}

const expenseSeries = [
  { key: "expense", label: "Spend", color: chartPalette.expense },
];

function drawExpenseTrendChart(canvas, rows, hoverIndex = null, mode = "daily") {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const pad = { top: 34, right: 36, bottom: 64, left: 74 };
  ctx.clearRect(0, 0, width, height);
  ctx.font = "13px system-ui";

  const values = rows.map((row) => row.expense);
  const max = Math.max(...values, 1) * 1.12;
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - (value / max) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index),
    y: y(row.expense),
    label: chartDateLabel(row.label, mode),
    values: { expense: row.expense },
  }));

  ctx.strokeStyle = chartPalette.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const value = (max / 4) * i;
    const yy = y(value);
    ctx.beginPath();
    ctx.moveTo(pad.left, yy);
    ctx.lineTo(width - pad.right, yy);
    ctx.stroke();
    ctx.fillStyle = chartPalette.axisText;
    ctx.fillText(formatMoney(value), 8, yy + 4);
  }

  ctx.strokeStyle = chartPalette.expense;
  ctx.lineWidth = 1.9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  rows.forEach((row, index) => {
    const xx = x(index);
    const yy = y(row.expense);
    if (index === 0) ctx.moveTo(xx, yy);
    else ctx.lineTo(xx, yy);
  });
  ctx.stroke();

  rows.forEach((row, index) => {
    if (index % Math.ceil(rows.length / 6 || 1) === 0 || index === rows.length - 1) {
      ctx.fillStyle = chartPalette.axisText;
      ctx.font = "10px system-ui";
      drawDateLabel(ctx, row.label, mode, x(index), height - 22);
    }
  });

  drawChartLegend(ctx, expenseSeries);
  if (hoverIndex !== null && points[hoverIndex]) {
    drawChartTooltip(ctx, width, points[hoverIndex], y, expenseSeries);
  }
  return points;
}

function fitCanvasText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 4 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

function timelineLabel(mode) {
  return {
    daily: "day",
    weekly: "week",
    monthly: "month",
    yearly: "year",
  }[mode] || "period";
}

function renderExpenseInsights(rows, mode) {
  const insight = document.getElementById("expenseTrendText");
  if (!insight) return;
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const average = total / Math.max(rows.length, 1);
  const previous = rows.length > 1 ? rows[rows.length - 2].amount : 0;
  const current = rows.length ? rows[rows.length - 1].amount : 0;
  const diff = current - previous;
  const direction = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  const period = timelineLabel(mode);
  insight.textContent = `Average spend per ${period}: ${formatMoney(average)}. Latest ${period}: ${formatMoney(current)} (${direction}${diff ? ` ${formatMoney(Math.abs(diff))}` : ""} vs previous ${period}). Total shown: ${formatMoney(total)}.`;
}

function renderExpenseCharts() {
  const mode = document.getElementById("expenseRangeMode")?.value || "daily";
  const count = pointCountFrom("expensePointCount");
  const cumulative = document.getElementById("expenseChartMode")?.value === "cumulative";
  const rows = expenseTrendRows(mode, count, cumulative);
  expenseChartState.rows = rows;
  expenseChartState.hoverIndex = null;
  expenseChartState.points = drawExpenseTrendChart(document.getElementById("expenseTrendChart"), rows, null, mode);
  renderExpenseInsights(rows, mode);
  drawDonut(document.getElementById("expenseRangeChart"), categoryTotals("expense", mode, count));
}

function renderInvestmentCharts() {
  const mode = document.getElementById("investmentRangeMode")?.value || "daily";
  const count = pointCountFrom("investmentPointCount");
  renderInvestmentReturnCards();
  returnChartState.rows = investmentValueSeries(activeInvestmentIds(), mode, count);
  returnChartState.hoverIndex = null;
  returnChartState.points = drawReturnChart(document.getElementById("returnChart"), returnChartState.rows, null, mode);
  drawDonut(document.getElementById("investmentRangeChart"), categoryTotals("investment", mode, count), { compactAmounts: true });
}

function renderCharts() {
  const mode = "daily";
  const rows = groupedSeries(mode, pointCount());
  mainChartState.rows = rows;
  mainChartState.hoverIndex = null;
  mainChartState.points = drawLineChart(document.getElementById("mainChart"), rows, null, mode);
  drawDonut(document.getElementById("expenseChart"), currentMonthCategoryTotals("expense"));
  drawDonut(document.getElementById("investmentChart"), currentMonthCategoryTotals("investment"), { compactAmounts: true });
  renderExpenseCharts();
  renderInvestmentCharts();
}

function renderAll() {
  renderProfile();
  renderMetrics();
  renderTransactionForm();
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
  if (tabName === "expenses") renderExpenseCharts();
  if (tabName === "investments") renderInvestmentCharts();
}

function nearestPoint(points, mouseX) {
  if (!points.length) return null;
  let nearestIndex = 0;
  let nearestDistance = Infinity;
  points.forEach((point, index) => {
    const distance = Math.abs(point.x - mouseX);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });
  return nearestDistance <= 34 ? nearestIndex : null;
}

function nearestChartPoint(mouseX) {
  return nearestPoint(mainChartState.points, mouseX);
}

function nearestReturnChartPoint(mouseX) {
  return nearestPoint(returnChartState.points, mouseX);
}

function nearestExpenseChartPoint(mouseX) {
  return nearestPoint(expenseChartState.points, mouseX);
}

function redrawMainChartWithHover(hoverIndex) {
  const canvas = document.getElementById("mainChart");
  mainChartState.hoverIndex = hoverIndex;
  mainChartState.points = drawLineChart(
    canvas,
    mainChartState.rows,
    hoverIndex,
    "daily"
  );
}

function redrawReturnChartWithHover(hoverIndex) {
  const canvas = document.getElementById("returnChart");
  const mode = document.getElementById("investmentRangeMode")?.value || "daily";
  returnChartState.hoverIndex = hoverIndex;
  returnChartState.points = drawReturnChart(
    canvas,
    returnChartState.rows,
    hoverIndex,
    mode
  );
}

function redrawExpenseChartWithHover(hoverIndex) {
  const canvas = document.getElementById("expenseTrendChart");
  const mode = document.getElementById("expenseRangeMode")?.value || "daily";
  expenseChartState.hoverIndex = hoverIndex;
  expenseChartState.points = drawExpenseTrendChart(
    canvas,
    expenseChartState.rows,
    hoverIndex,
    mode
  );
}

function bindEvents() {
  document.getElementById("txDate").value = today();
  document.getElementById("returnDate").value = today();
  document.getElementById("sellDate").value = today();
  document.getElementById("maturityDate").value = today();
  document.getElementById("fdPayoutDate").value = today();
  document.getElementById("txType").addEventListener("change", renderTransactionForm);
  document.getElementById("pointCount").addEventListener("input", renderCharts);
  document.getElementById("expenseRangeMode").addEventListener("change", renderExpenseCharts);
  document.getElementById("expenseChartMode").addEventListener("change", renderExpenseCharts);
  document.getElementById("expensePointCount").addEventListener("input", renderExpenseCharts);
  document.getElementById("investmentRangeMode").addEventListener("change", renderInvestmentCharts);
  document.getElementById("investmentPointCount").addEventListener("input", renderInvestmentCharts);
  document.querySelectorAll(".series-toggle").forEach((input) => {
    input.addEventListener("change", renderCharts);
  });
  document.querySelectorAll(".investment-toggle").forEach((input) => {
    input.addEventListener("change", renderInvestmentCharts);
  });
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });
  document.querySelectorAll("[data-refresh-charts]").forEach((button) => {
    button.addEventListener("click", loadState);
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
  document.getElementById("expenseTrendChart").addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const mouseX = (event.clientX - rect.left) * scaleX;
    const hoverIndex = nearestExpenseChartPoint(mouseX);
    canvas.style.cursor = hoverIndex === null ? "default" : "crosshair";
    if (hoverIndex !== expenseChartState.hoverIndex) {
      redrawExpenseChartWithHover(hoverIndex);
    }
  });
  document.getElementById("expenseTrendChart").addEventListener("mouseleave", (event) => {
    event.currentTarget.style.cursor = "default";
    if (expenseChartState.hoverIndex !== null) {
      redrawExpenseChartWithHover(null);
    }
  });
  document.getElementById("returnChart").addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const mouseX = (event.clientX - rect.left) * scaleX;
    const hoverIndex = nearestReturnChartPoint(mouseX);
    canvas.style.cursor = hoverIndex === null ? "default" : "crosshair";
    if (hoverIndex !== returnChartState.hoverIndex) {
      redrawReturnChartWithHover(hoverIndex);
    }
  });
  document.getElementById("returnChart").addEventListener("mouseleave", (event) => {
    event.currentTarget.style.cursor = "default";
    if (returnChartState.hoverIndex !== null) {
      redrawReturnChartWithHover(null);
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
    state.accounts.forEach(syncInvestmentBalance);
    await saveState();
    renderAll();
  });

  document.getElementById("returnForm").addEventListener("submit", logCurrentReturn);
  document.getElementById("sellForm").addEventListener("submit", logStockSale);
  document.getElementById("maturityForm").addEventListener("submit", logMaturity);
  document.getElementById("fdPayoutForm").addEventListener("submit", logFdPayout);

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
