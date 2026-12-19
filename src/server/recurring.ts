/**
 * Internal dependencies
 */
import { catNameSql, db } from "@/db";
import { addDays, type Frequency, isIsoDate, monthlyEquivalentCents, nextOccurrence, occurrences, today } from "@/lib/dates";
import { requireAccount } from "./accounts";
import { categoryIdByKey, checkCategory } from "./categories";
import { UserError } from "./errors";
import { insertTransaction } from "./transactions";

export type RecurringKind = "income" | "bill" | "subscription";

export type Recurring = {
  id: number;
  kind: RecurringKind;
  name: string;
  amount_cents: number;
  account_id: number;
  account_name: string;
  category_id: number | null;
  category_name: string | null;
  frequency: Frequency;
  start_date: string;
  end_date: string | null;
  active: number;
  note: string | null;
  next_date: string | null;
  monthly_cents: number;
  last_posted: string | null;
};

export type RecurringInput = {
  name: string;
  amountCents: number;
  accountId: number;
  categoryId: number | null;
  frequency: Frequency;
  startDate: string;
  endDate: string | null;
  note: string | null;
};

export async function listRecurring(kind?: RecurringKind): Promise<Recurring[]> {
  const rows = await db()
    .prepare(
      `SELECT r.*, a.name AS account_name, ${catNameSql("c.key", "c.name")} AS category_name,
              (SELECT max(due_date) FROM recurring_postings p WHERE p.recurring_id = r.id) AS last_posted
       FROM recurring r
       JOIN accounts a ON a.id = r.account_id
       LEFT JOIN categories c ON c.id = r.category_id
       WHERE ? IS NULL OR r.kind = ?
       ORDER BY r.active DESC, r.name`,
    )
    .all(kind ?? null, kind ?? null) as Omit<Recurring, "next_date" | "monthly_cents">[];
  const t = today();
  return rows.map((r) => {
    const after = r.kind === "bill" ? t : r.last_posted && r.last_posted >= t ? addDays(r.last_posted, 1) : t;
    return {
      ...r,
      next_date: r.active ? nextOccurrence(r.start_date, r.frequency, after, r.end_date) : null,
      monthly_cents: r.active ? monthlyEquivalentCents(r.amount_cents, r.frequency) : 0,
    };
  });
}

async function getRecurring(id: number) {
  const row = await db().prepare("SELECT * FROM recurring WHERE id = ?").get(id) as (Omit<Recurring, "account_name" | "category_name" | "next_date" | "monthly_cents" | "last_posted">) | undefined;
  if (!row) {
    throw new UserError("That item doesn't exist.");
  }
  return row;
}

async function validate(input: RecurringInput) {
  if (!input.name.trim()) {
    throw new UserError("Give it a name.");
  }
  if (!(input.amountCents > 0)) {
    throw new UserError("Enter an amount above zero.");
  }
  if (!isIsoDate(input.startDate)) {
    throw new UserError("Pick the first date.");
  }
  if (input.endDate && (!isIsoDate(input.endDate) || input.endDate < input.startDate)) {
    throw new UserError("The end date must be after the first date.");
  }
  await requireAccount(input.accountId);
  await checkCategory(input.categoryId);
}

