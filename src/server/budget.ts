/**
 * Internal dependencies
 */
import { db } from "@/db";
import { monthRange, shiftMonth } from "@/lib/dates";
import { listCategories } from "./categories";
import { listTransactions } from "./transactions";

const SPENDING = "t.amount_cents < 0 AND t.source NOT IN ('transfer', 'purchase', 'adjustment')";
const INCOME = "t.amount_cents > 0 AND t.source NOT IN ('transfer', 'adjustment')";

export async function monthTotals(month: string) {
  const { from, to } = monthRange(month);
  const row = await db()
    .prepare(
      `SELECT coalesce(sum(CASE WHEN ${INCOME} THEN t.amount_cents END), 0) AS income_cents,
              coalesce(-sum(CASE WHEN ${SPENDING} THEN t.amount_cents END), 0) AS spent_cents
       FROM transactions t WHERE t.date BETWEEN ? AND ?`,
    )
    .get(from, to) as { income_cents: number; spent_cents: number };
  return { month, ...row };
}

export async function budgetMonth(month: string) {
  const { from, to } = monthRange(month);
  const spentByCategory = await db()
    .prepare(
      `SELECT t.category_id AS id, -sum(t.amount_cents) AS spent_cents, count(*) AS n
       FROM transactions t WHERE ${SPENDING} AND t.date BETWEEN ? AND ? GROUP BY t.category_id`,
    )
    .all(from, to) as { id: number | null; spent_cents: number; n: number }[];
  const spentMap = new Map(spentByCategory.map((r) => [r.id, r]));
  const categories = (await listCategories("expense"))
    .map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      key: c.key,
      budget_cents: c.monthly_budget_cents,
      spent_cents: spentMap.get(c.id)?.spent_cents ?? 0,
      count: spentMap.get(c.id)?.n ?? 0,
    }))
    .sort((a, b) => b.spent_cents - a.spent_cents || (b.budget_cents ?? 0) - (a.budget_cents ?? 0));
  const daily = await db()
    .prepare(`SELECT t.date, -sum(t.amount_cents) AS spent_cents, count(*) AS n FROM transactions t WHERE ${SPENDING} AND t.date BETWEEN ? AND ? GROUP BY t.date`)
    .all(from, to) as { date: string; spent_cents: number; n: number }[];
  const totals = await monthTotals(month);
  const budgetCents = categories.reduce((s, c) => s + (c.budget_cents ?? 0), 0);
  const history = await Promise.all(Array.from({ length: 6 }, (_, i) => monthTotals(shiftMonth(month, i - 5))));
  return {
    month,
    totals: { ...totals, budget_cents: budgetCents, uncategorized_cents: spentMap.get(null)?.spent_cents ?? 0 },
    categories,
    daily,
    history,
    spending: await listTransactions({ from, to, spendingOnly: true, limit: 500 }),
  };
}

export type BudgetMonth = Awaited<ReturnType<typeof budgetMonth>>;
