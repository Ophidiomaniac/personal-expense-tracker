const profileFields = [
  "currentBalance",
  "monthlySalary",
  "birthday",
];

const numericProfileFields = [
  "currentBalance",
  "monthlySalary",
];

const categories = {
  income: ["Salary", "Family", "Gift", "Investment return", "Dividend", "Refund", "Other"],
  expense: ["Rent", "Travel", "Food", "Grocery", "Shopping", "Utilities", "Medical", "Family", "Other"],
  investment: ["Ultra Short Fund", "Bank Fund", "Mutual funds", "Stocks / Index", "US Stocks", "Other"],
};

const RETURN_LOG_ACCOUNTS = ["mutual_funds", "ultra_short", "stocks_index", "us_stocks"];
const DAILY_PNL_ACCOUNTS = ["mutual_funds_other", "ultra_short", "stocks_index", "us_stocks"];
const INVESTMENT_DISPLAY_ORDER = ["bank_fund", "ultra_short", "mutual_funds_other", "stocks_index", "us_stocks"];
const INVESTMENT_GRAPH_IDS = ["ultra_short", "mutual_funds_other", "stocks_index", "us_stocks"];

const chartPalette = {
  grid: "rgba(148, 163, 184, 0.24)",
  axisText: "rgba(203, 213, 225, 0.78)",
  networth: "rgba(96, 165, 250, 0.92)",
  income: "rgba(52, 211, 153, 0.9)",
  expense: "rgba(248, 113, 113, 0.9)",
  investment: "rgba(168, 85, 247, 0.86)",
  profit: "rgba(250, 204, 21, 0.92)",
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
  bankAccounts: [],
  transactions: [],
  portfolioLogs: [],
  salaryLogs: [],
  sips: [],
  sipInstallments: [],
};

let maskAmounts = false;
let maskDivisor = 1;

let mainChartState = {
  rows: [],
  points: [],
  hoverIndex: null,
};

let previousMonthChartState = {
  rows: [],
  points: [],
  hoverIndex: null,
};

let returnChartState = {
  rows: [],
  points: [],
  hoverIndex: null,
};

let pnlChartState = {
  rows: [],
  points: [],
  hoverIndex: null,
  showTotal: true,
};

let expenseChartState = {
  rows: [],
  points: [],
  hoverIndex: null,
  mode: "daily",
  distributions: new Map(),
};

let futureRows = [];
let futurePage = "projection";

let futureCorpusChartState = {
  rows: [],
  points: [],
  hoverIndex: null,
};

let futureSplitChartState = {
  rows: [],
  points: [],
  hoverIndex: null,
};

let futureComparisonCorpusChartState = { rows: [], points: [], hoverIndex: null, series: [] };
let futureComparisonSalaryChartState = { rows: [], points: [], hoverIndex: null, series: [] };
let futureComparisonExpenseChartState = { rows: [], points: [], hoverIndex: null, series: [] };
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function uid() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function roundTo(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) || 0) * factor) / factor;
}

function roundMoney(value) {
  return roundTo(value, 2);
}

function formatAmountInput(value) {
  return roundMoney(value).toFixed(2);
}

function formatMoney(value) {
  const amount = roundMoney(value);
  return money.format(maskAmounts ? amount / maskDivisor : amount);
}

function parseAmountInput(value) {
  const text = String(value || "").trim();
  if (!text || !/^\d*\.?\d+(?:\s*\+\s*\d*\.?\d+)*$/.test(text)) return NaN;
  return roundMoney(text.split("+").reduce((sum, part) => sum + Number(part.trim()), 0));
}

function formatSignedMoney(value) {
  const amount = Number(value) || 0;
  if (amount > 0) return `↑ ${formatMoney(amount)}`;
  if (amount < 0) return `↓ ${formatMoney(Math.abs(amount))}`;
  return formatMoney(0);
}

function formatSummaryMoney(value) {
  const amount = Number(value) || 0;
  if (amount > 0) return `<span class="positive">↑ ${formatMoney(amount)}</span>`;
  if (amount < 0) return `<span class="negative">↓ ${formatMoney(Math.abs(amount))}</span>`;
  return `<span class="neutral">${formatMoney(0)}</span>`;
}

function summaryRow(label, value) {
  return `<li><span class="summary-label">${label}</span><span class="summary-value">${value}</span></li>`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

let toastTimer = null;
let transactionAcknowledgementTimer = null;

function showTransactionAcknowledgement(message) {
  const acknowledgement = document.getElementById("transactionAcknowledgement");
  if (!acknowledgement) return;
  clearTimeout(transactionAcknowledgementTimer);
  acknowledgement.textContent = message;
  acknowledgement.hidden = false;
  transactionAcknowledgementTimer = setTimeout(() => {
    acknowledgement.hidden = true;
  }, 5000);
}

function showToast(message, type = "success") {
  const toast = document.getElementById("toast");
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle("error", type === "error");
  toast.classList.add("show");
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2600);
}

function formatCompactMoney(value) {
  const rawAmount = Number(value) || 0;
  const amount = maskAmounts ? rawAmount / maskDivisor : rawAmount;
  const abs = Math.abs(amount);
  if (abs >= 1000000) return `₹${(amount / 1000000).toFixed(2)}m`;
  if (abs >= 100000) return `₹${(amount / 1000).toFixed(2)}k`;
  return formatMoney(amount);
}

function formatPercent(value, digits = 2) {
  return `${roundTo(value, digits).toFixed(digits)}%`;
}

function renderMaskButton() {
  const button = document.getElementById("toggleMask");
  if (!button) return;
  button.textContent = maskAmounts ? "Unmask" : "Mask";
  button.setAttribute("aria-pressed", String(maskAmounts));
  document.body.classList.toggle("amounts-masked", maskAmounts);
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

function shiftIsoDate(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setDate(date.getDate() + days);
  return localIsoDate(date);
}

function latestLoggedDate() {
  const dates = [
    ...(state.transactions || []).map((item) => item.date),
    ...(state.portfolioLogs || []).map((item) => item.date),
    ...(state.salaryLogs || []).map((item) => item.date),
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
  let changed = normalizeClientState();
  loadSavedFutureAssumptions();
  const customSalaryInput = document.getElementById("futureCustomSalary");
  const savedFutureAssumptions = state.profile?.futureAssumptions;
  if (customSalaryInput && (!savedFutureAssumptions || savedFutureAssumptions.futureCustomSalary === undefined)) {
    customSalaryInput.value = formatAmountInput(state.profile?.monthlySalary || 0);
  }
  changed = syncDueSipInstallments() || changed;
  renderAll();
  if (changed) saveState().catch(() => showToast("Could not save automatic data cleanup.", "error"));
}

function futureAssumptionInputIds() {
  return [
    "futureInflation",
    "futureSalaryIncrement",
    "futureFinalSalaryIncrement",
    "futureCustomSalary",
    "futureIncrementMonth",
    "futureMfSip",
    "futureStockSip",
    "futureUltraSip",
    "futureUsStockSip",
    "futureMfGain",
    "futureStockGain",
    "futureUltraGain",
    "futureUsStockGain",
    "futureFixedExpense",
    "futureNormalExpense",
    "futureEmergencySaving",
    "futureWithdrawalRate",
    "futureUltraSurplusPercent",
    "futureHikeInvestPercent",
    "futureUsSurplusPercent",
    "futureCgt",
    "futureUltraExclusionYears",
    "futureUltraSpendPercent",
    "futureShiftUltraToMf",
    "futureUltraDiversionPercent",
    "futureLeaveWaitYears",
  ];
}

function loadSavedFutureAssumptions() {
  const saved = state.profile?.futureAssumptions;
  if (!saved || typeof saved !== "object") return;
  futureAssumptionInputIds().forEach((id) => {
    const input = document.getElementById(id);
    if (!input || saved[id] === undefined || saved[id] === null) return;
    if (input.type === "checkbox") input.checked = saved[id] === true || saved[id] === "true";
    else if (input.type === "number") input.value = formatAmountInput(saved[id]);
    else input.value = saved[id];
  });
}

async function saveFutureValues() {
  state.profile.futureAssumptions = Object.fromEntries(
    futureAssumptionInputIds().map((id) => {
      const input = document.getElementById(id);
      return [id, input?.type === "checkbox" ? input.checked : input?.value ?? ""];
    })
  );
  try {
    await saveState();
    showToast("Future values saved.");
  } catch {
    showToast("Could not save Future values.", "error");
  }
}

async function saveState() {
  const response = await fetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  });
  if (!response.ok) throw new Error("Save failed");
}

function accountById(id) {
  return state.accounts.find((account) => account.id === id);
}

function canonicalAccountId(id) {
  return {
    sweep: "bank_fund",
    fd: "bank_fund",
  }[id] || id;
}

function accountName(id) {
  if (id === "mutual_funds_other") return "Mutual funds";
  return accountById(canonicalAccountId(id))?.name || id;
}

function investmentAccounts() {
  return state.accounts.filter((account) => account.kind === "investment");
}

function displayInvestmentAccounts() {
  return INVESTMENT_DISPLAY_ORDER.map((id) => investmentDisplaySnapshot(id)).filter(Boolean);
}

function investmentDisplaySnapshot(id) {
  if (id === "mutual_funds_other") {
    const total = accountById("mutual_funds") || { principal: 0, returns: 0 };
    const ultra = accountById("ultra_short") || { principal: 0, returns: 0 };
    const principal = Math.max(0, Number(total.principal || 0) - Number(ultra.principal || 0));
    const returns = Number(total.returns || 0) - Number(ultra.returns || 0);
    return {
      id,
      name: "Other Mutual funds",
      kind: "investment",
      principal,
      returns,
      balance: principal + returns,
    };
  }
  return accountById(id);
}

function bankAccount() {
  return accountById("bank");
}

function bankRecords() {
  return Array.isArray(state.bankAccounts) ? state.bankAccounts : [];
}

function defaultBankRecord() {
  return bankRecords().find((account) => account.is_default) || bankRecords()[0] || null;
}

function defaultBankId() {
  return defaultBankRecord()?.id || "default";
}

function transactionBankId(item) {
  return item.bankAccountId || defaultBankId();
}

function bankRecordName(id) {
  return bankRecords().find((account) => account.id === id)?.label || (id === "default" ? "Default" : id);
}

function renderBankSelectors() {
  const records = bankRecords();
  const options = records.length
    ? records.map((account) => `<option value="${escapeHtml(account.id)}">${escapeHtml(account.label)}</option>`).join("")
    : `<option value="default">Default</option>`;
  ["txBankAccount", "sellBankAccount", "maturityBankAccount", "fdPayoutBankAccount", "sipBankAccount", "bankTransferFrom", "bankTransferTo"].forEach((id) => {
    const select = document.getElementById(id);
    if (!select) return;
    const selected = select.value || defaultBankId();
    select.innerHTML = options;
    select.value = records.some((account) => account.id === selected) ? selected : defaultBankId();
  });
}

function bankActualBalancesFrozen() {
  return Boolean(state.bankActualBalancesFrozen);
}

function totalLoggedBankBalance() {
  const records = bankRecords();
  if (records.length) {
    return records.reduce((sum, account) => sum + bankLoggedBalance(account), 0);
  }
  return Number(bankAccount()?.balance || 0);
}

function applyBankBalanceDelta(record, delta) {
  if (!record || !Number.isFinite(delta)) return;
  record.loggedBalance = roundMoney(bankLoggedBalance(record) + delta);
  if (!bankActualBalancesFrozen()) {
    record.balance = roundMoney(bankActualBalance(record) + delta);
  }
}

function syncActualBalancesFromInputs() {
  let invalid = false;
  bankRecords().forEach((account) => {
    const input = document.querySelector(`[data-bank-actual-input="${account.id}"]`);
    if (!input) return;
    const balance = Number(input.value);
    if (!Number.isFinite(balance) || balance < 0) {
      invalid = true;
      return;
    }
    account.balance = roundMoney(balance);
  });
  return !invalid;
}

function renderBankActualFreezeButton() {
  const button = document.getElementById("toggleBankActualFreeze");
  if (!button) return;
  const frozen = bankActualBalancesFrozen();
  button.textContent = frozen ? "Unfreeze actual balances" : "Freeze actual balances";
  button.setAttribute("aria-pressed", String(frozen));
}

function bankLoggedBalance(account) {
  return roundMoney(Number(account?.loggedBalance ?? account?.balance ?? 0));
}

function bankActualBalance(account) {
  return roundMoney(Number(account?.balance || 0));
}

function bankReconciliationRowsFromDom() {
  return bankRecords().map((account) => {
    const logged = bankLoggedBalance(account);
    const input = document.querySelector(`[data-bank-actual-input="${account.id}"]`);
    const parsed = Number(input?.value);
    const actual = input && Number.isFinite(parsed) ? roundMoney(parsed) : bankActualBalance(account);
    return {
      id: account.id,
      label: account.label,
      logged,
      actual,
      delta: roundMoney(actual - logged),
    };
  });
}

function updateBankReconciliationDisplay(rows = bankReconciliationRowsFromDom()) {
  const loggedTotal = rows.reduce((sum, row) => sum + row.logged, 0);
  const actualTotal = rows.reduce((sum, row) => sum + row.actual, 0);
  const deltaTotal = actualTotal - loggedTotal;

  const loggedFooter = document.getElementById("bankLoggedTotalFooter");
  const actualFooter = document.getElementById("bankActualTotalFooter");
  const deltaFooter = document.getElementById("bankDeltaTotalFooter");
  if (loggedFooter) loggedFooter.textContent = formatMoney(loggedTotal);
  if (actualFooter) actualFooter.textContent = formatMoney(actualTotal);
  if (deltaFooter) {
    deltaFooter.textContent = formatSignedMoney(deltaTotal);
    deltaFooter.className = deltaTotal < 0 ? "negative" : "positive";
  }

  rows.forEach((row) => {
    const deltaCell = document.querySelector(`[data-bank-delta-cell="${row.id}"]`);
    if (!deltaCell) return;
    const deltaClass = row.delta < 0 ? "negative" : "positive";
    deltaCell.className = `bank-delta-cell ${deltaClass}`;
    deltaCell.textContent = formatSignedMoney(row.delta);
  });

  const suggestion = document.getElementById("bankDeltaSuggestion");
  if (!suggestion) return;
  const frozen = bankActualBalancesFrozen();
  const discrepancies = rows.filter((row) => Math.abs(row.delta) >= 0.005);
  if (!discrepancies.length) {
    suggestion.textContent = frozen
      ? "No discrepancies. Current balances match your frozen actual targets."
      : "No discrepancies. Current and actual balances match for all banks.";
    suggestion.className = "bank-delta-suggestion positive";
    suggestion.hidden = false;
    return;
  }
  suggestion.hidden = false;
  suggestion.className = "bank-delta-suggestion";
  suggestion.innerHTML = `${discrepancies.map((row) => (
    row.delta > 0
      ? `<p>Log <strong>${formatMoney(row.delta)}</strong> income for <strong>${escapeHtml(row.label)}</strong> in Add Log (select that bank account).</p>`
      : `<p>Log <strong>${formatMoney(Math.abs(row.delta))}</strong> expense for <strong>${escapeHtml(row.label)}</strong> in Add Log (select that bank account).</p>`
  )).join("")}<p class="bank-delta-hint">${frozen ? "Actual balances are frozen. New logs update current balance only." : "Freeze actual balances before logging if you want to keep these targets fixed."}</p>`;
}

function bankReconciliationRows() {
  return bankRecords().map((account) => {
    const logged = bankLoggedBalance(account);
    const actual = bankActualBalance(account);
    return {
      id: account.id,
      label: account.label,
      logged,
      actual,
      delta: roundMoney(actual - logged),
    };
  });
}

function renderBanks() {
  const tbody = document.getElementById("bankAccountRows");
  if (!tbody) return;
  const frozen = bankActualBalancesFrozen();
  const rows = bankReconciliationRows();
  tbody.innerHTML = rows.map((row) => {
    const account = bankRecords().find((item) => item.id === row.id);
    const deltaClass = row.delta < 0 ? "negative" : "positive";
    return `
    <tr>
      <td>
        <div class="bank-name-cell">
          <span>${escapeHtml(row.label)}</span>
          ${account?.is_default
            ? '<span class="bank-default-flair">Default</span>'
            : `<button class="bank-default-flair button-as-flair" data-default-bank="${escapeHtml(row.id)}" type="button">Set default</button>`}
        </div>
      </td>
      <td class="bank-logged-balance">${formatMoney(row.logged)}</td>
      <td><input class="bank-inline-balance" data-bank-actual-input="${escapeHtml(row.id)}" type="number" min="0" step="0.01" value="${formatAmountInput(row.actual)}" ${frozen ? "readonly" : ""}></td>
      <td class="bank-delta-cell ${deltaClass}" data-bank-delta-cell="${escapeHtml(row.id)}">${formatSignedMoney(row.delta)}</td>
    </tr>
  `;
  }).join("") || `<tr><td colspan="4">No bank accounts added yet. Transactions currently use Default.</td></tr>`;

  updateBankReconciliationDisplay(rows);
  renderBankActualFreezeButton();

  const records = bankRecords();
  const statementSelect = document.getElementById("bankStatementAccount");
  if (statementSelect) {
    const selected = statementSelect.value || defaultBankId();
    statementSelect.innerHTML = records.length
      ? records.map((account) => `<option value="${escapeHtml(account.id)}">${escapeHtml(account.label)}</option>`).join("")
      : `<option value="default">Default</option>`;
    statementSelect.value = records.some((account) => account.id === selected) ? selected : defaultBankId();
  }
  renderBankStatements();
}

function renderBankStatements() {
  const tbody = document.getElementById("bankStatementRows");
  if (!tbody) return;
  const accountId = document.getElementById("bankStatementAccount")?.value || defaultBankId();
  const limitValue = document.getElementById("bankStatementLimit")?.value || "20";
  const pendingSipTransactions = (state.sipInstallments || [])
    .filter((item) => item.status === "pending")
    .map((item) => ({
      id: `pending-${item.id}`,
      date: item.dueDate,
      type: "investment",
      category: sipCategoryForAccount(item.account),
      bankAccountId: item.bankAccountId || defaultBankId(),
      amount: item.amount,
      note: `SIP pending: ${item.label || ""}`.trim(),
    }));
  const transactions = [...(state.transactions || []), ...pendingSipTransactions]
    .filter((tx) => transactionBankId(tx) === accountId)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id || "").localeCompare(String(b.id || "")));
  let balance = bankLoggedBalance(bankRecords().find((account) => account.id === accountId));
  const rows = transactions.map((tx, index) => {
    const later = transactions.slice(index + 1).reduce((sum, item) => sum + bankTransactionDelta(item), 0);
    return { tx, balance: balance - later };
  }).reverse();
  const shown = limitValue === "all" ? rows : rows.slice(0, Number(limitValue) || 20);
  tbody.innerHTML = shown.map(({ tx, balance: remaining }) => `
    <tr><td>${tx.date}</td><td>${escapeHtml(tx.type === "bank_transfer" ? (Number(tx.bankAmount) < 0 ? "Transfer out" : "Transfer in") : tx.type)}</td><td>${escapeHtml(tx.category || "")}</td><td class="${tx.type === "expense" || (tx.type === "bank_transfer" && Number(tx.bankAmount) < 0) ? "negative" : tx.type === "investment" ? "investment" : "positive"}">${formatMoney(tx.bankAmount ?? tx.amount)}</td><td>${formatMoney(remaining)}</td><td>${escapeHtml(tx.note || "")}</td></tr>
  `).join("") || `<tr><td colspan="6">No transactions for this bank account.</td></tr>`;
}

async function addBankAccount(event) {
  event.preventDefault();
  const label = document.getElementById("bankAccountLabel")?.value.trim();
  const balance = Number(document.getElementById("bankAccountBalance")?.value || 0);
  if (!label || !Number.isFinite(balance) || balance < 0) {
    showToast("Enter a bank label and a valid balance.", "error");
    return;
  }
  const makeDefault = Boolean(document.getElementById("bankAccountDefault")?.checked) || !bankRecords().length;
  if (makeDefault) bankRecords().forEach((account) => { account.is_default = false; });
  state.bankAccounts.push({
    id: `bank-${uid()}`,
    label,
    balance: roundMoney(balance),
    loggedBalance: roundMoney(balance),
    is_default: makeDefault,
  });
  try {
    await saveState();
    event.target.reset();
    renderAll();
    showToast("Bank account added.");
  } catch {
    showToast("Could not save bank account.", "error");
  }
}

async function toggleBankActualBalanceFreeze() {
  if (!bankActualBalancesFrozen()) {
    if (!syncActualBalancesFromInputs()) {
      showToast("Enter a valid non-negative actual balance for every bank.", "error");
      return;
    }
    state.bankActualBalancesFrozen = true;
  } else {
    state.bankActualBalancesFrozen = false;
  }
  try {
    await saveState();
    renderAll();
    showToast(state.bankActualBalancesFrozen
      ? "Actual balances frozen. New logs update current balance only."
      : "Actual balances unfrozen. New logs update both balances.");
  } catch {
    showToast("Could not update freeze setting.", "error");
  }
}

async function makeDefaultBank(id) {
  const account = bankRecords().find((item) => item.id === id);
  if (!account) return;
  bankRecords().forEach((item) => { item.is_default = item.id === id; });
  try {
    await saveState();
    renderAll();
    showToast(`${account.label} is now the default bank.`);
  } catch {
    showToast("Could not save default bank.", "error");
  }
}

async function transferBetweenBanks(event) {
  event.preventDefault();
  const fromId = document.getElementById("bankTransferFrom")?.value;
  const toId = document.getElementById("bankTransferTo")?.value;
  const amount = Number(document.getElementById("bankTransferAmount")?.value || 0);
  const date = document.getElementById("bankTransferDate")?.value || today();
  const from = bankRecords().find((account) => account.id === fromId);
  const to = bankRecords().find((account) => account.id === toId);
  if (!from || !to || fromId === toId) {
    showToast("Choose two different bank accounts.", "error");
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Enter a valid transfer amount.", "error");
    return;
  }
  if (amount > bankLoggedBalance(from)) {
    showToast("Transfer amount cannot exceed the source balance.", "error");
    return;
  }
  const note = document.getElementById("bankTransferNote")?.value.trim() || "Self transfer";
  applyBankBalanceDelta(from, -amount);
  applyBankBalanceDelta(to, amount);
  state.transactions.push(
    { id: uid(), date, type: "bank_transfer", category: "Self transfer", account: "bank", bankAccountId: fromId, bankAmount: -amount, amount: -amount, note },
    { id: uid(), date, type: "bank_transfer", category: "Self transfer", account: "bank", bankAccountId: toId, bankAmount: amount, amount, note }
  );
  try {
    await saveState();
    event.target.reset();
    document.getElementById("bankTransferDate").value = today();
    renderAll();
    showToast("Bank transfer recorded.");
  } catch {
    showToast("Could not save bank transfer.", "error");
  }
}

function bankTransactionDelta(tx) {
  const amount = Number(tx.bankAmount ?? tx.amount ?? 0);
  if (tx.type === "income") return amount;
  if (tx.type === "expense" || tx.type === "investment") return -amount;
  if (tx.type === "bank_transfer") return amount;
  return 0;
}

function applyTransactionToBankRecord(tx, direction = 1) {
  const record = bankRecords().find((account) => account.id === transactionBankId(tx));
  if (!record) return;
  applyBankBalanceDelta(record, bankTransactionDelta(tx) * direction);
}

function totals() {
  const bank = totalLoggedBankBalance();
  const invested = displayInvestmentAccounts().reduce((sum, account) => sum + Number(account.principal || 0), 0);
  const returns = displayInvestmentAccounts().reduce((sum, account) => sum + Number(account.returns || 0), 0);
  return { bank, invested, returns, total: bank + invested + returns };
}

function syncInvestmentBalance(account) {
  if (account.kind !== "investment") return;
  account.principal = roundMoney(Number(account.principal ?? account.balance ?? 0));
  account.returns = roundMoney(Number(account.returns || 0));
  account.returns = roundMoney(Math.max(account.returns, -account.principal));
  account.balance = roundMoney(account.principal + account.returns);
}

function currentMonthKey() {
  return today().slice(0, 7);
}

