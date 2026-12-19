/**
 * Internal dependencies
 */
import { db } from "@/db";
import { labelled } from "@/i18n";
import { isIsoDate, shiftMonth, today } from "@/lib/dates";
import { requireAccount } from "./accounts";
import { categoryIdByKey } from "./categories";
import { UserError } from "./errors";
import { insertTransaction } from "./transactions";

export type Owner = "property" | "vehicle";

export const PROPERTY_KINDS = [
  labelled("rent", "Rent"),
  labelled("mortgage", "Mortgage"),
  labelled("electricity", "Electricity"),
  labelled("water", "Water"),
  labelled("heating", "Heating"),
  labelled("gas", "Gas"),
  labelled("internet", "Internet & TV"),
  labelled("fees", "Building fees"),
  labelled("tax", "Property tax"),
  labelled("insurance", "Insurance"),
  labelled("repair", "Repairs"),
  labelled("furnishing", "Furnishing"),
  labelled("cleaning", "Cleaning"),
  labelled("other", "Other"),
  labelled("rent_income", "Rent received"),
] as const;

export const CAR_KINDS = [
  labelled("fuel", "Fuel / charging"),
  labelled("insurance", "Insurance"),
  labelled("casco", "Comprehensive cover"),
  labelled("vignette", "Vignette / tolls"),
  labelled("tires", "Tyres"),
  labelled("service", "Service"),
  labelled("repair", "Repairs"),
  labelled("inspection", "Inspection"),
  labelled("tax", "Road tax"),
  labelled("parking", "Parking"),
  labelled("wash", "Car wash"),
  labelled("fine", "Fines"),
  labelled("loan", "Loan / lease"),
  labelled("other", "Other"),
] as const;

export const USAGES = [
  labelled("home", "My home"),
  labelled("rented", "I rent it"),
  labelled("rental", "I rent it out"),
  labelled("other", "Other"),
] as const;

const UTILITY_KINDS = new Set(["electricity", "water", "heating", "gas", "internet"]);

export function kindLabel(owner: Owner, kind: string): string {
  const list: readonly { value: string; label: string }[] = owner === "property" ? PROPERTY_KINDS : CAR_KINDS;
  return list.find((k) => k.value === kind)?.label ?? kind;
}

export type Property = { id: number; name: string; usage: string; address: string | null; note: string | null; archived: number };
export type Vehicle = { id: number; name: string; make: string | null; model: string | null; year: number | null; plate: string | null; note: string | null; archived: number };

export async function listProperties(): Promise<Property[]> {
  return await db().prepare("SELECT * FROM properties WHERE archived = 0 ORDER BY id").all() as Property[];
}

export async function listVehicles(): Promise<Vehicle[]> {
  return await db().prepare("SELECT * FROM vehicles WHERE archived = 0 ORDER BY id").all() as Vehicle[];
}

export async function saveProperty(id: number | null, input: { name: string; usage: string; address: string | null; note: string | null }): Promise<number> {
  if (!input.name.trim()) {
    throw new UserError("Give the property a name.");
  }
  if (!USAGES.some((u) => u.value === input.usage)) {
    throw new UserError("Pick how you use it.");
  }
  if (id) {
    await db().prepare("UPDATE properties SET name = ?, usage = ?, address = ?, note = ? WHERE id = ?").run(input.name.trim(), input.usage, input.address, input.note, id);
    return id;
  }
  return Number((await db().prepare("INSERT INTO properties (name, usage, address, note) VALUES (?, ?, ?, ?)").run(input.name.trim(), input.usage, input.address, input.note)).lastInsertRowid);
}

export async function saveVehicle(id: number | null, input: { name: string; make: string | null; model: string | null; year: number | null; plate: string | null; note: string | null }): Promise<number> {
  if (!input.name.trim()) {
    throw new UserError("Give the car a name.");
  }
  const values = [input.name.trim(), input.make, input.model, input.year, input.plate, input.note];
  if (id) {
    await db().prepare("UPDATE vehicles SET name = ?, make = ?, model = ?, year = ?, plate = ?, note = ? WHERE id = ?").run(...values, id);
    return id;
  }
  return Number((await db().prepare("INSERT INTO vehicles (name, make, model, year, plate, note) VALUES (?, ?, ?, ?, ?, ?)").run(...values)).lastInsertRowid);
}

export async function archiveOwner(owner: Owner, id: number) {
  await db().prepare(`UPDATE ${owner === "property" ? "properties" : "vehicles"} SET archived = 1 WHERE id = ?`).run(id);
}

export type Cost = { id: number; kind: string; date: string; amount_cents: number; note: string | null; mileage: number | null; account_id: number | null; account_name: string | null };

export type CostInput = { kind: string; date: string; amountCents: number; note: string | null; mileage: number | null; accountId: number | null };

async function checkCost(owner: Owner, ownerId: number, input: CostInput) {
  const table = owner === "property" ? "properties" : "vehicles";
  const target = await db().prepare(`SELECT name FROM ${table} WHERE id = ?`).get(ownerId) as { name: string } | undefined;
  if (!target && owner === "property") {
    throw new UserError("That property doesn't exist.");
  }
  if (!target) {
    throw new UserError("That car doesn't exist.");
  }
  const kinds: readonly { value: string }[] = owner === "property" ? PROPERTY_KINDS : CAR_KINDS;
  if (!kinds.some((k) => k.value === input.kind)) {
    throw new UserError("Pick a type.");
  }
  if (!isIsoDate(input.date)) {
    throw new UserError("Pick a date.");
  }
  if (!(input.amountCents > 0)) {
    throw new UserError("Enter an amount above zero.");
  }
  if (input.accountId) {
    await requireAccount(input.accountId);
  }
  const income = input.kind === "rent_income";
  const categoryKey = income ? "other_income" : owner === "vehicle" ? "car" : UTILITY_KINDS.has(input.kind) ? "utilities" : "home";
  return {
    amountCents: income ? input.amountCents : -input.amountCents,
    description: `${target.name}: ${kindLabel(owner, input.kind)}${input.note ? ` · ${input.note}` : ""}`,
    categoryId: await categoryIdByKey(categoryKey),
    source: owner === "property" ? ("property" as const) : ("car" as const),
  };
}

