/**
 * Internal dependencies
 */
import { db, deleteDemoDb, setSetting, withDemoDb } from "@/db";
import { addDays, addMonths, currentMonth, monthRange, shiftMonth, today } from "@/lib/dates";
import { createAccount } from "./accounts";
import { categoryIdByKey } from "./categories";
import { addCost, saveProperty, saveVehicle } from "./costs";
import { setNetWorthTarget } from "./dashboard";
import { addPurchase, applyPrice, createAsset } from "./portfolio";
import { billOccurrences, createRecurring, markBillPaid, postDueRecurring } from "./recurring";
import { saveReminder } from "./reminders";
import { addTransaction, addTransfer } from "./transactions";

const MONTHS = 6;

function random(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function cat(key: string): Promise<number | null> {
  return await categoryIdByKey(key);
}

function dayOf(month: string, day: number): string {
  const { to } = monthRange(month);
  const d = `${month}-${String(day).padStart(2, "0")}`;
  return d > to ? to : d;
}

export async function isDemoSeeded(): Promise<boolean> {
  return await withDemoDb(async () => (await db().prepare("SELECT value FROM settings WHERE key = 'demo'").get() as { value: string } | undefined)?.value === "1");
}

export async function ensureDemoData() {
  if (!await isDemoSeeded()) {
    await resetDemoData();
  }
  await withDemoDb(() => postDueRecurring());
}

export async function resetDemoData() {
  await deleteDemoDb();
  await withDemoDb(() => db().transaction(() => seed())());
}

async function seed() {
  const rnd = random(20261218);
  const between = (min: number, max: number) => Math.round((min + rnd() * (max - min)) * 100);
  const t = today();
  const start = addMonths(t, -MONTHS);
  const firstMonth = shiftMonth(currentMonth(), -MONTHS);

  await setSetting("demo", "1");
  await setNetWorthTarget(2000000);

  const everyday = await createAccount({ name: "Everyday account", type: "bank", openingBalanceCents: 240000 });
  const savings = await createAccount({ name: "Savings", type: "savings", openingBalanceCents: 800000 });
  const wallet = await createAccount({ name: "Wallet", type: "cash", openingBalanceCents: 15000 });
  const card = await createAccount({ name: "Credit card", type: "card", openingBalanceCents: 0 });

  await createRecurring("income", { name: "Salary", amountCents: 320000, accountId: everyday, categoryId: await cat("salary"), frequency: "monthly", startDate: dayOf(firstMonth, 25), endDate: null, note: null });
  await createRecurring("income", { name: "Freelance design work", amountCents: 60000, accountId: everyday, categoryId: await cat("other_income"), frequency: "quarterly", startDate: dayOf(firstMonth, 12), endDate: null, note: null });

  const subs: [string, number, string, number][] = [
    ["Netflix", 1399, "monthly", 3],
    ["Spotify", 1099, "monthly", 8],
    ["Gym membership", 3900, "monthly", 1],
    ["Cloud storage", 299, "monthly", 17],
    ["Amazon Prime", 8990, "yearly", 20],
  ];
  for (const [name, cents, frequency, day] of subs) {
    await createRecurring("subscription", { name, amountCents: cents, accountId: name === "Gym membership" ? everyday : card, categoryId: await cat("subscriptions"), frequency: frequency as "monthly" | "yearly", startDate: dayOf(firstMonth, day), endDate: null, note: null });
  }

  const bills: [string, number, string, string, number][] = [
    ["Rent", 95000, "home", "monthly", 1],
    ["Electricity", 6500, "utilities", "monthly", 10],
    ["Internet", 2999, "utilities", "monthly", 15],
    ["Phone", 1999, "utilities", "monthly", 22],
    ["Home insurance", 18000, "home", "quarterly", 5],
  ];
  for (const [name, cents, category, frequency, day] of bills) {
    await createRecurring("bill", { name, amountCents: cents, accountId: everyday, categoryId: await cat(category), frequency: frequency as "monthly" | "quarterly", startDate: dayOf(firstMonth, day), endDate: null, note: null });
  }
  const lastWeek = addDays(t, -7);
  for (const b of await billOccurrences({ from: start, to: t })) {
    if (b.due_date > lastWeek) {
      continue;
    }
    const amount = b.bill.name === "Electricity" ? between(48, 92) : null;
    await markBillPaid(b.bill.id, b.due_date, { amountCents: amount, paidOn: b.due_date, accountId: null });
  }

  const spend: { key: string; names: string[]; min: number; max: number; perWeek: number; accounts: number[] }[] = [
    { key: "groceries", names: ["Lidl", "Billa", "Kaufland", "Farmers market"], min: 18, max: 95, perWeek: 2.5, accounts: [everyday, card, wallet] },
    { key: "eating_out", names: ["Pizza place", "Sushi bar", "Coffee", "Lunch with Ana", "Burger joint"], min: 6, max: 48, perWeek: 1.5, accounts: [card, wallet] },
    { key: "transport", names: ["Metro card", "Taxi", "Train ticket"], min: 3, max: 35, perWeek: 0.8, accounts: [everyday, wallet] },
    { key: "shopping", names: ["Clothes", "Bookshop", "Electronics", "Home goods"], min: 15, max: 140, perWeek: 0.5, accounts: [card] },
    { key: "health", names: ["Pharmacy", "Dentist"], min: 8, max: 120, perWeek: 0.2, accounts: [everyday] },
    { key: "fun", names: ["Cinema", "Concert tickets", "Bowling"], min: 10, max: 75, perWeek: 0.4, accounts: [card] },
  ];
  for (let d = start; d <= t; d = addDays(d, 1)) {
    for (const s of spend) {
      if (rnd() < s.perWeek / 7) {
        await addTransaction({
          accountId: s.accounts[Math.floor(rnd() * s.accounts.length)],
          date: d,
          amountCents: between(s.min, s.max),
          description: s.names[Math.floor(rnd() * s.names.length)],
          categoryId: await cat(s.key),
          direction: "out",
        });
      }
    }
  }
  await addTransaction({ accountId: card, date: addDays(t, -48), amountCents: 42000, description: "Weekend in Vienna", categoryId: await cat("travel"), direction: "out" });
  await addTransaction({ accountId: everyday, date: addDays(t, -20), amountCents: 2500, description: "Birthday present", categoryId: null, direction: "out" });

  for (let i = 0; i <= MONTHS; i++) {
    const m = shiftMonth(firstMonth, i);
    const transferDay = dayOf(m, 26);
    if (transferDay >= start && transferDay <= t) {
      await addTransfer({ fromId: everyday, toId: savings, amountCents: 30000, date: transferDay, description: "Monthly savings" });
    }
    const payDay = dayOf(m, 28);
    if (payDay >= start && payDay <= t) {
      const balance = (await db().prepare("SELECT coalesce(sum(amount_cents), 0) AS c FROM transactions WHERE account_id = ? AND date <= ?").get(card, payDay) as { c: number }).c;
      if (balance < 0) {
        await addTransfer({ fromId: everyday, toId: card, amountCents: -balance, date: payDay, description: "Credit card payment" });
      }
    }
    for (const day of [5, 20]) {
      const atm = dayOf(m, day);
      if (atm >= start && atm <= t) {
        await addTransfer({ fromId: everyday, toId: wallet, amountCents: 20000, date: atm, description: "Cash withdrawal" });
      }
    }
  }

  const flat = await saveProperty(null, { name: "Flat on Oak Street", usage: "rented", address: "12 Oak Street, apt 4", note: null });
  await addCost({ owner: "property", ownerId: flat, kind: "repair", date: addDays(t, -64), amountCents: 18500, note: "Leaking tap", mileage: null, accountId: everyday });
  await addCost({ owner: "property", ownerId: flat, kind: "furnishing", date: addDays(t, -110), amountCents: 34900, note: "Desk and chair", mileage: null, accountId: card });
  await addCost({ owner: "property", ownerId: flat, kind: "cleaning", date: addDays(t, -15), amountCents: 6000, note: "Deep clean", mileage: null, accountId: wallet });
  await saveReminder(null, "property", flat, { kind: "fees", title: "Building fees", dueDate: addDays(t, 9), everyMonths: 3, remindDaysBefore: 14, amountCents: 9000, note: null });
  await saveReminder(null, "property", flat, { kind: "tax", title: null, dueDate: addDays(t, 75), everyMonths: 12, remindDaysBefore: 30, amountCents: 21000, note: null });

  const car = await saveVehicle(null, { name: "Family car", make: "Skoda", model: "Octavia", year: 2019, plate: "CA 1234 AB", note: null });
  let km = 84200;
  for (let d = addDays(start, 3); d <= t; d = addDays(d, 9 + Math.floor(rnd() * 5))) {
    km += 380 + Math.floor(rnd() * 260);
    await addCost({ owner: "vehicle", ownerId: car, kind: "fuel", date: d, amountCents: between(52, 78), note: null, mileage: km, accountId: card });
  }
  await addCost({ owner: "vehicle", ownerId: car, kind: "service", date: addDays(t, -95), amountCents: 32000, note: "Oil and filters", mileage: 86100, accountId: everyday });
  await addCost({ owner: "vehicle", ownerId: car, kind: "vignette", date: addDays(t, -150), amountCents: 4900, note: "Annual vignette", mileage: null, accountId: card });
  await addCost({ owner: "vehicle", ownerId: car, kind: "parking", date: addDays(t, -6), amountCents: 800, note: null, mileage: null, accountId: wallet });
  await saveReminder(null, "vehicle", car, { kind: "inspection", title: null, dueDate: addDays(t, -3), everyMonths: 12, remindDaysBefore: 21, amountCents: 6000, note: null });
  await saveReminder(null, "vehicle", car, { kind: "insurance", title: "Car insurance", dueDate: addDays(t, 40), everyMonths: 12, remindDaysBefore: 30, amountCents: 42000, note: null });
  await saveReminder(null, "vehicle", car, { kind: "tires", title: "Swap to summer tyres", dueDate: addDays(t, 110), everyMonths: 6, remindDaysBefore: 14, amountCents: 5000, note: null });

  const assets = [
    { input: { name: "Vanguard FTSE All-World", type: "etf" as const, symbol: "VWCE", exchange: "XETR", coingeckoId: null, priceSource: "marketstack" as const, manualPriceEur: null }, from: 118, drift: 0.0004, vol: 0.008, buys: { every: 30, eur: 200 } },
    { input: { name: "Bitcoin", type: "crypto" as const, symbol: "BTC", exchange: null, coingeckoId: "bitcoin", priceSource: "coingecko" as const, manualPriceEur: null }, from: 82000, drift: 0.0002, vol: 0.022, buys: { every: 75, eur: 300 } },
    { input: { name: "Gold", type: "metal" as const, symbol: "XAU", exchange: null, coingeckoId: "pax-gold", priceSource: "coingecko" as const, manualPriceEur: null }, from: 2450, drift: 0.0002, vol: 0.006, buys: { every: 120, eur: 600 } },
  ];
  const priceStmt = db().prepare("INSERT INTO price_history (asset_id, date, price_eur) VALUES (?, ?, ?) ON CONFLICT(asset_id, date) DO UPDATE SET price_eur = excluded.price_eur");
  const series: { id: number; prices: Map<string, number> }[] = [];
  for (const a of assets) {
    const id = await createAsset(a.input);
    const prices = new Map<string, number>();
    let p = a.from;
    let n = 0;
    for (let d = start; d <= t; d = addDays(d, 1), n++) {
      p *= 1 + a.drift + (rnd() - 0.5) * 2 * a.vol;
      const price = Number(p.toFixed(a.from > 1000 ? 2 : 4));
      prices.set(d, price);
      if (n % a.buys.every === 2) {
        await addPurchase({ assetId: id, date: d, quantity: Number((a.buys.eur / price).toFixed(6)), unitPriceEur: price, feeCents: a.input.type === "etf" ? 100 : 0, accountId: everyday, note: null });
      }
    }
    for (const [d, price] of prices) {
      if (d < t) {
        await priceStmt.run(id, d, price);
      }
    }
    const yesterday = prices.get(addDays(t, -1));
    if (yesterday) {
      await applyPrice(id, yesterday, yesterday, "EUR", addDays(t, -1));
    }
    await applyPrice(id, prices.get(t) as number, prices.get(t) as number, "EUR", t);
    series.push({ id, prices });
  }
  const purchases = await db().prepare("SELECT asset_id, date, quantity, total_cents FROM purchases ORDER BY date").all() as { asset_id: number; date: string; quantity: number; total_cents: number }[];
  const snapshotStmt = db().prepare("INSERT INTO portfolio_snapshots (date, value_cents, cost_cents) VALUES (?, ?, ?) ON CONFLICT(date) DO UPDATE SET value_cents = excluded.value_cents, cost_cents = excluded.cost_cents");
  for (let d = start; d <= t; d = addDays(d, 1)) {
    let value = 0;
    let cost = 0;
    for (const p of purchases) {
      if (p.date <= d) {
        const price = series.find((s) => s.id === p.asset_id)?.prices.get(d) ?? 0;
        value += Math.round(p.quantity * price * 100);
        cost += p.total_cents;
      }
    }
    if (cost > 0) {
      await snapshotStmt.run(d, value, cost);
    }
  }
}