function addMonthKey(monthKey, months) {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(year, month - 1 + months, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthKeysBetween(startMonth, endMonth) {
  const keys = [];
  for (let cursor = startMonth; cursor <= endMonth; cursor = addMonthKey(cursor, 1)) {
    keys.push(cursor);
  }
  return keys;
}

function sipDueDate(monthKey, day) {
  const [year, month] = monthKey.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return `${monthKey}-${String(Math.min(Number(day) || 1, lastDay)).padStart(2, "0")}`;
}

function sipCategoryForAccount(accountId) {
  return {
    mutual_funds: "Mutual funds",
    stocks_index: "Stocks / Index",
    ultra_short: "Ultra Short Fund",
    us_stocks: "US Stocks",
  }[accountId] || accountName(accountId);
}

function sipInstallmentId(sipId, monthKey) {
  return `${sipId}-${monthKey}`;
}

function normalizeClientState() {
  let changed = false;
  const accounts = state.accounts || [];
  const sweep = accounts.find((account) => account.id === "sweep");
  const fd = accounts.find((account) => account.id === "fd");
  if (sweep || fd) {
    const bankFundPrincipal = Number(fd?.principal ?? fd?.balance ?? 0) + Number(sweep?.principal ?? sweep?.balance ?? 0);
    const bankFundReturns = Number(fd?.returns || 0) + Number(sweep?.returns || 0);
    const existingBankFund = accounts.find((account) => account.id === "bank_fund");
    if (existingBankFund) {
      existingBankFund.principal = roundMoney(Number(existingBankFund.principal || 0) + bankFundPrincipal);
      existingBankFund.returns = roundMoney(Number(existingBankFund.returns || 0) + bankFundReturns);
    } else {
      accounts.push({
        id: "bank_fund",
        name: "Bank Fund",
        kind: "investment",
        principal: bankFundPrincipal,
        returns: bankFundReturns,
        balance: bankFundPrincipal + bankFundReturns,
      });
    }
    changed = true;
  }
  if (!accounts.some((account) => account.id === "ultra_short")) {
    accounts.push({
      id: "ultra_short",
      name: "Ultra Short Fund",
      kind: "investment",
      principal: 0,
      returns: 0,
      balance: 0,
    });
    changed = true;
  }
  if (!accounts.some((account) => account.id === "bank_fund")) {
    accounts.push({
      id: "bank_fund",
      name: "Bank Fund",
      kind: "investment",
      principal: 0,
      returns: 0,
      balance: 0,
    });
    changed = true;
  }
  state.accounts = accounts.filter((account) => !["cash", "sweep", "fd"].includes(account.id));
  state.accounts.forEach((account) => {
    if (account.id === "bank_fund") account.name = "Bank Fund";
    if (account.id === "ultra_short") account.name = "Ultra Short Fund";
    if (account.kind === "cash") account.kind = account.id === "bank" ? "bank" : "investment";
    delete account.maturityDate;
    delete account.matured;
    syncInvestmentBalance(account);
  });
  (state.transactions || []).forEach((tx) => {
    const oldAccount = tx.account;
    tx.account = canonicalAccountId(tx.account);
    if (oldAccount !== tx.account) changed = true;
    if (tx.category === "Sweep") {
      tx.category = "Bank Fund";
      changed = true;
    }
    if (tx.category === "FD") {
      tx.category = "Bank Fund";
      changed = true;
    }
  });
  (state.portfolioLogs || []).forEach((log) => {
    const oldAccount = log.account;
    log.account = canonicalAccountId(log.account);
    if (oldAccount !== log.account) changed = true;
  });
  const dedupedPortfolioLogs = dedupeDailyReturnLogs(state.portfolioLogs || []);
  changed = changed || dedupedPortfolioLogs.length !== (state.portfolioLogs || []).length;
  state.portfolioLogs = dedupedPortfolioLogs;
  state.salaryLogs = state.salaryLogs || [];
  state.bankAccounts = state.bankAccounts || [];
  state.bankAccounts.forEach((account) => {
    if (account.loggedBalance === undefined || account.loggedBalance === null) {
      account.loggedBalance = roundMoney(account.balance || 0);
      changed = true;
    }
    const roundedBalance = roundMoney(account.balance || 0);
    const roundedLogged = roundMoney(account.loggedBalance || 0);
    if (account.balance !== roundedBalance) {
      account.balance = roundedBalance;
      changed = true;
    }
    if (account.loggedBalance !== roundedLogged) {
      account.loggedBalance = roundedLogged;
      changed = true;
    }
  });
  state.sips = state.sips || [];
  state.sipInstallments = state.sipInstallments || [];
  if (!state.salaryLogs.length && Number(state.profile.monthlySalary || 0) > 0) {
    state.salaryLogs.push({
      id: uid(),
      date: today(),
      amount: Number(state.profile.monthlySalary || 0),
      reason: "Initial salary",
      note: "Seeded from setup monthly salary",
    });
    changed = true;
  }
  return changed;
}

function dedupeDailyReturnLogs(logs) {
  const latestReturns = new Map();
  const others = [];
  logs.forEach((log, index) => {
    if (log.type !== "return" || !RETURN_LOG_ACCOUNTS.includes(log.account)) {
      others.push(log);
      return;
    }
    latestReturns.set(`${log.date}|${log.account}`, { log, index });
  });
  return [
    ...others,
    ...Array.from(latestReturns.values()).map((item) => item.log),
  ].sort((a, b) => {
    const dateCompare = a.date.localeCompare(b.date);
    if (dateCompare) return dateCompare;
    return String(a.id || "").localeCompare(String(b.id || ""));
  });
}

function applyTransactionToAccounts(tx, direction = 1) {
  const account = accountById(tx.account);
  if (!account) return;
  const amount = Number(tx.amount || 0) * direction;
  if (tx.type === "income") account.balance = roundMoney(Number(account.balance || 0) + amount);
  if (tx.type === "expense") account.balance = roundMoney(Number(account.balance || 0) - amount);
  if (tx.type === "investment") {
    account.principal = roundMoney(Number(account.principal || 0) + amount);
    syncInvestmentBalance(account);
    if (account.id === "ultra_short") {
      const totalMf = accountById("mutual_funds");
      if (totalMf) {
        totalMf.principal = roundMoney(Number(totalMf.principal || 0) + amount);
        syncInvestmentBalance(totalMf);
      }
    }
    const bank = bankAccount();
    if (bank) bank.balance = roundMoney(Number(bank.balance || 0) - amount);
  }
}

function addInvestmentPrincipal(accountId, amount) {
  const account = accountById(accountId);
  if (!account) return;
  account.principal = roundMoney(Number(account.principal || 0) + amount);
  syncInvestmentBalance(account);
  if (account.id === "ultra_short") {
    const totalMf = accountById("mutual_funds");
    if (totalMf) {
      totalMf.principal = roundMoney(Number(totalMf.principal || 0) + amount);
      syncInvestmentBalance(totalMf);
    }
  }
}

function syncDueSipInstallments() {
  const bank = bankAccount();
  if (!bank) return false;
  let changed = false;
  const endMonth = currentMonthKey();
  const existing = new Set((state.sipInstallments || []).map((item) => item.id));
  (state.sips || []).filter((sip) => sip.active !== false).forEach((sip) => {
    const startMonth = sip.startMonth || sip.createdAt?.slice(0, 7) || endMonth;
    if (!sip.startMonth) {
      sip.startMonth = startMonth;
      changed = true;
    }
    monthKeysBetween(startMonth, endMonth).forEach((monthKey) => {
      if ((sip.skippedMonths || []).includes(monthKey)) return;
      const dueDate = sipDueDate(monthKey, sip.day);
      if (dueDate > today()) return;
      const installmentId = sipInstallmentId(sip.id, monthKey);
      if (existing.has(installmentId)) return;
      const amount = Number(sip.amount || 0);
      bank.balance = roundMoney(Number(bank.balance || 0) - amount);
      const bankRecord = bankRecords().find((account) => account.id === (sip.bankAccountId || defaultBankId()));
      applyBankBalanceDelta(bankRecord, -amount);
      state.sipInstallments.push({
        id: installmentId,
        sipId: sip.id,
        month: monthKey,
        dueDate,
        account: sip.account,
        bankAccountId: sip.bankAccountId || defaultBankId(),
        amount,
        label: sip.label,
        status: "pending",
        createdAt: today(),
      });
      existing.add(installmentId);
      changed = true;
    });
  });
  return changed;
}

function syncProfileFromAccountSetup() {
  const bank = bankAccount();
  if (bank) bank.balance = roundMoney(state.profile.currentBalance || 0);
}

function renderProfile() {
  profileFields.forEach((field) => {
    const fallback = numericProfileFields.includes(field) ? 0 : "";
    const value = state.profile[field] ?? fallback;
    document.getElementById(field).value = numericProfileFields.includes(field)
      ? formatAmountInput(value)
      : value;
  });
  const setupPanel = document.getElementById("setupPanel");
  if (setupPanel) {
    setupPanel.hidden = Number(state.profile.currentBalance || 0) > 0
      && Number(state.profile.monthlySalary || 0) > 0
      && Boolean(state.profile.birthday);
  }
}

function renderMetrics() {
  const currentTotals = totals();
  const startOfMonth = anchorDate().slice(0, 7);
  const monthSpend = state.transactions
    .filter((tx) => tx.type === "expense" && tx.date.slice(0, 7) === startOfMonth)
    .reduce((sum, tx) => sum + Number(tx.amount), 0);
  const totalSpend = state.transactions
    .filter((tx) => tx.type === "expense")
    .reduce((sum, tx) => sum + Number(tx.amount), 0);

  document.getElementById("totalMoney").textContent = formatMoney(currentTotals.total);
  document.getElementById("bankTotal").textContent = formatMoney(currentTotals.bank);
  document.getElementById("investmentTotal").textContent = formatMoney(currentTotals.invested);
  const returnMetric = document.getElementById("returnTotal");
  returnMetric.textContent = formatSignedMoney(currentTotals.returns);
  returnMetric.classList.toggle("positive", currentTotals.returns > 0);
  returnMetric.classList.toggle("negative", currentTotals.returns < 0);
  document.getElementById("totalSpend").textContent = formatMoney(totalSpend);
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
  renderBankSelectors();
  if (type === "expense" && categories.expense.includes("Food")) categorySelect.value = "Food";
}

function renderRecentTransactions() {
  const container = document.getElementById("recentTransactionRows");
  if (!container) return;
  const rows = (state.transactions || [])
    .filter((tx) => ["expense", "income", "investment"].includes(tx.type))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id || "").localeCompare(String(a.id || "")))
    .slice(0, 7);
  container.innerHTML = rows.map((tx) => {
    const typeClass = tx.type === "expense" ? "expense" : tx.type === "income" ? "income" : "investment";
    return `<div class="recent-transaction">
      <span>${escapeHtml(tx.type)}</span>
      <span>${escapeHtml(tx.category || "")}</span>
      <strong class="recent-amount ${typeClass}">${formatMoney(tx.amount)}</strong>
    </div>`;
  }).join("") || `<p class="muted">No transactions yet.</p>`;
}

function renderAccounts() {
  const list = document.getElementById("accountList");
  list.innerHTML = state.accounts.map((account) => `
    <article class="account-card">
      <h3>${account.name}</h3>
      ${account.kind === "investment" ? `
        ${(() => {
          const principal = Number(account.principal || 0);
          const returns = accountReturnTotal(account);
          return `
        <label>Invested principal
          <input data-account-principal="${account.id}" type="number" step="0.01" value="${formatAmountInput(principal)}">
        </label>
        ${RETURN_LOG_ACCOUNTS.includes(account.id) ? `
          <label>Current profit / loss
            <input data-account-returns="${account.id}" type="number" step="0.01" value="${formatAmountInput(account.returns || 0)}">
          </label>
        ` : ""}
        <p class="muted">Returns ${formatSignedMoney(returns)}</p>
        <p class="muted">Current value ${formatMoney(principal + returns)}</p>
          `;
        })()}
      ` : `
        <label>Balance
          <input data-account-balance="${account.id}" type="number" step="0.01" value="${formatAmountInput(account.balance || 0)}">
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
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id || "").localeCompare(String(a.id || "")))
    .slice(0, 10)
    .map((log) => `
      <tr>
        <td>${log.date}</td>
        <td>${portfolioLogLabel(log.type)}</td>
        <td>${accountName(log.account)}</td>
        <td>${formatMoney(log.amount)}</td>
        <td class="${Number(log.profit || 0) < 0 ? "negative" : Number(log.profit || 0) > 0 ? "positive" : ""}">${formatSignedMoney(log.profit || 0)}</td>
      </tr>
    `);
  tbody.innerHTML = rows.join("") || `<tr><td colspan="5">No return or sale logs yet.</td></tr>`;
}

function salaryLogsSorted() {
  return (state.salaryLogs || []).slice().sort((a, b) => a.date.localeCompare(b.date));
}

function latestSalaryLog() {
  const rows = salaryLogsSorted();
  return rows[rows.length - 1];
}

function salaryIncreasePercent(log, index, rows) {
  if (index === 0) return "";
  const previous = Number(rows[index - 1].amount || 0);
  if (!previous) return "";
  const current = Number(log.amount || 0);
  return `${(((current - previous) / previous) * 100).toFixed(2)}%`;
}

function renderSalary() {
  const current = latestSalaryLog();
  document.getElementById("salaryCurrent").textContent = current ? formatMoney(current.amount) : formatMoney(state.profile.monthlySalary || 0);
  document.getElementById("salaryUpdatedAt").textContent = current ? current.date : "--";
  document.getElementById("salaryAmount").value = current ? Number(current.amount || 0) : Number(state.profile.monthlySalary || 0);

  const rows = salaryLogsSorted();
  document.getElementById("salaryLogRows").innerHTML = rows
    .slice()
    .reverse()
    .map((log) => {
      const chronologicalIndex = rows.findIndex((item) => item.id === log.id);
      return `
        <tr>
          <td>${log.date}</td>
          <td>${formatMoney(log.amount)}</td>
          <td>${log.reason || ""}</td>
          <td>${salaryIncreasePercent(log, chronologicalIndex, rows)}</td>
          <td>${log.note || ""}</td>
        </tr>
      `;
    }).join("") || `<tr><td colspan="5">No salary updates yet.</td></tr>`;
}

function renderSipTab() {
  const activeBody = document.getElementById("sipActiveRows");
  const pendingBody = document.getElementById("sipPendingRows");
  const historyBody = document.getElementById("sipHistoryRows");
  if (!activeBody || !pendingBody) return;
  const monthKey = currentMonthKey();
  const bankOptions = bankRecords().length
    ? bankRecords().map((account) => `<option value="${escapeHtml(account.id)}">${escapeHtml(account.label)}</option>`).join("")
    : `<option value="default">Default</option>`;
  const pending = (state.sipInstallments || []).filter((item) => item.status === "pending");
  const metric = document.getElementById("sipPendingMetric");
  if (metric) metric.textContent = `${pending.length} waiting`;

  pendingBody.innerHTML = pending
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((item) => `
      <tr>
        <td>${item.dueDate}</td>
        <td>${escapeHtml(item.label || "")}</td>
        <td>${sipCategoryForAccount(item.account)}</td>
        <td>${formatMoney(item.amount)}</td>
        <td><input data-sip-allocated="${item.id}" type="number" min="0" max="${Number(item.amount || 0)}" step="any" value="${item.allocatedAmount ?? ""}" required></td>
        <td>
          <button class="button success compact-button" data-sip-accept="${item.id}" type="button">Accept</button>
          <button class="button danger compact-button" data-sip-reject="${item.id}" type="button">Reject</button>
        </td>
      </tr>
    `).join("") || `<tr><td colspan="6">No SIP installments waiting.</td></tr>`;

  activeBody.innerHTML = (state.sips || [])
    .filter((sip) => sip.active !== false)
    .map((sip) => {
      const skipped = (sip.skippedMonths || []).includes(monthKey);
      return `
        <tr>
          <td><input data-sip-label="${sip.id}" type="text" maxlength="80" value="${escapeHtml(sip.label || "")}"></td>
          <td>${sipCategoryForAccount(sip.account)}</td>
          <td><input data-sip-day="${sip.id}" type="number" min="1" max="31" step="1" value="${Number(sip.day || 1)}"></td>
          <td><input data-sip-amount="${sip.id}" type="number" min="0" step="0.01" value="${formatAmountInput(sip.amount || 0)}"></td>
          <td><select data-sip-bank="${sip.id}">${bankOptions}</select></td>
          <td>${skipped ? "Skipped" : "Active"}</td>
          <td>
            <button class="button secondary compact-button" data-sip-save="${sip.id}" type="button">Save</button>
            <button class="button warning compact-button" data-sip-skip="${sip.id}" type="button">${skipped ? "Unskip" : "Skip this month"}</button>
            <button class="button danger compact-button" data-sip-delete="${sip.id}" type="button">Delete</button>
          </td>
        </tr>
      `;
    }).join("") || `<tr><td colspan="7">No active SIPs yet.</td></tr>`;

  activeBody.querySelectorAll("[data-sip-bank]").forEach((select) => {
    const sip = state.sips.find((item) => item.id === select.dataset.sipBank);
    const selected = sip?.bankAccountId || defaultBankId();
    select.value = bankRecords().some((account) => account.id === selected) ? selected : defaultBankId();
  });

  if (historyBody) {
    const history = (state.sipInstallments || [])
      .filter((item) => ["accepted", "rejected"].includes(item.status))
      .sort((a, b) => {
        const dateA = a.acceptedDate || a.rejectedDate || a.dueDate || "";
        const dateB = b.acceptedDate || b.rejectedDate || b.dueDate || "";
        return dateB.localeCompare(dateA) || String(b.id || "").localeCompare(String(a.id || ""));
      })
      .slice(0, 10);
    historyBody.innerHTML = history.map((item) => `
      <tr>
        <td>${item.acceptedDate || item.rejectedDate || item.dueDate || "--"}</td>
        <td>${escapeHtml(item.label || "")}</td>
        <td>${sipCategoryForAccount(item.account)}</td>
        <td>${formatMoney(item.amount)}</td>
        <td>${item.status === "accepted" && item.allocatedAmount != null ? formatMoney(item.allocatedAmount) : "--"}</td>
        <td class="${item.status === "accepted" ? "positive" : "negative"}">${item.status === "accepted" ? "Accepted" : "Rejected"}</td>
      </tr>
    `).join("") || `<tr><td colspan="6">No accepted or rejected SIPs yet.</td></tr>`;
  }
}

function portfolioLogLabel(type) {
  return {
    return: "Current return",
    sale: "Sale",
    maturity: "Maturity",
    fd_payout: "Bank Fund monthly payout",
  }[type] || "Portfolio log";
}

function realizedReturnsFor(accountId) {
  return (state.portfolioLogs || [])
    .filter((log) => log.account === accountId && ["maturity", "fd_payout", "sale"].includes(log.type))
    .reduce((sum, log) => sum + Number(log.profit || 0), 0);
}

function investmentPortfolioTotals() {
  const accounts = displayInvestmentAccounts();
  const principal = accounts.reduce((sum, account) => sum + Number(account.principal || 0), 0);
  const unrealized = accounts.reduce((sum, account) => sum + Number(account.returns || 0), 0);
  const realized = (state.portfolioLogs || [])
    .filter((log) => ["sale", "maturity", "fd_payout"].includes(log.type))
    .reduce((sum, log) => sum + Number(log.profit || 0), 0);
  return { principal, unrealized, realized };
}

function returnPercent(value, principal) {
  return principal ? roundMoney((Number(value) / principal) * 100) : 0;
}

function accountReturnTotal(account) {
  const unrealized = Number(account.returns || 0);
  if (RETURN_LOG_ACCOUNTS.includes(account.id)) return unrealized;
  return unrealized + realizedReturnsFor(account.id);
}

function renderInvestmentSummaryBubbles() {
  const container = document.getElementById("investmentSummaryBubbles");
  if (!container) return;
  const { principal, unrealized, realized } = investmentPortfolioTotals();
  const unrealizedPercent = returnPercent(unrealized, principal);
  const realizedPercent = returnPercent(realized, principal);
  const unrealizedClass = unrealized < 0 ? "negative" : unrealized > 0 ? "positive" : "";
  const realizedClass = realized < 0 ? "negative" : realized > 0 ? "positive" : "";
  container.innerHTML = `
    <article class="investment-summary-bubble">
      <span>Invested principal</span>
      <strong>${formatMoney(principal)}</strong>
      <p class="investment-summary-meta">Across all buckets including Bank Fund</p>
    </article>
    <article class="investment-summary-bubble">
      <span>Unrealized returns</span>
      <strong class="${unrealizedClass}">${formatSignedMoney(unrealized)}</strong>
      <p class="investment-summary-meta">${unrealizedPercent.toFixed(2)}% of invested principal</p>
    </article>
    <article class="investment-summary-bubble">
      <span>Realized returns</span>
      <strong class="${realizedClass}">${formatSignedMoney(realized)}</strong>
      <p class="investment-summary-meta">${realizedPercent.toFixed(2)}% of invested principal</p>
    </article>
  `;
}

function renderInvestmentReturnCards() {
  const container = document.getElementById("investmentReturnCards");
  if (!container) return;
  container.innerHTML = displayInvestmentAccounts().map((account) => {
    const principal = Number(account.principal || 0);
    // Bank Fund interest is excluded from the active graph, but its received
    // maturity/payout interest remains visible in the account card.
    const totalReturn = accountReturnTotal(account);
    const returnPct = returnPercent(totalReturn, principal);
    const returnClass = totalReturn < 0 ? "negative" : totalReturn > 0 ? "positive" : "";
    return `
      <article class="return-card">
        <h3>${account.name}</h3>
        <p><span>Principal</span><strong>${formatMoney(principal)}</strong></p>
        <p><span>Returns</span><strong class="${returnClass}">${formatSignedMoney(totalReturn)}</strong></p>
        <p><span>Return %</span><strong class="${returnClass}">${returnPct.toFixed(2)}%</strong></p>
        <p><span>Final value</span><strong>${formatMoney(principal + totalReturn)}</strong></p>
      </article>
    `;
  }).join("");
}

function returnBaselineBeforeDate(accountId, date) {
  const priorLogs = (state.portfolioLogs || [])
    .filter((log) => log.type === "return" && log.account === accountId && log.date < date)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id || "").localeCompare(String(b.id || "")));
  if (priorLogs.length) return Number(priorLogs[priorLogs.length - 1].profit || 0);
  return Number(accountById(accountId)?.returns || 0);
}

function logCurrentReturn(event) {
  event.preventDefault();
  const account = accountById(document.getElementById("returnAccount").value);
  if (!account) return;
  const inputValue = Number(document.getElementById("returnAmount").value || 0);
  const returnMode = document.getElementById("returnInputMode")?.value || "total";
  const date = document.getElementById("returnDate").value;
  const currentReturn = returnMode === "daily"
    ? returnBaselineBeforeDate(account.id, date) + inputValue
    : inputValue;
  const previousAccountReturn = Number(account.returns || 0);
  const hasEarlierReturnLog = state.portfolioLogs.some((log) => (
    log.type === "return" &&
    log.account === account.id &&
    log.date < date
  ));
  if (!hasEarlierReturnLog && previousAccountReturn !== currentReturn) {
    state.portfolioLogs.push({
      id: uid(),
      date: shiftIsoDate(date, -1),
      type: "return",
      account: account.id,
      amount: Number(account.principal || 0) + previousAccountReturn,
      profit: previousAccountReturn,
      note: "Seeded from previous account return",
    });
  }
  account.returns = roundMoney(currentReturn);
  syncInvestmentBalance(account);
  state.portfolioLogs = state.portfolioLogs.filter((log) => !(
    log.type === "return" &&
    log.account === account.id &&
    log.date === date
  ));
  state.portfolioLogs.push({
    id: uid(),
    date,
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
    showToast("Current return logged.");
  }).catch(() => showToast("Could not save current return.", "error"));
}

function logStockSale(event) {
  event.preventDefault();
  const account = accountById(document.getElementById("sellAccount").value);
  const bank = bankAccount();
  if (!account || !bank) return;
  let saleAmount = Number(document.getElementById("sellAmount").value || 0);
  let bookedProfit = Number(document.getElementById("sellProfit").value || 0);
  let remainingReturnsAfter = null;
  let remainingPrincipalAfter = null;
  if (document.getElementById("sellInputMode")?.value === "remaining") {
    const principalBefore = Number(document.getElementById("sellPrincipalBefore").value || 0);
    const principalAfter = Number(document.getElementById("sellPrincipalAfter").value || 0);
    const profitBefore = Number(document.getElementById("sellProfitBefore").value || 0);
    const profitAfter = Number(document.getElementById("sellProfitAfter").value || 0);
    const principalSold = principalBefore - principalAfter;
    bookedProfit = profitBefore - profitAfter;
    saleAmount = principalSold + bookedProfit;
    if (principalSold < 0) {
      showToast("Principal after sale cannot exceed principal before sale.", "error");
      return;
    }
    if (saleAmount < 0) {
      showToast("Sale proceeds cannot be negative.", "error");
      return;
    }
    bookedProfit = roundMoney(saleAmount - principalSold);
    saleAmount = roundMoney(saleAmount);
    remainingReturnsAfter = roundMoney(profitAfter);
    remainingPrincipalAfter = roundMoney(principalAfter);
  }
  const principalReduction = roundMoney(saleAmount - bookedProfit);
  bookedProfit = roundMoney(bookedProfit);
  saleAmount = roundMoney(saleAmount);
  const accountPrincipalBefore = Number(account.principal || 0);
  const accountReturnsBefore = Number(account.returns || 0);
  if (remainingPrincipalAfter !== null) {
    account.principal = remainingPrincipalAfter;
    account.returns = remainingReturnsAfter;
  } else {
    account.principal = roundMoney(Math.max(0, accountPrincipalBefore - principalReduction));
    account.returns = roundMoney(accountReturnsBefore - bookedProfit);
  }
  if (Math.abs(account.returns) < 1) account.returns = 0;
  syncInvestmentBalance(account);
  if (account.id === "ultra_short") {
    const totalMf = accountById("mutual_funds");
    if (totalMf) {
      totalMf.principal = roundMoney(Number(totalMf.principal || 0) + Number(account.principal || 0) - accountPrincipalBefore);
      totalMf.returns = roundMoney(Number(totalMf.returns || 0) + Number(account.returns || 0) - accountReturnsBefore);
      if (Math.abs(totalMf.returns) < 1) totalMf.returns = 0;
      syncInvestmentBalance(totalMf);
    }
  }
  bank.balance = roundMoney(Number(bank.balance || 0) + saleAmount);
  const saleDate = document.getElementById("sellDate").value;
  const receivingBankId = document.getElementById("sellBankAccount")?.value || defaultBankId();
  const saleTx = {
    id: uid(),
    date: saleDate,
    type: "bank_transfer",
    category: "Sale proceeds",
    account: "bank",
    bankAccountId: receivingBankId,
    bankAmount: saleAmount,
    amount: saleAmount,
    note: `Sale proceeds from ${account.name}`,
  };
  state.portfolioLogs.push({
    id: uid(),
    date: saleDate,
    type: "sale",
    account: account.id,
    amount: saleAmount,
    profit: bookedProfit,
    note: document.getElementById("sellNote").value.trim(),
  });
  state.transactions.push(saleTx);
  applyTransactionToBankRecord(saleTx, 1);
  saveState().then(() => {
    event.target.reset();
    document.getElementById("sellDate").value = today();
    renderAll();
    showToast("Sale logged.");
  }).catch(() => showToast("Could not save sale.", "error"));
}

function updateReturnPreview() {
  const account = accountById(document.getElementById("returnAccount")?.value);
  const preview = document.getElementById("returnPreview");
  if (!account || !preview) return;
  const value = Number(document.getElementById("returnAmount")?.value || 0);
  const date = document.getElementById("returnDate")?.value || today();
  const total = document.getElementById("returnInputMode")?.value === "daily"
    ? returnBaselineBeforeDate(account.id, date) + value
    : value;
  preview.textContent = `Calculated total return: ${formatMoney(total)}`;
}

