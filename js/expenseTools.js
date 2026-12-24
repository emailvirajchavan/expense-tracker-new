/* Mini Expense Tracker - Reusable LocalStorage Analytics Functions & Gemini Tool Controller */

(function (global) {
  "use strict";

  const STORAGE_KEY = "mini_expense_tracker_expenses_v1";

  const ALLOWED_CATEGORIES = [
    "Food",
    "Travel",
    "Shopping",
    "Bills",
    "Entertainment",
    "Other",
  ];

  const MONTH_NAMES = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const MAX_TITLE_LENGTH = 100;
  const MAX_AMOUNT = 999999999.99;
  const MAX_RECENT_LIMIT = 100;

  const inrFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  /* ---------------- Shared Internal Helpers ---------------- */

  function roundToTwoDecimals(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  function formatINR(amount) {
    const numericValue = Number(amount);
    if (!Number.isFinite(numericValue)) {
      return inrFormatter.format(0);
    }
    return inrFormatter.format(numericValue);
  }

  function isValidDateString(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return false;
    }
    const [year, month, day] = dateStr.split("-").map(Number);
    if (
      year < 1900 ||
      year > 2100 ||
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31
    ) {
      return false;
    }
    const parsed = new Date(year, month - 1, day);
    return (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    );
  }

  function isValidTimestamp(value) {
    return (
      typeof value === "string" &&
      value.trim().length > 0 &&
      !Number.isNaN(Date.parse(value))
    );
  }

  function normalizeCategory(input) {
    if (typeof input !== "string") {
      return null;
    }
    const trimmed = input.trim().toLowerCase();
    return (
      ALLOWED_CATEGORIES.find((cat) => cat.toLowerCase() === trimmed) || null
    );
  }

  function sanitizeExpenseRecord(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }

    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    const amount = Number(raw.amount);
    const category = normalizeCategory(raw.category);
    const date = typeof raw.date === "string" ? raw.date.trim() : "";
    const createdAt = isValidTimestamp(raw.createdAt)
      ? raw.createdAt
      : new Date(0).toISOString();
    const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : "";

    if (
      !title ||
      title.length > MAX_TITLE_LENGTH ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > MAX_AMOUNT ||
      !category ||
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

  function readLatestExpensesFromStorage() {
    try {
      if (typeof global.localStorage === "undefined") {
        return [];
      }
      const rawText = global.localStorage.getItem(STORAGE_KEY);
      if (!rawText || !rawText.trim()) {
        return [];
      }
      const parsed = JSON.parse(rawText);
      if (!Array.isArray(parsed)) {
        return [];
      }

      const validRecords = [];
      for (const item of parsed) {
        const clean = sanitizeExpenseRecord(item);
        if (clean) {
          validRecords.push(clean);
        }
      }
      return validRecords;
    } catch (_error) {
      return [];
    }
  }

  function toPublicExpenseSummary(record) {
    return {
      title: record.title,
      amount: Number(record.amount),
      formattedAmount: formatINR(record.amount),
      category: record.category,
      date: record.date,
    };
  }

  function sumPaise(records) {
    let totalPaise = 0;
    for (const record of records) {
      totalPaise += Math.round(Number(record.amount) * 100);
    }
    return totalPaise;
  }

  /* ---------------- 6 Predefined Analytics Functions ---------------- */

  /**
   * 1. Retrieve all expense records from LocalStorage and calculate total spent
   *    and total transaction count.
   */
  function getTotalExpenses() {
    const expenses = readLatestExpensesFromStorage();
    const totalPaise = sumPaise(expenses);
    const totalAmount = totalPaise / 100;

    return {
      totalAmount,
      formattedTotalAmount: formatINR(totalAmount),
      totalTransactions: expenses.length,
    };
  }

  /**
   * 2. Filter expense records by category and return matching records,
   *    total spent, and transaction count.
   */
  function getExpensesByCategory(category) {
    const matchedCategory = normalizeCategory(category);
    if (!matchedCategory) {
      return {
        error: `Invalid category "${String(category ?? "")}". Allowed categories are: ${ALLOWED_CATEGORIES.join(", ")}.`,
        allowedCategories: ALLOWED_CATEGORIES.slice(),
        category: null,
        expenses: [],
        totalAmount: 0,
        formattedTotalAmount: formatINR(0),
        transactionCount: 0,
      };
    }

    const expenses = readLatestExpensesFromStorage()
      .filter((item) => item.category === matchedCategory)
      .sort((a, b) => {
        const dateDiff = b.date.localeCompare(a.date);
        return dateDiff !== 0
          ? dateDiff
          : Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });

    const totalAmount = sumPaise(expenses) / 100;

    return {
      category: matchedCategory,
      expenses: expenses.map(toPublicExpenseSummary),
      totalAmount,
      formattedTotalAmount: formatINR(totalAmount),
      transactionCount: expenses.length,
    };
  }

  /**
   * 3. Identify the expense with the highest individual amount and return its
   *    title, amount, category, and date. Handles empty storage gracefully.
   */
  function getHighestExpense() {
    const expenses = readLatestExpensesFromStorage();
    if (expenses.length === 0) {
      return {
        hasExpenses: false,
        message: "No expense records exist yet.",
        expense: null,
      };
    }

    let highest = expenses[0];
    for (let i = 1; i < expenses.length; i += 1) {
      const candidate = expenses[i];
      if (
        Number(candidate.amount) > Number(highest.amount) ||
        (Number(candidate.amount) === Number(highest.amount) &&
          Date.parse(candidate.createdAt) > Date.parse(highest.createdAt))
      ) {
        highest = candidate;
      }
    }

    return {
      hasExpenses: true,
      expense: toPublicExpenseSummary(highest),
    };
  }

  /**
   * 4. Return the specified number of most recently added expenses sorted by
   *    creation timestamp descending.
   */
  function getRecentExpenses(limit) {
    const parsedLimit = Number(limit);
    if (
      limit === undefined ||
      limit === null ||
      limit === "" ||
      !Number.isFinite(parsedLimit) ||
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1
    ) {
      return {
        error: "Invalid limit. Please provide a positive whole number.",
        requestedLimit: limit ?? null,
        count: 0,
        expenses: [],
      };
    }

    const safeLimit = Math.min(parsedLimit, MAX_RECENT_LIMIT);
    const expenses = readLatestExpensesFromStorage()
      .sort((a, b) => {
        const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
        return diff !== 0 ? diff : b.date.localeCompare(a.date);
      })
      .slice(0, safeLimit);

    return {
      requestedLimit: safeLimit,
      count: expenses.length,
      expenses: expenses.map(toPublicExpenseSummary),
    };
  }

  /**
   * 5. Filter expenses by month (1-12) and four-digit year using recorded
   *    expense dates (YYYY-MM-DD) without timezone shifting.
   */
  function getMonthlyExpenses(month, year) {
    const monthNum = Number(month);
    const yearNum = Number(year);

    if (
      month === undefined ||
      month === null ||
      month === "" ||
      !Number.isInteger(monthNum) ||
      monthNum < 1 ||
      monthNum > 12
    ) {
      return {
        error: "Invalid month. Please provide an integer between 1 and 12.",
        month: month ?? null,
        year: year ?? null,
        expenses: [],
        totalAmount: 0,
        formattedTotalAmount: formatINR(0),
        transactionCount: 0,
      };
    }

    if (
      year === undefined ||
      year === null ||
      year === "" ||
      !Number.isInteger(yearNum) ||
      yearNum < 1900 ||
      yearNum > 2100
    ) {
      return {
        error: "Invalid year. Please provide a four-digit year between 1900 and 2100.",
        month: monthNum,
        year: year ?? null,
        expenses: [],
        totalAmount: 0,
        formattedTotalAmount: formatINR(0),
        transactionCount: 0,
      };
    }

    const monthPrefix = `${String(yearNum).padStart(4, "0")}-${String(monthNum).padStart(2, "0")}-`;
    const matching = readLatestExpensesFromStorage()
      .filter((item) => item.date.startsWith(monthPrefix))
      .sort((a, b) => {
        const dateDiff = b.date.localeCompare(a.date);
        return dateDiff !== 0
          ? dateDiff
          : Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });

    const totalAmount = sumPaise(matching) / 100;

    return {
      month: monthNum,
      year: yearNum,
      monthName: MONTH_NAMES[monthNum - 1],
      expenses: matching.map(toPublicExpenseSummary),
      totalAmount,
      formattedTotalAmount: formatINR(totalAmount),
      transactionCount: matching.length,
    };
  }

  /**
   * 6. Group all expense records by category and calculate total spent and
   *    transaction count for all six predefined categories.
   */
  function getCategorySummary() {
    const expenses = readLatestExpensesFromStorage();
    const paiseByCategory = {};
    const countsByCategory = {};

    for (const cat of ALLOWED_CATEGORIES) {
      paiseByCategory[cat] = 0;
      countsByCategory[cat] = 0;
    }

    let grandTotalPaise = 0;
    for (const expense of expenses) {
      const paise = Math.round(Number(expense.amount) * 100);
      paiseByCategory[expense.category] += paise;
      countsByCategory[expense.category] += 1;
      grandTotalPaise += paise;
    }

    const categories = {};
    for (const cat of ALLOWED_CATEGORIES) {
      const catTotal = paiseByCategory[cat] / 100;
      categories[cat] = {
        totalAmount: catTotal,
        formattedTotalAmount: formatINR(catTotal),
        transactionCount: countsByCategory[cat],
      };
    }

    const totalAmount = grandTotalPaise / 100;
    return {
      totalAmount,
      formattedTotalAmount: formatINR(totalAmount),
      totalTransactions: expenses.length,
      categories,
    };
  }

  /* ---------------- Gemini-Compatible Function Declarations ---------------- */

  const GEMINI_TOOL_DECLARATIONS = [
    {
      type: "function",
      name: "getTotalExpenses",
      description:
        "Retrieve all saved expense records from LocalStorage and return the total amount spent in INR and total number of transactions.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
    {
      type: "function",
      name: "getExpensesByCategory",
      description:
        "Filter saved expenses belonging to a specific category and return the matching records, total amount spent in INR, and transaction count.",
      parameters: {
        type: "object",
        properties: {
          category: {
            type: "string",
            description:
              "Expense category to filter by. Must be one of: Food, Travel, Shopping, Bills, Entertainment, Other.",
            enum: ALLOWED_CATEGORIES.slice(),
          },
        },
        required: ["category"],
      },
    },
    {
      type: "function",
      name: "getHighestExpense",
      description:
        "Find the single expense with the highest individual amount and return its title, amount in INR, category, and date.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
    {
      type: "function",
      name: "getRecentExpenses",
      description:
        "Return the specified number of most recently added expenses sorted by creation timestamp descending.",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "integer",
            description:
              "Number of most recently added expenses to retrieve (positive whole number, e.g., 5).",
          },
        },
        required: ["limit"],
      },
    },
    {
      type: "function",
      name: "getMonthlyExpenses",
      description:
        "Filter saved expenses by recorded expense date for a given month (1-12) and four-digit year, returning matching records and totals.",
      parameters: {
        type: "object",
        properties: {
          month: {
            type: "integer",
            description: "Month number from 1 (January) to 12 (December).",
          },
          year: {
            type: "integer",
            description: "Four-digit calendar year (e.g., 2026).",
          },
        },
        required: ["month", "year"],
      },
    },
    {
      type: "function",
      name: "getCategorySummary",
      description:
        "Group all saved expense records by category and return total amount spent and transaction count for Food, Travel, Shopping, Bills, Entertainment, and Other.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  ];

  /* ---------------- Strict Allowlist Execution Controller ---------------- */

  const TOOL_HANDLERS = new Map([
    [
      "getTotalExpenses",
      () => {
        return getTotalExpenses();
      },
    ],
    [
      "getExpensesByCategory",
      (args) => {
        if (!args || typeof args !== "object" || Array.isArray(args)) {
          return { error: "Invalid arguments: expected an object with 'category'." };
        }
        return getExpensesByCategory(args.category);
      },
    ],
    [
      "getHighestExpense",
      () => {
        return getHighestExpense();
      },
    ],
    [
      "getRecentExpenses",
      (args) => {
        if (!args || typeof args !== "object" || Array.isArray(args)) {
          return { error: "Invalid arguments: expected an object with 'limit'." };
        }
        return getRecentExpenses(args.limit);
      },
    ],
    [
      "getMonthlyExpenses",
      (args) => {
        if (!args || typeof args !== "object" || Array.isArray(args)) {
          return {
            error: "Invalid arguments: expected an object with 'month' and 'year'.",
          };
        }
        return getMonthlyExpenses(args.month, args.year);
      },
    ],
    [
      "getCategorySummary",
      () => {
        return getCategorySummary();
      },
    ],
  ]);

  const ALLOWED_TOOL_NAMES = Array.from(TOOL_HANDLERS.keys());

  /**
   * Executes only one of the six predefined expense analytics functions.
   * Never executes arbitrary code or unknown function names.
   */
  function executeExpenseTool(functionName, rawArgs) {
    if (typeof functionName !== "string" || !TOOL_HANDLERS.has(functionName)) {
      return {
        error: `Function "${String(functionName ?? "")}" is not allowed. Only the six predefined expense functions may be executed.`,
      };
    }

    const handler = TOOL_HANDLERS.get(functionName);
    try {
      return handler(rawArgs && typeof rawArgs === "object" ? rawArgs : {});
    } catch (_error) {
      return {
        error: `Failed to execute "${functionName}".`,
      };
    }
  }

  /* ---------------- Export Reusable Module ---------------- */

  const api = {
    STORAGE_KEY,
    ALLOWED_CATEGORIES: ALLOWED_CATEGORIES.slice(),
    ALLOWED_TOOL_NAMES: ALLOWED_TOOL_NAMES.slice(),
    GEMINI_TOOL_DECLARATIONS,
    getTotalExpenses,
    getExpensesByCategory,
    getHighestExpense,
    getRecentExpenses,
    getMonthlyExpenses,
    getCategorySummary,
    executeExpenseTool,
  };

  global.ExpenseTools = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