export async function createRecurring(kind: RecurringKind, input: RecurringInput): Promise<number> {
  await validate(input);
  const categoryId = input.categoryId ?? (kind === "subscription" ? await categoryIdByKey("subscriptions") : kind === "income" ? await categoryIdByKey("salary") : null);
  const res = await db()
    .prepare(
      `INSERT INTO recurring (kind, name, amount_cents, account_id, category_id, frequency, start_date, end_date, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(kind, input.name.trim(), input.amountCents, input.accountId, categoryId, input.frequency, input.startDate, input.endDate, input.note?.trim() || null);
  await postDueRecurring();
  return Number(res.lastInsertRowid);
}

export async function updateRecurring(id: number, input: RecurringInput) {
  await getRecurring(id);
  await validate(input);
  await db()
    .prepare(
      `UPDATE recurring SET name = ?, amount_cents = ?, account_id = ?, category_id = ?, frequency = ?, start_date = ?, end_date = ?, note = ?
       WHERE id = ?`,
    )
    .run(input.name.trim(), input.amountCents, input.accountId, input.categoryId, input.frequency, input.startDate, input.endDate, input.note?.trim() || null, id);
  await postDueRecurring();
}

export async function setRecurringActive(id: number, active: boolean) {
  await getRecurring(id);
  await db().prepare("UPDATE recurring SET active = ? WHERE id = ?").run(active ? 1 : 0, id);
  if (active) {
    const t = today();
    const lastPosted = (await db().prepare("SELECT max(due_date) AS d FROM recurring_postings WHERE recurring_id = ?").get(id) as { d: string | null }).d;
    const resumeFrom = lastPosted && lastPosted > t ? lastPosted : t;
    const r = await getRecurring(id);
    if (r.kind !== "bill") {
      const missed = occurrences(r.start_date, r.frequency, lastPosted ? addDays(lastPosted, 1) : r.start_date, addDays(resumeFrom, -1), r.end_date);
      const skip = db().prepare("INSERT OR IGNORE INTO recurring_postings (recurring_id, due_date, status, amount_cents) VALUES (?, ?, 'skipped', ?)");
      await db().transaction(async () => {
        for (const d of missed) {
          await skip.run(id, d, r.amount_cents);
        }
      })();
    }
    await postDueRecurring();
  }
}

export async function deleteRecurring(id: number) {
  await getRecurring(id);
  await db().transaction(async () => {
    await db().prepare("DELETE FROM recurring_postings WHERE recurring_id = ?").run(id);
    await db().prepare("DELETE FROM recurring WHERE id = ?").run(id);
  })();
}

export async function postDueRecurring(asOf = today()): Promise<number> {
  const items = await db()
    .prepare("SELECT * FROM recurring WHERE active = 1 AND kind IN ('income', 'subscription') AND start_date <= ?")
    .all(asOf) as Awaited<ReturnType<typeof getRecurring>>[];
  const lastPostedStmt = db().prepare("SELECT max(due_date) AS d FROM recurring_postings WHERE recurring_id = ?");
  const insertPosting = db().prepare("INSERT OR IGNORE INTO recurring_postings (recurring_id, due_date, status, amount_cents, transaction_id) VALUES (?, ?, 'posted', ?, ?)");
  const hasPosting = db().prepare("SELECT 1 FROM recurring_postings WHERE recurring_id = ? AND due_date = ?");
  let posted = 0;
  for (const r of items) {
    const last = (await lastPostedStmt.get(r.id) as { d: string | null }).d;
    const from = last ? addDays(last, 1) : r.start_date;
    const due = occurrences(r.start_date, r.frequency, from, asOf, r.end_date);
    for (const date of due) {
      await db().transaction(async () => {
        if (await hasPosting.get(r.id, date)) {
          return;
        }
        const txId = await insertTransaction({
          accountId: r.account_id,
          date,
          amountCents: r.kind === "income" ? r.amount_cents : -r.amount_cents,
          description: r.name,
          categoryId: r.category_id,
          source: r.kind === "income" ? "income" : "subscription",
        });
        await insertPosting.run(r.id, date, r.amount_cents, txId);
        posted++;
      })();
    }
  }
  return posted;
}

export type BillStatus = "paid" | "skipped" | "overdue" | "due" | "upcoming";

export type BillOccurrence = {
  bill: Recurring;
  due_date: string;
  status: BillStatus;
  amount_cents: number;
  transaction_id: number | null;
};

export async function billOccurrences(opts: { from?: string; to?: string } = {}): Promise<BillOccurrence[]> {
  const t = today();
  const from = opts.from ?? addDays(t, -365);
  const to = opts.to ?? addDays(t, 30);
  const bills = (await listRecurring("bill")).filter((b) => b.active);
  const postings = await db()
    .prepare("SELECT recurring_id, due_date, status, amount_cents, transaction_id FROM recurring_postings WHERE due_date BETWEEN ? AND ?")
    .all(from, to) as { recurring_id: number; due_date: string; status: "paid" | "skipped"; amount_cents: number; transaction_id: number | null }[];
  const byKey = new Map(postings.map((p) => [`${p.recurring_id}:${p.due_date}`, p]));
  const out: BillOccurrence[] = [];
  for (const bill of bills) {
    for (const date of occurrences(bill.start_date, bill.frequency, from, to, bill.end_date)) {
      const p = byKey.get(`${bill.id}:${date}`);
      const status: BillStatus = p ? p.status : date < t ? "overdue" : date <= addDays(t, 7) ? "due" : "upcoming";
      out.push({ bill, due_date: date, status, amount_cents: p ? p.amount_cents : bill.amount_cents, transaction_id: p?.transaction_id ?? null });
    }
  }
  return out.sort((a, b) => a.due_date.localeCompare(b.due_date));
}

export async function markBillPaid(billId: number, dueDate: string, opts: { amountCents?: number | null; paidOn?: string | null; accountId?: number | null } = {}) {
  const bill = await getRecurring(billId);
  if (bill.kind !== "bill") {
    throw new UserError("Only bills are marked as paid.");
  }
  if (!isIsoDate(dueDate) || !occurrences(bill.start_date, bill.frequency, dueDate, dueDate, bill.end_date).length) {
    throw new UserError("That bill isn't due on that date.");
  }
  const amount = opts.amountCents && opts.amountCents > 0 ? opts.amountCents : bill.amount_cents;
  const paidOn = opts.paidOn && isIsoDate(opts.paidOn) ? opts.paidOn : today();
  const accountId = opts.accountId ?? bill.account_id;
  await requireAccount(accountId);
  await db().transaction(async () => {
    const existing = await db().prepare("SELECT status FROM recurring_postings WHERE recurring_id = ? AND due_date = ?").get(billId, dueDate) as { status: string } | undefined;
    if (existing?.status === "paid") {
      throw new UserError("Already marked as paid.");
    }
    if (existing) {
      await db().prepare("DELETE FROM recurring_postings WHERE recurring_id = ? AND due_date = ?").run(billId, dueDate);
    }
    const txId = await insertTransaction({ accountId, date: paidOn, amountCents: -amount, description: bill.name, categoryId: bill.category_id, source: "bill" });
    await db()
      .prepare("INSERT INTO recurring_postings (recurring_id, due_date, status, amount_cents, transaction_id) VALUES (?, ?, 'paid', ?, ?)")
      .run(billId, dueDate, amount, txId);
  })();
}

export async function skipBill(billId: number, dueDate: string) {
  const bill = await getRecurring(billId);
  if (bill.kind !== "bill") {
    throw new UserError("Only bills can be skipped.");
  }
  await db()
    .prepare("INSERT INTO recurring_postings (recurring_id, due_date, status, amount_cents) VALUES (?, ?, 'skipped', ?) ON CONFLICT DO NOTHING")
    .run(billId, dueDate, bill.amount_cents);
}

export async function undoBill(billId: number, dueDate: string) {
  const posting = await db().prepare("SELECT id, transaction_id FROM recurring_postings WHERE recurring_id = ? AND due_date = ?").get(billId, dueDate) as
    | { id: number; transaction_id: number | null }
    | undefined;
  if (!posting) {
    return;
  }
  await db().transaction(async () => {
    await db().prepare("DELETE FROM recurring_postings WHERE id = ?").run(posting.id);
    if (posting.transaction_id) {
      await db().prepare("DELETE FROM transactions WHERE id = ?").run(posting.transaction_id);
    }
  })();
}

export async function recurringHistory(id: number, limit = 24) {
  return await db()
    .prepare("SELECT due_date, status, amount_cents FROM recurring_postings WHERE recurring_id = ? ORDER BY due_date DESC LIMIT ?")
    .all(id, limit) as { due_date: string; status: string; amount_cents: number }[];
}

export async function planSummary() {
  const all = await listRecurring();
  const sum = (kind: RecurringKind) => all.filter((r) => r.kind === kind).reduce((s, r) => s + r.monthly_cents, 0);
  const income = sum("income");
  const bills = sum("bill");
  const subscriptions = sum("subscription");
  return { income_cents: income, bills_cents: bills, subscriptions_cents: subscriptions, left_cents: income - bills - subscriptions };
}