function updateSalePreview() {
  const mode = document.getElementById("sellInputMode")?.value;
  const fields = document.getElementById("sellRemainingFields");
  const preview = document.getElementById("sellPreview");
  if (!fields || !preview) return;
  fields.hidden = mode !== "remaining";
  ["sellAmount", "sellProfit"].forEach((id) => {
    const input = document.getElementById(id);
    if (!input) return;
    input.required = mode !== "remaining";
    input.closest("label").hidden = mode === "remaining";
  });
  if (mode !== "remaining") return;
  prefillSaleBeforeBalances();
  const principalSold = Number(document.getElementById("sellPrincipalBefore")?.value || 0) - Number(document.getElementById("sellPrincipalAfter")?.value || 0);
  const profitBefore = Number(document.getElementById("sellProfitBefore")?.value || 0);
  const profitAfter = Number(document.getElementById("sellProfitAfter")?.value || 0);
  const profitSold = profitBefore - profitAfter;
  const saleAmount = principalSold + profitSold;
  preview.textContent = `Calculated: principal sold ${formatMoney(principalSold)}, booked profit ${formatSignedMoney(saleAmount - principalSold)}, sale proceeds ${formatMoney(saleAmount)}, remaining P/L ${formatMoney(profitAfter)}`;
}

function historicalSaleBeforeBalances(accountId, saleDate) {
  const account = accountById(accountId);
  if (!account) return { principal: 0, returns: 0 };
  let principal = Number(account.principal || 0);
  const eventsAfter = [
    ...(state.transactions || []).filter((tx) => tx.account === accountId && tx.date > saleDate)
      .map((tx) => ({ ...tx, source: "transaction" })),
    ...(state.portfolioLogs || []).filter((log) => log.account === accountId && log.date > saleDate)
      .map((log) => ({ ...log, source: "portfolio" })),
  ].sort((a, b) => b.date.localeCompare(a.date) || String(b.id || "").localeCompare(String(a.id || "")));
  eventsAfter.forEach((event) => {
    if (event.source === "transaction" && event.type === "investment") principal -= Number(event.amount || 0);
    if (event.source === "portfolio" && event.type === "sale") principal += Number(event.amount || 0) - Number(event.profit || 0);
    if (event.source === "portfolio" && event.type === "maturity") principal += Number(event.amount || 0);
  });
  const returnLogs = (state.portfolioLogs || [])
    .filter((log) => log.account === accountId && log.type === "return" && log.date <= saleDate)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id || "").localeCompare(String(b.id || "")));
  const returns = returnLogs.length ? Number(returnLogs[returnLogs.length - 1].profit || 0) : Number(account.returns || 0);
  return { principal: Math.max(0, principal), returns };
}

function prefillSaleBeforeBalances() {
  const principalInput = document.getElementById("sellPrincipalBefore");
  const profitInput = document.getElementById("sellProfitBefore");
  const accountId = document.getElementById("sellAccount")?.value;
  const saleDate = document.getElementById("sellDate")?.value;
  if (!principalInput || !profitInput || !accountId || !saleDate) return;
  const key = `${accountId}|${saleDate}`;
  if (prefillSaleBeforeBalances.lastKey === key && (principalInput.value || profitInput.value)) return;
  const balances = historicalSaleBeforeBalances(accountId, saleDate);
  principalInput.value = balances.principal.toFixed(2);
  profitInput.value = balances.returns.toFixed(2);
  prefillSaleBeforeBalances.lastKey = key;
}

function logMaturity(event) {
  event.preventDefault();
  const account = accountById(document.getElementById("maturityAccount").value);
  const bank = bankAccount();
  if (!account || !bank) return;
  const principal = roundMoney(document.getElementById("maturityPrincipal").value || 0);
  const returnAmount = roundMoney(document.getElementById("maturityReturn").value || 0);
  const date = document.getElementById("maturityDate").value;
  account.principal = roundMoney(Math.max(0, Number(account.principal || 0) - principal));
  syncInvestmentBalance(account);
  bank.balance = roundMoney(Number(bank.balance || 0) + principal + returnAmount);
  state.portfolioLogs.push({
    id: uid(),
    date,
    type: "maturity",
    account: account.id,
    amount: principal,
    profit: returnAmount,
    note: document.getElementById("maturityNote").value.trim(),
  });
  state.transactions.push({
    id: uid(),
    date,
    type: "income",
    category: "Investment return",
    account: "bank",
    bankAccountId: document.getElementById("maturityBankAccount")?.value || defaultBankId(),
    bankAmount: principal + returnAmount,
    amount: returnAmount,
    note: `Return from ${account.name} maturity`,
  });
  applyTransactionToBankRecord(state.transactions[state.transactions.length - 1], 1);
  saveState().then(() => {
    event.target.reset();
    document.getElementById("maturityDate").value = today();
    renderAll();
    showToast("Maturity logged.");
  }).catch(() => showToast("Could not save maturity.", "error"));
}

function logFdPayout(event) {
  event.preventDefault();
  const account = accountById(document.getElementById("fdPayoutAccount").value);
  const bank = bankAccount();
  if (!account || !bank) return;
  const payout = roundMoney(document.getElementById("fdPayoutAmount").value || 0);
  const date = document.getElementById("fdPayoutDate").value;
  bank.balance = roundMoney(Number(bank.balance || 0) + payout);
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
    bankAccountId: document.getElementById("fdPayoutBankAccount")?.value || defaultBankId(),
    amount: payout,
    note: `Monthly payout from ${account.name}`,
  });
  applyTransactionToBankRecord(state.transactions[state.transactions.length - 1], 1);
  saveState().then(() => {
    event.target.reset();
    document.getElementById("fdPayoutDate").value = today();
    renderAll();
    showToast("Bank Fund payout logged.");
  }).catch(() => showToast("Could not save Bank Fund payout.", "error"));
}

function addSip(event) {
  event.preventDefault();
  state.sips.push({
    id: uid(),
    account: document.getElementById("sipAccount").value,
    day: Math.min(31, Math.max(1, Number(document.getElementById("sipDay").value || 1))),
    amount: Number(document.getElementById("sipAmount").value || 0),
    label: document.getElementById("sipLabel").value.trim(),
    active: true,
    createdAt: today(),
    startMonth: currentMonthKey(),
    bankAccountId: document.getElementById("sipBankAccount")?.value || defaultBankId(),
    skippedMonths: [],
  });
  saveState().then(() => {
    event.target.reset();
    renderAll();
    showToast("SIP added.");
  }).catch(() => showToast("Could not save SIP.", "error"));
}

function saveSip(id) {
  const sip = state.sips.find((item) => item.id === id);
  if (!sip) return;
  sip.label = document.querySelector(`[data-sip-label="${id}"]`)?.value.trim() || sip.label;
  sip.day = Math.min(31, Math.max(1, Number(document.querySelector(`[data-sip-day="${id}"]`)?.value || sip.day)));
  sip.amount = Number(document.querySelector(`[data-sip-amount="${id}"]`)?.value || 0);
  sip.bankAccountId = document.querySelector(`[data-sip-bank="${id}"]`)?.value || defaultBankId();
  saveState().then(() => {
    renderAll();
    showToast("SIP updated.");
  }).catch(() => showToast("Could not update SIP.", "error"));
}

function refundPendingSip(installment) {
  const bank = bankAccount();
  if (bank && installment?.status === "pending") {
    const amount = Number(installment.amount || 0);
    bank.balance = roundMoney(Number(bank.balance || 0) + amount);
    const bankRecord = bankRecords().find((account) => account.id === (installment.bankAccountId || defaultBankId()));
    applyBankBalanceDelta(bankRecord, amount);
  }
}

function toggleSkipSip(id) {
  const sip = state.sips.find((item) => item.id === id);
  if (!sip) return;
  const monthKey = currentMonthKey();
  sip.skippedMonths = sip.skippedMonths || [];
  const skipped = sip.skippedMonths.includes(monthKey);
  if (skipped) {
    sip.skippedMonths = sip.skippedMonths.filter((month) => month !== monthKey);
  } else {
    sip.skippedMonths.push(monthKey);
    const installment = state.sipInstallments.find((item) => item.id === sipInstallmentId(id, monthKey));
    if (installment?.status === "pending") {
      refundPendingSip(installment);
      installment.status = "skipped";
    }
  }
  saveState().then(() => {
    renderAll();
    showToast(skipped ? "SIP unskipped for this month." : "SIP skipped for this month.");
  }).catch(() => showToast("Could not update SIP skip.", "error"));
}

function deleteSip(id) {
  const monthKey = currentMonthKey();
  const installment = state.sipInstallments.find((item) => item.id === sipInstallmentId(id, monthKey));
  if (installment?.status === "pending") {
    refundPendingSip(installment);
    installment.status = "cancelled";
  }
  state.sips = state.sips.map((sip) => sip.id === id ? { ...sip, active: false } : sip);
  saveState().then(() => {
    renderAll();
    showToast("SIP deleted.");
  }).catch(() => showToast("Could not delete SIP.", "error"));
}

function acceptSipInstallment(id) {
  const installment = state.sipInstallments.find((item) => item.id === id);
  if (!installment || installment.status !== "pending") return;
  const allocationInput = document.querySelector(`[data-sip-allocated="${id}"]`);
  const allocatedAmount = Number(allocationInput?.value);
  const grossAmount = Number(installment.amount || 0);
  if (!allocationInput || allocationInput.value.trim() === "" || !Number.isFinite(allocatedAmount)) {
    showToast("Enter the allocated amount before approving this SIP.", "error");
    allocationInput?.focus();
    return;
  }
  if (allocatedAmount < 0 || allocatedAmount > grossAmount) {
    showToast("Allocated amount must be between zero and the SIP amount.", "error");
    allocationInput.focus();
    return;
  }
  const feeAmount = grossAmount - allocatedAmount;
  installment.allocatedAmount = allocatedAmount;
  addInvestmentPrincipal(installment.account, allocatedAmount);
  state.transactions.push({
    id: uid(),
    date: today(),
    type: "investment",
    category: sipCategoryForAccount(installment.account),
    account: installment.account,
    bankAccountId: installment.bankAccountId || defaultBankId(),
    amount: allocatedAmount,
    note: `SIP accepted: ${installment.label || ""}`.trim(),
  });
  if (feeAmount > 0) {
    state.transactions.push({
      id: uid(),
      date: today(),
      type: "expense",
      category: "Other",
      account: "bank",
      amount: feeAmount,
      note: "Investment GST",
    });
  }
  installment.status = "accepted";
  installment.acceptedDate = today();
  saveState().then(() => {
    renderAll();
    showToast("SIP installment accepted.");
  }).catch(() => showToast("Could not accept SIP installment.", "error"));
}

function rejectSipInstallment(id) {
  const installment = state.sipInstallments.find((item) => item.id === id);
  if (!installment || installment.status !== "pending") return;
  refundPendingSip(installment);
  installment.status = "rejected";
  installment.rejectedDate = today();
  saveState().then(() => {
    renderAll();
    showToast("SIP installment rejected and refunded.");
  }).catch(() => showToast("Could not reject SIP installment.", "error"));
}

function updateSalary(event) {
  event.preventDefault();
  const amount = Number(document.getElementById("salaryAmount").value || 0);
  const date = document.getElementById("salaryDate").value;
  state.profile.monthlySalary = amount;
  state.salaryLogs.push({
    id: uid(),
    date,
    amount,
    reason: document.getElementById("salaryReason").value,
    note: document.getElementById("salaryNote").value.trim(),
  });
  saveState().then(() => {
    event.target.reset();
    document.getElementById("salaryDate").value = today();
    renderAll();
    showToast("Salary update saved.");
  }).catch(() => showToast("Could not save salary update.", "error"));
}

function bucketKey(date, mode) {
  const d = new Date(`${date}T00:00:00`);
  if (mode === "daily" || mode === "this_month") return date;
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
  if (mode === "this_month") {
    const end = new Date(`${anchorDate()}T00:00:00`);
    const start = new Date(end);
    start.setDate(1);
    const keys = [];
    for (let date = new Date(start); date <= end; date = addDays(date, 1)) {
      keys.push(formatDateKey(date, "daily"));
    }
    return keys;
  }
  if (mode === "previous_month") {
    const currentStart = new Date(`${anchorDate().slice(0, 7)}-01T00:00:00`);
    const start = addMonths(currentStart, -1);
    const end = addDays(currentStart, -1);
    const keys = [];
    for (let date = new Date(start); date <= end; date = addDays(date, 1)) {
      keys.push(formatDateKey(date, "daily"));
    }
    return keys;
  }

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

function dateFromBucketKey(label, mode) {
  const dateText = mode === "monthly" ? `${label}-01` : mode === "yearly" ? `${label}-01-01` : label;
  return new Date(`${dateText}T00:00:00`);
}

function customBucketKeys(unit, startIso, endIso, maxKeys = 31) {
  const keys = [];
  const endKey = bucketKey(endIso, unit);
  let date = dateFromBucketKey(bucketKey(startIso, unit), unit);
  while (formatDateKey(date, unit) <= endKey && keys.length < maxKeys) {
    keys.push(formatDateKey(date, unit));
    if (unit === "daily") date = addDays(date, 1);
    if (unit === "weekly") date = addDays(date, 7);
    if (unit === "monthly") date = addMonths(date, 1);
    if (unit === "yearly") date = addMonths(date, 12);
  }
  return keys;
}

function customUnit(startIso, endIso) {
  if (customBucketKeys("daily", startIso, endIso, 32).length <= 31) return "daily";
  if (customBucketKeys("weekly", startIso, endIso, 32).length <= 31) return "weekly";
  if (customBucketKeys("monthly", startIso, endIso, 32).length <= 31) return "monthly";
  return "yearly";
}

function rangeConfig(prefix, fallbackMode, fallbackCount) {
  const rawMode = document.getElementById(`${prefix}RangeMode`)?.value || fallbackMode;
  if (rawMode !== "custom") {
    const keys = bucketKeys(rawMode, fallbackCount);
    return {
      rawMode,
      mode: ["this_month", "previous_month"].includes(rawMode) ? "daily" : rawMode,
      count: keys.length,
      keys,
    };
  }

  let start = document.getElementById(`${prefix}StartDate`)?.value || `${anchorDate().slice(0, 7)}-01`;
  let end = document.getElementById(`${prefix}EndDate`)?.value || anchorDate();
  if (start > end) [start, end] = [end, start];
  const mode = customUnit(start, end);
  const keys = customBucketKeys(mode, start, end);
  return { rawMode, mode, count: keys.length, keys, start, end };
}

function previousBucketKey(label, mode) {
  const date = dateFromBucketKey(label, mode);
  if (mode === "daily") return formatDateKey(addDays(date, -1), mode);
  if (mode === "weekly") return formatDateKey(addDays(date, -7), mode);
  if (mode === "monthly") return formatDateKey(addMonths(date, -1), mode);
  return formatDateKey(addMonths(date, -12), mode);
}

function keysWithPrevious(keys, mode) {
  return keys.length ? [previousBucketKey(keys[0], mode), ...keys] : keys;
}

function pointCountFrom(id, fallback = 7) {
  const input = document.getElementById(id);
  const value = Number(input?.value || fallback);
  const normalized = Math.min(31, Math.max(2, value));
  if (input && Number(input.value) !== normalized) input.value = normalized;
  return normalized;
}

function renderOverviewInsights() {
  const container = document.getElementById("overviewInsights");
  if (!container) return;
  const mode = document.getElementById("overviewRangeMode")?.value || "monthly";
  const count = Math.min(31, Math.max(2, Number(document.getElementById("overviewPeriodCount")?.value || 3)));
  const extendedRows = groupedSeries(mode, count + 2);
  const rows = extendedRows.slice(-count);
  const current = rows[rows.length - 1] || {};
  const periodStart = extendedRows[extendedRows.length - count - 1] || rows[0] || {};
  const previousPeriodStart = extendedRows[extendedRows.length - count - 2] || periodStart;
  const previousPeriodEnd = extendedRows[extendedRows.length - count - 1] || periodStart;
  const spend = rows.map((row, index) => {
    const prior = index ? rows[index - 1] : periodStart;
    return Math.max(0, Number(row.expense || 0) - Number(prior.expense || 0));
  });
  const bankValues = rows.map((row) => Number(row.bank || 0));
  const moneyChange = Number(current.networth || 0) - Number(periodStart.networth || 0);
  const bankChange = Number(current.bank || 0) - Number(periodStart.bank || 0);
  const previousPoint = rows[rows.length - 2] || periodStart;
  const previousMoneyChange = Number(current.networth || 0) - Number(previousPoint.networth || 0);
  const previousBankChange = Number(current.bank || 0) - Number(previousPoint.bank || 0);
  const averageBank = bankValues.reduce((sum, value) => sum + value, 0) / Math.max(bankValues.length, 1);
  const averageSpend = spend.reduce((sum, value) => sum + value, 0) / Math.max(spend.length, 1);
  const periodLabel = mode === "weekly" ? "week" : mode === "yearly" ? "year" : "month";
  const deltaWithPercent = (value, base) => {
    const amount = Number(value) || 0;
    const className = amount > 0 ? "positive" : amount < 0 ? "negative" : "neutral";
    const arrow = amount > 0 ? "↑" : amount < 0 ? "↓" : "";
    const percent = base ? ` (${Math.abs((amount / Math.abs(base)) * 100).toFixed(1)}%)` : "";
    return `<span class="overview-delta ${className}">${arrow} ${formatMoney(Math.abs(amount))}${percent}</span>`;
  };
  const metric = (label, value, className = "") => `<article class="${className}"><span>${label}</span><strong>${value}</strong></article>`;
  const combinedMetric = (label, periodValue, previousValue, previousBase) => `<article class="overview-combined"><span>${label}</span><strong>${periodValue}</strong><div class="overview-vs-label">delta Vs previous ${periodLabel}</div>${previousValue(previousBase)}</article>`;
  const comparison = (label, value, base) => `<div class="overview-comparison"><strong>${label}</strong>${deltaWithPercent(value, base)}</div>`;
  container.innerHTML = [
    combinedMetric("Total money delta in period", deltaWithPercent(moneyChange, Number(periodStart.networth || 0)), (base) => deltaWithPercent(previousMoneyChange, base), Number(previousPoint.networth || 0)),
    combinedMetric("Bank balance delta in period", deltaWithPercent(bankChange, Number(periodStart.bank || 0)), (base) => deltaWithPercent(previousBankChange, base), Number(previousPoint.bank || 0)),
    metric("Average bank balance", formatMoney(averageBank)),
    metric("Lowest bank balance", formatMoney(Math.min(...bankValues))),
    metric("Highest bank balance", formatMoney(Math.max(...bankValues))),
    metric("Average spend", formatMoney(averageSpend)),
    metric("Lowest spend", formatMoney(Math.min(...spend))),
    metric("Highest spend", formatMoney(Math.max(...spend))),
  ].join("");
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
  const normalizedLabel = String(label).replace(/ start$/, "");
  if (mode === "monthly") {
    const parsed = new Date(`${normalizedLabel}-01T00:00:00`);
    return parsed.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
  }
  if (mode === "yearly") return String(label);
  return normalizedLabel === bucketKey(anchorDate(), mode) ? compactDateLabel(anchorDate(), "daily") : compactDateLabel(normalizedLabel, mode);
}

function bucketRangeLabel(label, mode) {
  if (mode === "daily") return compactDateLabel(label, mode);
  const start = dateFromBucketKey(label, mode);
  let end = start;
  if (mode === "weekly") end = addDays(start, 6);
  if (mode === "monthly") end = addDays(addMonths(start, 1), -1);
  if (mode === "yearly") end = addDays(addMonths(start, 12), -1);
  return `${compactDateLabel(localIsoDate(start), "daily")} - ${compactDateLabel(localIsoDate(end), "daily")}`;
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
  let bank = totalLoggedBankBalance();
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
      if (accountState[tx.account]) {
        accountState[tx.account].principal -= amount;
        if (tx.account === "ultra_short" && accountState.mutual_funds) {
          accountState.mutual_funds.principal -= amount;
        }
      }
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
        if (log.account === "ultra_short" && accountState.mutual_funds) {
          accountState.mutual_funds.principal += amount - profit;
          accountState.mutual_funds.returns += profit;
        }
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
  let totalPrincipal = () => Object.entries(accountState).reduce((sum, [id, account]) => (
    id === "ultra_short" ? sum : sum + Math.max(0, account.principal)
  ), 0);
  let totalReturns = () => Object.entries(accountState).reduce((sum, [id, account]) => (
    id === "ultra_short" ? sum : sum + account.returns
  ), 0);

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
        if (event.account === "ultra_short" && accountState.mutual_funds) {
          accountState.mutual_funds.principal += amount;
        }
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
      if (event.account === "ultra_short" && accountState.mutual_funds) {
        accountState.mutual_funds.principal = Math.max(0, accountState.mutual_funds.principal - (amount - profit));
        accountState.mutual_funds.returns -= profit;
      }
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

function overviewWindowSeries(startDate, endDate, endingBank = null) {
  const monthStart = startDate;
  const dates = [startDate];
  for (let cursor = new Date(`${startDate}T00:00:00`); localIsoDate(cursor) <= endDate; cursor = addDays(cursor, 1)) {
    dates.push(localIsoDate(cursor));
  }
  // Keep the opening point before start-date activity, then plot that activity
  // on the start date itself. This preserves same-day expenses and investments.
  const monthTransactions = state.transactions.filter((tx) => tx.date >= startDate && tx.date <= endDate);
  const monthLogs = (state.portfolioLogs || []).filter((log) => log.date >= startDate && log.date <= endDate);
  const bankNow = endingBank === null ? totalLoggedBankBalance() : Number(endingBank || 0);
  const bankDelta = (tx) => {
    if (tx.type === "income") return Number(tx.amount || 0);
    if (tx.type === "expense" || tx.type === "investment") return -Number(tx.amount || 0);
    return 0;
  };
  const portfolioBankDelta = (log) => {
    if (log.type === "sale" || log.type === "maturity" || log.type === "fd_payout") return Number(log.amount || 0);
    return 0;
  };
  const totalBankDelta = monthTransactions.reduce((sum, tx) => sum + bankDelta(tx), 0)
    + monthLogs.reduce((sum, log) => sum + portfolioBankDelta(log), 0);
  let bank = bankNow - totalBankDelta;
  const investmentByDay = new Map();
  const expenseByDay = new Map();
  monthTransactions.forEach((tx) => {
    if (tx.type === "investment") investmentByDay.set(tx.date, (investmentByDay.get(tx.date) || 0) + Number(tx.amount || 0));
    if (tx.type === "expense") expenseByDay.set(tx.date, (expenseByDay.get(tx.date) || 0) + Number(tx.amount || 0));
  });
  monthLogs.forEach((log) => {
    // Investment flow is net principal movement: maturity and sale remove
    // principal, while a reinvestment transaction adds it back.
    if (log.type === "maturity") {
      investmentByDay.set(log.date, (investmentByDay.get(log.date) || 0) - Number(log.amount || 0));
    }
    if (log.type === "sale") {
      investmentByDay.set(log.date, (investmentByDay.get(log.date) || 0) - Math.max(0, Number(log.amount || 0) - Number(log.profit || 0)));
    }
  });
  const returnLogsByAccount = new Map();
  (state.portfolioLogs || []).filter((log) => log.type === "return").sort((a, b) => a.date.localeCompare(b.date)).forEach((log) => {
    if (!returnLogsByAccount.has(log.account)) returnLogsByAccount.set(log.account, []);
    returnLogsByAccount.get(log.account).push(log);
  });
  const lastProfit = (account) => {
    const rows = returnLogsByAccount.get(account) || [];
    const before = rows.filter((log) => log.date < monthStart);
    return Number((before[before.length - 1] || {}).profit || 0);
  };
  // The total Mutual funds return log already includes Ultra Short. Use the
  // total MF log plus stocks here so Ultra Short is not counted twice.
  const previousProfit = {
    mutual_funds: lastProfit("mutual_funds"),
    stocks_index: lastProfit("stocks_index"),
    us_stocks: lastProfit("us_stocks"),
  };
  let invested = 0;
  let expense = 0;
  let income = 0;
  let profit = 0;
  return dates.map((date, index) => {
    const eventDate = index === 0 ? null : date;
    if (index > 0) {
      monthTransactions.filter((tx) => tx.date === eventDate).forEach((tx) => { bank += bankDelta(tx); });
      monthLogs.filter((log) => log.date === eventDate).forEach((log) => { bank += portfolioBankDelta(log); });
    }
    if (eventDate) {
      invested += investmentByDay.get(eventDate) || 0;
      expense += expenseByDay.get(eventDate) || 0;
      income += monthTransactions.filter((tx) => tx.date === eventDate && tx.type === "income")
        .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    }
    ["mutual_funds", "stocks_index", "us_stocks"].forEach((account) => {
      const rows = returnLogsByAccount.get(account) || [];
      const log = eventDate ? rows.filter((item) => item.date === eventDate).slice(-1)[0] : null;
      if (log) {
        profit += Number(log.profit || 0) - previousProfit[account];
        previousProfit[account] = Number(log.profit || 0);
      }
    });
    return { label: index === 0 ? `${monthStart} start` : date, bank, investment: invested, expense, income, networth: bank + invested + profit, profit };
  });
}

function monthOverviewSeries(monthKey = anchorDate().slice(0, 7), endingBank = null) {
  const monthStart = `${monthKey}-01`;
  const nextMonth = addMonths(new Date(`${monthStart}T00:00:00`), 1);
  const monthEnd = localIsoDate(addDays(nextMonth, -1));
  const endDate = monthKey === anchorDate().slice(0, 7) ? anchorDate() : monthEnd;
  return overviewWindowSeries(monthStart, endDate, endingBank);
}

function bankBalanceAtDate(date) {
  const currentBank = totalLoggedBankBalance();
  const afterTransactions = state.transactions.filter((tx) => tx.date > date);
  const afterLogs = (state.portfolioLogs || []).filter((log) => log.date > date);
  return currentBank
    - afterTransactions.reduce((sum, tx) => {
      if (tx.type === "income") return sum + Number(tx.amount || 0);
      if (tx.type === "expense" || tx.type === "investment") return sum - Number(tx.amount || 0);
      return sum;
    }, 0)
    - afterLogs.reduce((sum, log) => ["sale", "maturity", "fd_payout"].includes(log.type) ? sum + Number(log.amount || 0) : sum, 0);
}

function categoryTotals(type, mode = null, count = null, keysOverride = null) {
  const keys = keysOverride ? new Set(keysOverride) : mode && count ? selectedKeys(mode, count) : null;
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
  const { start, end } = overviewCurrentWindow();
  const data = new Map();
  state.transactions.filter((tx) => tx.type === type && tx.date >= start && tx.date <= end).forEach((tx) => {
    data.set(tx.category, (data.get(tx.category) || 0) + Number(tx.amount));
  });
  return Array.from(data.entries()).map(([label, value]) => ({ label, value }));
}

function monthTransactionsTotal(type) {
  const month = anchorDate().slice(0, 7);
  return state.transactions.filter((tx) => tx.type === type && tx.date.slice(0, 7) === month)
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
}

function overviewCurrentWindow() {
  const currentDate = anchorDate();
  const currentMonthStart = new Date(`${currentDate.slice(0, 7)}-01T00:00:00`);
  const currentDay = Number(currentDate.slice(8, 10));
  const start = currentDay >= 25
    ? localIsoDate(new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth(), 25))
    : localIsoDate(new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() - 1, 25));
  return { start, end: currentDate };
}