export async function addCost(input: CostInput & { owner: Owner; ownerId: number }): Promise<number> {
  const tx = await checkCost(input.owner, input.ownerId, input);
  return await db().transaction(async () => {
    const txId = input.accountId ? await insertTransaction({ accountId: input.accountId, date: input.date, ...tx }) : null;
    const res = await db()
      .prepare(`INSERT INTO costs (${input.owner === "property" ? "property_id" : "vehicle_id"}, kind, date, amount_cents, note, mileage, transaction_id) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(input.ownerId, input.kind, input.date, input.amountCents, input.note, input.mileage, txId);
    return Number(res.lastInsertRowid);
  })();
}

export async function updateCost(id: number, input: CostInput) {
  const cost = await db().prepare("SELECT property_id, vehicle_id, transaction_id FROM costs WHERE id = ?").get(id) as { property_id: number | null; vehicle_id: number | null; transaction_id: number | null } | undefined;
  if (!cost) {
    throw new UserError("That cost doesn't exist.");
  }
  const owner: Owner = cost.property_id ? "property" : "vehicle";
  const tx = await checkCost(owner, (cost.property_id ?? cost.vehicle_id) as number, input);
  await db().transaction(async () => {
    let txId = cost.transaction_id;
    if (txId && input.accountId) {
      await db()
        .prepare("UPDATE transactions SET account_id = ?, date = ?, amount_cents = ?, description = ?, category_id = ? WHERE id = ?")
        .run(input.accountId, input.date, tx.amountCents, tx.description, tx.categoryId, txId);
    } else if (txId) {
      await db().prepare("DELETE FROM transactions WHERE id = ?").run(txId);
      txId = null;
    } else if (input.accountId) {
      txId = await insertTransaction({ accountId: input.accountId, date: input.date, ...tx });
    }
    await db()
      .prepare("UPDATE costs SET kind = ?, date = ?, amount_cents = ?, note = ?, mileage = ?, transaction_id = ? WHERE id = ?")
      .run(input.kind, input.date, input.amountCents, input.note, input.mileage, txId, id);
  })();
}

export async function deleteCost(id: number) {
  const cost = await db().prepare("SELECT transaction_id FROM costs WHERE id = ?").get(id) as { transaction_id: number | null } | undefined;
  if (!cost) {
    throw new UserError("That cost doesn't exist.");
  }
  await db().transaction(async () => {
    await db().prepare("DELETE FROM costs WHERE id = ?").run(id);
    if (cost.transaction_id) {
      await db().prepare("DELETE FROM transactions WHERE id = ?").run(cost.transaction_id);
    }
  })();
}

export async function costSummary(owner: Owner, ownerId: number) {
  const col = owner === "property" ? "property_id" : "vehicle_id";
  const t = today();
  const thisMonth = t.slice(0, 7);
  const year = t.slice(0, 4);
  const firstMonth = shiftMonth(thisMonth, -11);
  const rows = await db()
    .prepare(
      `SELECT c.id, c.kind, c.date, c.amount_cents, c.note, c.mileage, t.account_id, a.name AS account_name
       FROM costs c LEFT JOIN transactions t ON t.id = c.transaction_id LEFT JOIN accounts a ON a.id = t.account_id
       WHERE c.${col} = ? ORDER BY c.date DESC, c.id DESC`,
    )
    .all(ownerId) as Cost[];
  const spend = rows.filter((r) => r.kind !== "rent_income");
  const income = rows.filter((r) => r.kind === "rent_income");
  const sum = (list: Cost[]) => list.reduce((s, r) => s + r.amount_cents, 0);
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(firstMonth, i)).map((m) => ({
    month: m,
    spent_cents: sum(spend.filter((r) => r.date.startsWith(m))),
    income_cents: sum(income.filter((r) => r.date.startsWith(m))),
  }));
  const last12 = spend.filter((r) => r.date.slice(0, 7) >= firstMonth);
  const byKindMap = new Map<string, number>();
  for (const r of last12) {
    byKindMap.set(r.kind, (byKindMap.get(r.kind) ?? 0) + r.amount_cents);
  }
  const mileages = rows.filter((r) => r.mileage !== null).map((r) => r.mileage as number);
  return {
    this_month_cents: sum(spend.filter((r) => r.date.startsWith(thisMonth))),
    this_year_cents: sum(spend.filter((r) => r.date.startsWith(year))),
    income_year_cents: sum(income.filter((r) => r.date.startsWith(year))),
    avg_month_cents: Math.round(sum(last12) / 12),
    months,
    by_kind: [...byKindMap.entries()].map(([kind, cents]) => ({ kind, label: kindLabel(owner, kind), cents })).sort((a, b) => b.cents - a.cents),
    last_mileage: mileages.length ? Math.max(...mileages) : null,
    costs: rows,
  };
}

export type CostSummary = Awaited<ReturnType<typeof costSummary>>;
