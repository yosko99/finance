/**
 * Internal dependencies
 */
import { db } from "@/db";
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

export function listCategories(kind?: "expense" | "income"): Category[] {
  const rows = db().prepare("SELECT *, cat_name(key, name) AS name FROM categories WHERE archived = 0 ORDER BY kind, cat_name(key, name)").all() as Category[];
  return kind ? rows.filter((c) => c.kind === kind) : rows;
}

export function categoryIdByKey(key: string): number | null {
  const row = db().prepare("SELECT id FROM categories WHERE key = ?").get(key) as { id: number } | undefined;
  return row ? row.id : null;
}

export function checkCategory(id: number | null | undefined): number | null {
  if (!id) {
    return null;
  }
  const row = db().prepare("SELECT id FROM categories WHERE id = ?").get(id);
  if (!row) {
    throw new UserError("That category doesn't exist.");
  }
  return id;
}

const COLORS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"];

export function createCategory(input: { name: string; kind: "expense" | "income"; monthlyBudgetCents: number | null }): number {
  const name = input.name.trim();
  if (!name) {
    throw new UserError("Give the category a name.");
  }
  const count = (db().prepare("SELECT count(*) AS n FROM categories").get() as { n: number }).n;
  const res = db()
    .prepare("INSERT INTO categories (name, kind, monthly_budget_cents, color) VALUES (?, ?, ?, ?)")
    .run(name, input.kind, input.monthlyBudgetCents, COLORS[count % COLORS.length]);
  return Number(res.lastInsertRowid);
}

export function updateCategory(id: number, input: { name: string; monthlyBudgetCents: number | null }) {
  const name = input.name.trim();
  if (!name) {
    throw new UserError("Give the category a name.");
  }
  checkCategory(id);
  db().prepare("UPDATE categories SET name = ?, monthly_budget_cents = ? WHERE id = ?").run(name, input.monthlyBudgetCents, id);
}

export function archiveCategory(id: number) {
  const row = db().prepare("SELECT key FROM categories WHERE id = ?").get(id) as { key: string | null } | undefined;
  if (!row) {
    throw new UserError("That category doesn't exist.");
  }
  if (row.key) {
    throw new UserError("Built-in categories can't be removed, but you can rename them.");
  }
  db().prepare("UPDATE categories SET archived = 1 WHERE id = ?").run(id);
}