function currentMonthInvestmentDistribution() {
  const { start, end } = overviewCurrentWindow();
  const totals = new Map();
  state.transactions.filter((tx) => (
    tx.type === "investment" &&
    tx.account !== "bank_fund" &&
    tx.date >= start &&
    tx.date <= end
  )).forEach((tx) => {
    const label = tx.account === "ultra_short" ? "Ultra Short Fund"
      : tx.account === "mutual_funds" ? "Mutual funds"
        : tx.account === "stocks_index" ? "Stocks / Index"
          : tx.account === "bank_fund" ? "Bank Fund" : (tx.category || "Other");
    totals.set(label, (totals.get(label) || 0) + Number(tx.amount || 0));
  });
  (state.portfolioLogs || [])
    .filter((log) => (
      log.account !== "bank_fund" &&
      log.date >= start &&
      log.date <= end &&
      ["maturity", "sale"].includes(log.type)
    ))
    .forEach((log) => {
      const account = accountById(log.account);
      const label = account?.name || log.account;
      const principal = log.type === "sale"
        ? Number(log.amount || 0) - Number(log.profit || 0)
        : Number(log.amount || 0);
      totals.set(label, (totals.get(label) || 0) - principal);
    });
  return Array.from(totals.entries())
    .map(([label, value]) => ({ label, value: Math.max(0, value) }))
    .filter((item) => item.value > 0);
}

function returnBaselines() {
  const latestLoggedReturn = {};
  (state.portfolioLogs || [])
    .filter((log) => log.type === "return")
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id || "").localeCompare(String(b.id || "")))
    .forEach((log) => {
      latestLoggedReturn[log.account] = Number(log.profit || 0);
    });

  return Object.fromEntries(investmentAccounts().map((account) => [
    account.id,
    Number(account.returns || 0) - Number(latestLoggedReturn[account.id] || 0),
  ]));
}

function activeInvestmentIds() {
  const toggles = Array.from(document.querySelectorAll(".investment-toggle"));
  if (!toggles.length) return INVESTMENT_GRAPH_IDS;
  return toggles.filter((input) => input.checked)
    .map((input) => input.value)
    .filter((id) => INVESTMENT_GRAPH_IDS.includes(id));
}

function activePnlIds() {
  const toggles = Array.from(document.querySelectorAll(".pnl-toggle"));
  if (!toggles.length) return DAILY_PNL_ACCOUNTS;
  return toggles.map((input) => input.value).filter((id, index) => toggles[index].checked);
}

function investmentValueSeries(selectedIds, mode, count = pointCount(), keysOverride = null) {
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
  const displaySnapshot = (id) => {
    if (id === "mutual_funds_other") {
      const total = accountState.mutual_funds || { principal: 0, returns: 0, realizedReturns: 0 };
      const ultra = accountState.ultra_short || { principal: 0, returns: 0, realizedReturns: 0 };
      return {
        principal: Math.max(0, Number(total.principal || 0) - Number(ultra.principal || 0)),
        returns: Number(total.returns || 0) - Number(ultra.returns || 0),
      };
    }
    const account = accountState[id] || { principal: 0, returns: 0, realizedReturns: 0 };
    return {
      principal: Number(account.principal || 0),
      returns: Number(account.returns || 0),
    };
  };
  const selectedSnapshot = () => INVESTMENT_DISPLAY_ORDER.filter((id) => selectedSet.has(id)).reduce((sum, id) => {
    const item = displaySnapshot(id);
    sum.principal += item.principal;
    sum.returns += item.returns;
    return sum;
  }, { principal: 0, returns: 0 });

  state.transactions.forEach((tx) => {
    if (tx.type === "investment" && accountState[tx.account]) {
      events.push({ date: tx.date, type: "investment", account: tx.account, amount: Number(tx.amount || 0), profit: 0 });
    }
  });
  (state.portfolioLogs || []).forEach((log) => {
    // Bank Fund is tracked through the Bank Fund/account section, not as a
    // movement in the active investment-value graph.
    if (log.account === "bank_fund") return;
    if (accountState[log.account]) {
      events.push({ date: log.date, type: log.type, account: log.account, amount: Number(log.amount || 0), profit: Number(log.profit || 0) });
    }
  });

  events.sort((a, b) => a.date.localeCompare(b.date));
  events.forEach((event) => {
    const account = accountState[event.account];
    if (!account) return;
    if (event.type === "investment") {
      account.principal -= event.amount;
      if (event.account === "ultra_short" && accountState.mutual_funds) {
        accountState.mutual_funds.principal -= event.amount;
      }
    }
    if (event.type === "sale") {
      account.principal += event.amount - event.profit;
      account.returns += event.profit;
      if (event.account === "ultra_short" && accountState.mutual_funds) {
        accountState.mutual_funds.principal += event.amount - event.profit;
        accountState.mutual_funds.returns += event.profit;
      }
    }
    if (event.type === "maturity") account.principal += event.amount;
  });

  const grouped = new Map();

  events.forEach((event) => {
    const account = accountState[event.account];
    if (event.type === "investment") {
      account.principal += event.amount;
      if (event.account === "ultra_short" && accountState.mutual_funds) {
        accountState.mutual_funds.principal += event.amount;
      }
    }
    if (event.type === "return") account.returns = (baselineReturns[event.account] || 0) + event.profit;
    if (event.type === "sale") {
      account.principal = Math.max(0, account.principal - (event.amount - event.profit));
      account.returns -= event.profit;
      account.returns = Math.max(account.returns, -account.principal);
      if (event.account === "ultra_short" && accountState.mutual_funds) {
        accountState.mutual_funds.principal = Math.max(0, accountState.mutual_funds.principal - (event.amount - event.profit));
        accountState.mutual_funds.returns -= event.profit;
        accountState.mutual_funds.returns = Math.max(accountState.mutual_funds.returns, -accountState.mutual_funds.principal);
      }
    }
    if (event.type === "maturity") {
      account.principal = Math.max(0, account.principal - event.amount);
    }
    const snapshot = selectedSnapshot();
    const key = bucketKey(event.date, mode);
    grouped.set(key, {
      label: key,
      principal: snapshot.principal,
      returns: snapshot.returns,
      final: snapshot.principal + snapshot.returns,
    });
  });

  if (!grouped.size) {
    const snapshot = selectedSnapshot();
    const key = bucketKey(today(), mode);
    grouped.set(key, {
      label: key,
      principal: snapshot.principal,
      returns: snapshot.returns,
      final: snapshot.principal + snapshot.returns,
    });
  }

  let keys = keysOverride || bucketKeys(mode, count);
  if (mode === "daily" && !keysOverride) {
    const filteredKeys = [];
    let cursor = new Date(`${anchorDate()}T00:00:00`);
    while (filteredKeys.length < count && cursor >= new Date("2000-01-01T00:00:00")) {
      const date = localIsoDate(cursor);
      const weekend = isWeekend(date);
      const hasWeekendActivity = weekend && hasSelectedWeekendInvestmentActivity(date, selectedSet);
      if (!weekend || hasWeekendActivity) filteredKeys.unshift(date);
      cursor = addDays(cursor, -1);
    }
    if (!filteredKeys.length) filteredKeys.push(anchorDate());
    keys = filteredKeys;
  }
  let last = latestSnapshotBefore(grouped, keys[0]) || { principal: 0, returns: 0, final: 0 };
  return keys.map((key) => {
    if (grouped.has(key)) last = grouped.get(key);
    return { ...last, label: key };
  });
}

function expenseTrendRows(mode, count, cumulative, keysOverride = null) {
  const keys = keysOverride || bucketKeys(mode, count);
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

function latestReturnSnapshotBefore(accountId, date) {
  const rows = (state.portfolioLogs || [])
    .filter((log) => log.type === "return" && log.account === accountId && log.date < date)
    .sort((a, b) => a.date.localeCompare(b.date));
  return rows.length ? Number(rows[rows.length - 1].profit || 0) : 0;
}

function isWeekend(isoDate) {
  const date = new Date(`${isoDate}T00:00:00`);
  const day = date.getDay();
  return day === 0 || day === 6;
}

function hasSelectedWeekendReturnLog(isoDate, selectedSet) {
  return (state.portfolioLogs || []).some((log) => (
    log.type === "return" &&
    (
      selectedSet.has(log.account) ||
      (selectedSet.has("mutual_funds_other") && ["mutual_funds", "ultra_short"].includes(log.account))
    ) &&
    log.date === isoDate &&
    Number(log.profit || 0) !== 0
  ));
}

function hasSelectedWeekendInvestmentActivity(isoDate, selectedSet) {
  const selectedActual = (account) => (
    selectedSet.has(account) ||
    (selectedSet.has("mutual_funds_other") && ["mutual_funds", "ultra_short"].includes(account))
  );
  if (state.transactions.some((tx) => tx.type === "investment" && selectedActual(tx.account) && tx.date === isoDate)) {
    return true;
  }
  return (state.portfolioLogs || []).some((log) => (
    selectedActual(log.account) &&
    log.date === isoDate &&
    ["return", "sale", "maturity", "fd_payout"].includes(log.type) &&
    (Number(log.amount || 0) !== 0 || Number(log.profit || 0) !== 0)
  ));
}

function dailyProfitLossSeries(selectedIds, count) {
  const accountIds = RETURN_LOG_ACCOUNTS;
  const selectedSet = new Set(selectedIds);
  const keys = [];
  const end = new Date(`${anchorDate()}T00:00:00`);
  const logsByDate = new Map();
  (state.portfolioLogs || [])
    .filter((log) => log.type === "return" && accountIds.includes(log.account))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id || "").localeCompare(String(b.id || "")))
    .forEach((log) => {
      const key = `${log.date}|${log.account}`;
      logsByDate.set(key, Number(log.profit || 0));
    });

  const previous = Object.fromEntries(accountIds.map((id) => [id, 0]));
  const previousDisplay = Object.fromEntries(DAILY_PNL_ACCOUNTS.map((id) => [id, 0]));
  let cursor = new Date(end);
  // Keep two hidden dates before the visible range. They establish the prior
  // logged profit for the first visible point without changing its true delta.
  while (keys.length < count + 2 && cursor >= new Date("2000-01-01T00:00:00")) {
    const date = localIsoDate(cursor);
    const weekend = isWeekend(date);
    const hasWeekendLog = weekend && hasSelectedWeekendReturnLog(date, selectedSet);
    if (!weekend || hasWeekendLog) keys.unshift(date);
    cursor = addDays(cursor, -1);
  }

  if (!keys.length) keys.push(anchorDate());

  const calculatedRows = keys.map((date) => {
    let daily = 0;
    const touched = new Set();
    accountIds.forEach((id) => {
      const key = `${date}|${id}`;
      if (!logsByDate.has(key)) return;
      previous[id] = logsByDate.get(key);
      if (id === "mutual_funds" || id === "ultra_short") touched.add("mutual_funds_other");
      if (id === "ultra_short") touched.add("ultra_short");
      if (id === "stocks_index") touched.add("stocks_index");
      if (id === "us_stocks") touched.add("us_stocks");
    });
    const displayValues = {
      mutual_funds_other: previous.mutual_funds - previous.ultra_short,
      ultra_short: previous.ultra_short,
      stocks_index: previous.stocks_index,
      us_stocks: previous.us_stocks,
    };
    DAILY_PNL_ACCOUNTS.forEach((id) => {
      if (!touched.has(id)) return;
      if (selectedSet.has(id)) daily += displayValues[id] - previousDisplay[id];
      previousDisplay[id] = displayValues[id];
    });
    return { label: date, daily };
  });
  const visibleRows = calculatedRows.slice(2);
  let runningTotal = 0;
  return visibleRows.map((row) => {
    runningTotal += row.daily;
    return { ...row, total: runningTotal };
  });
}

function bucketReturnChanges(rows) {
  return rows.slice(1).map((row, index) => {
    const previous = rows[index];
    return {
      label: row.label,
      value: Number(row.returns || 0) - Number(previous.returns || 0),
    };
  });
}

function selectedAccountReturnChange(accountId, mode, count, keysOverride = null) {
  const rows = investmentValueSeries([accountId], mode, count + 1, keysOverride);
  if (rows.length < 2) return 0;
  return Number(rows[rows.length - 1].returns || 0) - Number(rows[0].returns || 0);
}

function majorReturnContribution(items, totalChange) {
  if (!items.length) return null;
  let major;
  if (totalChange > 0) {
    major = items.filter((row) => row.value > 0).sort((a, b) => b.value - a.value)[0];
  } else if (totalChange < 0) {
    major = items.filter((row) => row.value < 0).sort((a, b) => a.value - b.value)[0];
  } else {
    major = items.slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  }
  if (!major || !Number(major.value || 0)) return null;
  const percent = totalChange ? (Math.abs(major.value) / Math.abs(totalChange)) * 100 : null;
  return { ...major, percent, totalChange };
}

function renderInvestmentSummary(rows, mode, count, keysOverride = null) {
  const summary = document.getElementById("investmentSummary");
  if (!summary) return;
  const extendedKeys = keysOverride ? keysWithPrevious(keysOverride, mode) : null;
  const extendedRows = investmentValueSeries(activeInvestmentIds(), mode, count + 1, extendedKeys);
  const changes = bucketReturnChanges(extendedRows);
  const totalChange = changes.reduce((sum, row) => sum + Number(row.value || 0), 0);
  const previousChange = changes.length > 1 ? changes[changes.length - 2] : { value: 0 };
  const previousDateReturn = Number(previousChange.value || 0);
  const accountChanges = activeInvestmentIds().map((id) => ({
    label: accountName(id),
    value: selectedAccountReturnChange(id, mode, count, extendedKeys),
  }));
  const major = majorReturnContribution(accountChanges, totalChange);
  const highest = changes.slice().sort((a, b) => b.value - a.value)[0];
  const lowest = changes.slice().sort((a, b) => a.value - b.value)[0];
  const period = timelineLabel(mode);
  const rangeKeys = new Set(keysOverride || bucketKeys(mode, count));
  const dividendIncome = state.transactions
    .filter((tx) => tx.type === "income" && tx.category === "Dividend" && rangeKeys.has(bucketKey(tx.date, mode)))
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  summary.innerHTML = [
    summaryRow("Total return", formatSummaryMoney(totalChange)),
    summaryRow(`Previous ${period} return`, formatSummaryMoney(previousDateReturn)),
    summaryRow("Major contributor", major ? `${major.label} (${formatSummaryMoney(major.value)}${major.percent === null ? "" : ` | ${major.percent.toFixed(1)}%`})` : `<span class="neutral">No movement yet</span>`),
    summaryRow(`Highest ${period} return`, highest ? `${chartDateLabel(highest.label, mode)} (${formatSummaryMoney(highest.value)})` : `<span class="neutral">--</span>`),
    summaryRow(`Lowest ${period} return`, lowest ? `${chartDateLabel(lowest.label, mode)} (${formatSummaryMoney(lowest.value)})` : `<span class="neutral">--</span>`),
    summaryRow("Dividend income", dividendIncome ? formatMoney(dividendIncome) : `<span class="neutral">${formatMoney(0)}</span>`),
    summaryRow(`Average ${period} return`, formatSummaryMoney(changes.length ? totalChange / changes.length : 0)),
  ].join("");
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
  { key: "profit", label: "Profit", color: chartPalette.profit, dashed: true },
];

function activeChartSeries() {
  const selected = Array.from(document.querySelectorAll(".series-toggle:checked")).map((input) => input.value);
  return chartSeries.filter((series) => selected.includes(series.key));
}

function prepareCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const fallbackWidth = Number(canvas.dataset.baseWidth || canvas.getAttribute("width") || 900);
  const fallbackHeight = Number(canvas.dataset.baseHeight || canvas.getAttribute("height") || 320);
  if (!canvas.dataset.baseWidth) canvas.dataset.baseWidth = fallbackWidth;
  if (!canvas.dataset.baseHeight) canvas.dataset.baseHeight = fallbackHeight;
  const width = Math.round(rect.width || fallbackWidth);
  const height = Math.round(rect.height || fallbackHeight);
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  const targetWidth = Math.round(width * ratio);
  const targetHeight = Math.round(height * ratio);
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

function drawLineChart(canvas, rows, hoverIndex = null, mode = "daily") {
  const { ctx, width, height } = prepareCanvas(canvas);
  const pad = { top: 36, right: 36, bottom: 64, left: 74 };
  ctx.font = "13px system-ui";
  ctx.fillStyle = chartPalette.axisText;

  const seriesToDraw = chartSeries.filter((series) => ["networth", "bank", "income", "expense", "investment", "profit"].includes(series.key));
  const values = rows.flatMap((row) => seriesToDraw.map((series) => row[series.key]));
  const max = Math.max(...values, 1) * 1.12;
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - (value / max) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index),
    y: y(row.networth),
    label: mode === "daily" ? chartDateLabel(row.label, mode) : bucketRangeLabel(row.label, mode),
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
    ctx.setLineDash(series.dashed ? [7, 5] : []);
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
    if (series.dashed) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = series.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 19);
      ctx.lineTo(x + 16, 19);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillRect(x, 14, 10, 10);
    }
    ctx.fillStyle = chartPalette.axisText;
    ctx.fillText(series.label, x + 22, 24);
    x += ctx.measureText(series.label).width + 48;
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
  const { ctx, width, height } = prepareCanvas(canvas);
  const sortedItems = items.slice().sort((a, b) => Number(b.value || 0) - Number(a.value || 0));
  const stacked = options.legendBelow || window.matchMedia("(max-width: 640px)").matches;
  const legendColumns = stacked ? Math.max(1, Number(options.legendColumns || 1)) : 1;
  const legendRows = Math.ceil(sortedItems.length / legendColumns);
  const legendHeight = stacked ? 26 + legendRows * 22 : 0;
  const legendWidth = stacked ? width - 24 : Math.min(210, width * 0.48);
  const chartLeft = stacked ? 0 : legendWidth + 18;
  const chartWidth = stacked ? width : Math.max(120, width - chartLeft - 12);
  const cx = chartLeft + chartWidth / 2;
  const cy = stacked ? legendHeight + (height - legendHeight) / 2 + 8 : height / 2 + 8;
  const radius = Math.max(42, Math.min(chartWidth, height - legendHeight - 42) * (stacked ? 0.44 : 0.36));
  const total = sortedItems.reduce((sum, item) => sum + item.value, 0);
  const colors = chartPalette.slices;
  if (!total) {
    ctx.fillStyle = "#65736d";
    ctx.fillText("No data yet", cx - 30, cy);
    return;
  }
  let start = -Math.PI / 2;
  sortedItems.forEach((item, index) => {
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
  sortedItems.forEach((item, index) => {
    const legendRowsPerColumn = Math.ceil(sortedItems.length / legendColumns);
    const legendRow = stacked ? index % legendRowsPerColumn : index;
    const legendColumn = stacked ? Math.floor(index / legendRowsPerColumn) : 0;
    const legendY = stacked ? 22 + legendRow * 22 : 20 + index * 24;
    const legendX = stacked ? 12 + legendColumn * (legendWidth / legendColumns) : 12;
    const percent = total ? (item.value / total) * 100 : 0;
    const amount = options.compactAmounts ? formatCompactMoney(item.value) : formatMoney(item.value);
    const label = fitCanvasText(ctx, `${item.label}: ${amount} (${percent.toFixed(1)}%)`, (legendWidth / legendColumns) - 34);
    ctx.fillStyle = colors[index % colors.length];
    ctx.fillRect(legendX, legendY - 10, 10, 10);
    ctx.fillStyle = chartPalette.labelText;
    ctx.fillText(label, legendX + 16, legendY);
  });
}

const returnSeries = [
  { key: "principal", label: "Invested amount", color: chartPalette.investment, dashed: true },
  { key: "returns", label: "Profit / loss", color: chartPalette.income },
  { key: "final", label: "Final amount", color: chartPalette.networth },
];

function drawReturnChart(canvas, rows, hoverIndex = null, mode = "daily") {
  const { ctx, width, height } = prepareCanvas(canvas);
  const pad = { top: 36, right: 36, bottom: 64, left: 74 };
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
    label: mode === "daily" ? chartDateLabel(row.label, mode) : bucketRangeLabel(row.label, mode),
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

const pnlSeries = [
  { key: "daily", label: "One-day P/L", color: chartPalette.income },
  { key: "total", label: "Total profit", color: chartPalette.networth, dashed: true },
];

function drawExpenseTrendChart(canvas, rows, hoverIndex = null, mode = "daily") {
  const { ctx, width, height } = prepareCanvas(canvas);
  const pad = { top: 34, right: 36, bottom: 64, left: 74 };
  ctx.font = "13px system-ui";

  const values = rows.map((row) => row.expense);
  const max = Math.max(...values, 1) * 1.12;
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - (value / max) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index),
    y: y(row.expense),
    label: mode === "daily" ? chartDateLabel(row.label, mode) : bucketRangeLabel(row.label, mode),
    values: { expense: row.expense },
    distribution: index === 0 && String(row.label).endsWith(" start")
      ? []
      : (expenseChartState.distributions.get(String(row.label).replace(/ start$/, "")) || []),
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
    drawExpenseTooltip(ctx, width, points[hoverIndex], y);
  }
  return points;
}

function expenseDistributionForPoint(label, mode) {
  const key = String(label).replace(/ start$/, "");
  const totals = new Map();
  state.transactions
    .filter((tx) => tx.type === "expense" && bucketKey(tx.date, mode) === key)
    .forEach((tx) => totals.set(tx.category, (totals.get(tx.category) || 0) + Number(tx.amount || 0)));
  return Array.from(totals.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}

function expenseDistributionsForKeys(mode, keys) {
  const allowed = new Set(keys);
  const distributions = new Map();
  state.transactions
    .filter((tx) => tx.type === "expense")
    .forEach((tx) => {
      const key = bucketKey(tx.date, mode);
      if (!allowed.has(key)) return;
      const rows = distributions.get(key) || new Map();
      rows.set(tx.category, (rows.get(tx.category) || 0) + Number(tx.amount || 0));
      distributions.set(key, rows);
    });
  return new Map(Array.from(distributions.entries()).map(([key, rows]) => [
    key,
    Array.from(rows.entries()).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
  ]));
}

function drawExpenseTooltip(ctx, width, point, y) {
  const distribution = point.distribution || [];
  const total = Number(point.values.expense || 0);
  const lines = distribution.length
    ? distribution.map((item, index) => ({
      label: item.label,
      value: item.value,
      color: chartPalette.slices[index % chartPalette.slices.length],
    }))
    : [{ label: "No spend", value: 0, color: chartPalette.axisText }];
  const title = point.label;
  ctx.save();
  ctx.strokeStyle = chartPalette.guide;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(point.x, 36);
  ctx.lineTo(point.x, 316);
  ctx.stroke();
  ctx.fillStyle = chartPalette.expense;
  ctx.beginPath();
  ctx.arc(point.x, y(total), 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = "12px system-ui";
  const textLines = [`Spend: ${formatMoney(total)}`, ...lines.map((line) => {
    const percent = total ? ` (${((line.value / total) * 100).toFixed(1)}%)` : "";
    return `${line.label}: ${formatMoney(line.value)}${percent}`;
  })];
  const tooltipWidth = Math.max(...[title, ...textLines].map((text) => ctx.measureText(text).width)) + 36;
  const tooltipHeight = 39 + textLines.length * 18;
  const tooltipX = Math.min(Math.max(10, point.x + 12), width - tooltipWidth - 10);
  const tooltipY = Math.max(12, point.y - tooltipHeight - 12);
  ctx.fillStyle = "rgba(23, 33, 29, 0.94)";
  roundRect(ctx, tooltipX, tooltipY, tooltipWidth, tooltipHeight, 8);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(title, tooltipX + 11, tooltipY + 19);
  ctx.strokeStyle = "rgba(226, 232, 240, 0.52)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(tooltipX + 11, tooltipY + 53);
  ctx.lineTo(tooltipX + tooltipWidth - 11, tooltipY + 53);
  ctx.stroke();
  textLines.forEach((text, index) => {
    const lineY = index === 0 ? tooltipY + 39 : tooltipY + 67 + (index - 1) * 18;
    ctx.fillStyle = index === 0 ? chartPalette.expense : lines[index - 1].color;
    ctx.fillRect(tooltipX + 11, lineY - 9, 8, 8);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, tooltipX + 25, lineY);
  });
  ctx.restore();
}

function drawPnlChart(canvas, rows, hoverIndex = null, options = {}) {
  const { ctx, width, height } = prepareCanvas(canvas);
  const showTotal = options.showTotal !== false;
  const pad = { top: 34, right: 36, bottom: 64, left: 74 };
  ctx.font = "13px system-ui";

  const activeSeries = showTotal ? pnlSeries : pnlSeries.filter((series) => series.key !== "total");
  const values = rows.flatMap((row) => activeSeries.map((series) => row[series.key]));
  const max = Math.max(...values, 1) * 1.12;
  const min = Math.min(...values, 0) * 1.12;
  const span = Math.max(max - min, 1);
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - ((value - min) / span) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index),
    y: y(row.daily),
    label: chartDateLabel(row.label, "daily"),
    values: Object.fromEntries(activeSeries.map((series) => [series.key, row[series.key]])),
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

  const drawPnlLine = (key) => {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    rows.forEach((row, index) => {
      const xx = x(index);
      const yy = y(row[key]);
      if (index === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    });
    ctx.stroke();
  };

  const zeroY = y(0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.left, pad.top, width - pad.left - pad.right, Math.max(0, zeroY - pad.top));
  ctx.clip();
  ctx.strokeStyle = chartPalette.income;
  ctx.lineWidth = 1.8;
  drawPnlLine("daily");
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.left, zeroY, width - pad.left - pad.right, Math.max(0, height - pad.bottom - zeroY));
  ctx.clip();
  ctx.strokeStyle = chartPalette.expense;
  ctx.lineWidth = 1.8;
  drawPnlLine("daily");
  ctx.restore();

  // Keep a clear white reference line at zero so profit and loss are easy to
  // distinguish even when the plotted values are small.
  ctx.save();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(pad.left, zeroY);
  ctx.lineTo(width - pad.right, zeroY);
  ctx.stroke();
  ctx.restore();

  if (showTotal) {
    ctx.strokeStyle = chartPalette.networth;
    ctx.lineWidth = 2.1;
    ctx.setLineDash([8, 7]);
    drawPnlLine("total");
    ctx.setLineDash([]);
  }

  rows.forEach((row, index) => {
    if (index % Math.ceil(rows.length / 6 || 1) === 0 || index === rows.length - 1) {
      ctx.fillStyle = chartPalette.axisText;
      ctx.font = "10px system-ui";
      drawDateLabel(ctx, row.label, "daily", x(index), height - 22);
    }
  });

  drawChartLegend(ctx, activeSeries);
  if (hoverIndex !== null && points[hoverIndex]) {
    drawChartTooltip(ctx, width, points[hoverIndex], y, activeSeries);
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
    this_month: "day",
    weekly: "week",
    monthly: "month",
    yearly: "year",
  }[mode] || "period";
}

