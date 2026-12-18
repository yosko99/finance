/**
 * External dependencies
 */
import { randomUUID } from "node:crypto";

/**
 * Internal dependencies
 */
import { db } from "@/db";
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

export function listTransactions(filter: { accountId?: number; from?: string; to?: string; limit?: number; spendingOnly?: boolean } = {}): Transaction[] {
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
  return db()
    .prepare(
      `SELECT t.id, t.account_id, a.name AS account_name, t.date, t.amount_cents, t.description, t.category_id,
              cat_name(c.key, c.name) AS category_name, c.color AS category_color, t.source
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       LEFT JOIN categories c ON c.id = t.category_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY t.date DESC, t.id DESC
       LIMIT ?`,
    )
    .all(...params) as Transaction[];
}

export function insertTransaction(input: {
  accountId: number;
  date: string;
  amountCents: number;
  description: string;
  categoryId?: number | null;
  source: TxSource;
  transferGroup?: string | null;
}): number {
  const res = db()
    .prepare("INSERT INTO transactions (account_id, date, amount_cents, description, category_id, source, transfer_group) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(input.accountId, input.date, input.amountCents, input.description.trim(), input.categoryId ?? null, input.source, input.transferGroup ?? null);
  return Number(res.lastInsertRowid);
}

export function addTransaction(input: { accountId: number; date: string; amountCents: number; description: string; categoryId: number | null; direction: "in" | "out" }): number {
  requireAccount(input.accountId);
  if (!isIsoDate(input.date)) {
    throw new UserError("Pick a date.");
  }
  if (!(input.amountCents > 0)) {
    throw new UserError("Enter an amount above zero.");
  }
  return insertTransaction({
    accountId: input.accountId,
    date: input.date,
    amountCents: input.direction === "out" ? -input.amountCents : input.amountCents,
    description: input.description,
    categoryId: checkCategory(input.categoryId),
    source: "manual",
  });
}

export function addTransfer(input: { fromId: number; toId: number; amountCents: number; date: string; description: string }) {
  const from = requireAccount(input.fromId);
  const to = requireAccount(input.toId);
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
  db().transaction(() => {
    insertTransaction({ accountId: from.id, date: input.date, amountCents: -input.amountCents, description: description || `To ${to.name}`, source: "transfer", transferGroup: group });
    insertTransaction({ accountId: to.id, date: input.date, amountCents: input.amountCents, description: description || `From ${from.name}`, source: "transfer", transferGroup: group });
  })();
}

function getTx(id: number) {
  const tx = db().prepare("SELECT * FROM transactions WHERE id = ?").get(id) as { id: number; source: TxSource; transfer_group: string | null; amount_cents: number } | undefined;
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

export function updateTransaction(id: number, input: { date: string; amountCents: number; description: string; categoryId: number | null }) {
  const tx = getTx(id);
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
  db()
    .prepare("UPDATE transactions SET date = ?, amount_cents = ?, description = ?, category_id = ? WHERE id = ?")
    .run(input.date, signed, input.description.trim(), checkCategory(input.categoryId), id);
}

export function deleteTransaction(id: number) {
  const tx = getTx(id);
  const elsewhere = ownedElsewhere(tx.source);
  if (elsewhere) {
    throw elsewhere;
  }
  db().transaction(() => {
    if (tx.source === "bill") {
      db().prepare("DELETE FROM recurring_postings WHERE transaction_id = ?").run(id);
    }
    if (tx.transfer_group) {
      db().prepare("DELETE FROM transactions WHERE transfer_group = ?").run(tx.transfer_group);
    } else {
      db().prepare("DELETE FROM transactions WHERE id = ?").run(id);
    }
  })();
}
