/**
 * Internal dependencies
 */
import { catNameSql, db } from "@/db";
import { UserError } from "./errors";

export type Category = {
  id: number;
  key: string | null;
  name: string;
  kind: "expense" | "income";
  monthly_budget_cents: number | null;
  color: string;
  archived: number;
};

export async function listCategories(kind?: "expense" | "income"): Promise<Category[]> {
  const rows = await db().prepare(`SELECT *, ${catNameSql("key", "name")} AS name FROM categories WHERE archived = 0 ORDER BY kind, ${catNameSql("key", "name")}`).all() as Category[];
  return kind ? rows.filter((c) => c.kind === kind) : rows;
}

export async function categoryIdByKey(key: string): Promise<number | null> {
  const row = await db().prepare("SELECT id FROM categories WHERE key = ?").get(key) as { id: number } | undefined;
  return row ? row.id : null;
}

export async function checkCategory(id: number | null | undefined): Promise<number | null> {
  if (!id) {
    return null;
  }
  const row = await db().prepare("SELECT id FROM categories WHERE id = ?").get(id);
  if (!row) {
    throw new UserError("That category doesn't exist.");
  }
  return id;
}

const COLORS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"];

export async function createCategory(input: { name: string; kind: "expense" | "income"; monthlyBudgetCents: number | null }): Promise<number> {
  const name = input.name.trim();
  if (!name) {
    throw new UserError("Give the category a name.");
  }
  const count = (await db().prepare("SELECT count(*) AS n FROM categories").get() as { n: number }).n;
  const res = await db()
    .prepare("INSERT INTO categories (name, kind, monthly_budget_cents, color) VALUES (?, ?, ?, ?)")
    .run(name, input.kind, input.monthlyBudgetCents, COLORS[count % COLORS.length]);
  return Number(res.lastInsertRowid);
}

export async function updateCategory(id: number, input: { name: string; monthlyBudgetCents: number | null }) {
  const name = input.name.trim();
  if (!name) {
    throw new UserError("Give the category a name.");
  }
  await checkCategory(id);
  await db().prepare("UPDATE categories SET name = ?, monthly_budget_cents = ? WHERE id = ?").run(name, input.monthlyBudgetCents, id);
}

export async function archiveCategory(id: number) {
  const row = await db().prepare("SELECT key FROM categories WHERE id = ?").get(id) as { key: string | null } | undefined;
  if (!row) {
    throw new UserError("That category doesn't exist.");
  }
  if (row.key) {
    throw new UserError("Built-in categories can't be removed, but you can rename them.");
  }
  await db().prepare("UPDATE categories SET archived = 1 WHERE id = ?").run(id);
}