function topExpenseContributor(mode, keys) {
  const totalsByCategory = new Map();
  state.transactions
    .filter((tx) => tx.type === "expense" && keys.has(bucketKey(tx.date, mode)))
    .forEach((tx) => {
      totalsByCategory.set(tx.category, (totalsByCategory.get(tx.category) || 0) + Number(tx.amount || 0));
    });
  const rows = Array.from(totalsByCategory.entries()).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return null;
  return { label: rows[0][0], value: rows[0][1] };
}

function refundTotalForKeys(mode, keys) {
  return state.transactions
    .filter((tx) => tx.type === "income" && tx.category === "Refund" && keys.has(bucketKey(tx.date, mode)))
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
}

function renderExpenseInsights(rows, mode, count, keysOverride = null) {
  const insight = document.getElementById("expenseTrendText");
  if (!insight) return;
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const average = total / Math.max(rows.length, 1);
  const previous = rows.length > 1 ? rows[rows.length - 2].amount : 0;
  const current = rows.length ? rows[rows.length - 1].amount : 0;
  const diff = current - previous;
  const direction = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  const period = timelineLabel(mode);
  const percentChange = previous ? (diff / previous) * 100 : null;
  const keys = keysOverride || bucketKeys(mode, count);
  const refundTotal = refundTotalForKeys(mode, new Set(keys));
  const latestKey = keys[keys.length - 1];
  const latestContributor = topExpenseContributor(mode, new Set([latestKey]));
  const overallContributor = topExpenseContributor(mode, new Set(keys));
  const changeText = direction === "flat"
    ? `<span class="neutral">Flat vs previous ${period}</span>`
    : `<span class="${direction === "up" ? "negative" : "positive"}">${direction === "up" ? "↑" : "↓"} ${formatMoney(Math.abs(diff))}${percentChange === null ? "" : ` (${Math.abs(percentChange).toFixed(1)}%)`}</span> vs previous ${period}`;

  insight.innerHTML = [
    summaryRow(`This ${period}`, formatMoney(current)),
    summaryRow("Change", changeText),
    summaryRow(`Major contributor this ${period}`, latestContributor ? `${latestContributor.label} (${formatMoney(latestContributor.value)})` : `<span class="neutral">No spend</span>`),
    summaryRow("Major contributor overall", overallContributor ? `${overallContributor.label} (${formatMoney(overallContributor.value)})` : `<span class="neutral">No spend</span>`),
    summaryRow(`Average spend per ${period}`, formatMoney(average)),
    summaryRow("Refunds in range", refundTotal ? formatMoney(refundTotal) : `<span class="neutral">${formatMoney(0)}</span>`),
    summaryRow("Net spend after refunds", formatMoney(Math.max(0, total - refundTotal))),
  ].join("");
}

