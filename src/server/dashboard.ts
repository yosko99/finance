/**
 * Internal dependencies
 */
import { catNameSql, db, getSetting, setSetting } from "@/db";
import { t } from "@/i18n";
import { addDays, currentMonth, today } from "@/lib/dates";
import { type Account, type AccountType, listAccounts } from "./accounts";
import { monthTotals } from "./budget";
import { UserError } from "./errors";
import { ASSET_TYPES, type Holding, holdings, portfolioHistory, portfolioTotals } from "./portfolio";
import { billOccurrences, listRecurring, planSummary } from "./recurring";
import { dueReminders } from "./reminders";
import { listTransactions } from "./transactions";

export async function overview() {
  const now = today();
  const accounts = await listAccounts();
  const cash = accounts.reduce((s, a) => s + a.balance_cents, 0);
  const list = await holdings();
  const portfolio = await portfolioTotals(list);
  const history = await netWorthHistory(cash + portfolio.value_cents);
  const monthAgo = history.find((h) => h.date >= addDays(now, -30));
  const change30 = monthAgo && monthAgo.date <= addDays(now, -30) ? cash + portfolio.value_cents - monthAgo.cents : null;
  const horizon = addDays(now, 14);
  const bills = (await billOccurrences({ from: addDays(now, -365), to: horizon })).filter((b) => b.status === "overdue" || b.status === "due" || b.status === "upcoming");
  const auto = (await listRecurring())
    .filter((r) => r.kind !== "bill" && r.next_date && r.next_date <= horizon)
    .sort((a, b) => (a.next_date as string).localeCompare(b.next_date as string));
  return {
    net_worth_cents: cash + portfolio.value_cents,
    net_worth_history: history,
    target: await targetProgress(history, cash + portfolio.value_cents),
    change_30d_cents: change30,
    change_30d_pct: change30 !== null && monthAgo && monthAgo.cents > 0 ? (change30 / monthAgo.cents) * 100 : null,
    breakdown: netWorthBreakdown(accounts, list),
    cash_cents: cash,
    accounts,
    portfolio,
    month: await monthTotals(currentMonth()),
    plan: await planSummary(),
    bills,
    upcoming_auto: auto,
    reminders: await dueReminders(),
    recent: await listTransactions({ limit: 8 }),
    history: await portfolioHistory(180),
  };
}

const TARGET_KEY = "net_worth_target_cents";

