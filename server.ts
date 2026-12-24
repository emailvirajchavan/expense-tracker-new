import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const GEMINI_MODEL = "gemini-helium";

const ALLOWED_CATEGORIES = [
  "Food",
  "Travel",
  "Shopping",
  "Bills",
  "Entertainment",
  "Other",
];

// Mirrors the six predefined functions in js/expenseTools.js
const EXPENSE_TOOL_DECLARATIONS = [
  {
    type: "function" as const,
    name: "getTotalExpenses",
    description:
      "Retrieve all saved expense records from LocalStorage and calculate the total amount spent in INR and total number of transactions.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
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
          enum: ALLOWED_CATEGORIES,
        },
      },
      required: ["category"],
    },
  },
  {
    type: "function" as const,
    name: "getHighestExpense",
    description:
      "Identify the expense with the highest individual amount and return its title, amount in INR, category, and date.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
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
    type: "function" as const,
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
    type: "function" as const,
    name: "getCategorySummary",
    description:
      "Group all saved expense records by category and return total amount spent and transaction count for Food, Travel, Shopping, Bills, Entertainment, and Other.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
];

const ALLOWED_TOOL_NAMES = new Set(
  EXPENSE_TOOL_DECLARATIONS.map((tool) => tool.name)
);

function buildSystemInstruction(todayDate: string): string {
  return [
    "You are the helpful Expense Assistant for the Mini Expense Tracker web app.",
    `Today's local date is ${todayDate}.`,
    "All expense records live in the user's browser LocalStorage and are accessed exclusively through the six provided functions.",
    "Always call the relevant predefined function(s) before answering any question about spending totals, categories, highest expense, recent expenses, or monthly totals.",
    "Never guess, estimate, or invent expense records or financial figures. Only report exact numbers returned by the executed functions.",
    "Use Indian Rupees (₹) with the Indian numbering system (for example ₹1,500.00 or ₹1,25,000.00) and readable dates (for example 23 Dec 2026).",
    "Keep answers concise, clear, and well-structured.",
  ].join(" ");
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function sanitizeConversationHistory(raw: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(raw)) {
    return [];
  }
  const maxItems = 40;
  const trimmed = raw.slice(-maxItems);
  const safeSteps: Array<Record<string, unknown>> = [];

  for (const item of trimmed) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      continue;
    }
    const step = item as Record<string, unknown>;
    if (typeof step.type !== "string") {
      continue;
    }
    // Only allow recognized Interaction input/step types in stateless replay
    if (
      step.type === "user_input" ||
      step.type === "model_output" ||
      step.type === "thought" ||
      step.type === "function_call" ||
      step.type === "function_result"
    ) {
      safeSteps.push(step);
    }
  }
  return safeSteps;
}

function sanitizeFunctionResults(raw: unknown): Array<{
  type: "function_result";
  call_id: string;
  name: string;
  result: string;
}> {
  if (!Array.isArray(raw)) {
    return [];
  }

  const results: Array<{
    type: "function_result";
    call_id: string;
    name: string;
    result: string;
  }> = [];

  for (const entry of raw.slice(0, 12)) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      continue;
    }
    const rec = entry as Record<string, unknown>;
    const callId = typeof rec.call_id === "string" ? rec.call_id.trim() : "";
    const name = typeof rec.name === "string" ? rec.name.trim() : "";
    const resultStr =
      typeof rec.result === "string"
        ? rec.result
        : JSON.stringify(rec.result ?? { error: "Missing tool result." });

    if (!callId || !ALLOWED_TOOL_NAMES.has(name)) {
      continue;
    }

    results.push({
      type: "function_result",
      call_id: callId,
      name,
      result: resultStr,
    });
  }

  return results;
}

function getSafeTodayDate(raw: unknown): string {
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatApiError(error: unknown): { status: number; message: string } {
  const errObj = error as { status?: number; message?: string; code?: number };
  const status = Number(errObj?.status || errObj?.code) || 500;
  const rawMessage = typeof errObj?.message === "string" ? errObj.message : "";

  if (status === 403 || rawMessage.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message:
        "The Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.",
    };
  }
  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message:
        "Gemini API rate limit or quota reached. Please wait a moment or check your billing key in Settings > Secrets.",
    };
  }
  if (status === 404) {
    return {
      status: 404,
      message: "The configured Gemini model could not be reached. Please try again later.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: "Unable to get a response from Gemini right now. Please try again.",
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "256kb" }));

  app.post("/api/chat", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const history = sanitizeConversationHistory(body.history);
      const todayDate = getSafeTodayDate(body.todayDate);
      const hasFunctionResults =
        Array.isArray(body.functionResults) && body.functionResults.length > 0;

      let nextInput: Array<Record<string, unknown>> = [];

      if (hasFunctionResults) {
        const resultSteps = sanitizeFunctionResults(body.functionResults);
        if (resultSteps.length === 0) {
          res.status(400).json({
            error: "No valid predefined function results were provided.",
          });
          return;
        }
        nextInput = [...history, ...resultSteps];
      } else {
        const userMessage =
          typeof body.message === "string" ? body.message.trim() : "";
        if (!userMessage) {
          res.status(400).json({ error: "Message cannot be empty." });
          return;
        }
        if (userMessage.length > 1200) {
          res.status(400).json({
            error: "Message is too long. Please keep questions under 1,200 characters.",
          });
          return;
        }
        nextInput = [
          ...history,
          {
            type: "user_input",
            content: [{ type: "text", text: userMessage }],
          },
        ];
      }

      // Stateless interaction (store: false) so financial records are not retained server-side
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: nextInput as never,
        system_instruction: buildSystemInstruction(todayDate),
        tools: EXPENSE_TOOL_DECLARATIONS,
        store: false,
      });

      const returnedSteps = Array.isArray(interaction.steps)
        ? interaction.steps
        : [];

      const functionCalls = returnedSteps
        .filter(
          (step): step is Extract<typeof step, { type: "function_call" }> =>
            step.type === "function_call"
        )
        .map((call) => ({
          id: call.id,
          name: call.name,
          arguments:
            call.arguments && typeof call.arguments === "object"
              ? call.arguments
              : {},
          allowed: ALLOWED_TOOL_NAMES.has(call.name),
        }));

      const updatedHistory = [...nextInput, ...returnedSteps];

      if (functionCalls.length > 0) {
        res.json({
          status: "tool_calls",
          functionCalls,
          history: updatedHistory,
        });
        return;
      }

      const replyText =
        typeof interaction.output_text === "string" &&
        interaction.output_text.trim().length > 0
          ? interaction.output_text.trim()
          : "I couldn't generate a response for that question. Please try rephrasing it.";

      res.json({
        status: "completed",
        text: replyText,
        history: updatedHistory,
      });
    } catch (error) {
      const formatted = formatApiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Mini Expense Tracker server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Server failed to start:", err);
  process.exit(1);
});