function renderExpenseLookup(range) {
  const categorySelect = document.getElementById("expenseLookupCategory");
  const tbody = document.getElementById("expenseLookupRows");
  const countLabel = document.getElementById("expenseLookupCount");
  if (!categorySelect || !tbody) return;

  const typeValue = document.getElementById("expenseLookupType")?.value || "all";
  const categoriesInData = Array.from(new Set([
    ...(typeValue === "income" ? categories.income : categories.expense),
    ...state.transactions
      .filter((tx) => ["income", "expense"].includes(tx.type))
      .filter((tx) => typeValue === "all" || tx.type === typeValue)
      .map((tx) => tx.category),
  ])).filter(Boolean);
  const previousCategory = categorySelect.value || "all";
  categorySelect.innerHTML = [
    `<option value="all">All categories</option>`,
    ...categoriesInData.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`),
  ].join("");
  categorySelect.value = categoriesInData.includes(previousCategory) ? previousCategory : "all";

  const keys = new Set(range.keys);
  const noteQuery = document.getElementById("expenseLookupNote")?.value.trim().toLowerCase() || "";
  const limitValue = document.getElementById("expenseLookupLimit")?.value || "5";
  const sortValue = document.getElementById("expenseLookupSort")?.value || "date_desc";
  const filtered = state.transactions
    .filter((tx) => ["income", "expense"].includes(tx.type))
    .filter((tx) => typeValue === "all" || tx.type === typeValue)
    .filter((tx) => keys.has(bucketKey(tx.date, range.mode)))
    .filter((tx) => categorySelect.value === "all" || tx.category === categorySelect.value)
    .filter((tx) => !noteQuery || String(tx.note || "").toLowerCase().includes(noteQuery));
  filtered.sort((a, b) => {
    if (sortValue === "amount_desc") return Number(b.amount || 0) - Number(a.amount || 0) || b.date.localeCompare(a.date);
    if (sortValue === "amount_asc") return Number(a.amount || 0) - Number(b.amount || 0) || a.date.localeCompare(b.date);
    if (sortValue === "date_asc") return a.date.localeCompare(b.date) || String(a.id || "").localeCompare(String(b.id || ""));
    return b.date.localeCompare(a.date) || String(b.id || "").localeCompare(String(a.id || ""));
  });
  const shown = limitValue === "all" ? filtered : filtered.slice(0, Number(limitValue));
  const shownTotal = shown.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  if (countLabel) {
    const totalLabel = categorySelect.value === "all" ? "Total shown" : `Total in ${categorySelect.value}`;
    countLabel.textContent = `${shown.length} of ${filtered.length} | ${totalLabel}: ${formatMoney(shownTotal)}`;
  }
  tbody.innerHTML = shown.map((tx) => `
    <tr>
      <td>${escapeHtml(tx.date)}</td>
      <td>${escapeHtml(tx.category)}</td>
      <td class="${tx.type === "income" ? "positive" : "negative"}">${formatMoney(tx.amount)}</td>
      <td>${escapeHtml(tx.type)}</td>
      <td>${escapeHtml(tx.note || "")}</td>
    </tr>
  `).join("") || `<tr><td colspan="5">No expenses match these filters.</td></tr>`;
}

function renderInvestmentLookup(range) {
  const accountSelect = document.getElementById("investmentLookupAccount");
  const tbody = document.getElementById("investmentLookupRows");
  const countLabel = document.getElementById("investmentLookupCount");
  if (!accountSelect || !tbody) return;
  const accountOptions = investmentAccounts().map((account) => [account.id, account.name]);
  const previousAccount = accountSelect.value || "all";
  accountSelect.innerHTML = [
    `<option value="all">All accounts</option>`,
    ...accountOptions.map(([id, name]) => `<option value="${id}">${escapeHtml(name)}</option>`),
  ].join("");
  accountSelect.value = accountOptions.some(([id]) => id === previousAccount) ? previousAccount : "all";
  const noteQuery = document.getElementById("investmentLookupNote")?.value.trim().toLowerCase() || "";
  const limitValue = document.getElementById("investmentLookupLimit")?.value || "5";
  const sortValue = document.getElementById("investmentLookupSort")?.value || "date_desc";
  const events = [
    ...state.transactions
      .filter((tx) => tx.type === "investment")
      .map((tx) => ({ ...tx, lookupType: "Investment", profit: null })),
    ...(state.portfolioLogs || [])
      .filter((log) => ["sale", "maturity", "fd_payout"].includes(log.type))
      .map((log) => ({ ...log, lookupType: portfolioLogLabel(log.type) })),
  ];
  const keys = new Set(range.keys);
  const filtered = events
    .filter((event) => keys.has(bucketKey(event.date, range.mode)))
    .filter((event) => accountSelect.value === "all" || event.account === accountSelect.value)
    .filter((event) => !noteQuery || String(event.note || "").toLowerCase().includes(noteQuery));
  filtered.sort((a, b) => {
    if (sortValue === "amount_desc") return Number(b.amount || 0) - Number(a.amount || 0) || b.date.localeCompare(a.date);
    if (sortValue === "amount_asc") return Number(a.amount || 0) - Number(b.amount || 0) || a.date.localeCompare(b.date);
    if (sortValue === "date_asc") return a.date.localeCompare(b.date) || String(a.id || "").localeCompare(String(b.id || ""));
    return b.date.localeCompare(a.date) || String(b.id || "").localeCompare(String(a.id || ""));
  });
  const shown = limitValue === "all" ? filtered : filtered.slice(0, Number(limitValue));
  const shownTotal = shown.reduce((sum, event) => sum + Number(event.amount || 0), 0);
  if (countLabel) countLabel.textContent = `${shown.length} of ${filtered.length} | Total shown: ${formatMoney(shownTotal)}`;
  tbody.innerHTML = shown.map((event) => `
    <tr>
      <td>${escapeHtml(event.date || "")}</td>
      <td>${escapeHtml(event.lookupType || "")}</td>
      <td>${escapeHtml(accountName(event.account))}</td>
      <td>${formatMoney(event.amount || 0)}</td>
      <td>${event.profit === null || event.profit === undefined ? "--" : formatSignedMoney(event.profit)}</td>
      <td>${escapeHtml(event.note || "")}</td>
    </tr>
  `).join("") || `<tr><td colspan="6">No investment records match these filters.</td></tr>`;
}

function renderExpenseCharts() {
  const count = pointCountFrom("expensePointCount");
  const range = rangeConfig("expense", "this_month", count);
  const mode = range.mode;
  expenseChartState.mode = mode;
  expenseChartState.distributions = expenseDistributionsForKeys(mode, range.keys);
  const cumulative = document.getElementById("expenseChartMode")?.value === "cumulative";
  const rows = expenseTrendRows(mode, range.count, cumulative, range.keys);
  expenseChartState.rows = rows;
  expenseChartState.hoverIndex = null;
  expenseChartState.points = drawExpenseTrendChart(document.getElementById("expenseTrendChart"), rows, null, mode);
  renderExpenseInsights(rows, mode, range.count, range.keys);
  drawDonut(document.getElementById("expenseRangeChart"), categoryTotals("expense", mode, range.count, range.keys), { legendBelow: true, legendColumns: 2 });
  renderExpenseLookup(range);
}

function renderInvestmentCharts() {
  const count = pointCountFrom("investmentPointCount");
  const range = rangeConfig("investment", "this_month", count);
  const mode = range.mode;
  renderInvestmentSummaryBubbles();
  renderInvestmentReturnCards();
  returnChartState.rows = investmentValueSeries(activeInvestmentIds(), mode, range.count, range.keys);
  returnChartState.hoverIndex = null;
  returnChartState.points = drawReturnChart(document.getElementById("returnChart"), returnChartState.rows, null, mode);
  renderInvestmentSummary(returnChartState.rows, mode, range.count, range.keys);
  const pnlCount = pointCountFrom("pnlPointCount", new Date(`${anchorDate()}T00:00:00`).getDate());
  pnlChartState.rows = dailyProfitLossSeries(activePnlIds(), pnlCount);
  pnlChartState.hoverIndex = null;
  pnlChartState.points = drawPnlChart(document.getElementById("pnlChart"), pnlChartState.rows, null, { showTotal: pnlChartState.showTotal });
  drawDonut(document.getElementById("investmentRangeChart"), investmentDistributionItems(mode, range.count, range.keys), { compactAmounts: true, legendBelow: true, legendColumns: 1 });
  renderInvestmentLookup(range);
}

function investmentDistributionItems(mode, count, keysOverride = null) {
  return INVESTMENT_DISPLAY_ORDER.filter((id) => id !== "bank_fund").map((id) => {
    const rows = investmentValueSeries([id], mode, count, keysOverride);
    const latest = rows[rows.length - 1] || { final: 0 };
    return {
      label: accountName(id),
      value: Math.max(0, Number(latest.final || 0)),
    };
  }).filter((item) => item.value > 0);
}

function valueFromInput(id, fallback = 0) {
  const value = Number(document.getElementById(id)?.value || fallback);
  return Number.isFinite(value) ? roundMoney(value) : fallback;
}

function latestSalaryAmount() {
  const latest = latestSalaryLog();
  return Number(latest?.amount || state.profile.monthlySalary || 0);
}

function futureSalaryAmount() {
  const custom = valueFromInput("futureCustomSalary", 0);
  return custom > 0 ? custom : latestSalaryAmount();
}

function stockMfAccounts() {
  return {
    mf: investmentDisplaySnapshot("mutual_funds_other") || { principal: 0, returns: 0 },
    stock: accountById("stocks_index") || { principal: 0, returns: 0 },
    ultra: accountById("ultra_short") || { principal: 0, returns: 0 },
    usStock: accountById("us_stocks") || { principal: 0, returns: 0 },
  };
}

function currentYearTransactions(type, accountId = null) {
  const year = anchorDate().slice(0, 4);
  return (state.transactions || []).filter((tx) => (
    tx.type === type &&
    tx.date.slice(0, 4) === year &&
    (!accountId || tx.account === accountId)
  ));
}

function futureAssumptions() {
  return {
    inflation: valueFromInput("futureInflation", 6) / 100,
    salaryIncrement: valueFromInput("futureSalaryIncrement", 8) / 100,
    finalSalaryIncrement: valueFromInput("futureFinalSalaryIncrement", 2) / 100,
    customSalary: valueFromInput("futureCustomSalary", 0),
    incrementMonth: Math.min(12, Math.max(1, Math.floor(valueFromInput("futureIncrementMonth", 1)))),
    mfSip: valueFromInput("futureMfSip", 0),
    stockSip: valueFromInput("futureStockSip", 0),
    ultraSip: valueFromInput("futureUltraSip", 0),
    usStockSip: valueFromInput("futureUsStockSip", 0),
    ultraExclusionYears: Math.max(0, Math.floor(valueFromInput("futureUltraExclusionYears", 0))),
    ultraSpendPercent: Math.min(100, Math.max(0, valueFromInput("futureUltraSpendPercent", 100))) / 100,
    shiftUltraToMf: Boolean(document.getElementById("futureShiftUltraToMf")?.checked),
    ultraDiversionPercent: Math.min(100, Math.max(0, valueFromInput("futureUltraDiversionPercent", 100))) / 100,
    mfGain: valueFromInput("futureMfGain", 8) / 100,
    stockGain: valueFromInput("futureStockGain", 8) / 100,
    ultraGain: valueFromInput("futureUltraGain", 6) / 100,
    usStockGain: valueFromInput("futureUsStockGain", 8) / 100,
    fixedExpense: valueFromInput("futureFixedExpense", 0),
    normalExpense: valueFromInput("futureNormalExpense", 0),
    emergencySaving: valueFromInput("futureEmergencySaving", 0),
    ultraSurplusPercent: valueFromInput("futureUltraSurplusPercent", 10) / 100,
    hikeInvestPercent: valueFromInput("futureHikeInvestPercent", 70) / 100,
    usSurplusPercent: valueFromInput("futureUsSurplusPercent", 0) / 100,
    cgt: Math.min(100, Math.max(0, valueFromInput("futureCgt", 0))) / 100,
    withdrawalRate: Math.max(0.001, valueFromInput("futureWithdrawalRate", 4) / 100),
  };
}

function taxAdjustedWithdrawalRate(assumptions, profitShare = 0) {
  // Withdrawals reduce principal and gains proportionally. CGT applies only
  // to the gains portion, so the required corpus depends on that year's mix.
  const share = Math.min(1, Math.max(0, Number(profitShare) || 0));
  return assumptions.withdrawalRate * Math.max(0.5, 1 - assumptions.cgt * share);
}

function fireTargetForYear(assumptions, yearIndex, corpus = 0, profit = 0) {
  const normalAnnual = assumptions.normalExpense * 12 * ((1 + assumptions.inflation) ** yearIndex);
  const fixedAnnual = assumptions.fixedExpense * 12;
  const profitShare = corpus > 0 ? Math.max(0, Number(profit || 0)) / corpus : 0;
  return (normalAnnual + fixedAnnual) / taxAdjustedWithdrawalRate(assumptions, profitShare);
}

function renderFutureSalaryLeft() {
  const assumptions = futureAssumptions();
  const salary = futureSalaryAmount();
  const expenses = assumptions.fixedExpense + assumptions.normalExpense;
  const sips = assumptions.mfSip + assumptions.stockSip + assumptions.ultraSip + assumptions.usStockSip;
  const emergency = assumptions.emergencySaving;
  const left = salary - expenses - sips - emergency;
  const leftClass = left < 0 ? "negative" : left === 0 ? "neutral" : "positive";

  const salaryEl = document.getElementById("futureSalaryLeftSalary");
  const expensesEl = document.getElementById("futureSalaryLeftExpenses");
  const sipsEl = document.getElementById("futureSalaryLeftSips");
  const emergencyEl = document.getElementById("futureSalaryLeftEmergency");
  const leftEl = document.getElementById("futureSalaryLeftAmount");

  if (salaryEl) salaryEl.textContent = formatMoney(salary);
  if (expensesEl) expensesEl.textContent = formatMoney(expenses);
  if (sipsEl) sipsEl.textContent = formatMoney(sips);
  if (emergencyEl) emergencyEl.textContent = formatMoney(emergency);
  if (leftEl) {
    leftEl.textContent = formatMoney(left);
    leftEl.className = leftClass;
  }
}

function buildMonthlySipSchedule({
  baseMonthly,
  surplusExtraAnnual = 0,
  immediateExtraAnnual = 0,
  flatExtraAnnual = 0,
  incrementMonth = 1,
  startMonth = 0,
  applyIncrementTiming = false,
}) {
  const amounts = Array(12).fill(0);
  const firstMonth = Math.min(11, Math.max(0, startMonth));
  const surplusStart = applyIncrementTiming
    ? Math.max(firstMonth, incrementMonth - 1)
    : firstMonth;
  const surplusMonths = Math.max(0, 12 - surplusStart);
  const surplusExtraMonthly = surplusMonths > 0 ? surplusExtraAnnual / surplusMonths : 0;

  const flatMonths = Math.max(0, 12 - firstMonth);
  const flatExtraMonthly = flatMonths > 0 ? flatExtraAnnual / flatMonths : 0;
  const immediateExtraMonthly = flatMonths > 0 ? immediateExtraAnnual / flatMonths : 0;

  for (let month = firstMonth; month < 12; month += 1) {
    amounts[month] = baseMonthly + flatExtraMonthly + immediateExtraMonthly;
    if (month >= surplusStart) amounts[month] += surplusExtraMonthly;
  }
  return amounts;
}

function growInvestment(account, gain, yearFraction = 1, monthlyAmounts = []) {
  const corpusAtStart = Number(account.principal || 0) + Number(account.returns || 0);
  const existingGain = roundMoney(Math.max(0, corpusAtStart) * gain * yearFraction);

  let contribution = 0;
  let sipGain = 0;
  for (let month = 0; month < 12; month += 1) {
    const amount = Number(monthlyAmounts[month] || 0);
    if (amount <= 0) continue;
    const monthsOfGrowth = 12 - month;
    contribution += amount;
    sipGain += amount * gain * (monthsOfGrowth / 12);
  }

  contribution = roundMoney(contribution);
  sipGain = roundMoney(sipGain);
  const gainAmount = roundMoney(existingGain + sipGain);

  account.principal = roundMoney(Number(account.principal || 0) + contribution);
  account.returns = roundMoney(Number(account.returns || 0) + gainAmount);
  return { contribution, gainAmount };
}

function withdrawFromInvestment(account, amount, totalCorpus) {
  if (amount <= 0 || totalCorpus <= 0) return 0;
  const accountCorpus = Math.max(0, Number(account.principal || 0) + Number(account.returns || 0));
  const withdrawal = Math.min(accountCorpus, amount * (accountCorpus / totalCorpus));
  const remainingFraction = Math.max(0, 1 - (withdrawal / accountCorpus));
  account.principal = roundMoney(Math.max(0, Number(account.principal || 0) * remainingFraction));
  account.returns = roundMoney(Number(account.returns || 0) * remainingFraction);
  return withdrawal;
}

function withdrawFromInvestmentWithTax(account, amount, totalCorpus, taxRate) {
  if (amount <= 0 || totalCorpus <= 0) return { gross: 0, tax: 0, net: 0 };
  const accountCorpus = Math.max(0, Number(account.principal || 0) + Number(account.returns || 0));
  const gross = Math.min(accountCorpus, amount);
  const fraction = accountCorpus ? gross / accountCorpus : 0;
  const profitWithdrawn = Math.max(0, Number(account.returns || 0)) * fraction;
  const tax = profitWithdrawn * Math.max(0, taxRate || 0);
  account.principal = roundMoney(Math.max(0, Number(account.principal || 0) * (1 - fraction)));
  account.returns = roundMoney(Number(account.returns || 0) * (1 - fraction));
  return { gross, tax, net: gross - tax };
}

function applyPortfolioWithdrawal(accounts, amount, taxRate = 0) {
  const totalCorpus = accounts.reduce((sum, account) => sum + Number(account.principal || 0) + Number(account.returns || 0), 0);
  if (amount <= 0 || totalCorpus <= 0) return { gross: 0, tax: 0, net: 0 };
  const totalProfit = accounts.reduce((sum, account) => sum + Math.max(0, Number(account.returns || 0)), 0);
  const effectiveTaxRate = totalCorpus ? (totalProfit / totalCorpus) * Math.max(0, taxRate) : 0;
  const grossNeeded = amount / Math.max(0.000001, 1 - effectiveTaxRate);
  const grossTarget = Math.min(totalCorpus, grossNeeded);
  return accounts.reduce((result, account) => {
    const accountCorpus = Math.max(0, Number(account.principal || 0) + Number(account.returns || 0));
    const share = totalCorpus ? accountCorpus / totalCorpus : 0;
    const withdrawal = withdrawFromInvestmentWithTax(account, grossTarget * share, totalCorpus, taxRate);
    return {
      gross: result.gross + withdrawal.gross,
      tax: result.tax + withdrawal.tax,
      net: result.net + withdrawal.net,
    };
  }, { gross: 0, tax: 0, net: 0 });
}

const MAX_FUTURE_YEARS = 80;
const FUTURE_TABLE_EXTRA_YEARS = 8;
const SALARY_INCREMENT_DECAY = 0.18;

function salaryIncrementForYear(assumptions, yearIndex) {
  const initial = Math.max(0, assumptions.salaryIncrement);
  const final = Math.max(0, assumptions.finalSalaryIncrement);
  return final + (initial - final) * Math.exp(-SALARY_INCREMENT_DECAY * yearIndex);
}

function buildProjection(accelerated = false, extraMonthlyInvestment = 0, extraYearsAfterDday = 0, disableUltraDiversion = false, minimumYears = 0) {
  const assumptions = futureAssumptions();
  const { mf, stock, ultra, usStock } = stockMfAccounts();
  const currentDate = new Date(`${anchorDate()}T00:00:00`);
  const currentYear = currentDate.getFullYear();
  // SIPs are monthly installments. For the current year include the current
  // calendar month, so an August projection includes August through December
  // (5 installments), rather than prorating by elapsed days.
  const yearFraction = (12 - currentDate.getMonth()) / 12;
  const sipStartMonth = currentDate.getMonth();
  const baseCombinedSip = Math.max(1, assumptions.mfSip + assumptions.stockSip + assumptions.usStockSip);
  const mfShare = assumptions.mfSip / baseCombinedSip;
  const stockShare = assumptions.stockSip / baseCombinedSip;
  const usStockShare = assumptions.usStockSip / baseCombinedSip;
  const rows = [];
  const mfState = { principal: Number(mf.principal || 0), returns: Number(mf.returns || 0) };
  const stockState = { principal: Number(stock.principal || 0), returns: Number(stock.returns || 0) };
  const ultraState = { principal: Number(ultra.principal || 0), returns: Number(ultra.returns || 0) };
  const usStockState = { principal: Number(usStock.principal || 0), returns: Number(usStock.returns || 0) };
  const ultraExclusionActive = assumptions.ultraExclusionYears > 0;
  if (ultraExclusionActive) {
    // These funds are earmarked for near-term expenses and are not part of the
    // projected portfolio until the exclusion period ends.
    ultraState.principal = 0;
    ultraState.returns = 0;
  }
  let monthlySalary = futureSalaryAmount();
  let emergencyMoney = 0;
  let cumulativeExtraInvested = 0;
  let cumulativeLifestyle = 0;
  let reachedDdayIndex = null;

  for (let index = 0; index < MAX_FUTURE_YEARS; index += 1) {
    const year = currentYear + index;
    const fraction = index === 0 ? yearFraction : 1;
    const monthStart = index === 0 ? sipStartMonth : 0;
    const salaryAtYearStart = monthlySalary;
    let salaryAnnual = salaryAtYearStart * 12;
    if (index > 0) {
      const increment = salaryIncrementForYear(assumptions, index - 1);
      const oldMonths = assumptions.incrementMonth - 1;
      const newMonths = 12 - oldMonths;
      salaryAnnual = salaryAtYearStart * oldMonths + salaryAtYearStart * (1 + increment) * newMonths;
      monthlySalary = salaryAtYearStart * (1 + increment);
    }
    const fixedAnnual = assumptions.fixedExpense * 12;
    const normalAnnual = assumptions.normalExpense * 12 * ((1 + assumptions.inflation) ** index);
    const emergencyAnnual = assumptions.emergencySaving * 12 * ((1 + assumptions.inflation / 2) ** index);
    const baseInvestmentAnnual = (assumptions.mfSip + assumptions.stockSip + assumptions.ultraSip + assumptions.usStockSip) * 12;
    const investableSurplus = Math.max(0, salaryAnnual - fixedAnnual - normalAnnual - emergencyAnnual - baseInvestmentAnnual);
    const ultraSurplusShare = Math.min(1, Math.max(0, assumptions.ultraSurplusPercent));
    const usSurplusShare = Math.min(1, Math.max(0, assumptions.usSurplusPercent));
    const mfStockSurplusShare = Math.min(
      Math.max(0, assumptions.hikeInvestPercent),
      Math.max(0, 1 - ultraSurplusShare - usSurplusShare)
    );
    const extraUltraAnnual = accelerated && index > 0 ? investableSurplus * ultraSurplusShare : 0;
    const extraUsStockAnnual = accelerated && index > 0 ? investableSurplus * usSurplusShare : 0;
    const extraInvestmentAnnual = accelerated && index > 0 ? investableSurplus * mfStockSurplusShare : 0;
    const immediateExtraAnnual = Math.max(0, Number(extraMonthlyInvestment) || 0) * 12;
    const totalExtraAnnual = index === 0 ? 0 : extraInvestmentAnnual + extraUltraAnnual + extraUsStockAnnual + immediateExtraAnnual;
    const lifestyleAnnual = Math.max(0, investableSurplus - extraInvestmentAnnual - extraUltraAnnual - extraUsStockAnnual);
    const mfStockBase = Math.max(1, assumptions.mfSip + assumptions.stockSip);
    const allocatedUltraSip = assumptions.ultraSip * 12 + extraUltraAnnual;
    const exclusionActive = index < assumptions.ultraExclusionYears;
    const ultraDiversionAnnual = !disableUltraDiversion && assumptions.shiftUltraToMf && !exclusionActive
      ? allocatedUltraSip * assumptions.ultraDiversionPercent
      : 0;
    const annualMfSip = assumptions.mfSip * 12 + extraInvestmentAnnual * (assumptions.mfSip / mfStockBase) + immediateExtraAnnual * mfShare + ultraDiversionAnnual;
    const annualStockSip = assumptions.stockSip * 12 + extraInvestmentAnnual * (assumptions.stockSip / mfStockBase) + immediateExtraAnnual * stockShare;
    const annualUsStockSip = assumptions.usStockSip * 12 + extraUsStockAnnual + immediateExtraAnnual * usStockShare;
    const annualUltraSip = allocatedUltraSip - ultraDiversionAnnual;
    cumulativeExtraInvested += totalExtraAnnual * fraction;
    cumulativeLifestyle += lifestyleAnnual * fraction;

    const applyIncrementTiming = index > 0;
    const mfMonthly = buildMonthlySipSchedule({
      baseMonthly: assumptions.mfSip,
      surplusExtraAnnual: extraInvestmentAnnual * (assumptions.mfSip / mfStockBase),
      immediateExtraAnnual: immediateExtraAnnual * mfShare,
      flatExtraAnnual: ultraDiversionAnnual,
      incrementMonth: assumptions.incrementMonth,
      startMonth: monthStart,
      applyIncrementTiming,
    });
    const stockMonthly = buildMonthlySipSchedule({
      baseMonthly: assumptions.stockSip,
      surplusExtraAnnual: extraInvestmentAnnual * (assumptions.stockSip / mfStockBase),
      immediateExtraAnnual: immediateExtraAnnual * stockShare,
      incrementMonth: assumptions.incrementMonth,
      startMonth: monthStart,
      applyIncrementTiming,
    });
    const ultraMonthly = buildMonthlySipSchedule({
      baseMonthly: assumptions.ultraSip,
      surplusExtraAnnual: extraUltraAnnual,
      incrementMonth: assumptions.incrementMonth,
      startMonth: monthStart,
      applyIncrementTiming,
    });
    const usStockMonthly = buildMonthlySipSchedule({
      baseMonthly: assumptions.usStockSip,
      surplusExtraAnnual: extraUsStockAnnual,
      immediateExtraAnnual: immediateExtraAnnual * usStockShare,
      incrementMonth: assumptions.incrementMonth,
      startMonth: monthStart,
      applyIncrementTiming,
    });

    const mfResult = growInvestment(mfState, assumptions.mfGain, fraction, mfMonthly);
    const stockResult = growInvestment(stockState, assumptions.stockGain, fraction, stockMonthly);
    const ultraResult = growInvestment(ultraState, assumptions.ultraGain, fraction, ultraMonthly);
    const usStockResult = growInvestment(usStockState, assumptions.usStockGain, fraction, usStockMonthly);
    const ultraCorpusBeforeWithdrawal = ultraState.principal + ultraState.returns;
    const ultraWithdrawalResult = exclusionActive
      ? withdrawFromInvestmentWithTax(ultraState, ultraCorpusBeforeWithdrawal * assumptions.ultraSpendPercent, ultraCorpusBeforeWithdrawal, assumptions.cgt)
      : { gross: 0, tax: 0, net: 0 };
    const ultraWithdrawal = ultraWithdrawalResult.net;
    emergencyMoney += emergencyAnnual * fraction;
    const investmentCorpus = mfState.principal + mfState.returns + stockState.principal + stockState.returns + ultraState.principal + ultraState.returns + usStockState.principal + usStockState.returns;
    const corpus = investmentCorpus + emergencyMoney;
    const principal = mfState.principal + stockState.principal + ultraState.principal + usStockState.principal;
    const profit = mfState.returns + stockState.returns + ultraState.returns + usStockState.returns;
    const target = fireTargetForYear(assumptions, index, corpus, profit);
    rows.push({
      year,
      label: index === 0 ? `End ${year}` : String(year),
      salary: salaryAnnual,
      fixedExpense: fixedAnnual,
      normalExpense: normalAnnual,
      emergencySaving: emergencyAnnual * fraction,
      emergencyMoney,
      investableSurplus,
      additionalInvestment: totalExtraAnnual,
      ultraAdditionalInvestment: extraUltraAnnual,
      mfSip: annualMfSip / 12,
      stockSip: annualStockSip / 12,
      ultraSip: annualUltraSip / 12,
      ultraAllocatedSip: allocatedUltraSip / 12,
      ultraDiversion: ultraDiversionAnnual,
      usStockSip: annualUsStockSip / 12,
      usStockAdditionalInvestment: (extraUsStockAnnual + immediateExtraAnnual * usStockShare) / 12,
      ultraWithdrawal,
      ultraWithdrawalTax: ultraWithdrawalResult.tax,
      taxPaid: ultraWithdrawalResult.tax,
      invested: mfResult.contribution + stockResult.contribution + ultraResult.contribution + usStockResult.contribution,
      lifestyle: lifestyleAnnual * fraction,
      corpus,
      principal,
      profit,
      target,
      progress: target ? (corpus / target) * 100 : 0,
      extraInvested: cumulativeExtraInvested,
      cumulativeLifestyle,
      mfPrincipal: mfState.principal,
      mfReturns: mfState.returns,
      stockPrincipal: stockState.principal,
      stockReturns: stockState.returns,
      ultraPrincipal: ultraState.principal,
      ultraReturns: ultraState.returns,
      usStockPrincipal: usStockState.principal,
      usStockReturns: usStockState.returns,
    });
    if (corpus >= target && reachedDdayIndex === null) reachedDdayIndex = index;
    if (reachedDdayIndex !== null && index >= reachedDdayIndex + extraYearsAfterDday && index + 1 >= minimumYears) break;
  }
  return rows;
}

function currentFutureRow() {
  const { mf, stock, ultra, usStock } = stockMfAccounts();
  const currentYear = Number(anchorDate().slice(0, 4));
  const corpus = Number(mf.principal || 0) + Number(mf.returns || 0) + Number(stock.principal || 0) + Number(stock.returns || 0) + Number(ultra.principal || 0) + Number(ultra.returns || 0) + Number(usStock.principal || 0) + Number(usStock.returns || 0);
  const principal = Number(mf.principal || 0) + Number(stock.principal || 0) + Number(ultra.principal || 0) + Number(usStock.principal || 0);
  const assumptions = futureAssumptions();
  const target = fireTargetForYear(assumptions, 0, corpus, corpus - principal);
  return {
    year: currentYear,
    label: `${currentYear} till now`,
    salary: futureSalaryAmount() * 12,
    fixedExpense: assumptions.fixedExpense * 12,
    normalExpense: assumptions.normalExpense * 12,
    emergencySaving: 0,
    emergencyMoney: 0,
    additionalInvestment: 0,
    ultraAdditionalInvestment: 0,
    mfSip: assumptions.mfSip,
    stockSip: assumptions.stockSip,
    ultraSip: assumptions.ultraSip,
    usStockSip: assumptions.usStockSip,
    invested: currentYearTransactions("investment", "mutual_funds")
      .concat(currentYearTransactions("investment", "stocks_index"), currentYearTransactions("investment", "ultra_short"), currentYearTransactions("investment", "us_stocks"))
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0),
    lifestyle: 0,
    corpus,
    principal,
    profit: corpus - principal,
    target,
    progress: target ? (corpus / target) * 100 : 0,
  };
}

function ageAtEndOfYear(year) {
  const birthday = state.profile.birthday;
  if (!birthday) return "";
  const born = new Date(`${birthday}T00:00:00`);
  if (Number.isNaN(born.getTime())) return "";
  return year - born.getFullYear();
}

function buildPostDdayRows(acceleratedRows) {
  const startIndex = ddayIndex(acceleratedRows);
  if (startIndex === -1) return [];
  const assumptions = futureAssumptions();
  const currentYear = Number(anchorDate().slice(0, 4));
  const waitYears = Math.floor(valueFromInput("futureLeaveWaitYears", 0));
  const startRowIndex = Math.min(Math.max(0, startIndex + waitYears), acceleratedRows.length - 1);
  const startRow = acceleratedRows[startRowIndex];
  const mfState = { principal: Number(startRow.mfPrincipal || 0), returns: Number(startRow.mfReturns || 0) };
  const stockState = { principal: Number(startRow.stockPrincipal || 0), returns: Number(startRow.stockReturns || 0) };
  const ultraState = { principal: Number(startRow.ultraPrincipal || 0), returns: Number(startRow.ultraReturns || 0) };
  const usStockState = { principal: Number(startRow.usStockPrincipal || 0), returns: Number(startRow.usStockReturns || 0) };
  const baseLifestyleAnnual = Number(startRow.lifestyle || 0);
  let emergencyMoney = Number(startRow.emergencyMoney || 0);
  const rows = [];

  for (let offset = 1; offset <= MAX_FUTURE_YEARS; offset += 1) {
    const year = startRow.year + offset;
    const age = ageAtEndOfYear(year);
    if (age !== "" && age > 60) break;
    const yearIndex = year - currentYear;
    const retirementYearIndex = offset - 1;
    const fixedAnnual = assumptions.fixedExpense * 12;
    const normalAnnual = assumptions.normalExpense * 12 * ((1 + assumptions.inflation) ** yearIndex);
    const lifestyleAnnual = baseLifestyleAnnual * ((1 + assumptions.inflation / 2) ** retirementYearIndex);
    growInvestment(mfState, assumptions.mfGain, 1, Array(12).fill(0));
    growInvestment(stockState, assumptions.stockGain, 1, Array(12).fill(0));
    growInvestment(ultraState, assumptions.ultraGain, 1, Array(12).fill(0));
    growInvestment(usStockState, assumptions.usStockGain, 1, Array(12).fill(0));
    const withdrawal = fixedAnnual + normalAnnual + lifestyleAnnual;
    const withdrawalResult = applyPortfolioWithdrawal([mfState, stockState, ultraState, usStockState], withdrawal, assumptions.cgt);
    const emergencyWithdrawal = Math.min(emergencyMoney, Math.max(0, withdrawal - withdrawalResult.net));
    emergencyMoney -= emergencyWithdrawal;
    const corpus = mfState.principal + mfState.returns + stockState.principal + stockState.returns + ultraState.principal + ultraState.returns + usStockState.principal + usStockState.returns;
    const principal = mfState.principal + stockState.principal + ultraState.principal + usStockState.principal;
    const profit = mfState.returns + stockState.returns + ultraState.returns + usStockState.returns;
    const totalCorpus = corpus + emergencyMoney;
    const investmentCorpus = corpus;
    const target = fireTargetForYear(assumptions, yearIndex, investmentCorpus, profit);
    rows.push({
      year,
      label: String(year),
      age,
      salary: 0,
      fixedExpense: fixedAnnual,
      normalExpense: normalAnnual,
      emergencySaving: 0,
      emergencyMoney,
      yearlyExpense: withdrawal,
      investableSurplus: 0,
      additionalInvestment: 0,
      ultraAdditionalInvestment: 0,
      mfSip: 0,
      stockSip: 0,
      ultraSip: 0,
      usStockSip: 0,
      invested: 0,
      lifestyle: lifestyleAnnual,
      corpus: totalCorpus,
      principal,
      profit,
      target,
      progress: target ? (totalCorpus / target) * 100 : 0,
      retired: true,
      withdrawal,
      taxPaid: withdrawalResult.tax,
    });
    if (age === 60) break;
  }
  return rows;
}

function ddayLabel(rows) {
  const row = rows.find((item) => item.corpus >= item.target);
  return row ? row.label : `>${MAX_FUTURE_YEARS} years`;
}

function yearsToDday(rows) {
  const index = rows.findIndex((item) => item.corpus >= item.target);
  return index === -1 ? null : index + 1;
}

function ddayLabelWithYears(rows) {
  const years = yearsToDday(rows);
  if (!years) return ddayLabel(rows);
  return `${ddayLabel(rows)} (${years} year${years === 1 ? "" : "s"} left)`;
}

function ddayIndex(rows) {
  return rows.findIndex((item) => item.corpus >= item.target);
}

function renderFutureSummary(baselineRows, acceleratedRows) {
  const assumptions = futureAssumptions();
  const currentTarget = currentFutureRow().target;
  const fixedAnnual = assumptions.fixedExpense * 12;
  const currentProgress = currentTarget ? (currentFutureRow().corpus / currentTarget) * 100 : 0;
  const baselineYears = yearsToDday(baselineRows);
  const acceleratedYears = yearsToDday(acceleratedRows);
  const saved = baselineYears && acceleratedYears ? Math.max(0, baselineYears - acceleratedYears) : null;
  document.getElementById("futureCurrentTarget").textContent = formatMoney(currentTarget);
  document.getElementById("futureCurrentProgress").textContent = formatPercent(currentProgress);
  document.getElementById("futureFixedAnnualExpense").textContent = formatMoney(fixedAnnual);
  document.getElementById("futureBaselineDday").textContent = ddayLabelWithYears(baselineRows);
  document.getElementById("futureAcceleratedDday").textContent = ddayLabelWithYears(acceleratedRows);
  document.getElementById("futureTimeSaved").textContent = saved === null ? "--" : `${saved} years`;
  document.getElementById("futureDday").textContent = `D-Day ${ddayLabelWithYears(acceleratedRows)}`;
}

function findExtraMonthlyForTarget(targetIndex) {
  if (targetIndex < 0) return null;
  const reachesTarget = (extraMonthly) => {
    const rows = buildProjection(false, extraMonthly);
    const index = ddayIndex(rows);
    return index !== -1 && index <= targetIndex;
  };
  let low = 0;
  const cap = futureSalaryAmount();
  if (cap <= 0 || !reachesTarget(cap)) return null;
  let high = Math.min(cap, Math.max(1000, 1));
  while (!reachesTarget(high) && high < cap) high = Math.min(cap, high * 2);
  if (!reachesTarget(high)) return null;
  for (let index = 0; index < 32; index += 1) {
    const mid = (low + high) / 2;
    if (reachesTarget(mid)) high = mid;
    else low = mid;
  }
  return high;
}

function renderFutureSpeedSuggestions(baselineRows) {
  const summary = document.getElementById("futureSpeedSummary");
  const tbody = document.getElementById("futureSpeedRows");
  if (!tbody) return;
  const baselineIndex = ddayIndex(baselineRows);
  if (summary) summary.textContent = `Baseline ${ddayLabelWithYears(baselineRows)}`;
  if (baselineIndex === -1) {
    tbody.innerHTML = `<tr><td colspan="6">Baseline D-Day is not reached within ${MAX_FUTURE_YEARS} years, so there is no fixed D-Day to shorten yet. Raise SIP or lower expenses, then recalculate.</td></tr>`;
    return;
  }

  const assumptions = futureAssumptions();
  const combinedSip = assumptions.mfSip + assumptions.stockSip + assumptions.usStockSip;
  const mfShare = combinedSip ? assumptions.mfSip / combinedSip : 0.5;
  const stockShare = combinedSip ? assumptions.stockSip / combinedSip : 0.5;
  const usStockShare = combinedSip ? assumptions.usStockSip / combinedSip : 0;
  const targets = [1, 3, 5, 7];
  for (let yearsFaster = 12; yearsFaster <= baselineIndex; yearsFaster += 5) {
    targets.push(yearsFaster);
  }
  tbody.innerHTML = targets.map((yearsFaster) => {
    const targetIndex = baselineIndex - yearsFaster;
    if (targetIndex < 0) {
      return `
        <tr>
          <td>${yearsFaster} year${yearsFaster === 1 ? "" : "s"} faster</td>
          <td>Already earlier than this</td>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
        </tr>
      `;
    }
    const extraMonthly = findExtraMonthlyForTarget(targetIndex);
    if (extraMonthly === null) {
      return `
        <tr>
          <td>${yearsFaster} year${yearsFaster === 1 ? "" : "s"} faster</td>
          <td>${escapeHtml(baselineRows[targetIndex]?.label || "--")}</td>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
        </tr>
      `;
    }
    const mfExtra = extraMonthly * mfShare;
    const stockExtra = extraMonthly * stockShare;
    const usStockExtra = extraMonthly * usStockShare;
    return `
      <tr>
        <td>${yearsFaster} year${yearsFaster === 1 ? "" : "s"} faster</td>
        <td>${escapeHtml(baselineRows[targetIndex]?.label || "--")}</td>
        <td>${formatMoney(extraMonthly)} / mo</td>
        <td>${formatMoney(mfExtra)} / mo</td>
        <td>${formatMoney(stockExtra)} / mo</td>
        <td>${formatMoney(usStockExtra)} / mo</td>
      </tr>
    `;
  }).join("");
}

function renderFutureInsights(baselineRows, acceleratedRows) {
  const assumptions = futureAssumptions();
  const last = acceleratedRows[acceleratedRows.length - 1];
  const baselineLast = baselineRows[baselineRows.length - 1];
  const baselineDday = baselineRows[ddayIndex(baselineRows)] || baselineLast;
  const acceleratedDday = acceleratedRows[ddayIndex(acceleratedRows)] || last;
  const nextYear = acceleratedRows[1] || acceleratedRows[0];
  const noDiversionRows = buildProjection(true, 0, FUTURE_TABLE_EXTRA_YEARS, true);
  const diversionCheckpointIndex = ddayIndex(acceleratedRows);
  const noDiversionCheckpoint = noDiversionRows[Math.max(0, diversionCheckpointIndex)] || noDiversionRows[noDiversionRows.length - 1];
  const portfolioValue = (row, prefix) => Number(row?.[`${prefix}Principal`] || 0) + Number(row?.[`${prefix}Returns`] || 0);
  const diversionCorpusDelta = acceleratedDday && noDiversionCheckpoint
    ? acceleratedDday.corpus - noDiversionCheckpoint.corpus
    : 0;
  const diversionMfDelta = acceleratedDday && noDiversionCheckpoint
    ? portfolioValue(acceleratedDday, "mf") - portfolioValue(noDiversionCheckpoint, "mf")
    : 0;
  const diversionUltraDelta = acceleratedDday && noDiversionCheckpoint
    ? portfolioValue(acceleratedDday, "ultra") - portfolioValue(noDiversionCheckpoint, "ultra")
    : 0;
  const list = document.getElementById("futureInsightList");
  if (!list) return;
  const scope = document.getElementById("futureInsightScope")?.value || "general";
  const generalInsights = [
    ["Next yearly surplus", `${formatMoney(nextYear.investableSurplus)} / yr`, `${formatMoney(nextYear.investableSurplus / 12)} / mo remains after salary, expenses, emergency saving, and base SIPs.`],
    ["Surplus split", `${formatMoney(nextYear.additionalInvestment)} invested`, `${formatMoney((nextYear.ultraAdditionalInvestment || 0) / 12)} / mo to Ultra Short, ${formatMoney(Math.max(0, (nextYear.additionalInvestment || 0) - (nextYear.ultraAdditionalInvestment || 0) - (nextYear.usStockAdditionalInvestment || 0) * 12) / 12)} / mo to MF/stock, and ${formatMoney((nextYear.usStockAdditionalInvestment || 0))} / mo to US stocks.`],
    ["Ultra Short diversion", assumptions.shiftUltraToMf ? `${formatPercent(assumptions.ultraDiversionPercent * 100)} after exclusion` : "Disabled", assumptions.shiftUltraToMf ? `This reallocates existing Ultra Short SIP money to Other MF; total monthly investment does not increase. It starts after ${assumptions.ultraExclusionYears} year(s), when the return-rate difference begins to affect D-Day.` : "Ultra Short SIP and surplus allocations continue in Ultra Short after the exclusion period."],
    ["Diversion portfolio effect", assumptions.shiftUltraToMf && acceleratedDday && noDiversionCheckpoint ? formatMoney(diversionCorpusDelta) : "--", assumptions.shiftUltraToMf && acceleratedDday && noDiversionCheckpoint ? `At the accelerated D-Day checkpoint: Other MF changes by ${formatSignedMoney(diversionMfDelta)}, Ultra Short changes by ${formatSignedMoney(diversionUltraDelta)}, and total corpus changes by ${formatSignedMoney(diversionCorpusDelta)} versus keeping the money in Ultra Short.` : "Enable diversion to compare the portfolio effect at the accelerated D-Day checkpoint."],
    ["Base SIP effect", `${formatMoney((assumptions.mfSip + assumptions.stockSip + assumptions.ultraSip + assumptions.usStockSip) * 12)} / yr`, "Increasing a base SIP adds direct investment but reduces salary surplus available for accelerated allocations, so the net corpus gain is smaller than the raw SIP increase. D-Day is shown in whole years."],
    ["Emergency reserve", `${formatMoney(nextYear.emergencyMoney || 0)} saved`, `${formatMoney((nextYear.emergencySaving || 0) / 12)} / mo is set aside, grows at half inflation, and is included in corpus but not invested.`],
    ["Ultra Short role", `${formatMoney(nextYear.ultraSip)} / mo`, `Projected at ${formatPercent(assumptions.ultraGain * 100)} annual return for liquidity and near-term use.`],
    ["Tax drag", `${formatPercent(assumptions.cgt * 100)} on gains`, `The projected withdrawal model taxes only the profit portion and adjusts the FIRE target for that drag.`],
    ["US Stocks", `${formatMoney(nextYear.usStockSip)} / mo`, `Projected at ${formatPercent(assumptions.usStockGain * 100)} annual return; surplus allocation is ${formatPercent(assumptions.usSurplusPercent * 100)}.`],
    ["Lifestyle flexibility", `${formatMoney(nextYear.lifestyle / 12)} / mo`, "Unallocated surplus after investment allocations remains available for lifestyle upgrades."],
    ["D-Day comparison", `${ddayLabelWithYears(acceleratedRows)} accelerated`, `Baseline reaches ${ddayLabelWithYears(baselineRows)}; acceleration uses salary surplus allocations.`],
    ["Expense sensitivity", `${formatMoney((10000 * 12) / taxAdjustedWithdrawalRate(assumptions, nextYear.profit / Math.max(1, nextYear.corpus)))} target impact`, `Every ${formatMoney(10000)} / mo of normal expense adds approximately this much FIRE corpus need after tax drag.`],
  ];
  const yearIndexes = {
    this_year: 0,
    next_year: 1,
    year_3: 3,
    year_5: 5,
    year_7: 7,
    year_10: 10,
    year_15: 15,
    year_20: 20,
  };
  let insights = generalInsights;
  if (scope !== "general") {
    const useBaselineEnd = scope === "end";
    const row = useBaselineEnd
      ? baselineDday
      : scope === "accelerated_end"
        ? acceleratedDday
      : acceleratedRows[Math.min(yearIndexes[scope] ?? 0, acceleratedRows.length - 1)];
    const rowIndex = row ? (useBaselineEnd ? baselineRows.indexOf(row) : acceleratedRows.indexOf(row)) : -1;
    const sourceRows = useBaselineEnd ? baselineRows : acceleratedRows;
    const comparisonRow = rowIndex >= 0
      ? (useBaselineEnd ? acceleratedRows[rowIndex] : baselineRows[rowIndex])
      : null;
    const baselineComparison = useBaselineEnd ? row : comparisonRow;
    const acceleratedComparison = useBaselineEnd ? comparisonRow : row;
    insights = row ? [
      ...[
        ["Other MF SIP growth", "futureMfSip", "mfSip", "Other MF"],
        ["Stocks SIP growth", "futureStockSip", "stockSip", "Stocks"],
        ["US Stocks SIP growth", "futureUsStockSip", "usStockSip", "US Stocks"],
        ["Ultra Short SIP growth", "futureUltraSip", "ultraSip", "Ultra Short"],
      ].map(([, assumptionId, rowKey, label]) => {
        const current = Number(row[rowKey] || 0);
        const base = valueFromInput(assumptionId, 0);
        const previous = rowIndex > 0 ? Number(sourceRows[rowIndex - 1][rowKey] || 0) : null;
        const baseChange = base ? ((current - base) / base) * 100 : 0;
        const previousChange = previous ? ((current - previous) / previous) * 100 : null;
        return [
          `${label} SIP growth`,
          `${formatMoney(current)} / mo`,
          `${formatPercent(baseChange)} vs base SIP | ${previousChange === null ? "--" : formatPercent(previousChange)} vs previous year.`,
        ];
      }),
      [useBaselineEnd ? "Baseline D-Day year" : scope === "accelerated_end" ? "Accelerated D-Day year" : "Projection year", String(row.year), useBaselineEnd ? "The baseline projection reaches its FIRE target in this year." : scope === "accelerated_end" ? "The accelerated projection reaches its FIRE target in this year." : `Selected projection point: ${row.label}.`],
      ...(baselineComparison && acceleratedComparison ? [["Baseline vs accelerated", formatMoney(acceleratedComparison.corpus - baselineComparison.corpus), `Baseline corpus: ${formatMoney(baselineComparison.corpus)} | Accelerated corpus: ${formatMoney(acceleratedComparison.corpus)}.`]] : []),
      ["Projected corpus", formatMoney(row.corpus), `${row.label} projected portfolio value including emergency money.`],
      ["Projected profit", formatMoney(row.profit), `Estimated accumulated profit at ${row.label}.`],
      ["FIRE target", formatMoney(row.target), `${formatPercent(row.progress)} progress toward the inflation- and tax-adjusted target.`],
      ["Salary", `${formatMoney(row.salary / 12)} / mo`, `Projected monthly salary at ${row.label}.`],
      ["Annual investment", formatMoney(row.invested), `${formatMoney(row.invested / 12)} / mo invested during this projected year.`],
      ["Ultra Short", `${formatMoney(row.ultraSip)} / mo`, assumptions.shiftUltraToMf && row.ultraDiversion ? `${formatMoney(row.ultraDiversion)} is diverted to Other MF this year after exclusion.` : "No post-exclusion Ultra Short diversion is active for this year."],
      ["Tax paid", formatMoney(row.taxPaid || 0), "Estimated capital-gains tax on projected Ultra Short withdrawals during this year."],
      ["Normal expense", `${formatMoney(row.normalExpense / 12)} / mo`, "Normal expenses grow with the full inflation assumption."],
    ] : [];
  }
  list.innerHTML = insights.map(([label, value, text]) => `<li><span>${label}</span><strong>${value}</strong><em>${text}</em></li>`).join("");
}

function drawFutureChart(canvas, rows, series, hoverIndex = null) {
  const { ctx, width, height } = prepareCanvas(canvas);
  const pad = { top: 36, right: 36, bottom: 64, left: 82 };
  ctx.font = "13px system-ui";
  const values = rows.flatMap((row) => series.map((item) => row[item.key]));
  const max = Math.max(...values, 1) * 1.12;
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - (value / max) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index),
    y: y(series[0] ? row[series[0].key] : 0),
    label: String(row.year),
    values: Object.fromEntries(series.map((item) => [item.key, row[item.key] || 0])),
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
  series.forEach((item) => {
    ctx.strokeStyle = item.color;
    ctx.lineWidth = item.dashed ? 1.8 : 2.1;
    ctx.setLineDash(item.dashed ? [8, 7] : []);
    ctx.beginPath();
    rows.forEach((row, index) => {
      const xx = x(index);
      const yy = y(row[item.key]);
      if (index === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  });
  let lastLabelX = -Infinity;
  rows.forEach((row, index) => {
    const xx = x(index);
    const shouldConsider = index % Math.ceil(rows.length / 5 || 1) === 0 || index === rows.length - 1;
    if (shouldConsider && xx - lastLabelX > 48) {
      ctx.fillStyle = chartPalette.axisText;
      ctx.font = "10px system-ui";
      ctx.fillText(String(row.year), Math.min(xx - 10, width - pad.right - 26), height - 22);
      lastLabelX = xx;
    }
  });
  drawChartLegend(ctx, series);
  if (hoverIndex !== null && points[hoverIndex]) {
    drawChartTooltip(ctx, width, points[hoverIndex], y, series);
  }
  return points;
}

function renderFutureTable(rows, tbodyId = "futureRows", previousSeed = null, options = {}) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="${options.includeAge ? 21 : 20}">Accelerated D-Day is not reached within ${MAX_FUTURE_YEARS} years, so there is no post-job scenario to simulate yet.</td></tr>`;
    return;
  }
  const currentYear = Number(anchorDate().slice(0, 4));
  tbody.innerHTML = rows.map((row, index) => {
    const totalSip = Number(row.mfSip || 0) + Number(row.stockSip || 0)
      + Number(row.usStockSip || 0) + Number(row.ultraSip || 0);
    return `
    <tr class="${[row.year === currentYear ? "current-year-row" : "", row.retired ? "retired-row" : ""].filter(Boolean).join(" ")}">
      <td>${escapeHtml(row.label)}</td>
      ${options.includeAge ? `<td>${escapeHtml(row.age === "" ? "--" : String(row.age))}</td>` : ""}
      <td>${formatMoney(row.salary / 12)}</td>
      <td>${formatMoney((row.normalExpense || 0) / 12)}</td>
      <td>${formatMoney((row.lifestyle || 0) / 12)}</td>
      <td>${formatMoney(((row.fixedExpense || 0) + (row.normalExpense || 0) + (row.lifestyle || 0)) / 12)}</td>
      <td class="group-end">${formatMoney(row.additionalInvestment ? row.additionalInvestment / 12 : 0)}</td>
      <td>${formatMoney(row.mfSip)}</td>
      <td>${formatMoney(row.stockSip)}</td>
      <td>${formatMoney(row.usStockSip || 0)}</td>
      <td>${formatMoney(row.ultraSip || 0)}</td>
      <td class="group-end">${formatMoney(totalSip)}</td>
      <td>${formatMoney(row.ultraWithdrawal || 0)}</td>
      <td>${formatMoney(row.taxPaid || 0)}</td>
      <td>${formatMoney(row.invested)} (${row.salary ? formatPercent((row.invested / row.salary) * 100) : "0.0%"})</td>
      <td>${formatMoney(row.principal)}</td>
      <td>${formatMoney(row.emergencyMoney || 0)}</td>
      <td>${formatMoney(row.profit)} (${row.principal ? formatPercent((row.profit / row.principal) * 100) : "0.0%"})</td>
      <td>${formatMoney(row.corpus)}</td>
      <td>${formatMoney(row.target)}</td>
      <td>${formatPercent(row.progress)}</td>
    </tr>
  `;
  }).join("");
}

