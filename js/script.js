/* Mini Expense Tracker - Vanilla JavaScript Application Logic */

(function () {
  "use strict";

  const STORAGE_KEY = "mini_expense_tracker_expenses_v1";
  const RECENT_LIMIT = 5;
  const MAX_TITLE_LENGTH = 100;
  const MAX_AMOUNT = 999999999.99;

  const ALLOWED_CATEGORIES = [
    "Food",
    "Travel",
    "Shopping",
    "Bills",
    "Entertainment",
    "Other",
  ];

  const CATEGORY_BADGE_CLASSES = {
    Food: "badge-food",
    Travel: "badge-travel",
    Shopping: "badge-shopping",
    Bills: "badge-bills",
    Entertainment: "badge-entertainment",
    Other: "badge-other",
  };

  const CATEGORY_CHART_COLORS = {
    Food: "#ea580c",
    Travel: "#0284c7",
    Shopping: "#9333ea",
    Bills: "#db2777",
    Entertainment: "#16a34a",
    Other: "#475569",
  };

  const MONTH_NAMES = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const inrFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  // Application State
  const state = {
    expenses: [],
    activeView: "dashboard",
    searchQuery: "",
    categoryFilter: "All",
    editingExpenseId: null,
    pendingDeleteId: null,
    chatHistory: [],
    isChatBusy: false,
  };

  // Cached DOM Elements
  const dom = {
    navLinks: document.querySelectorAll("[data-nav-target]"),
    navMenu: document.getElementById("primaryNavMenu"),
    sections: {
      dashboard: document.getElementById("section-dashboard"),
      add: document.getElementById("section-add"),
      all: document.getElementById("section-all"),
      assistant: document.getElementById("section-assistant"),
    },

    // Dashboard
    summaryTotalExpenses: document.getElementById("summary-total-expenses"),
    summaryTotalTransactions: document.getElementById("summary-total-transactions"),
    summaryTransactionsMeta: document.getElementById("summary-transactions-meta"),
    summaryHighestAmount: document.getElementById("summary-highest-amount"),
    summaryHighestTitle: document.getElementById("summary-highest-title"),
    recentExpensesList: document.getElementById("recent-expenses-list"),
    recentEmptyState: document.getElementById("recent-empty-state"),
    recentCaption: document.getElementById("recent-expenses-caption"),

    // Category Pie Chart
    categoryChartContent: document.getElementById("category-chart-content"),
    categoryChartEmpty: document.getElementById("category-chart-empty"),
    categoryChartSvg: document.getElementById("category-pie-chart"),
    categoryChartLegend: document.getElementById("category-chart-legend"),
    categoryChartTooltip: document.getElementById("pie-chart-tooltip"),
    categoryChartCaption: document.getElementById("category-chart-caption"),

    // Add Expense Form
    addForm: document.getElementById("add-expense-form"),
    addTitle: document.getElementById("expense-title"),
    addTitleError: document.getElementById("expense-title-error"),
    addAmount: document.getElementById("expense-amount"),
    addAmountError: document.getElementById("expense-amount-error"),
    addCategory: document.getElementById("expense-category"),
    addCategoryError: document.getElementById("expense-category-error"),
    addDate: document.getElementById("expense-date"),
    addDateError: document.getElementById("expense-date-error"),
    resetAddBtn: document.getElementById("reset-add-form-btn"),

    // All Expenses
    allSubtitle: document.getElementById("all-expenses-subtitle"),
    filteredSummary: document.getElementById("filtered-summary"),
    searchInput: document.getElementById("search-expenses"),
    filterCategory: document.getElementById("filter-category"),
    resetFiltersBtn: document.getElementById("reset-filters-btn"),
    emptyResetFiltersBtn: document.getElementById("empty-reset-filters-btn"),
    tableWrapper: document.getElementById("expenses-table-wrapper"),
    tableBody: document.getElementById("expenses-table-body"),
    allEmptyState: document.getElementById("all-empty-state"),
    filterEmptyState: document.getElementById("filter-empty-state"),

    // Edit Modal
    editModalEl: document.getElementById("editExpenseModal"),
    editForm: document.getElementById("edit-expense-form"),
    editTitle: document.getElementById("edit-expense-title"),
    editTitleError: document.getElementById("edit-expense-title-error"),
    editAmount: document.getElementById("edit-expense-amount"),
    editAmountError: document.getElementById("edit-expense-amount-error"),
    editCategory: document.getElementById("edit-expense-category"),
    editCategoryError: document.getElementById("edit-expense-category-error"),
    editDate: document.getElementById("edit-expense-date"),
    editDateError: document.getElementById("edit-expense-date-error"),

    // Delete Modal
    deleteModalEl: document.getElementById("deleteExpenseModal"),
    deleteTitle: document.getElementById("delete-expense-title"),
    deleteAmount: document.getElementById("delete-expense-amount"),
    deleteDate: document.getElementById("delete-expense-date"),
    confirmDeleteBtn: document.getElementById("confirm-delete-btn"),

    // Toasts
    toastContainer: document.getElementById("toast-container"),

    // AI Assistant Chat
    chatMessages: document.getElementById("chat-messages"),
    chatWelcome: document.getElementById("chat-welcome"),
    chatForm: document.getElementById("chat-form"),
    chatInput: document.getElementById("chat-input"),
    chatSendBtn: document.getElementById("chat-send-btn"),
    chatClearBtn: document.getElementById("chat-clear-btn"),
    chatPromptButtons: document.querySelectorAll("[data-chat-prompt]"),
  };

  let editModalInstance = null;
  let deleteModalInstance = null;

  /* ---------------- Formatting & Date Helpers ---------------- */

  function getTodayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function isValidDateString(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return false;
    }
    const parts = dateStr.split("-").map(Number);
    const year = parts[0];
    const month = parts[1];
    const day = parts[2];

    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }

    const parsed = new Date(year, month - 1, day);
    return (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    );
  }

  function formatReadableDate(dateStr) {
    if (!isValidDateString(dateStr)) {
      return "Invalid date";
    }
    const [year, month, day] = dateStr.split("-").map(Number);
    const localDate = new Date(year, month - 1, day);
    const dayFormatted = String(localDate.getDate()).padStart(2, "0");
    const monthLabel = MONTH_NAMES[localDate.getMonth()];
    return `${dayFormatted} ${monthLabel} ${localDate.getFullYear()}`;
  }

  function formatCurrencyINR(amount) {
    const numericValue = Number(amount);
    if (!Number.isFinite(numericValue)) {
      return inrFormatter.format(0);
    }
    return inrFormatter.format(numericValue);
  }

  function roundToTwoDecimals(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  function generateUniqueId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function isValidTimestamp(ts) {
    if (typeof ts !== "string" || !ts.trim()) {
      return false;
    }
    return !Number.isNaN(Date.parse(ts));
  }

  /* ---------------- LocalStorage Persistence ---------------- */

  function normalizeStoredExpense(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }

    const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : null;
    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    const amount = Number(raw.amount);
    const category = typeof raw.category === "string" ? raw.category.trim() : "";
    const date = typeof raw.date === "string" ? raw.date.trim() : "";
    const createdAt = isValidTimestamp(raw.createdAt)
      ? raw.createdAt
      : new Date().toISOString();

    if (
      !id ||
      !title ||
      title.length > MAX_TITLE_LENGTH ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > MAX_AMOUNT ||
      !ALLOWED_CATEGORIES.includes(category) ||
      !isValidDateString(date)
    ) {
      return null;
    }

    return {
      id,
      title,
      amount: roundToTwoDecimals(amount),
      category,
      date,
      createdAt,
    };
  }

  function loadExpensesFromStorage() {
    try {
      const rawText = window.localStorage.getItem(STORAGE_KEY);
      if (rawText === null || rawText.trim() === "") {
        return { expenses: [], hadInvalidData: false };
      }

      const parsed = JSON.parse(rawText);
      if (!Array.isArray(parsed)) {
        return { expenses: [], hadInvalidData: true };
      }

      const validExpenses = [];
      const seenIds = new Set();
      let hadInvalidData = false;

      for (const item of parsed) {
        const normalized = normalizeStoredExpense(item);
        if (!normalized || seenIds.has(normalized.id)) {
          hadInvalidData = true;
          continue;
        }
        seenIds.add(normalized.id);
        validExpenses.push(normalized);
      }

      return { expenses: validExpenses, hadInvalidData };
    } catch (_error) {
      return { expenses: [], hadInvalidData: true };
    }
  }

  function saveExpensesToStorage(expenses) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
      return true;
    } catch (_error) {
      showToast(
        "Unable to save changes to browser storage. Please check available space.",
        "error"
      );
      return false;
    }
  }

  /* ---------------- Validation ---------------- */

  function validateExpenseInput({
    titleRaw,
    amountRaw,
    amountBadInput = false,
    categoryRaw,
    dateRaw,
  }) {
    const errors = {};

    const title = typeof titleRaw === "string" ? titleRaw.trim() : "";
    if (!title) {
      errors.title = "Please enter an expense title.";
    } else if (title.length > MAX_TITLE_LENGTH) {
      errors.title = `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`;
    }

    const amountTrimmed = typeof amountRaw === "string" ? amountRaw.trim() : "";
    const parsedAmount = Number(amountTrimmed);
    if (amountBadInput) {
      errors.amount = "Please enter a valid numeric amount.";
    } else if (!amountTrimmed) {
      errors.amount = "Please enter an amount.";
    } else if (!Number.isFinite(parsedAmount)) {
      errors.amount = "Please enter a valid numeric amount.";
    } else if (parsedAmount <= 0) {
      errors.amount = "Amount must be greater than ₹0.00.";
    } else if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(amountTrimmed)) {
      errors.amount = "Enter a valid amount with up to 2 decimal places.";
    } else if (parsedAmount > MAX_AMOUNT) {
      errors.amount = "Amount exceeds the maximum supported limit.";
    }

    const category = typeof categoryRaw === "string" ? categoryRaw.trim() : "";
    if (!category) {
      errors.category = "Please select a category.";
    } else if (!ALLOWED_CATEGORIES.includes(category)) {
      errors.category = "Please choose a valid category from the list.";
    }

    const date = typeof dateRaw === "string" ? dateRaw.trim() : "";
    if (!date) {
      errors.date = "Please choose an expense date.";
    } else if (!isValidDateString(date)) {
      errors.date = "Please enter a valid calendar date.";
    }

    const isValid = Object.keys(errors).length === 0;
    return {
      isValid,
      errors,
      data: isValid
        ? {
            title,
            amount: roundToTwoDecimals(parsedAmount),
            category,
            date,
          }
        : null,
    };
  }

  function applyFieldError(inputEl, errorEl, message) {
    if (message) {
      inputEl.classList.add("is-invalid");
      inputEl.setAttribute("aria-invalid", "true");
      errorEl.textContent = message;
    } else {
      inputEl.classList.remove("is-invalid");
      inputEl.removeAttribute("aria-invalid");
    }
  }

  function clearFormValidation(fieldMap) {
    Object.values(fieldMap).forEach(({ input, error }) => {
      applyFieldError(input, error, "");
    });
  }

  function showValidationErrors(fieldMap, errors) {
    let firstInvalidInput = null;
    Object.entries(fieldMap).forEach(([key, { input, error }]) => {
      const msg = errors[key] || "";
      applyFieldError(input, error, msg);
      if (msg && !firstInvalidInput) {
        firstInvalidInput = input;
      }
    });
    if (firstInvalidInput) {
      firstInvalidInput.focus();
    }
  }

  /* ---------------- Calculations & Sorting ---------------- */

  function calculateDashboardSummary(expenses) {
    const totalCount = expenses.length;
    let totalPaise = 0;
    let highestExpense = null;

    for (const expense of expenses) {
      totalPaise += Math.round(expense.amount * 100);
      if (
        !highestExpense ||
        expense.amount > highestExpense.amount ||
        (expense.amount === highestExpense.amount &&
          Date.parse(expense.createdAt) > Date.parse(highestExpense.createdAt))
      ) {
        highestExpense = expense;
      }
    }

    return {
      totalAmount: totalPaise / 100,
      totalCount,
      highestExpense,
    };
  }

  function getRecentExpenses(expenses) {
    return [...expenses]
      .sort((a, b) => {
        const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
        if (diff !== 0) {
          return diff;
        }
        return b.date.localeCompare(a.date);
      })
      .slice(0, RECENT_LIMIT);
  }

  function getSortedExpensesByDate(expenses) {
    return [...expenses].sort((a, b) => {
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) {
        return dateCompare;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }

  function calculateCategoryBreakdown(expenses) {
    const totalsByCategory = new Map();
    let grandTotalPaise = 0;

    for (const expense of expenses) {
      const paise = Math.round(expense.amount * 100);
      grandTotalPaise += paise;

      const current = totalsByCategory.get(expense.category) || {
        category: expense.category,
        paise: 0,
        count: 0,
      };
      current.paise += paise;
      current.count += 1;
      totalsByCategory.set(expense.category, current);
    }

    const breakdown = Array.from(totalsByCategory.values())
      .map((entry) => ({
        category: entry.category,
        amount: entry.paise / 100,
        paise: entry.paise,
        count: entry.count,
        percentage: grandTotalPaise > 0 ? (entry.paise / grandTotalPaise) * 100 : 0,
        color: CATEGORY_CHART_COLORS[entry.category] || "#64748b",
      }))
      .sort((a, b) => b.paise - a.paise);

    return {
      grandTotalPaise,
      grandTotalAmount: grandTotalPaise / 100,
      breakdown,
    };
  }

  function formatPercentage(value) {
    if (value > 0 && value < 0.1) {
      return "<0.1%";
    }
    return `${value.toFixed(1)}%`;
  }

  function polarToCartesian(cx, cy, radius, angleInDegrees) {
    const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(angleInRadians),
      y: cy + radius * Math.sin(angleInRadians),
    };
  }

  function describePieSlicePath(cx, cy, radius, startAngle, endAngle) {
    const start = polarToCartesian(cx, cy, radius, endAngle);
    const end = polarToCartesian(cx, cy, radius, startAngle);
    const largeArcFlag = endAngle - startAngle > 180 ? "1" : "0";
    return [
      `M ${cx} ${cy}`,
      `L ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
      `A ${radius} ${radius} 0 ${largeArcFlag} 1 ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
      "Z",
    ].join(" ");
  }

  function getFilteredExpenses(sortedExpenses) {
    const query = state.searchQuery.trim().toLowerCase();
    const category = state.categoryFilter;

    return sortedExpenses.filter((expense) => {
      const matchesCategory = category === "All" || expense.category === category;
      const matchesQuery =
        query === "" || expense.title.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }

  /* ---------------- Safe SVG & Badge Helpers ---------------- */

  function createSvgIcon(paths, size = 14) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");

    for (const attrs of paths) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      Object.entries(attrs).forEach(([attr, val]) => {
        path.setAttribute(attr, String(val));
      });
      svg.appendChild(path);
    }
    return svg;
  }

  function createCategoryBadge(category) {
    const badge = document.createElement("span");
    const modifier = CATEGORY_BADGE_CLASSES[category] || "badge-other";
    badge.className = `badge category-badge ${modifier}`;
    badge.textContent = category;
    return badge;
  }

  /* ---------------- Rendering ---------------- */

  function renderDashboardSummary() {
    const { totalAmount, totalCount, highestExpense } = calculateDashboardSummary(
      state.expenses
    );

    dom.summaryTotalExpenses.textContent = formatCurrencyINR(totalAmount);
    dom.summaryTotalTransactions.textContent = String(totalCount);

    if (totalCount === 0) {
      dom.summaryTransactionsMeta.textContent = "No entries saved yet";
      dom.summaryHighestAmount.textContent = "—";
      dom.summaryHighestTitle.textContent = "No expenses recorded yet";
      dom.summaryHighestTitle.setAttribute("title", "No expenses recorded yet");
    } else {
      dom.summaryTransactionsMeta.textContent =
        totalCount === 1 ? "1 entry saved locally" : `${totalCount} entries saved locally`;
      dom.summaryHighestAmount.textContent = formatCurrencyINR(highestExpense.amount);
      dom.summaryHighestTitle.textContent = highestExpense.title;
      dom.summaryHighestTitle.setAttribute("title", highestExpense.title);
    }
  }

  function renderRecentExpenses() {
    const recent = getRecentExpenses(state.expenses);
    dom.recentExpensesList.textContent = "";

    if (recent.length === 0) {
      dom.recentExpensesList.classList.add("d-none");
      dom.recentEmptyState.classList.remove("d-none");
      dom.recentCaption.textContent = "Showing the latest 5 added entries";
      return;
    }

    dom.recentEmptyState.classList.add("d-none");
    dom.recentExpensesList.classList.remove("d-none");

    const total = state.expenses.length;
    dom.recentCaption.textContent =
      total <= RECENT_LIMIT
        ? `Showing ${recent.length} of ${total} ${total === 1 ? "entry" : "entries"}`
        : `Showing the latest ${RECENT_LIMIT} of ${total} entries`;

    const fragment = document.createDocumentFragment();
    for (const expense of recent) {
      const li = document.createElement("li");
      li.className = "recent-item";

      const left = document.createElement("div");
      left.className = "min-w-0";

      const title = document.createElement("p");
      title.className = "recent-item-title text-truncate";
      title.textContent = expense.title;
      title.setAttribute("title", expense.title);

      const meta = document.createElement("p");
      meta.className = "recent-item-meta mb-0";
      const categorySpan = document.createElement("span");
      categorySpan.textContent = expense.category;
      const sep = document.createElement("span");
      sep.setAttribute("aria-hidden", "true");
      sep.textContent = " · ";
      const dateSpan = document.createElement("span");
      dateSpan.textContent = formatReadableDate(expense.date);

      meta.append(categorySpan, sep, dateSpan);
      left.append(title, meta);

      const amount = document.createElement("span");
      amount.className = "recent-item-amount tabular-nums";
      amount.textContent = formatCurrencyINR(expense.amount);

      li.append(left, amount);
      fragment.appendChild(li);
    }

    dom.recentExpensesList.appendChild(fragment);
  }

  function createActionButtons(expense) {
    const wrapper = document.createElement("div");
    wrapper.className = "d-inline-flex align-items-center justify-content-end gap-2";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn table-action-btn btn-action-edit";
    editBtn.dataset.action = "edit";
    editBtn.dataset.id = expense.id;
    editBtn.setAttribute("aria-label", `Edit ${expense.title}`);
    editBtn.append(
      createSvgIcon(
        [
          {
            d: "M13.8 3.7a1.8 1.8 0 0 1 2.5 2.5L7.6 14.9l-3.4.9.9-3.4 8.7-8.7Z",
            stroke: "currentColor",
            "stroke-width": "1.6",
            "stroke-linejoin": "round",
          },
        ],
        14
      ),
      document.createTextNode("Edit")
    );

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn table-action-btn btn-action-delete";
    deleteBtn.dataset.action = "delete";
    deleteBtn.dataset.id = expense.id;
    deleteBtn.setAttribute("aria-label", `Delete ${expense.title}`);
    deleteBtn.append(
      createSvgIcon(
        [
          {
            d: "M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5.5 5.5l.7 10.2a1.5 1.5 0 0 0 1.5 1.3h4.6a1.5 1.5 0 0 0 1.5-1.3l.7-10.2",
            stroke: "currentColor",
            "stroke-width": "1.6",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
        ],
        14
      ),
      document.createTextNode("Delete")
    );

    wrapper.append(editBtn, deleteBtn);
    return wrapper;
  }

  function renderAllExpensesTable() {
    const sorted = getSortedExpensesByDate(state.expenses);
    const filtered = getFilteredExpenses(sorted);
    const hasFilters =
      state.searchQuery.trim() !== "" || state.categoryFilter !== "All";

    dom.resetFiltersBtn.disabled = !hasFilters;
    dom.tableBody.textContent = "";

    const total = sorted.length;
    if (total === 0) {
      dom.filteredSummary.textContent = "0 expenses";
      dom.allSubtitle.textContent = "Sorted by expense date, newest first.";
      dom.tableWrapper.classList.add("d-none");
      dom.filterEmptyState.classList.add("d-none");
      dom.allEmptyState.classList.remove("d-none");
      return;
    }

    dom.allEmptyState.classList.add("d-none");

    if (hasFilters) {
      dom.filteredSummary.textContent = `Showing ${filtered.length} of ${total} ${
        total === 1 ? "expense" : "expenses"
      }`;
    } else {
      dom.filteredSummary.textContent = `${total} ${
        total === 1 ? "expense" : "expenses"
      }`;
    }

    if (filtered.length === 0) {
      dom.tableWrapper.classList.add("d-none");
      dom.filterEmptyState.classList.remove("d-none");
      return;
    }

    dom.filterEmptyState.classList.add("d-none");
    dom.tableWrapper.classList.remove("d-none");

    const fragment = document.createDocumentFragment();
    for (const expense of filtered) {
      const tr = document.createElement("tr");

      const titleTd = document.createElement("td");
      titleTd.className = "expense-title-cell";
      titleTd.textContent = expense.title;

      const amountTd = document.createElement("td");
      amountTd.className = "text-end expense-amount-cell tabular-nums";
      amountTd.textContent = formatCurrencyINR(expense.amount);

      const categoryTd = document.createElement("td");
      categoryTd.appendChild(createCategoryBadge(expense.category));

      const dateTd = document.createElement("td");
      dateTd.className = "expense-date-cell tabular-nums";
      dateTd.textContent = formatReadableDate(expense.date);

      const actionsTd = document.createElement("td");
      actionsTd.className = "text-end";
      actionsTd.appendChild(createActionButtons(expense));

      tr.append(titleTd, amountTd, categoryTd, dateTd, actionsTd);
      fragment.appendChild(tr);
    }

    dom.tableBody.appendChild(fragment);
  }

  function renderCategoryPieChart() {
    const { breakdown, grandTotalAmount } = calculateCategoryBreakdown(
      state.expenses
    );

    dom.categoryChartSvg.textContent = "";
    dom.categoryChartLegend.textContent = "";
    dom.categoryChartSvg.classList.remove("has-hover");
    dom.categoryChartTooltip.classList.add("d-none");
    dom.categoryChartTooltip.textContent = "";

    if (breakdown.length === 0) {
      dom.categoryChartContent.classList.add("d-none");
      dom.categoryChartEmpty.classList.remove("d-none");
      dom.categoryChartCaption.textContent = "Percentage share of total expenses";
      return;
    }

    dom.categoryChartEmpty.classList.add("d-none");
    dom.categoryChartContent.classList.remove("d-none");
    dom.categoryChartCaption.textContent = `${breakdown.length} ${
      breakdown.length === 1 ? "category" : "categories"
    } · Total ${formatCurrencyINR(grandTotalAmount)}`;

    const svgNS = "http://www.w3.org/2000/svg";
    const cx = 120;
    const cy = 120;
    const radius = 104;
    const slicesByCategory = new Map();
    const legendBtnsByCategory = new Map();

    const showTooltip = (entry) => {
      dom.categoryChartSvg.classList.add("has-hover");
      slicesByCategory.forEach((el, cat) => {
        el.classList.toggle("is-active", cat === entry.category);
      });
      legendBtnsByCategory.forEach((btn, cat) => {
        btn.classList.toggle("is-active", cat === entry.category);
      });

      dom.categoryChartTooltip.textContent = "";
      const titleLine = document.createElement("div");
      titleLine.className = "pie-chart-tooltip-title tabular-nums";
      titleLine.textContent = `${entry.category} · ${formatPercentage(entry.percentage)}`;

      const metaLine = document.createElement("div");
      metaLine.className = "pie-chart-tooltip-meta tabular-nums";
      metaLine.textContent = `${formatCurrencyINR(entry.amount)} · ${entry.count} ${
        entry.count === 1 ? "entry" : "entries"
      }`;

      dom.categoryChartTooltip.append(titleLine, metaLine);
      dom.categoryChartTooltip.classList.remove("d-none");
    };

    const clearTooltip = () => {
      dom.categoryChartSvg.classList.remove("has-hover");
      slicesByCategory.forEach((el) => el.classList.remove("is-active"));
      legendBtnsByCategory.forEach((btn) => btn.classList.remove("is-active"));
      dom.categoryChartTooltip.classList.add("d-none");
    };

    const openCategoryInLedger = (category) => {
      state.searchQuery = "";
      state.categoryFilter = category;
      dom.searchInput.value = "";
      dom.filterCategory.value = category;
      renderAllExpensesTable();
      switchView("all");
    };

    const bindInteractiveEvents = (element, entry, isSvgShape = false) => {
      element.addEventListener("mouseenter", () => showTooltip(entry));
      element.addEventListener("focus", () => showTooltip(entry));
      element.addEventListener("mouseleave", clearTooltip);
      element.addEventListener("blur", clearTooltip);
      element.addEventListener("click", () => openCategoryInLedger(entry.category));
      if (isSvgShape) {
        element.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openCategoryInLedger(entry.category);
          }
        });
      }
    };

    let currentAngle = 0;
    const summaryLabelParts = [];

    for (const entry of breakdown) {
      const sliceAngle = (entry.percentage / 100) * 360;
      const shapeTag = breakdown.length === 1 ? "circle" : "path";
      const shape = document.createElementNS(svgNS, shapeTag);

      if (breakdown.length === 1) {
        shape.setAttribute("cx", String(cx));
        shape.setAttribute("cy", String(cy));
        shape.setAttribute("r", String(radius));
      } else {
        const endAngle = currentAngle + sliceAngle;
        shape.setAttribute(
          "d",
          describePieSlicePath(cx, cy, radius, currentAngle, endAngle)
        );
        currentAngle = endAngle;
      }

      shape.setAttribute("fill", entry.color);
      shape.setAttribute("class", "pie-slice");
      shape.setAttribute("tabindex", "0");
      shape.setAttribute("role", "button");
      shape.setAttribute(
        "aria-label",
        `${entry.category}: ${formatCurrencyINR(entry.amount)}, ${formatPercentage(
          entry.percentage
        )}. Click to filter expenses.`
      );

      bindInteractiveEvents(shape, entry, true);
      dom.categoryChartSvg.appendChild(shape);
      slicesByCategory.set(entry.category, shape);

      summaryLabelParts.push(
        `${entry.category} ${formatPercentage(entry.percentage)}`
      );

      // Legend row
      const li = document.createElement("li");
      li.className = "chart-legend-item";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chart-legend-btn";
      btn.setAttribute(
        "aria-label",
        `View ${entry.category} expenses (${formatCurrencyINR(entry.amount)}, ${formatPercentage(entry.percentage)})`
      );

      const left = document.createElement("span");
      left.className = "chart-legend-left";

      const swatch = document.createElement("span");
      swatch.className = "chart-swatch";
      swatch.style.backgroundColor = entry.color;
      swatch.setAttribute("aria-hidden", "true");

      const name = document.createElement("span");
      name.className = "chart-legend-name text-truncate";
      name.textContent = entry.category;

      left.append(swatch, name);

      const right = document.createElement("span");
      right.className = "chart-legend-right tabular-nums";

      const percent = document.createElement("span");
      percent.className = "chart-legend-percent";
      percent.textContent = formatPercentage(entry.percentage);

      const amount = document.createElement("span");
      amount.className = "chart-legend-amount";
      amount.textContent = formatCurrencyINR(entry.amount);

      right.append(percent, amount);
      btn.append(left, right);

      bindInteractiveEvents(btn, entry);
      li.appendChild(btn);
      dom.categoryChartLegend.appendChild(li);
      legendBtnsByCategory.set(entry.category, btn);
    }

    dom.categoryChartSvg.setAttribute(
      "aria-label",
      `Spending by category pie chart: ${summaryLabelParts.join(", ")}`
    );
  }

  function renderAllViews() {
    renderDashboardSummary();
    renderCategoryPieChart();
    renderRecentExpenses();
    renderAllExpensesTable();
  }

  /* ---------------- Navigation ---------------- */

  function collapseMobileNav() {
    if (!dom.navMenu.classList.contains("show")) {
      return;
    }
    if (window.bootstrap && window.bootstrap.Collapse) {
      const instance = window.bootstrap.Collapse.getOrCreateInstance(dom.navMenu);
      instance.hide();
    } else {
      dom.navMenu.classList.remove("show");
    }
  }

  function switchView(viewName, options = {}) {
    if (!dom.sections[viewName]) {
      return;
    }

    state.activeView = viewName;

    Object.entries(dom.sections).forEach(([name, sectionEl]) => {
      if (name === viewName) {
        sectionEl.classList.remove("d-none");
      } else {
        sectionEl.classList.add("d-none");
      }
    });

    document.querySelectorAll(".app-nav-link").forEach((link) => {
      const isActive = link.dataset.navTarget === viewName;
      link.classList.toggle("active", isActive);
      if (isActive) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    collapseMobileNav();

    if (options.focusInput && viewName === "add") {
      setTimeout(() => {
        dom.addTitle.focus();
      }, 60);
    }

    if (options.scrollToTop !== false) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  /* ---------------- Toast Notifications ---------------- */

  function showToast(message, variant = "success") {
    const toastEl = document.createElement("div");
    toastEl.className = `toast app-toast toast-${variant} align-items-center`;
    toastEl.setAttribute("role", variant === "error" ? "alert" : "status");
    toastEl.setAttribute("aria-live", variant === "error" ? "assertive" : "polite");
    toastEl.setAttribute("aria-atomic", "true");

    const inner = document.createElement("div");
    inner.className = "d-flex align-items-center gap-2 p-3";

    const iconWrap = document.createElement("span");
    iconWrap.className = "app-toast-icon";

    if (variant === "success") {
      iconWrap.appendChild(
        createSvgIcon(
          [
            {
              d: "M5 10.5l3.2 3.2L15 6.8",
              stroke: "currentColor",
              "stroke-width": "2.1",
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            },
          ],
          15
        )
      );
    } else if (variant === "warning") {
      iconWrap.appendChild(
        createSvgIcon(
          [
            {
              d: "M10 6v4.5M10 14h.01",
              stroke: "currentColor",
              "stroke-width": "2.1",
              "stroke-linecap": "round",
            },
          ],
          15
        )
      );
    } else {
      iconWrap.appendChild(
        createSvgIcon(
          [
            {
              d: "M6.5 6.5l7 7M13.5 6.5l-7 7",
              stroke: "currentColor",
              "stroke-width": "2",
              "stroke-linecap": "round",
            },
          ],
          15
        )
      );
    }

    const body = document.createElement("div");
    body.className = "toast-body p-0 flex-grow-1 small fw-medium";
    body.textContent = message;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "btn-close shadow-none ms-1";
    closeBtn.setAttribute("data-bs-dismiss", "toast");
    closeBtn.setAttribute("aria-label", "Close notification");

    inner.append(iconWrap, body, closeBtn);
    toastEl.appendChild(inner);
    dom.toastContainer.appendChild(toastEl);

    if (window.bootstrap && window.bootstrap.Toast) {
      const toastInstance = new window.bootstrap.Toast(toastEl, {
        delay: 3500,
        autohide: true,
      });
      toastEl.addEventListener("hidden.bs.toast", () => {
        toastInstance.dispose();
        toastEl.remove();
      });
      toastInstance.show();
    } else {
      toastEl.classList.add("show");
      setTimeout(() => toastEl.remove(), 3500);
    }
  }

  /* ---------------- Form & Modal Handlers ---------------- */

  const addFieldMap = {
    title: { input: dom.addTitle, error: dom.addTitleError },
    amount: { input: dom.addAmount, error: dom.addAmountError },
    category: { input: dom.addCategory, error: dom.addCategoryError },
    date: { input: dom.addDate, error: dom.addDateError },
  };

  const editFieldMap = {
    title: { input: dom.editTitle, error: dom.editTitleError },
    amount: { input: dom.editAmount, error: dom.editAmountError },
    category: { input: dom.editCategory, error: dom.editCategoryError },
    date: { input: dom.editDate, error: dom.editDateError },
  };

  function resetAddForm() {
    dom.addForm.reset();
    dom.addDate.value = getTodayDateString();
    clearFormValidation(addFieldMap);
  }

  function handleAddSubmit(event) {
    event.preventDefault();

    const validation = validateExpenseInput({
      titleRaw: dom.addTitle.value,
      amountRaw: dom.addAmount.value,
      amountBadInput: Boolean(dom.addAmount.validity && dom.addAmount.validity.badInput),
      categoryRaw: dom.addCategory.value,
      dateRaw: dom.addDate.value,
    });

    if (!validation.isValid) {
      showValidationErrors(addFieldMap, validation.errors);
      return;
    }

    const newExpense = {
      id: generateUniqueId(),
      title: validation.data.title,
      amount: validation.data.amount,
      category: validation.data.category,
      date: validation.data.date,
      createdAt: new Date().toISOString(),
    };

    const nextExpenses = [...state.expenses, newExpense];
    if (!saveExpensesToStorage(nextExpenses)) {
      return;
    }

    state.expenses = nextExpenses;
    renderAllViews();
    resetAddForm();
    showToast(`Expense "${newExpense.title}" added successfully.`, "success");
  }

  function openEditModal(expenseId) {
    const expense = state.expenses.find((item) => item.id === expenseId);
    if (!expense) {
      return;
    }

    state.editingExpenseId = expense.id;
    clearFormValidation(editFieldMap);

    dom.editTitle.value = expense.title;
    dom.editAmount.value = expense.amount.toFixed(2);
    dom.editCategory.value = expense.category;
    dom.editDate.value = expense.date;

    editModalInstance.show();
  }

  function handleEditSubmit(event) {
    event.preventDefault();

    if (!state.editingExpenseId) {
      return;
    }

    const validation = validateExpenseInput({
      titleRaw: dom.editTitle.value,
      amountRaw: dom.editAmount.value,
      amountBadInput: Boolean(dom.editAmount.validity && dom.editAmount.validity.badInput),
      categoryRaw: dom.editCategory.value,
      dateRaw: dom.editDate.value,
    });

    if (!validation.isValid) {
      showValidationErrors(editFieldMap, validation.errors);
      return;
    }

    const targetIndex = state.expenses.findIndex(
      (item) => item.id === state.editingExpenseId
    );
    if (targetIndex === -1) {
      editModalInstance.hide();
      showToast("The selected expense could not be found.", "error");
      return;
    }

    const existing = state.expenses[targetIndex];
    const updatedExpense = {
      id: existing.id,
      title: validation.data.title,
      amount: validation.data.amount,
      category: validation.data.category,
      date: validation.data.date,
      createdAt: existing.createdAt,
    };

    const nextExpenses = [...state.expenses];
    nextExpenses[targetIndex] = updatedExpense;

    if (!saveExpensesToStorage(nextExpenses)) {
      return;
    }

    state.expenses = nextExpenses;
    renderAllViews();
    editModalInstance.hide();
    showToast(`Expense "${updatedExpense.title}" updated successfully.`, "success");
  }

  function openDeleteModal(expenseId) {
    const expense = state.expenses.find((item) => item.id === expenseId);
    if (!expense) {
      return;
    }

    state.pendingDeleteId = expense.id;
    dom.deleteTitle.textContent = expense.title;
    dom.deleteAmount.textContent = formatCurrencyINR(expense.amount);
    dom.deleteDate.textContent = formatReadableDate(expense.date);

    deleteModalInstance.show();
  }

  function handleConfirmDelete() {
    if (!state.pendingDeleteId) {
      return;
    }

    const target = state.expenses.find(
      (item) => item.id === state.pendingDeleteId
    );
    if (!target) {
      deleteModalInstance.hide();
      return;
    }

    const nextExpenses = state.expenses.filter(
      (item) => item.id !== state.pendingDeleteId
    );

    if (!saveExpensesToStorage(nextExpenses)) {
      return;
    }

    state.expenses = nextExpenses;
    renderAllViews();
    deleteModalInstance.hide();
    showToast(`Expense "${target.title}" deleted successfully.`, "success");
  }

  function resetFilters() {
    state.searchQuery = "";
    state.categoryFilter = "All";
    dom.searchInput.value = "";
    dom.filterCategory.value = "All";
    renderAllExpensesTable();
  }

  /* ---------------- AI Assistant & Function-Calling Controller ---------------- */

  const MAX_TOOL_ROUNDS = 5;

  function appendInlineFormattedText(parent, text) {
    // Safe DOM formatter for **bold** and `code` tokens without innerHTML
    const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let lastIndex = 0;
    let match;

    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(
          document.createTextNode(text.slice(lastIndex, match.index))
        );
      }

      const token = match[0];
      if (token.startsWith("**") && token.endsWith("**")) {
        const strong = document.createElement("strong");
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith("`") && token.endsWith("`")) {
        const codeEl = document.createElement("code");
        codeEl.textContent = token.slice(1, -1);
        parent.appendChild(codeEl);
      }
      lastIndex = tokenRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function appendSafeFormattedMessage(bubble, rawText) {
    const lines = String(rawText || "").split(/\r?\n/);
    let currentList = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        currentList = null;
        continue;
      }

      const bulletMatch = trimmed.match(/^[-*]\s+(.*)$/);
      if (bulletMatch) {
        if (!currentList) {
          currentList = document.createElement("ul");
          bubble.appendChild(currentList);
        }
        const li = document.createElement("li");
        appendInlineFormattedText(li, bulletMatch[1]);
        currentList.appendChild(li);
      } else {
        currentList = null;
        const p = document.createElement("p");
        p.className = "mb-2";
        appendInlineFormattedText(p, trimmed);
        bubble.appendChild(p);
      }
    }
  }

  function scrollChatToBottom() {
    if (dom.chatMessages) {
      dom.chatMessages.scrollTop = dom.chatMessages.scrollHeight;
    }
  }

  function appendChatMessage(role, text, options = {}) {
    if (dom.chatWelcome) {
      dom.chatWelcome.classList.add("d-none");
    }

    const wrapper = document.createElement("div");
    wrapper.className = `chat-msg chat-msg-${role}${
      options.isError ? " chat-msg-error" : ""
    }`;

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";

    if (role === "assistant" && !options.isError) {
      appendSafeFormattedMessage(bubble, text);
    } else {
      bubble.textContent = text;
    }
    wrapper.appendChild(bubble);

    if (Array.isArray(options.toolsUsed) && options.toolsUsed.length > 0) {
      const uniqueTools = Array.from(new Set(options.toolsUsed));
      const toolsNote = document.createElement("p");
      toolsNote.className = "chat-tools-note mb-0";
      toolsNote.textContent = `Calculated from LocalStorage using: ${uniqueTools
        .map((name) => `${name}()`)
        .join(", ")}`;
      wrapper.appendChild(toolsNote);
    }

    dom.chatMessages.appendChild(wrapper);
    scrollChatToBottom();
    return wrapper;
  }

  function createTypingIndicator() {
    if (dom.chatWelcome) {
      dom.chatWelcome.classList.add("d-none");
    }
    const wrapper = document.createElement("div");
    wrapper.className = "chat-msg chat-msg-assistant";

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";

    const row = document.createElement("span");
    row.className = "chat-typing";

    const label = document.createElement("span");
    label.textContent = "Checking your expenses";

    const dots = document.createElement("span");
    dots.className = "d-inline-flex gap-1";
    dots.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement("span");
      dot.className = "chat-typing-dot";
      dots.appendChild(dot);
    }

    row.append(label, dots);
    bubble.appendChild(row);
    wrapper.appendChild(bubble);
    dom.chatMessages.appendChild(wrapper);
    scrollChatToBottom();
    return wrapper;
  }

  function setChatBusy(busy) {
    state.isChatBusy = busy;
    if (dom.chatInput) {
      dom.chatInput.disabled = busy;
    }
    if (dom.chatSendBtn) {
      dom.chatSendBtn.disabled = busy;
    }
    if (dom.chatClearBtn) {
      dom.chatClearBtn.disabled = busy;
    }
  }

  async function callChatEndpoint(payload) {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data && typeof data.error === "string"
          ? data.error
          : "Unable to communicate with the AI assistant."
      );
    }
    return data;
  }

  async function sendChatMessage(rawMessage) {
    const userMessage = typeof rawMessage === "string" ? rawMessage.trim() : "";
    if (!userMessage || state.isChatBusy) {
      return;
    }

    if (
      !window.ExpenseTools ||
      typeof window.ExpenseTools.executeExpenseTool !== "function"
    ) {
      appendChatMessage(
        "assistant",
        "Expense analytics tools are not available right now. Please refresh the page.",
        { isError: true }
      );
      return;
    }

    appendChatMessage("user", userMessage);
    dom.chatInput.value = "";
    setChatBusy(true);

    const typingNode = createTypingIndicator();
    const executedTools = [];
    const todayDate = getTodayDateString();

    try {
      let data = await callChatEndpoint({
        message: userMessage,
        history: state.chatHistory,
        todayDate,
      });

      let round = 0;
      while (data.status === "tool_calls" && round < MAX_TOOL_ROUNDS) {
        round += 1;

        const calls = Array.isArray(data.functionCalls)
          ? data.functionCalls
          : [];

        const functionResults = calls.map((call) => {
          const safeResult = window.ExpenseTools.executeExpenseTool(
            call.name,
            call.arguments
          );
          if (
            window.ExpenseTools.ALLOWED_TOOL_NAMES.includes(call.name)
          ) {
            executedTools.push(call.name);
          }
          return {
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(safeResult),
          };
        });

        data = await callChatEndpoint({
          history: data.history,
          functionResults,
          todayDate,
        });
      }

      typingNode.remove();

      if (data.status === "completed") {
        state.chatHistory = Array.isArray(data.history) ? data.history : [];
        appendChatMessage("assistant", data.text, {
          toolsUsed: executedTools,
        });
      } else {
        appendChatMessage(
          "assistant",
          "Too many consecutive tool requests occurred. Please try a more specific question.",
          { isError: true }
        );
      }
    } catch (error) {
      typingNode.remove();
      appendChatMessage(
        "assistant",
        error && error.message
          ? error.message
          : "Unable to get a response from Gemini right now.",
        { isError: true }
      );
    } finally {
      setChatBusy(false);
      if (dom.chatInput && state.activeView === "assistant") {
        dom.chatInput.focus();
      }
    }
  }

  function clearChatConversation() {
    if (state.isChatBusy) {
      return;
    }
    state.chatHistory = [];
    const items = dom.chatMessages.querySelectorAll(".chat-msg");
    items.forEach((node) => node.remove());
    if (dom.chatWelcome) {
      dom.chatWelcome.classList.remove("d-none");
    }
  }

  /* ---------------- Event Binding ---------------- */

  function bindValidationClearListeners(fieldMap) {
    Object.values(fieldMap).forEach(({ input, error }) => {
      const eventName = input.tagName === "SELECT" ? "change" : "input";
      input.addEventListener(eventName, () => {
        if (input.classList.contains("is-invalid")) {
          applyFieldError(input, error, "");
        }
      });
    });
  }

  function bindEvents() {
    // Navigation links and CTA buttons
    dom.navLinks.forEach((trigger) => {
      trigger.addEventListener("click", (event) => {
        event.preventDefault();
        const targetView = trigger.dataset.navTarget;
        const shouldFocus = trigger.id === "nav-add-btn" || trigger.tagName === "BUTTON";
        switchView(targetView, { focusInput: shouldFocus });
        if (targetView === "assistant" && dom.chatInput) {
          setTimeout(() => dom.chatInput.focus(), 60);
        }
      });
    });

    // AI Assistant Chat
    if (dom.chatForm) {
      dom.chatForm.addEventListener("submit", (event) => {
        event.preventDefault();
        sendChatMessage(dom.chatInput.value);
      });
    }
    if (dom.chatClearBtn) {
      dom.chatClearBtn.addEventListener("click", clearChatConversation);
    }
    dom.chatPromptButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const promptText = btn.dataset.chatPrompt || "";
        sendChatMessage(promptText);
      });
    });

    // Add form
    dom.addForm.addEventListener("submit", handleAddSubmit);
    dom.resetAddBtn.addEventListener("click", resetAddForm);
    bindValidationClearListeners(addFieldMap);

    // Search & filter controls
    dom.searchInput.addEventListener("input", () => {
      state.searchQuery = dom.searchInput.value;
      renderAllExpensesTable();
    });

    dom.filterCategory.addEventListener("change", () => {
      state.categoryFilter = dom.filterCategory.value;
      renderAllExpensesTable();
    });

    dom.resetFiltersBtn.addEventListener("click", resetFilters);
    dom.emptyResetFiltersBtn.addEventListener("click", resetFilters);

    // Table Edit / Delete delegation
    dom.tableBody.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action][data-id]");
      if (!button) {
        return;
      }
      const { action, id } = button.dataset;
      if (action === "edit") {
        openEditModal(id);
      } else if (action === "delete") {
        openDeleteModal(id);
      }
    });

    // Edit modal
    dom.editForm.addEventListener("submit", handleEditSubmit);
    bindValidationClearListeners(editFieldMap);
    dom.editModalEl.addEventListener("shown.bs.modal", () => {
      dom.editTitle.focus();
      dom.editTitle.select();
    });
    dom.editModalEl.addEventListener("hidden.bs.modal", () => {
      state.editingExpenseId = null;
      clearFormValidation(editFieldMap);
    });

    // Delete modal
    dom.confirmDeleteBtn.addEventListener("click", handleConfirmDelete);
    dom.deleteModalEl.addEventListener("hidden.bs.modal", () => {
      state.pendingDeleteId = null;
    });

    // Keep multiple browser tabs synchronized
    window.addEventListener("storage", (event) => {
      if (event.key === STORAGE_KEY) {
        const reloaded = loadExpensesFromStorage();
        state.expenses = reloaded.expenses;
        renderAllViews();
      }
    });
  }

  /* ---------------- Initialization ---------------- */

  function init() {
    editModalInstance = new window.bootstrap.Modal(dom.editModalEl);
    deleteModalInstance = new window.bootstrap.Modal(dom.deleteModalEl);

    // Default Add Expense date to local today
    dom.addDate.value = getTodayDateString();

    // Load saved records from LocalStorage gracefully
    const { expenses, hadInvalidData } = loadExpensesFromStorage();
    state.expenses = expenses;

    if (hadInvalidData) {
      saveExpensesToStorage(state.expenses);
      showToast(
        "Some invalid saved entries could not be loaded and were skipped.",
        "warning"
      );
    }

    bindEvents();
    renderAllViews();
    switchView("dashboard", { scrollToTop: false });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
