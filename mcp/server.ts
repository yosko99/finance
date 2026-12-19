/**
 * External dependencies
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

process.env.FINANCE_ROOT ??= path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.FINANCE_MCP = "1";
const envFile = path.join(process.env.FINANCE_ROOT, ".env.local");
if (fs.existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const { listAccounts } = await import("../src/server/accounts");
const { budgetMonth } = await import("../src/server/budget");
const { listCategories } = await import("../src/server/categories");
const { addCost, costSummary, listProperties, listVehicles, PROPERTY_KINDS, CAR_KINDS } = await import("../src/server/costs");
const { overview } = await import("../src/server/dashboard");
const { errorMessage } = await import("../src/server/errors");
const { addPurchase, holdings, listAssets, listPurchases, portfolioTotals } = await import("../src/server/portfolio");
const { billOccurrences, listRecurring, markBillPaid, planSummary, postDueRecurring } = await import("../src/server/recurring");
const { addTransaction, listTransactions } = await import("../src/server/transactions");
const { currentMonth, today, addDays } = await import("../src/lib/dates");
const { listReminders, reminderKinds, saveReminder } = await import("../src/server/reminders");

const readOnly = process.env.FINANCE_MCP_READONLY === "1";

function euros(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(euros);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.endsWith("_cents") && (typeof v === "number" || v === null)) {
        out[`${k.slice(0, -6)}_eur`] = v === null ? null : v / 100;
      } else {
        out[k] = euros(v);
      }
    }
    return out;
  }
  return value;
}

function reply(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(euros(data), null, 2) }] };
}

function fail(e: unknown) {
  return { content: [{ type: "text" as const, text: `Error: ${errorMessage(e)}` }], isError: true };
}

function safe<A>(fn: (args: A) => unknown) {
  return async (args: A) => {
    try {
      await postDueRecurring();
      return reply(await fn(args));
    } catch (e) {
      return fail(e);
    }
  };
}

const toCents = (eur: number) => Math.round(eur * 100);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD");

const server = new McpServer({ name: "finance", version: "0.1.0" }, {
  instructions:
    "The owner's personal finance app (amounts in EUR, entered by hand). Use these tools to answer questions about their money with real numbers. State facts; never give investment advice. Write tools add entries only; nothing can be deleted here.",
});

server.registerTool(
  "get_overview",
  { title: "Overview", description: "Net worth, cash per account, portfolio value and day change, this month's income and spending, bills due soon, car and property reminders that are due or overdue, and upcoming automatic income/subscriptions." },
  safe(async () => {
    const o = await overview();
    return { ...o, history: undefined, recent: undefined };
  }),
);

server.registerTool(
  "list_accounts",
  { title: "Accounts", description: "All accounts with their current balance." },
  safe(() => listAccounts({ includeArchived: true })),
);

server.registerTool(
  "list_categories",
  { title: "Categories", description: "Spending and income categories with their monthly budget. Use the id when adding a transaction." },
  safe(() => listCategories()),
);

server.registerTool(
  "search_transactions",
  {
    title: "Transactions",
    description: "Transactions, newest first. Filter by account and date range.",
    inputSchema: { account_id: z.number().int().optional(), from: date.optional(), to: date.optional(), limit: z.number().int().min(1).max(500).optional() },
  },
  safe((a: { account_id?: number; from?: string; to?: string; limit?: number }) => listTransactions({ accountId: a.account_id, from: a.from, to: a.to, limit: a.limit ?? 100 })),
);

server.registerTool(
  "get_budget",
  { title: "Budget", description: "A month's income, spending per category against budget, and daily spending.", inputSchema: { month: z.string().regex(/^\d{4}-\d{2}$/).optional().describe("YYYY-MM, default this month") } },
  safe(async (a: { month?: string }) => {
    const b = await budgetMonth(a.month ?? currentMonth());
    return { ...b, spending: b.spending.slice(0, 100) };
  }),
);

server.registerTool(
  "get_plan",
  { title: "Income, bills and subscriptions", description: "Recurring income (added automatically), bills (paid by hand: open/overdue ones listed with due dates) and subscriptions (charged automatically), with monthly totals." },
  safe(async () => ({
    totals_per_month: await planSummary(),
    income: await listRecurring("income"),
    subscriptions: await listRecurring("subscription"),
    bills: await listRecurring("bill"),
    open_bills: (await billOccurrences({ from: addDays(today(), -365), to: addDays(today(), 31) }))
      .filter((o) => o.status !== "paid" && o.status !== "skipped")
      .map((o) => ({ bill_id: o.bill.id, name: o.bill.name, due_date: o.due_date, status: o.status, amount_cents: o.amount_cents })),
  })),
);

server.registerTool(
  "get_portfolio",
  { title: "Portfolio", description: "Holdings with quantity, average cost, last end-of-day price, value, profit/loss and last-day change, plus recent purchases." },
  safe(async () => {
    const h = await holdings();
    return { totals: await portfolioTotals(h), holdings: h, recent_purchases: await listPurchases(undefined, 30) };
  }),
);

server.registerTool(
  "get_property_costs",
  { title: "Property costs", description: "Properties, their costs (rent, utilities, repairs…), rent received and their date reminders (due_date, days_left, status overdue/soon/later).", inputSchema: { property_id: z.number().int().optional() } },
  safe(async (a: { property_id?: number }) =>
    Promise.all(
      (await listProperties())
        .filter((p) => !a.property_id || p.id === a.property_id)
        .map(async (p) => ({ ...p, reminders: await listReminders("property", p.id), ...(await costSummary("property", p.id)) })),
    ),
  ),
);

server.registerTool(
  "get_car_costs",
  { title: "Car costs", description: "Cars, their costs (fuel, insurance, service…) and their date reminders (due_date, days_left, status overdue/soon/later).", inputSchema: { vehicle_id: z.number().int().optional() } },
  safe(async (a: { vehicle_id?: number }) =>
    Promise.all(
      (await listVehicles())
        .filter((v) => !a.vehicle_id || v.id === a.vehicle_id)
        .map(async (v) => ({ ...v, reminders: await listReminders("vehicle", v.id), ...(await costSummary("vehicle", v.id)) })),
    ),
  ),
);

if (!readOnly) {
  server.registerTool(
    "add_transaction",
    {
      title: "Add income or spending",
      description: "Record a one-off expense or income on an account (changes its balance). Use list_accounts / list_categories for ids.",
      inputSchema: {
        account_id: z.number().int(),
        direction: z.enum(["out", "in"]).describe("out = money spent, in = money received"),
        amount_eur: z.number().positive(),
        description: z.string(),
        category_id: z.number().int().optional(),
        date: date.optional(),
      },
    },
    safe(async (a: { account_id: number; direction: "out" | "in"; amount_eur: number; description: string; category_id?: number; date?: string }) => {
      const id = await addTransaction({ accountId: a.account_id, direction: a.direction, amountCents: toCents(a.amount_eur), description: a.description, categoryId: a.category_id ?? null, date: a.date ?? today() });
      return { ok: true, transaction_id: id };
    }),
  );

  server.registerTool(
    "mark_bill_paid",
    {
      title: "Mark a bill as paid",
      description: "Pay one due occurrence of a bill (from get_plan's open_bills). Takes the amount from the bill's account.",
      inputSchema: { bill_id: z.number().int(), due_date: date, amount_eur: z.number().positive().optional(), paid_on: date.optional() },
    },
    safe(async (a: { bill_id: number; due_date: string; amount_eur?: number; paid_on?: string }) => {
      await markBillPaid(a.bill_id, a.due_date, { amountCents: a.amount_eur ? toCents(a.amount_eur) : null, paidOn: a.paid_on ?? null });
      return { ok: true };
    }),
  );

  server.registerTool(
    "add_purchase",
    {
      title: "Add an investment purchase",
      description: "Record buying an existing asset (ids from get_portfolio or list via holdings). Takes the total from the account unless account_id is omitted.",
      inputSchema: {
        asset_id: z.number().int(),
        quantity: z.number().positive(),
        unit_price_eur: z.number().nonnegative(),
        fee_eur: z.number().nonnegative().optional(),
        account_id: z.number().int().optional(),
        date: date.optional(),
        note: z.string().optional(),
      },
    },
    safe(async (a: { asset_id: number; quantity: number; unit_price_eur: number; fee_eur?: number; account_id?: number; date?: string; note?: string }) => {
      const known = (await listAssets()).some((x) => x.id === a.asset_id);
      if (!known) {
        throw new Error("Unknown asset_id");
      }
      const id = await addPurchase({ assetId: a.asset_id, quantity: a.quantity, unitPriceEur: a.unit_price_eur, feeCents: toCents(a.fee_eur ?? 0), accountId: a.account_id ?? null, date: a.date ?? today(), note: a.note ?? null });
      return { ok: true, purchase_id: id };
    }),
  );

  server.registerTool(
    "add_property_cost",
    {
      title: "Add a property cost",
      description: `Record a property cost or rent received. kind: ${PROPERTY_KINDS.map((k) => k.value).join(", ")}.`,
      inputSchema: { property_id: z.number().int(), kind: z.string(), amount_eur: z.number().positive(), date: date.optional(), account_id: z.number().int().optional(), note: z.string().optional() },
    },
    safe(async (a: { property_id: number; kind: string; amount_eur: number; date?: string; account_id?: number; note?: string }) => ({
      ok: true,
      cost_id: await addCost({ owner: "property", ownerId: a.property_id, kind: a.kind, amountCents: toCents(a.amount_eur), date: a.date ?? today(), accountId: a.account_id ?? null, note: a.note ?? null, mileage: null }),
    })),
  );

  const reminderSchema = {
    kind: z.string(),
    due_date: date,
    title: z.string().optional(),
    every_months: z.number().int().min(1).max(120).optional(),
    remind_days_before: z.number().int().min(0).max(90).optional(),
    expected_cost_eur: z.number().positive().optional(),
    note: z.string().optional(),
  };
  type ReminderArgs = { kind: string; due_date: string; title?: string; every_months?: number; remind_days_before?: number; expected_cost_eur?: number; note?: string };
  const addReminder = async (owner: "vehicle" | "property", ownerId: number, a: ReminderArgs) => ({
    ok: true,
    reminder_id: await saveReminder(null, owner, ownerId, {
      kind: a.kind,
      title: a.title ?? null,
      dueDate: a.due_date,
      everyMonths: a.every_months ?? null,
      remindDaysBefore: a.remind_days_before ?? 14,
      amountCents: a.expected_cost_eur ? toCents(a.expected_cost_eur) : null,
      note: a.note ?? null,
    }),
  });

  server.registerTool(
    "add_car_reminder",
    {
      title: "Add a car reminder",
      description: `Add a date reminder for a car (insurance, vignette, inspection…). kind: ${reminderKinds("vehicle").map((k) => k.value).join(", ")}. every_months repeats it (12 = yearly); omit for once.`,
      inputSchema: { vehicle_id: z.number().int(), ...reminderSchema },
    },
    safe((a: ReminderArgs & { vehicle_id: number }) => addReminder("vehicle", a.vehicle_id, a)),
  );

  server.registerTool(
    "add_property_reminder",
    {
      title: "Add a property reminder",
      description: `Add a date reminder for a property (property tax, insurance, fees…). kind: ${reminderKinds("property").map((k) => k.value).join(", ")}. every_months repeats it (12 = yearly); omit for once.`,
      inputSchema: { property_id: z.number().int(), ...reminderSchema },
    },
    safe((a: ReminderArgs & { property_id: number }) => addReminder("property", a.property_id, a)),
  );

  server.registerTool(
    "add_car_cost",
    {
      title: "Add a car cost",
      description: `Record a car cost. kind: ${CAR_KINDS.map((k) => k.value).join(", ")}.`,
      inputSchema: { vehicle_id: z.number().int(), kind: z.string(), amount_eur: z.number().positive(), date: date.optional(), account_id: z.number().int().optional(), mileage_km: z.number().int().optional(), note: z.string().optional() },
    },
    safe(async (a: { vehicle_id: number; kind: string; amount_eur: number; date?: string; account_id?: number; mileage_km?: number; note?: string }) => ({
      ok: true,
      cost_id: await addCost({ owner: "vehicle", ownerId: a.vehicle_id, kind: a.kind, amountCents: toCents(a.amount_eur), date: a.date ?? today(), accountId: a.account_id ?? null, note: a.note ?? null, mileage: a.mileage_km ?? null }),
    })),
  );
}

await server.connect(new StdioServerTransport());
