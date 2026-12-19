/**
 * External dependencies
 */
import { randomUUID } from "node:crypto";

/**
 * Internal dependencies
 */
import { catNameSql, db } from "@/db";
import { t } from "@/i18n";
import { isIsoDate } from "@/lib/dates";
import { requireAccount } from "./accounts";
import { checkCategory } from "./categories";
import { UserError } from "./errors";

export type TxSource = "manual" | "income" | "bill" | "subscription" | "purchase" | "property" | "car" | "transfer" | "adjustment";

export const SOURCE_LABELS: Readonly<Record<TxSource, string>> = {
  get manual() {
    return t("Manual");
  },
  get income() {
    return t("Income");
  },
  get bill() {
    return t("Bill");
  },
  get subscription() {
    return t("Subscription");
  },
  get purchase() {
    return t("Investment");
  },
  get property() {
    return t("Property");
  },
  get car() {
    return t("Car");
  },
  get transfer() {
    return t("Transfer");
  },
  get adjustment() {
    return t("Correction");
  },
};

export type Transaction = {
  id: number;
  account_id: number;
  account_name: string;
  date: string;
  amount_cents: number;
  description: string;
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
  source: TxSource;
};

export async function listTransactions(filter: { accountId?: number; from?: string; to?: string; limit?: number; spendingOnly?: boolean } = {}): Promise<Transaction[]> {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.accountId) {
    where.push("t.account_id = ?");
    params.push(filter.accountId);
  }
  if (filter.from) {
    where.push("t.date >= ?");
    params.push(filter.from);
  }
  if (filter.to) {
    where.push("t.date <= ?");
    params.push(filter.to);
  }
  if (filter.spendingOnly) {
    where.push("t.amount_cents < 0 AND t.source NOT IN ('transfer', 'purchase', 'adjustment')");
  }
  params.push(filter.limit ?? 200);
  return await db()
    .prepare(
      `SELECT t.id, t.account_id, a.name AS account_name, t.date, t.amount_cents, t.description, t.category_id,
              ${catNameSql("c.key", "c.name")} AS category_name, c.color AS category_color, t.source
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       LEFT JOIN categories c ON c.id = t.category_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY t.date DESC, t.id DESC
       LIMIT ?`,
    )
    .all(...params) as Transaction[];
}

export async function insertTransaction(input: {
  accountId: number;
  date: string;
  amountCents: number;
  description: string;
  categoryId?: number | null;
  source: TxSource;
  transferGroup?: string | null;
}): Promise<number> {
  const res = await db()
    .prepare("INSERT INTO transactions (account_id, date, amount_cents, description, category_id, source, transfer_group) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(input.accountId, input.date, input.amountCents, input.description.trim(), input.categoryId ?? null, input.source, input.transferGroup ?? null);
  return Number(res.lastInsertRowid);
}

export async function addTransaction(input: { accountId: number; date: string; amountCents: number; description: string; categoryId: number | null; direction: "in" | "out" }): Promise<number> {
  await requireAccount(input.accountId);
  if (!isIsoDate(input.date)) {
    throw new UserError("Pick a date.");
  }
  if (!(input.amountCents > 0)) {
    throw new UserError("Enter an amount above zero.");
  }
  return await insertTransaction({
    accountId: input.accountId,
    date: input.date,
    amountCents: input.direction === "out" ? -input.amountCents : input.amountCents,
    description: input.description,
    categoryId: await checkCategory(input.categoryId),
    source: "manual",
  });
}

export async function addTransfer(input: { fromId: number; toId: number; amountCents: number; date: string; description: string }) {
  const from = await requireAccount(input.fromId);
  const to = await requireAccount(input.toId);
  if (from.id === to.id) {
    throw new UserError("Pick two different accounts.");
  }
  if (!(input.amountCents > 0)) {
    throw new UserError("Enter an amount above zero.");
  }
  if (!isIsoDate(input.date)) {
    throw new UserError("Pick a date.");
  }
  const group = randomUUID();
  const description = input.description.trim();
  await db().transaction(async () => {
    await insertTransaction({ accountId: from.id, date: input.date, amountCents: -input.amountCents, description: description || `To ${to.name}`, source: "transfer", transferGroup: group });
    await insertTransaction({ accountId: to.id, date: input.date, amountCents: input.amountCents, description: description || `From ${from.name}`, source: "transfer", transferGroup: group });
  })();
}

async function getTx(id: number) {
  const tx = await db().prepare("SELECT * FROM transactions WHERE id = ?").get(id) as { id: number; source: TxSource; transfer_group: string | null; amount_cents: number } | undefined;
  if (!tx) {
    throw new UserError("That transaction doesn't exist.");
  }
  return tx;
}

function ownedElsewhere(source: TxSource): UserError | null {
  if (source === "purchase") {
    return new UserError("This came from a purchase. Change or delete it on the Portfolio page.");
  }
  if (source === "property") {
    return new UserError("This came from a property cost. Change or delete it on the Property page.");
  }
  if (source === "car") {
    return new UserError("This came from a car cost. Change or delete it on the Car page.");
  }
  return null;
}

export async function updateTransaction(id: number, input: { date: string; amountCents: number; description: string; categoryId: number | null }) {
  const tx = await getTx(id);
  const elsewhere = ownedElsewhere(tx.source);
  if (elsewhere) {
    throw elsewhere;
  }
  if (tx.source === "transfer") {
    throw new UserError("Delete the transfer and add it again.");
  }
  if (!isIsoDate(input.date)) {
    throw new UserError("Pick a date.");
  }
  if (!(input.amountCents > 0)) {
    throw new UserError("Enter an amount above zero.");
  }
  const signed = tx.amount_cents < 0 ? -input.amountCents : input.amountCents;
  await db()
    .prepare("UPDATE transactions SET date = ?, amount_cents = ?, description = ?, category_id = ? WHERE id = ?")
    .run(input.date, signed, input.description.trim(), await checkCategory(input.categoryId), id);
}

export async function deleteTransaction(id: number) {
  const tx = await getTx(id);
  const elsewhere = ownedElsewhere(tx.source);
  if (elsewhere) {
    throw elsewhere;
  }
  await db().transaction(async () => {
    if (tx.source === "bill") {
      await db().prepare("DELETE FROM recurring_postings WHERE transaction_id = ?").run(id);
    }
    const where = tx.transfer_group ? "transfer_group = ?" : "id = ?";
    const key = tx.transfer_group ?? id;
    for (const table of ["recurring_postings", "costs", "purchases"]) {
      await db().prepare(`UPDATE ${table} SET transaction_id = NULL WHERE transaction_id IN (SELECT id FROM transactions WHERE ${where})`).run(key);
    }
    await db().prepare(`DELETE FROM transactions WHERE ${where}`).run(key);
  })();
}