export async function netWorthTarget(): Promise<number | null> {
  const n = Number(await getSetting(TARGET_KEY));
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function setNetWorthTarget(cents: number | null) {
  if (cents === null) {
    await db().prepare("DELETE FROM settings WHERE key = ?").run(TARGET_KEY);
    return;
  }
  if (cents <= 0) {
    throw new UserError("Enter a target above zero.");
  }
  await setSetting(TARGET_KEY, String(cents));
}

export type TargetProgress = {
  target_cents: number;
  left_cents: number;
  pct: number;
  reached: boolean;
  pace_per_month_cents: number | null;
  eta: string | null;
};

const PACE_DAYS = 180;
const MIN_PACE_DAYS = 60;

export async function targetProgress(history: NetWorthPoint[], currentCents: number): Promise<TargetProgress | null> {
  const target = await netWorthTarget();
  if (!target) {
    return null;
  }
  const left = Math.max(0, target - currentCents);
  const perDay = pacePerDay(history.slice(-PACE_DAYS));
  let eta: string | null = null;
  if (left > 0 && perDay !== null && perDay > 0) {
    const days = Math.ceil(left / perDay);
    if (days <= 36500) {
      eta = addDays(today(), days);
    }
  }
  return {
    target_cents: target,
    left_cents: left,
    pct: currentCents > 0 ? (currentCents / target) * 100 : 0,
    reached: left === 0,
    pace_per_month_cents: perDay === null ? null : Math.round((perDay * 365.25) / 12),
    eta,
  };
}

function pacePerDay(points: NetWorthPoint[]): number | null {
  if (points.length < MIN_PACE_DAYS) {
    return null;
  }
  const n = points.length;
  const meanX = (n - 1) / 2;
  const meanY = points.reduce((s, p) => s + p.cents, 0) / n;
  let num = 0;
  let den = 0;
  points.forEach((p, i) => {
    num += (i - meanX) * (p.cents - meanY);
    den += (i - meanX) ** 2;
  });
  return den ? num / den : null;
}

export type NetWorthPoint = { date: string; cents: number };

export async function netWorthHistory(currentCents: number, maxDays = 365): Promise<NetWorthPoint[]> {
  const now = today();
  const opening = (await db().prepare("SELECT coalesce(sum(opening_balance_cents), 0) AS c FROM accounts WHERE archived = 0").get() as { c: number }).c;
  const cashByDay = await db()
    .prepare("SELECT t.date, sum(t.amount_cents) AS cents FROM transactions t JOIN accounts a ON a.id = t.account_id WHERE a.archived = 0 AND t.date <= ? GROUP BY t.date ORDER BY t.date")
    .all(now) as { date: string; cents: number }[];
  const boughtByDay = await db().prepare("SELECT date, sum(total_cents) AS cents FROM purchases WHERE date <= ? GROUP BY date ORDER BY date").all(now) as { date: string; cents: number }[];
  const snapshots = await db().prepare("SELECT date, value_cents FROM portfolio_snapshots WHERE date < ? ORDER BY date").all(now) as { date: string; value_cents: number }[];
  const firstDate = [cashByDay[0]?.date, boughtByDay[0]?.date].filter(Boolean).sort()[0];
  if (!firstDate) {
    return [];
  }
  const earliest = addDays(now, -maxDays);
  let cash = opening;
  let bought = 0;
  let snapshot: { value: number; boughtAt: number } | null = null;
  let ci = 0;
  let bi = 0;
  let si = 0;
  const points: NetWorthPoint[] = [];
  for (let d = addDays(firstDate, -1); d < now; d = addDays(d, 1)) {
    while (ci < cashByDay.length && cashByDay[ci].date <= d) {
      cash += cashByDay[ci].cents;
      ci++;
    }
    while (bi < boughtByDay.length && boughtByDay[bi].date <= d) {
      bought += boughtByDay[bi].cents;
      bi++;
    }
    while (si < snapshots.length && snapshots[si].date <= d) {
      snapshot = { value: snapshots[si].value_cents, boughtAt: bought };
      si++;
    }
    const invested = snapshot ? snapshot.value + (bought - snapshot.boughtAt) : bought;
    if (d >= earliest) {
      points.push({ date: d, cents: cash + invested });
    }
  }
  points.push({ date: now, cents: currentCents });
  return points;
}

export type BreakdownSlice = { key: string; label: string; cents: number; color: string };


export function netWorthBreakdown(accounts: Account[], list: Holding[]): BreakdownSlice[] {
  const accountLabels: Record<AccountType, string> = {
    bank: t("Bank accounts"),
    cash: t("Cash"),
    savings: t("Savings"),
    card: t("Credit cards"),
    other: t("Other accounts"),
  };
  const groups = new Map<string, { label: string; cents: number }>();
  for (const a of accounts) {
    const key = `account:${a.type}`;
    const g = groups.get(key) ?? { label: accountLabels[a.type] ?? a.type, cents: 0 };
    g.cents += a.balance_cents;
    groups.set(key, g);
  }
  for (const h of list) {
    if (!h.value_cents || h.value_cents <= 0) {
      continue;
    }
    const metal = h.type === "metal" ? (h.coingecko_id === "pax-gold" ? t("Gold") : h.coingecko_id === "kinesis-silver" ? t("Silver") : h.name) : null;
    const key = metal ? `metal:${metal}` : h.type;
    const label = metal ?? ASSET_TYPES.find((a) => a.value === h.type)?.label ?? h.type;
    const g = groups.get(key) ?? { label, cents: 0 };
    g.cents += h.value_cents;
    groups.set(key, g);
  }
  const slices = [...groups.entries()]
    .map(([key, g]) => ({ key, ...g }))
    .filter((s) => s.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  return slices.map((s, i) => ({ ...s, color: `chart-${(i % 8) + 1}` }));
}

export const CASH_FLOW_DAYS = [30, 90, 365] as const;

export type FlowNode = { key: string; label: string; cents: number; color: string };

export type CashFlow = { from: string; to: string; income_cents: number; expenses_cents: number; net_cents: number; income: FlowNode[]; expenses: FlowNode[] };

export async function cashFlow(days: number, maxExpenseRows = 9): Promise<CashFlow> {
  const to = today();
  const from = addDays(to, -(days - 1));
  const rows = await db()
    .prepare(
      `SELECT CASE WHEN t.amount_cents > 0 THEN 'in' ELSE 'out' END AS dir, c.id, ${catNameSql("c.key", "c.name")} AS name, c.color, sum(abs(t.amount_cents)) AS cents
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.date BETWEEN ? AND ?
         AND ((t.amount_cents > 0 AND t.source NOT IN ('transfer', 'adjustment'))
           OR (t.amount_cents < 0 AND t.source NOT IN ('transfer', 'purchase', 'adjustment')))
       GROUP BY dir, c.id ORDER BY cents DESC`,
    )
    .all(from, to) as { dir: "in" | "out"; id: number | null; name: string | null; color: string | null; cents: number }[];
  const node = (r: (typeof rows)[number]): FlowNode => ({ key: `${r.dir}-${r.id ?? "none"}`, label: r.name ?? t("Uncategorised"), cents: r.cents, color: r.color ?? "chart-8" });
  const income = rows.filter((r) => r.dir === "in").map(node);
  let expenses = rows.filter((r) => r.dir === "out").map(node);
  if (expenses.length > maxExpenseRows) {
    const rest = expenses.slice(maxExpenseRows - 1);
    expenses = [...expenses.slice(0, maxExpenseRows - 1), { key: "out-rest", label: t("Everything else"), cents: rest.reduce((s, n) => s + n.cents, 0), color: "chart-8" }];
  }
  const incomeCents = income.reduce((s, n) => s + n.cents, 0);
  const expensesCents = expenses.reduce((s, n) => s + n.cents, 0);
  return { from, to, income_cents: incomeCents, expenses_cents: expensesCents, net_cents: incomeCents - expensesCents, income, expenses };
}