function renderPostDdayTable(rows) {
  const tbody = document.getElementById("futurePostDdayRows");
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="12">Accelerated D-Day is not reached within ${MAX_FUTURE_YEARS} years, so there is no post-job scenario to simulate yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map((row) => `
    <tr class="retired-row">
      <td>${escapeHtml(row.label)}</td>
      <td>${escapeHtml(row.age === "" ? "--" : String(row.age))}</td>
      <td>${formatMoney((row.normalExpense || 0) / 12)}</td>
      <td>${formatMoney((row.lifestyle || 0) / 12)}</td>
      <td>${formatMoney(((row.fixedExpense || 0) + (row.normalExpense || 0) + (row.lifestyle || 0)) / 12)}</td>
      <td class="group-end">${formatMoney(row.yearlyExpense || 0)}</td>
      <td>${formatMoney(row.taxPaid || 0)}</td>
      <td>${formatMoney(row.principal)}</td>
      <td>${formatMoney(row.emergencyMoney || 0)}</td>
      <td>${formatMoney(row.profit)} (${row.principal ? formatPercent((row.profit / row.principal) * 100) : "0.0%"})</td>
      <td>${formatMoney(row.corpus)}</td>
      <td>${formatMoney(row.target)}</td>
      <td>${formatPercent(row.progress)}</td>
    </tr>
  `).join("");
}

function futureComparisonStore() {
  const rows = state.profile?.futurePredictionRows;
  return rows && typeof rows === "object" && !Array.isArray(rows) ? rows : {};
}

async function importFuturePredictions() {
  const startYear = Number(anchorDate().slice(0, 4));
  const endYear = Math.min(startYear + 20, 2061);
  const importedRows = buildProjection(true, 0, 0, false, endYear - startYear + 1);
  const stored = futureComparisonStore();
  const merged = { ...stored };
  const salaryBaseline = { ...(state.profile?.futureProjectedSalary || {}) };
  if (!Object.keys(salaryBaseline).length) {
    Object.values(stored).forEach((row) => {
      if (row && row.salary !== undefined) salaryBaseline[String(row.year)] = row.salary;
    });
  }
  importedRows
    .filter((row) => row.year >= startYear && row.year <= endYear)
    .forEach((row) => {
      const yearKey = String(row.year);
      const salary = salaryBaseline[yearKey] ?? row.salary;
      salaryBaseline[yearKey] = salary;
      merged[yearKey] = { ...row, salary, importedAt: new Date().toISOString() };
    });
  state.profile.futurePredictionRows = merged;
  state.profile.futureProjectedSalary = salaryBaseline;
  try {
    await saveState();
    showToast(`Predictions imported for ${startYear}-${endYear}.`);
    renderFuture();
  } catch {
    showToast("Could not import predictions.", "error");
  }
}

function comparisonMonthsCovered(year) {
  const startYear = 2026;
  const current = new Date(`${anchorDate()}T00:00:00`);
  if (year < startYear || year > current.getFullYear()) return 0;
  // Actual averages use only months that have occurred. The first year starts
  // in August 2026, so its denominator grows from one month onward.
  if (year === startYear && current.getFullYear() === startYear) {
    return Math.max(0, current.getMonth() - 7 + 1);
  }
  if (year === startYear) return 5;
  if (year === current.getFullYear()) return current.getMonth() + 1;
  return 12;
}

const COMPARISON_INVESTMENT_2026_START = "2026-09-01";
const COMPARISON_INVESTMENT_ULTRA_SHORT_RELEASE_EXCLUDED = "ultra_short";
const COMPARISON_INVESTMENT_2026_MONTHS = 4;

function comparisonYearMonthsPassed(year) {
  const startYear = 2026;
  const current = new Date(`${anchorDate()}T00:00:00`);
  if (year < startYear || year > current.getFullYear()) return 0;
  if (year < current.getFullYear()) return 12;
  return current.getMonth() + 1;
}

function comparisonInvestmentMonthsPassed(year) {
  const startYear = 2026;
  const current = new Date(`${anchorDate()}T00:00:00`);
  if (year !== startYear || year > current.getFullYear()) return 0;
  if (current < new Date(`${COMPARISON_INVESTMENT_2026_START}T00:00:00`)) return 0;
  return current.getMonth() - 8 + 1;
}

function annualInvestmentTotal(year, fromDate = null) {
  const yearKey = String(year);
  return state.transactions
    .filter((tx) => {
      if (tx.type !== "investment" || tx.account === "bank_fund") return false;
      if (tx.date.slice(0, 4) !== yearKey) return false;
      if (fromDate && tx.date < fromDate) return false;
      return true;
    })
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
}

function annualPrincipalReleasedTotal(year, fromDate = null) {
  const yearKey = String(year);
  return (state.portfolioLogs || [])
    .filter((log) => {
      if (!["sale", "maturity"].includes(log.type)) return false;
      if (log.account === "bank_fund") return false;
      // Ultra Short is built to be sold later; releasing it should not reduce invested / mo.
      if (log.account === COMPARISON_INVESTMENT_ULTRA_SHORT_RELEASE_EXCLUDED) return false;
      if (log.date.slice(0, 4) !== yearKey) return false;
      if (fromDate && log.date < fromDate) return false;
      return true;
    })
    .reduce((sum, log) => {
      const amount = Number(log.amount || 0);
      const profit = Number(log.profit || 0);
      const principal = log.type === "sale" ? roundMoney(amount - profit) : amount;
      return sum + principal;
    }, 0);
}

function annualNetInvestmentTotal(year, fromDate = null) {
  return annualInvestmentTotal(year, fromDate) - annualPrincipalReleasedTotal(year, fromDate);
}

function projectedSepDecInvestment2026(projected) {
  const invested = Number(projected.invested || 0);
  const importedAt = projected.importedAt ? new Date(projected.importedAt) : null;
  const importMonth = importedAt?.getFullYear() === 2026 ? importedAt.getMonth() : 7;
  const projectionMonths = Math.max(1, 12 - importMonth);
  const monthlyRate = invested / projectionMonths;
  return monthlyRate * COMPARISON_INVESTMENT_2026_MONTHS;
}

function projectedInvestmentMonthlyRate(projected) {
  if (projected.year === 2026) {
    return projectedSepDecInvestment2026(projected) / COMPARISON_INVESTMENT_2026_MONTHS;
  }
  return Number(projected.invested || 0) / 12;
}

function actualInvestmentMonthlyRate(actual, year) {
  const months = year === 2026
    ? comparisonInvestmentMonthsPassed(year)
    : comparisonYearMonthsPassed(year);
  if (!months) return 0;
  const invested = year === 2026
    ? annualNetInvestmentTotal(year, COMPARISON_INVESTMENT_2026_START)
    : Number(actual?.invested || 0);
  return invested / months;
}

