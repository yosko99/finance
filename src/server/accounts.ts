/**
 * Internal dependencies
 */
import { db } from "@/db";
import { labelled } from "@/i18n";
import { today } from "@/lib/dates";
import { UserError } from "./errors";

export type AccountType = "bank" | "cash" | "savings" | "card" | "other";

export const ACCOUNT_TYPES: { value: AccountType; readonly label: string }[] = [
  labelled("bank", "Bank account"),
  labelled("cash", "Cash"),
  labelled("savings", "Savings"),
  labelled("card", "Credit card"),
  labelled("other", "Other"),
];

export type Account = {
  id: number;
  name: string;
  type: AccountType;
  opening_balance_cents: number;
  archived: number;
  balance_cents: number;
  tx_count: number;
};

export async function listAccounts(opts: { includeArchived?: boolean } = {}): Promise<Account[]> {
  return await db()
    .prepare(
      `SELECT a.id, a.name, a.type, a.opening_balance_cents, a.archived,
              a.opening_balance_cents + coalesce(sum(t.amount_cents), 0) AS balance_cents,
              count(t.id) AS tx_count
       FROM accounts a LEFT JOIN transactions t ON t.account_id = a.id
       WHERE ? OR a.archived = 0
       GROUP BY a.id
       ORDER BY a.archived, a.id`,
    )
    .all(opts.includeArchived ? 1 : 0) as Account[];
}

export async function getAccount(id: number): Promise<Account | undefined> {
  return (await listAccounts({ includeArchived: true })).find((a) => a.id === id);
}

export async function requireAccount(id: number): Promise<Account> {
  const account = await getAccount(id);
  if (!account) {
    throw new UserError("That account doesn't exist.");
  }
  if (account.archived) {
    throw new UserError("{name} is archived.", { name: account.name });
  }
  return account;
}

export async function totalCashCents(): Promise<number> {
  return (await listAccounts()).reduce((sum, a) => sum + a.balance_cents, 0);
}

export async function createAccount(input: { name: string; type: AccountType; openingBalanceCents: number }): Promise<number> {
  const name = input.name.trim();
  if (!name) {
    throw new UserError("Give the account a name.");
  }
  const res = await db().prepare("INSERT INTO accounts (name, type, opening_balance_cents) VALUES (?, ?, ?)").run(name, input.type, input.openingBalanceCents);
  return Number(res.lastInsertRowid);
}

export async function updateAccount(id: number, input: { name: string; type: AccountType; archived: boolean }) {
  const name = input.name.trim();
  if (!name) {
    throw new UserError("Give the account a name.");
  }
  if (!await getAccount(id)) {
    throw new UserError("That account doesn't exist.");
  }
  await db().prepare("UPDATE accounts SET name = ?, type = ?, archived = ? WHERE id = ?").run(name, input.type, input.archived ? 1 : 0, id);
}

export async function deleteAccount(id: number) {
  const account = await getAccount(id);
  if (!account) {
    throw new UserError("That account doesn't exist.");
  }
  if (account.tx_count > 0) {
    throw new UserError("This account has transactions. Archive it instead.");
  }
  const used = await db().prepare("SELECT count(*) AS n FROM recurring WHERE account_id = ?").get(id) as { n: number };
  if (used.n > 0) {
    throw new UserError("Income, bills or subscriptions still use this account.");
  }
  await db().transaction(async () => {
    await db().prepare("UPDATE purchases SET account_id = NULL WHERE account_id = ?").run(id);
    await db().prepare("DELETE FROM accounts WHERE id = ?").run(id);
  })();
}

export async function correctBalance(id: number, targetCents: number, date = today()) {
  const account = await requireAccount(id);
  const diff = targetCents - account.balance_cents;
  if (diff === 0) {
    return;
  }
  await db()
    .prepare("INSERT INTO transactions (account_id, date, amount_cents, description, source) VALUES (?, ?, ?, ?, 'adjustment')")
    .run(id, date, diff, "Balance correction");
}