function actualSalaryForMonths(year, monthNumbers) {
  const logs = salaryLogsSorted();
  if (!logs.length) return Number(state.profile?.monthlySalary || 0);
  return monthNumbers.reduce((sum, month) => {
    const date = `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const effective = logs.filter((log) => log.date <= date).pop();
    return sum + Number(effective?.amount || state.profile?.monthlySalary || 0);
  }, 0) / Math.max(1, monthNumbers.length);
}

function actualComparisonRows() {
  const currentYear = Number(anchorDate().slice(0, 4));
  const rows = [];
  const annualKeys = [];
  for (let year = 2026; year <= currentYear; year += 1) {
    const months = comparisonMonthsCovered(year);
    if (!months) continue;
    annualKeys.push(String(year));
  }
  const series = annualKeys.length
    ? investmentValueSeries(INVESTMENT_GRAPH_IDS, "yearly", annualKeys.length, annualKeys)
    : [];
  annualKeys.forEach((yearKey, index) => {
    const year = Number(yearKey);
    const monthCount = comparisonMonthsCovered(year);
    const monthNumbers = Array.from({ length: monthCount }, (_, month) => year === 2026 ? month + 7 : month);
    const expenseTotal = state.transactions
      .filter((tx) => tx.type === "expense" && tx.date.slice(0, 4) === yearKey && tx.date >= "2026-08-01")
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const investmentTotal = annualNetInvestmentTotal(
      year,
      year === 2026 ? COMPARISON_INVESTMENT_2026_START : null,
    );
    const snapshot = series[index] || { principal: 0, returns: 0, final: 0 };
    rows.push({
      year,
      salary: actualSalaryForMonths(year, monthNumbers),
      fixedExpense: 0,
      normalExpense: expenseTotal / Math.max(1, monthCount),
      lifestyle: 0,
      totalExpense: expenseTotal / Math.max(1, monthCount),
      invested: investmentTotal,
      principal: Number(snapshot.principal || 0),
      profit: Number(snapshot.returns || 0),
      corpus: Number(snapshot.final || 0),
      target: null,
      progress: null,
    });
  });
  return rows;
}

function comparisonValue(row, key) {
  if (!row || row[key] === null || row[key] === undefined || !Number.isFinite(Number(row[key]))) return "";
  return formatMoney(Number(row[key]));
}

function adherenceScore(projected, actual, lowerIsBetter = false) {
  const expected = Number(projected);
  const observed = Number(actual);
  if (!Number.isFinite(expected) || !Number.isFinite(observed)) return null;
  if (expected === 0) {
    if (observed === 0) return 80;
    return lowerIsBetter ? 0 : 100;
  }
  const direction = lowerIsBetter ? expected - observed : observed - expected;
  return Math.max(0, 80 + (direction / Math.abs(expected)) * 100);
}

function adherenceScoreForOverall(score) {
  if (score === null) return null;
  return Math.min(100, score);
}

function adherenceScoreDisplay(score) {
  if (score === null) return null;
  if (score > 110) return score;
  return Math.min(100, score);
}

function adherenceScoreClass(score) {
  const value = adherenceScoreDisplay(score);
  if (value === null) return "neutral";
  if (value >= 95) return "adherence-cyan";
  if (value >= 85) return "adherence-dark-green";
  if (value >= 70) return "adherence-green";
  if (value >= 50) return "adherence-yellow";
  if (value >= 30) return "adherence-orange";
  return "adherence-red";
}

function adherenceScoreMarkup(score, { showDenom = true } = {}) {
  if (score === null) return `<span class="neutral">--</span>`;
  const display = adherenceScoreDisplay(score);
  const denom = showDenom ? `<span class="adherence-score-denom">/100</span>` : "";
  return `<strong class="${adherenceScoreClass(score)}">${display.toFixed(0)}${denom}</strong>`;
}

function adherenceScoreLabel(key) {
  return {
    salary: "salary",
    expense: "expense",
    overall: "overall",
    investedPerYear: "investment / mo",
    totalInvested: "total invested",
    profit: "profit",
    corpus: "corpus",
  }[key] || key;
}

function calculateAdherenceRows(projectedRows, actualRows) {
  const actualByYear = Object.fromEntries(actualRows.map((row) => [row.year, row]));
  return projectedRows.map((projected) => {
    const actual = actualByYear[projected.year];
    if (!actual) return null;
    const scores = {
      salary: adherenceScore(projected.salary / 12, actual.salary),
      expense: adherenceScore(((projected.fixedExpense || 0) + (projected.normalExpense || 0) + (projected.lifestyle || 0)) / 12, actual.totalExpense, true),
      investedPerYear: adherenceScore(projectedInvestmentMonthlyRate(projected), actualInvestmentMonthlyRate(actual, projected.year)),
      totalInvested: adherenceScore(projected.principal, actual.principal),
      profit: adherenceScore(projected.profit, actual.profit),
      corpus: adherenceScore(projected.corpus, actual.corpus),
    };
    scores.overall = [
      [scores.salary, 0.30],
      [scores.expense, 0.30],
      [scores.totalInvested, 0.25],
      [scores.profit, 0.15],
    ].reduce((sum, [score, weight]) => sum + (adherenceScoreForOverall(score) ?? 80) * weight, 0);
    return { year: projected.year, scores };
  }).filter(Boolean);
}

function renderAdherenceSummaryCards(rows, keys) {
  const averages = Object.fromEntries(keys.map((key) => [
    key,
    rows.reduce((sum, row) => sum + (row.scores[key] ?? 0), 0) / rows.length,
  ]));
  return keys.map((key) => `
    <article class="adherence-card${key === "overall" ? " adherence-card-overall" : ""}">
      <span>Average ${adherenceScoreLabel(key)} score</span>
      ${adherenceScoreMarkup(averages[key])}
      <small>${rows.length} year${rows.length === 1 ? "" : "s"}</small>
    </article>
  `).join("");
}

function renderFutureAdherence(projectedRows, actualRows) {
  const summary = document.getElementById("futureAdherenceSummary");
  const tbody = document.getElementById("futureAdherenceRows");
  const tableWrap = document.getElementById("futureAdherenceTableWrap");
  const showYears = Boolean(document.getElementById("futureShowAdherenceYears")?.checked);
  if (!summary || !tbody) return;
  if (tableWrap) tableWrap.hidden = !showYears;
  const rows = calculateAdherenceRows(projectedRows, actualRows);
  if (!rows.length) {
    summary.innerHTML = `<p class="muted">Adherence scores will appear after importing predictions and logging actual data for at least one matching year.</p>`;
    tbody.innerHTML = "";
    return;
  }
  const primaryKeys = ["salary", "expense", "overall"];
  const secondaryKeys = ["investedPerYear", "totalInvested", "profit", "corpus"];
  const tableKeys = ["salary", "expense", "investedPerYear", "totalInvested", "profit", "corpus", "overall"];
  summary.innerHTML = `
    <div class="future-adherence-summary future-adherence-summary-primary">${renderAdherenceSummaryCards(rows, primaryKeys)}</div>
    <div class="future-adherence-summary future-adherence-summary-secondary">${renderAdherenceSummaryCards(rows, secondaryKeys)}</div>
  `;
  tbody.innerHTML = rows.map((row) => `<tr>
    <th>${row.year}</th>
    ${tableKeys.map((key) => `<td>${adherenceScoreMarkup(row.scores[key], { showDenom: false })}</td>`).join("")}
  </tr>`).join("");
}

function renderFutureComparisonTable(projectedRows, actualRows) {
  const tbody = document.getElementById("futureComparisonRows");
  if (!tbody) return;
  const actualByYear = Object.fromEntries(actualRows.map((row) => [row.year, row]));
  tbody.innerHTML = projectedRows.map((projected) => {
    const actual = actualByYear[projected.year];
    const cells = [
      [projected.salary / 12, actual && actual.salary],
      [((projected.fixedExpense || 0) + (projected.normalExpense || 0) + (projected.lifestyle || 0)) / 12, actual && actual.totalExpense],
      [projectedInvestmentMonthlyRate(projected), actual && actualInvestmentMonthlyRate(actual, projected.year)],
      [projected.principal, actual && actual.principal],
      [projected.profit, actual && actual.profit],
      [projected.corpus, actual && actual.corpus],
    ].flatMap(([p, a], index) => `<td class="comparison-projected">${comparisonValue({ value: p }, "value")}</td><td class="comparison-actual comparison-group-end group-${index}">${comparisonValue({ value: a }, "value")}</td>`);
    return `<tr><th>${projected.year}</th>${cells.join("")}</tr>`;
  }).join("");
}

function drawFutureComparisonChart(canvas, rows, series, hoverIndex = null) {
  const { ctx, width, height } = prepareCanvas(canvas);
  const pad = { top: 36, right: 36, bottom: 54, left: 82 };
  const values = rows.flatMap((row) => series.map((item) => Number(row[item.key]))).filter(Number.isFinite);
  const max = Math.max(...values, 1) * 1.12;
  const x = (i) => pad.left + (i / Math.max(rows.length - 1, 1)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - (Number(value || 0) / max) * (height - pad.top - pad.bottom);
  const points = rows.map((row, index) => ({
    x: x(index), y: y(row[series[0]?.key]), label: String(row.year),
    values: Object.fromEntries(series.map((item) => [item.key, row[item.key]])),
  }));
  ctx.strokeStyle = chartPalette.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const value = (max / 4) * i;
    const yy = y(value);
    ctx.beginPath(); ctx.moveTo(pad.left, yy); ctx.lineTo(width - pad.right, yy); ctx.stroke();
    ctx.fillStyle = chartPalette.axisText; ctx.font = "13px system-ui"; ctx.fillText(formatMoney(value), 8, yy + 4);
  }
  series.forEach((item) => {
    ctx.strokeStyle = item.color; ctx.lineWidth = 1.8; ctx.setLineDash(item.dashed ? [8, 7] : []);
    let drawing = false;
    rows.forEach((row, index) => {
      const value = Number(row[item.key]);
      if (!Number.isFinite(value)) { drawing = false; return; }
      if (!drawing) { ctx.beginPath(); ctx.moveTo(x(index), y(value)); drawing = true; }
      else ctx.lineTo(x(index), y(value));
      if (index === rows.length - 1 || !Number.isFinite(Number(rows[index + 1]?.[item.key]))) { ctx.stroke(); drawing = false; }
    });
    ctx.setLineDash([]);
  });
  const firstYear = Number(rows.find((row) => Number.isFinite(Number(row.year)))?.year);
  rows.forEach((row, index) => {
    const year = Number(row.year);
    const shouldLabel = index === 0 || (Number.isFinite(year) && (year - firstYear) % 5 === 0);
    if (!shouldLabel) return;
    ctx.fillStyle = chartPalette.axisText;
    ctx.font = "10px system-ui";
    ctx.fillText(row.year === "" ? "" : String(row.year), x(index) - 12, height - 18);
  });
  drawChartLegend(ctx, series);
  if (hoverIndex !== null && points[hoverIndex]) drawChartTooltip(ctx, width, points[hoverIndex], y, series);
  return points;
}

function renderFutureComparison() {
  const stored = futureComparisonStore();
  const currentYear = Number(anchorDate().slice(0, 4));
  const hideFuture = Boolean(document.getElementById("futureComparisonHideFuture")?.checked);
  const projectedRows = Object.keys(stored)
    .sort((a, b) => Number(a) - Number(b))
    .filter((year) => !hideFuture || Number(year) <= currentYear)
    .map((year) => stored[year]);
  const actualRows = actualComparisonRows();
  renderFutureAdherence(projectedRows, actualRows);
  renderFutureComparisonTable(projectedRows, actualRows);
  const byYear = Object.fromEntries(actualRows.map((row) => [row.year, row]));
  const chartRows = projectedRows.map((row) => ({
    year: row.year,
    projectedCorpus: row.corpus,
    actualCorpus: byYear[row.year]?.corpus,
    projectedSalary: Number(row.salary || 0) / 12,
    actualSalary: byYear[row.year]?.salary,
    projectedExpense: ((row.fixedExpense || 0) + (row.normalExpense || 0) + (row.lifestyle || 0)) / 12,
    actualExpense: byYear[row.year]?.totalExpense,
  }));
  if (!chartRows.length) {
    futureComparisonCorpusChartState.rows = [];
    futureComparisonSalaryChartState.rows = [];
    futureComparisonExpenseChartState.rows = [];
    return;
  }
  const origin = {
    year: "",
    projectedCorpus: 0, actualCorpus: 0,
    projectedSalary: 0, actualSalary: 0,
    projectedExpense: 0, actualExpense: 0,
  };
  const graphRows = [origin, ...chartRows];
  futureComparisonCorpusChartState.rows = graphRows;
  futureComparisonCorpusChartState.series = [
    { key: "projectedCorpus", label: "Projected corpus", color: "rgba(96, 165, 250, .95)", dashed: true },
    { key: "actualCorpus", label: "Actual corpus", color: "rgba(45, 212, 191, .95)" },
  ];
  futureComparisonCorpusChartState.hoverIndex = null;
  futureComparisonCorpusChartState.points = drawFutureComparisonChart(document.getElementById("futureComparisonCorpusChart"), graphRows, futureComparisonCorpusChartState.series);
  const metricCharts = [
    [futureComparisonSalaryChartState, "futureComparisonSalaryChart", [
      { key: "projectedSalary", label: "Projected salary", color: "rgba(192, 132, 252, .95)", dashed: true },
      { key: "actualSalary", label: "Actual salary", color: "rgba(192, 132, 252, .95)" },
    ]],
    [futureComparisonExpenseChartState, "futureComparisonExpenseChart", [
      { key: "projectedExpense", label: "Projected expense", color: "rgba(251, 113, 133, .95)", dashed: true },
      { key: "actualExpense", label: "Actual expense", color: "rgba(251, 113, 133, .95)" },
    ]],
  ];
  metricCharts.forEach(([stateRef, canvasId, series]) => {
    stateRef.rows = graphRows;
    stateRef.series = series;
    stateRef.hoverIndex = null;
    stateRef.points = drawFutureComparisonChart(document.getElementById(canvasId), graphRows, series);
  });
}

function setFuturePage(page) {
  futurePage = page === "comparison" ? "comparison" : "projection";
  const panel = document.getElementById("future");
  if (!panel) return;
  const comparison = panel.querySelector(".future-comparison");
  const nav = panel.querySelector(".future-page-nav");
  Array.from(panel.children).forEach((child, index) => {
    const keep = index < 2 || child === nav
      || (futurePage === "comparison" ? child === comparison : child !== comparison);
    child.hidden = !keep;
    child.classList.toggle("future-page-hidden", !keep);
  });
  document.querySelectorAll(".future-page-button").forEach((button) => {
    button.classList.toggle("active", button.id === `future${futurePage[0].toUpperCase()}${futurePage.slice(1)}Page`);
  });
}

function renderFuture() {
  if (!document.getElementById("futureRows")) return;
  renderFutureSalaryLeft();
  const leaveWaitYears = Math.floor(valueFromInput("futureLeaveWaitYears", 0));
  const baselineRows = buildProjection(false);
  const acceleratedRows = buildProjection(true, 0, FUTURE_TABLE_EXTRA_YEARS);
  const postDdaySourceRows = buildProjection(true, 0, Math.max(FUTURE_TABLE_EXTRA_YEARS, leaveWaitYears));
  const postDdayRows = buildPostDdayRows(postDdaySourceRows);
  futureRows = [currentFutureRow(), ...acceleratedRows];
  renderFutureSummary(baselineRows, acceleratedRows);
  renderFutureInsights(baselineRows, acceleratedRows);
  renderFutureSpeedSuggestions(baselineRows);
  renderFutureTable(futureRows);
  renderPostDdayTable(postDdayRows);
  renderFutureComparison();
  setFuturePage(futurePage);
  const chartLength = Math.max(baselineRows.length, acceleratedRows.length);
  const corpusRows = Array.from({ length: chartLength }, (_, index) => {
    const accelerated = acceleratedRows[Math.min(index, acceleratedRows.length - 1)];
    const baseline = baselineRows[Math.min(index, baselineRows.length - 1)];
    return {
      year: accelerated?.year || baseline?.year,
      corpus: accelerated?.corpus || 0,
      baseline: baseline?.corpus || 0,
      target: baseline?.target || accelerated?.target || 0,
    };
  });
  futureCorpusChartState.rows = corpusRows;
  futureCorpusChartState.hoverIndex = null;
  futureCorpusChartState.series = [
    { key: "corpus", label: "Accelerated corpus", color: "rgba(45, 212, 191, 0.95)" },
    { key: "baseline", label: "Baseline corpus", color: "rgba(96, 165, 250, 0.95)" },
    { key: "target", label: "FIRE target", color: "rgba(251, 113, 133, 0.95)", dashed: true },
  ];
  futureCorpusChartState.points = drawFutureChart(
    document.getElementById("futureCorpusChart"),
    futureCorpusChartState.rows,
    futureCorpusChartState.series
  );
  futureSplitChartState.rows = acceleratedRows;
  futureSplitChartState.hoverIndex = null;
  futureSplitChartState.series = [
    { key: "invested", label: "Yearly investment", color: "rgba(52, 211, 153, 0.95)" },
    { key: "lifestyle", label: "Lifestyle upgrade", color: "rgba(251, 146, 60, 0.95)" },
    { key: "salary", label: "Salary", color: "rgba(192, 132, 252, 0.95)", dashed: true },
  ];
  futureSplitChartState.points = drawFutureChart(
    document.getElementById("futureSplitChart"),
    futureSplitChartState.rows,
    futureSplitChartState.series
  );
}

function renderCharts() {
  const mode = "daily";
  const { start: currentWindowStart, end: currentDate } = overviewCurrentWindow();
  const previousWindowStartDate = new Date(`${currentWindowStart}T00:00:00`);
  const previousWindowStart = localIsoDate(new Date(previousWindowStartDate.getFullYear(), previousWindowStartDate.getMonth() - 1, 25));
  const previousWindowEnd = currentWindowStart;
  const rows = overviewWindowSeries(currentWindowStart, currentDate, totalLoggedBankBalance());
  mainChartState.rows = rows;
  mainChartState.hoverIndex = null;
  mainChartState.points = drawLineChart(document.getElementById("mainChart"), rows, null, mode);
  const previousRows = overviewWindowSeries(previousWindowStart, previousWindowEnd, bankBalanceAtDate(previousWindowEnd));
  const previousCanvas = document.getElementById("previousMonthChart");
  if (previousCanvas) {
    previousMonthChartState.rows = previousRows;
    previousMonthChartState.hoverIndex = null;
    previousMonthChartState.points = drawLineChart(previousCanvas, previousRows, null, mode);
  }
  const overviewExpenseDistribution = currentMonthCategoryTotals("expense");
  const overviewInvestmentDistribution = currentMonthInvestmentDistribution();
  drawDonut(document.getElementById("expenseChart"), overviewExpenseDistribution, { legendBelow: true, legendColumns: 2 });
  const monthExpenses = overviewExpenseDistribution.reduce((sum, item) => sum + item.value, 0);
  const monthInvestments = overviewInvestmentDistribution.reduce((sum, item) => sum + item.value, 0);
  drawDonut(document.getElementById("investmentChart"), overviewInvestmentDistribution, { compactAmounts: true, legendBelow: true, legendColumns: 1 });
  document.getElementById("overviewExpenseTotal").textContent = `Total expense this month: ${formatMoney(monthExpenses)}`;
  document.getElementById("overviewInvestmentTotal").textContent = `Total investment this month: ${formatMoney(monthInvestments)}`;
  renderOverviewInsights();
  renderExpenseCharts();
  renderInvestmentCharts();
  renderFuture();
}

function renderAll() {
  renderMaskButton();
  renderProfile();
  renderMetrics();
  renderTransactionForm();
  renderRecentTransactions();
  renderBanks();
  renderAccounts();
  renderSalary();
  renderSipTab();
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
  if (tabName === "sip") renderSipTab();
  if (tabName === "future") renderFuture();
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

function nearestPreviousMonthChartPoint(mouseX) {
  return nearestPoint(previousMonthChartState.points, mouseX);
}

function nearestReturnChartPoint(mouseX) {
  return nearestPoint(returnChartState.points, mouseX);
}

function nearestExpenseChartPoint(mouseX) {
  return nearestPoint(expenseChartState.points, mouseX);
}

function nearestPnlChartPoint(mouseX) {
  return nearestPoint(pnlChartState.points, mouseX);
}

function nearestFutureCorpusChartPoint(mouseX) {
  return nearestPoint(futureCorpusChartState.points, mouseX);
}

function nearestFutureSplitChartPoint(mouseX) {
  return nearestPoint(futureSplitChartState.points, mouseX);
}

function nearestFutureComparisonCorpusChartPoint(mouseX) {
  return nearestPoint(futureComparisonCorpusChartState.points, mouseX);
}

function nearestFutureComparisonSalaryChartPoint(mouseX) {
  return nearestPoint(futureComparisonSalaryChartState.points, mouseX);
}

function nearestFutureComparisonExpenseChartPoint(mouseX) {
  return nearestPoint(futureComparisonExpenseChartState.points, mouseX);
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

function redrawPreviousMonthChartWithHover(hoverIndex) {
  const canvas = document.getElementById("previousMonthChart");
  previousMonthChartState.hoverIndex = hoverIndex;
  previousMonthChartState.points = drawLineChart(canvas, previousMonthChartState.rows, hoverIndex, "daily");
}

function redrawReturnChartWithHover(hoverIndex) {
  const canvas = document.getElementById("returnChart");
  const mode = rangeConfig("investment", "this_month", pointCountFrom("investmentPointCount")).mode;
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
  const mode = rangeConfig("expense", "this_month", pointCountFrom("expensePointCount")).mode;
  expenseChartState.hoverIndex = hoverIndex;
  expenseChartState.points = drawExpenseTrendChart(
    canvas,
    expenseChartState.rows,
    hoverIndex,
    mode
  );
}

function redrawPnlChartWithHover(hoverIndex) {
  const canvas = document.getElementById("pnlChart");
  pnlChartState.hoverIndex = hoverIndex;
  pnlChartState.points = drawPnlChart(
    canvas,
    pnlChartState.rows,
    hoverIndex,
    { showTotal: pnlChartState.showTotal }
  );
}

function redrawFutureCorpusChartWithHover(hoverIndex) {
  const canvas = document.getElementById("futureCorpusChart");
  futureCorpusChartState.hoverIndex = hoverIndex;
  futureCorpusChartState.points = drawFutureChart(
    canvas,
    futureCorpusChartState.rows,
    futureCorpusChartState.series,
    hoverIndex
  );
}

function redrawFutureSplitChartWithHover(hoverIndex) {
  const canvas = document.getElementById("futureSplitChart");
  futureSplitChartState.hoverIndex = hoverIndex;
  futureSplitChartState.points = drawFutureChart(
    canvas,
    futureSplitChartState.rows,
    futureSplitChartState.series,
    hoverIndex
  );
}

function redrawFutureComparisonCorpusChartWithHover(hoverIndex) {
  const canvas = document.getElementById("futureComparisonCorpusChart");
  futureComparisonCorpusChartState.hoverIndex = hoverIndex;
  futureComparisonCorpusChartState.points = drawFutureComparisonChart(canvas, futureComparisonCorpusChartState.rows, futureComparisonCorpusChartState.series, hoverIndex);
}

function redrawFutureComparisonMetricChartWithHover(stateRef, canvasId, hoverIndex) {
  const canvas = document.getElementById(canvasId);
  stateRef.hoverIndex = hoverIndex;
  stateRef.points = drawFutureComparisonChart(canvas, stateRef.rows, stateRef.series, hoverIndex);
}

function syncFutureFreezeColumn() {
  const wrap = document.getElementById("futureTableWrap");
  const checkbox = document.getElementById("futureFreezeYear");
  if (!wrap || !checkbox) return;
  wrap.classList.toggle("freeze-first-column", checkbox.checked);
}

function syncCustomRangeControls(prefix) {
  const isCustom = document.getElementById(`${prefix}RangeMode`)?.value === "custom";
  const customRange = document.getElementById(`${prefix}CustomRange`);
  if (customRange) customRange.hidden = !isCustom;
}

function bindEvents() {
  document.getElementById("txDate").value = today();
  document.getElementById("returnDate").value = today();
  document.getElementById("sellDate").value = today();
  document.getElementById("maturityDate").value = today();
  document.getElementById("fdPayoutDate").value = today();
  document.getElementById("bankTransferDate").value = today();
  document.getElementById("salaryDate").value = today();
  ["expense", "investment"].forEach((prefix) => {
    const start = document.getElementById(`${prefix}StartDate`);
    const end = document.getElementById(`${prefix}EndDate`);
    if (start) start.value = `${today().slice(0, 7)}-01`;
    if (end) end.value = today();
    syncCustomRangeControls(prefix);
    const pointInput = document.getElementById(`${prefix}PointCount`);
    if (pointInput) {
      pointInput.disabled = ["this_month", "previous_month", "custom"].includes(
        document.getElementById(`${prefix}RangeMode`)?.value
      );
    }
  });
  document.getElementById("txType").addEventListener("change", renderTransactionForm);
  document.getElementById("toggleMask")?.addEventListener("click", () => {
    maskAmounts = !maskAmounts;
    maskDivisor = maskAmounts ? Math.floor(Math.random() * 41) + 10 : 1;
    renderAll();
  });
  document.getElementById("overviewRangeMode")?.addEventListener("change", renderOverviewInsights);
  document.getElementById("overviewPeriodCount")?.addEventListener("input", renderOverviewInsights);
  document.getElementById("expenseRangeMode").addEventListener("change", () => {
    syncCustomRangeControls("expense");
    const input = document.getElementById("expensePointCount");
    const locked = ["this_month", "previous_month", "custom"].includes(document.getElementById("expenseRangeMode").value);
    input.disabled = locked;
    renderExpenseCharts();
  });
  document.getElementById("expenseChartMode").addEventListener("change", renderExpenseCharts);
  document.getElementById("expensePointCount").addEventListener("input", renderExpenseCharts);
  document.getElementById("investmentRangeMode").addEventListener("change", () => {
    syncCustomRangeControls("investment");
    const input = document.getElementById("investmentPointCount");
    const locked = ["this_month", "previous_month", "custom"].includes(document.getElementById("investmentRangeMode").value);
    input.disabled = locked;
    renderInvestmentCharts();
  });
  document.getElementById("investmentPointCount").addEventListener("input", renderInvestmentCharts);
  document.getElementById("pnlShowTotal")?.addEventListener("change", (event) => {
    pnlChartState.showTotal = event.currentTarget.checked;
    renderInvestmentCharts();
  });
  const pnlPointCount = document.getElementById("pnlPointCount");
  if (pnlPointCount) {
    pnlPointCount.value = 15;
    pnlPointCount.addEventListener("input", renderInvestmentCharts);
  }
  futureAssumptionInputIds().forEach((id) => {
    document.getElementById(id)?.addEventListener("input", renderFuture);
  });
  document.getElementById("futureInsightScope")?.addEventListener("change", renderFuture);
  document.getElementById("saveFutureValues")?.addEventListener("click", saveFutureValues);
  document.getElementById("futureFreezeYear")?.addEventListener("change", syncFutureFreezeColumn);
  ["expenseStartDate", "expenseEndDate"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderExpenseCharts);
  });
  ["investmentStartDate", "investmentEndDate"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderInvestmentCharts);
  });
  ["expenseLookupType", "expenseLookupCategory", "expenseLookupLimit", "expenseLookupSort"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderExpenseCharts);
  });
  document.getElementById("expenseLookupNote")?.addEventListener("input", renderExpenseCharts);
  ["investmentLookupAccount", "investmentLookupLimit", "investmentLookupSort"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderInvestmentCharts);
  });
  document.getElementById("investmentLookupNote")?.addEventListener("input", renderInvestmentCharts);
  document.querySelectorAll(".series-toggle").forEach((input) => {
    input.addEventListener("change", renderCharts);
  });
  document.querySelectorAll(".investment-toggle").forEach((input) => {
    input.addEventListener("change", renderInvestmentCharts);
  });
  document.getElementById("clearInvestmentToggles")?.addEventListener("click", () => {
    document.querySelectorAll(".investment-toggle").forEach((input) => { input.checked = false; });
    renderInvestmentCharts();
  });
  document.querySelectorAll(".pnl-toggle").forEach((input) => {
    input.addEventListener("change", renderInvestmentCharts);
  });
  document.getElementById("clearPnlToggles")?.addEventListener("click", () => {
    document.querySelectorAll(".pnl-toggle").forEach((input) => { input.checked = false; });
    renderInvestmentCharts();
  });
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });
  window.addEventListener("resize", renderCharts);
  document.getElementById("mainChart").addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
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
  document.getElementById("previousMonthChart").addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const hoverIndex = nearestPreviousMonthChartPoint(event.clientX - rect.left);
    canvas.style.cursor = hoverIndex === null ? "default" : "crosshair";
    if (hoverIndex !== previousMonthChartState.hoverIndex) redrawPreviousMonthChartWithHover(hoverIndex);
  });
  document.getElementById("previousMonthChart").addEventListener("mouseleave", (event) => {
    event.currentTarget.style.cursor = "default";
    if (previousMonthChartState.hoverIndex !== null) redrawPreviousMonthChartWithHover(null);
  });
  document.getElementById("expenseTrendChart").addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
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
    const mouseX = event.clientX - rect.left;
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
  document.getElementById("pnlChart").addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const hoverIndex = nearestPnlChartPoint(mouseX);
    canvas.style.cursor = hoverIndex === null ? "default" : "crosshair";
    if (hoverIndex !== pnlChartState.hoverIndex) {
      redrawPnlChartWithHover(hoverIndex);
    }
  });
  document.getElementById("pnlChart").addEventListener("mouseleave", (event) => {
    event.currentTarget.style.cursor = "default";
    if (pnlChartState.hoverIndex !== null) {
      redrawPnlChartWithHover(null);
    }
  });
  document.getElementById("futureCorpusChart")?.addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const hoverIndex = nearestFutureCorpusChartPoint(mouseX);
    canvas.style.cursor = hoverIndex === null ? "default" : "crosshair";
    if (hoverIndex !== futureCorpusChartState.hoverIndex) {
      redrawFutureCorpusChartWithHover(hoverIndex);
    }
  });
  document.getElementById("futureCorpusChart")?.addEventListener("mouseleave", (event) => {
    event.currentTarget.style.cursor = "default";
    if (futureCorpusChartState.hoverIndex !== null) {
      redrawFutureCorpusChartWithHover(null);
    }
  });
  document.getElementById("futureSplitChart")?.addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const hoverIndex = nearestFutureSplitChartPoint(mouseX);
    canvas.style.cursor = hoverIndex === null ? "default" : "crosshair";
    if (hoverIndex !== futureSplitChartState.hoverIndex) {
      redrawFutureSplitChartWithHover(hoverIndex);
    }
  });
  document.getElementById("futureSplitChart")?.addEventListener("mouseleave", (event) => {
    event.currentTarget.style.cursor = "default";
    if (futureSplitChartState.hoverIndex !== null) {
      redrawFutureSplitChartWithHover(null);
    }
  });
  document.getElementById("importFuturePredictions")?.addEventListener("click", importFuturePredictions);
  document.getElementById("futureComparisonHideFuture")?.addEventListener("change", renderFuture);
  document.getElementById("futureShowAdherenceYears")?.addEventListener("change", renderFuture);
  document.getElementById("futureProjectionPage")?.addEventListener("click", () => setFuturePage("projection"));
  document.getElementById("futureComparisonPage")?.addEventListener("click", () => setFuturePage("comparison"));
  document.getElementById("futureComparisonCorpusChart")?.addEventListener("mousemove", (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const hoverIndex = nearestFutureComparisonCorpusChartPoint(event.clientX - rect.left);
    canvas.style.cursor = hoverIndex === null ? "default" : "crosshair";
    if (hoverIndex !== futureComparisonCorpusChartState.hoverIndex) redrawFutureComparisonCorpusChartWithHover(hoverIndex);
  });
  document.getElementById("futureComparisonCorpusChart")?.addEventListener("mouseleave", (event) => {
    event.currentTarget.style.cursor = "default";
    if (futureComparisonCorpusChartState.hoverIndex !== null) redrawFutureComparisonCorpusChartWithHover(null);
  });
  [
    ["futureComparisonSalaryChart", futureComparisonSalaryChartState, nearestFutureComparisonSalaryChartPoint],
    ["futureComparisonExpenseChart", futureComparisonExpenseChartState, nearestFutureComparisonExpenseChartPoint],
  ].forEach(([canvasId, stateRef, nearest]) => {
    document.getElementById(canvasId)?.addEventListener("mousemove", (event) => {
      const canvas = event.currentTarget;
      const rect = canvas.getBoundingClientRect();
      const hoverIndex = nearest(event.clientX - rect.left);
      canvas.style.cursor = hoverIndex === null ? "default" : "crosshair";
      if (hoverIndex !== stateRef.hoverIndex) redrawFutureComparisonMetricChartWithHover(stateRef, canvasId, hoverIndex);
    });
    document.getElementById(canvasId)?.addEventListener("mouseleave", (event) => {
      event.currentTarget.style.cursor = "default";
      if (stateRef.hoverIndex !== null) redrawFutureComparisonMetricChartWithHover(stateRef, canvasId, null);
    });
  });

  document.getElementById("saveProfile").addEventListener("click", async () => {
    numericProfileFields.forEach((field) => {
      state.profile[field] = roundMoney(document.getElementById(field).value || 0);
    });
    state.profile.birthday = document.getElementById("birthday").value || "";
    syncProfileFromAccountSetup();
    try {
      await saveState();
      renderAll();
      showToast("Setup saved.");
    } catch {
      showToast("Could not save setup.", "error");
    }
  });

  document.getElementById("saveAccounts").addEventListener("click", async () => {
    document.querySelectorAll("[data-account-balance]").forEach((input) => {
      const account = accountById(input.dataset.accountBalance);
      if (account) account.balance = roundMoney(input.value || 0);
    });
    document.querySelectorAll("[data-account-principal]").forEach((input) => {
      const account = accountById(input.dataset.accountPrincipal);
      if (account) account.principal = roundMoney(input.value || 0);
    });
    document.querySelectorAll("[data-account-returns]").forEach((input) => {
      const account = accountById(input.dataset.accountReturns);
      if (account) account.returns = roundMoney(input.value || 0);
    });
    state.accounts.forEach(syncInvestmentBalance);
    try {
      await saveState();
      renderAll();
      showToast("Accounts saved.");
    } catch {
      showToast("Could not save accounts.", "error");
    }
  });

  document.getElementById("returnForm").addEventListener("submit", logCurrentReturn);
  document.getElementById("sellForm").addEventListener("submit", logStockSale);
  document.getElementById("returnInputMode")?.addEventListener("change", updateReturnPreview);
  document.getElementById("returnAmount")?.addEventListener("input", updateReturnPreview);
  document.getElementById("returnAccount")?.addEventListener("change", updateReturnPreview);
  document.getElementById("returnDate")?.addEventListener("change", updateReturnPreview);
  document.getElementById("sellInputMode")?.addEventListener("change", updateSalePreview);
  document.getElementById("sellAccount")?.addEventListener("change", () => {
    prefillSaleBeforeBalances.lastKey = null;
    updateSalePreview();
  });
  document.getElementById("sellDate")?.addEventListener("change", () => {
    prefillSaleBeforeBalances.lastKey = null;
    updateSalePreview();
  });
  ["sellPrincipalBefore", "sellPrincipalAfter", "sellProfitBefore", "sellProfitAfter"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", updateSalePreview);
  });
  updateReturnPreview();
  updateSalePreview();
  document.getElementById("maturityForm").addEventListener("submit", logMaturity);
  document.getElementById("fdPayoutForm").addEventListener("submit", logFdPayout);
  document.getElementById("salaryForm").addEventListener("submit", updateSalary);
  document.getElementById("sipForm")?.addEventListener("submit", addSip);
  document.getElementById("bankAccountForm")?.addEventListener("submit", addBankAccount);
  document.getElementById("bankTransferForm")?.addEventListener("submit", transferBetweenBanks);
  document.getElementById("bankStatementAccount")?.addEventListener("change", renderBankStatements);
  document.getElementById("bankStatementLimit")?.addEventListener("input", renderBankStatements);

  document.addEventListener("click", (event) => {
    const saveButton = event.target.closest("[data-sip-save]");
    const skipButton = event.target.closest("[data-sip-skip]");
    const deleteButton = event.target.closest("[data-sip-delete]");
    const acceptButton = event.target.closest("[data-sip-accept]");
    const rejectButton = event.target.closest("[data-sip-reject]");
    const defaultBankButton = event.target.closest("[data-default-bank]");
    if (saveButton) saveSip(saveButton.dataset.sipSave);
    if (skipButton) toggleSkipSip(skipButton.dataset.sipSkip);
    if (deleteButton) deleteSip(deleteButton.dataset.sipDelete);
    if (acceptButton) acceptSipInstallment(acceptButton.dataset.sipAccept);
    if (rejectButton) rejectSipInstallment(rejectButton.dataset.sipReject);
    if (defaultBankButton) makeDefaultBank(defaultBankButton.dataset.defaultBank);
  });

  document.getElementById("toggleBankActualFreeze")?.addEventListener("click", toggleBankActualBalanceFreeze);
  document.getElementById("bankAccountRows")?.addEventListener("input", (event) => {
    if (event.target.matches("[data-bank-actual-input]") && !bankActualBalancesFrozen()) {
      updateBankReconciliationDisplay();
    }
  });

  document.getElementById("transactionForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (event.target.dataset.submitting === "true") return;
    event.target.dataset.submitting = "true";
    const submitButton = event.target.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = true;
    const amount = parseAmountInput(document.getElementById("txAmount").value);
    if (!Number.isFinite(amount) || amount < 0) {
      showToast("Enter an amount like 700, 400+200+100, or 99.50+45.25.", "error");
      event.target.dataset.submitting = "false";
      if (submitButton) submitButton.disabled = false;
      return;
    }
    const tx = {
      id: uid(),
      date: document.getElementById("txDate").value,
      type: document.getElementById("txType").value,
      category: document.getElementById("txCategory").value,
      account: document.getElementById("txAccount").value,
      bankAccountId: document.getElementById("txBankAccount")?.value || defaultBankId(),
      amount,
      note: document.getElementById("txNote").value.trim(),
    };
  state.transactions.push(tx);
  applyTransactionToAccounts(tx, 1);
  applyTransactionToBankRecord(tx, 1);
    try {
      await saveState();
      event.target.reset();
      document.getElementById("txDate").value = today();
      renderAll();
      const typeLabel = tx.type.charAt(0).toUpperCase() + tx.type.slice(1);
      showTransactionAcknowledgement(`${typeLabel} logged successfully.`);
    } catch {
      showToast("Could not save entry.", "error");
    } finally {
      event.target.dataset.submitting = "false";
      if (submitButton) submitButton.disabled = false;
    }
  });

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-delete]");
    if (!button) return;
    const tx = state.transactions.find((item) => item.id === button.dataset.delete);
    if (!tx) return;
    applyTransactionToAccounts(tx, -1);
    applyTransactionToBankRecord(tx, -1);
    state.transactions = state.transactions.filter((item) => item.id !== tx.id);
    try {
      await saveState();
      renderAll();
      showToast("Entry deleted.");
    } catch {
      showToast("Could not delete entry.", "error");
    }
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
