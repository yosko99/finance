/**
 * Internal dependencies
 */
import { db } from "@/db";
import { labelled } from "@/i18n";
import { isIsoDate, today } from "@/lib/dates";
import { formatQuantity } from "@/lib/money";
import { requireAccount } from "./accounts";
import { UserError } from "./errors";
import { insertTransaction } from "./transactions";

export type AssetType = "etf" | "stock" | "crypto" | "metal" | "other";
export type PriceSource = "marketstack" | "coingecko" | "manual";

export const ASSET_TYPES: { value: AssetType; readonly label: string }[] = [
  labelled("etf", "ETF"),
  labelled("stock", "Stock"),
  labelled("crypto", "Crypto"),
  labelled("metal", "Gold / silver"),
  labelled("other", "Other"),
];

export type Asset = {
  id: number;
  name: string;
  type: AssetType;
  symbol: string | null;
  exchange: string | null;
  coingecko_id: string | null;
  price_source: PriceSource;
  price_eur: number | null;
  price_native: number | null;
  price_currency: string | null;
  price_date: string | null;
  prev_price_eur: number | null;
  archived: number;
};

export type Holding = Asset & {
  quantity: number;
  cost_cents: number;
  purchases: number;
  avg_price_eur: number | null;
  value_cents: number | null;
  pnl_cents: number | null;
  pnl_pct: number | null;
  day_change_cents: number | null;
  day_change_pct: number | null;
};

export type AssetInput = {
  name: string;
  type: AssetType;
  symbol: string | null;
  exchange: string | null;
  coingeckoId: string | null;
  priceSource: PriceSource;
  manualPriceEur: number | null;
};

export async function listAssets(): Promise<Asset[]> {
  return await db().prepare("SELECT * FROM assets WHERE archived = 0 ORDER BY name").all() as Asset[];
}

export async function getAsset(id: number): Promise<Asset> {
  const asset = await db().prepare("SELECT * FROM assets WHERE id = ?").get(id) as Asset | undefined;
  if (!asset) {
    throw new UserError("That asset doesn't exist.");
  }
  return asset;
}

function validateAsset(input: AssetInput) {
  if (!input.name.trim()) {
    throw new UserError("Give the asset a name.");
  }
  if (input.priceSource === "marketstack" && !input.symbol?.trim()) {
    throw new UserError("Enter the ticker symbol, e.g. VWCE.");
  }
  if (input.priceSource === "coingecko" && !input.coingeckoId?.trim()) {
    throw new UserError("Pick the coin from the search.");
  }
}

export async function createAsset(input: AssetInput): Promise<number> {
  validateAsset(input);
  const res = await db()
    .prepare("INSERT INTO assets (name, type, symbol, exchange, coingecko_id, price_source) VALUES (?, ?, ?, ?, ?, ?)")
    .run(input.name.trim(), input.type, input.symbol?.trim().toUpperCase() || null, input.exchange?.trim().toUpperCase() || null, input.coingeckoId?.trim() || null, input.priceSource);
  const id = Number(res.lastInsertRowid);
  if (input.manualPriceEur !== null && input.manualPriceEur >= 0) {
    await applyPrice(id, input.manualPriceEur, input.manualPriceEur, "EUR", today());
  }
  return id;
}

export async function updateAsset(id: number, input: AssetInput) {
  await getAsset(id);
  validateAsset(input);
  await db()
    .prepare("UPDATE assets SET name = ?, type = ?, symbol = ?, exchange = ?, coingecko_id = ?, price_source = ? WHERE id = ?")
    .run(input.name.trim(), input.type, input.symbol?.trim().toUpperCase() || null, input.exchange?.trim().toUpperCase() || null, input.coingeckoId?.trim() || null, input.priceSource, id);
  if (input.manualPriceEur !== null && input.manualPriceEur >= 0) {
    await applyPrice(id, input.manualPriceEur, input.manualPriceEur, "EUR", today());
  }
}

export async function deleteAsset(id: number) {
  await getAsset(id);
  const n = (await db().prepare("SELECT count(*) AS n FROM purchases WHERE asset_id = ?").get(id) as { n: number }).n;
  if (n > 0) {
    await db().prepare("UPDATE assets SET archived = 1 WHERE id = ?").run(id);
    return;
  }
  await db().transaction(async () => {
    await db().prepare("DELETE FROM price_history WHERE asset_id = ?").run(id);
    await db().prepare("DELETE FROM assets WHERE id = ?").run(id);
  })();
}

export async function applyPrice(assetId: number, priceEur: number, priceNative: number, currency: string, date: string) {
  const asset = await getAsset(assetId);
  const prev = asset.price_date && asset.price_date < date ? asset.price_eur : asset.prev_price_eur;
  await db().transaction(async () => {
    await db()
      .prepare("UPDATE assets SET price_eur = ?, price_native = ?, price_currency = ?, price_date = ?, prev_price_eur = ? WHERE id = ?")
      .run(priceEur, priceNative, currency, date, prev, assetId);
    await db()
      .prepare("INSERT INTO price_history (asset_id, date, price_eur) VALUES (?, ?, ?) ON CONFLICT(asset_id, date) DO UPDATE SET price_eur = excluded.price_eur")
      .run(assetId, date, priceEur);
  })();
}

export type Purchase = {
  id: number;
  asset_id: number;
  asset_name: string;
  date: string;
  quantity: number;
  unit_price_eur: number;
  fee_cents: number;
  total_cents: number;
  account_id: number | null;
  account_name: string | null;
  note: string | null;
};

export async function listPurchases(assetId?: number, limit = 200): Promise<Purchase[]> {
  return await db()
    .prepare(
      `SELECT p.id, p.asset_id, s.name AS asset_name, p.date, p.quantity, p.unit_price_eur, p.fee_cents, p.total_cents, p.account_id, a.name AS account_name, p.note
       FROM purchases p JOIN assets s ON s.id = p.asset_id LEFT JOIN accounts a ON a.id = p.account_id
       WHERE ? IS NULL OR p.asset_id = ?
       ORDER BY p.date DESC, p.id DESC LIMIT ?`,
    )
    .all(assetId ?? null, assetId ?? null, limit) as Purchase[];
}

export type PurchaseInput = { assetId: number; date: string; quantity: number; unitPriceEur: number; feeCents: number; accountId: number | null; note: string | null };

async function checkPurchase(input: PurchaseInput): Promise<{ asset: Asset; total: number }> {
  const asset = await getAsset(input.assetId);
  if (!isIsoDate(input.date)) {
    throw new UserError("Pick a date.");
  }
  if (!(input.quantity > 0)) {
    throw new UserError("Enter a quantity above zero.");
  }
  if (!(input.unitPriceEur >= 0)) {
    throw new UserError("Enter the price you paid.");
  }
  if (input.feeCents < 0) {
    throw new UserError("The fee can't be negative.");
  }
  if (input.accountId) {
    await requireAccount(input.accountId);
  }
  return { asset, total: Math.round(input.quantity * input.unitPriceEur * 100) + input.feeCents };
}

function purchaseDescription(asset: Asset, quantity: number): string {
  return `Buy ${formatQuantity(quantity)} ${asset.symbol ?? asset.name}`;
}

export async function addPurchase(input: PurchaseInput): Promise<number> {
  const { asset, total } = await checkPurchase(input);
  if (asset.archived) {
    throw new UserError("That asset is archived.");
  }
  return await db().transaction(async () => {
    const txId = input.accountId
      ? await insertTransaction({
          accountId: input.accountId,
          date: input.date,
          amountCents: -total,
          description: purchaseDescription(asset, input.quantity),
          source: "purchase",
        })
      : null;
    const res = await db()
      .prepare("INSERT INTO purchases (asset_id, date, quantity, unit_price_eur, fee_cents, total_cents, account_id, transaction_id, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(asset.id, input.date, input.quantity, input.unitPriceEur, input.feeCents, total, input.accountId, txId, input.note);
    if (asset.price_eur === null) {
      await applyPrice(asset.id, input.unitPriceEur, input.unitPriceEur, "EUR", input.date);
    }
    return Number(res.lastInsertRowid);
  })();
}

export async function updatePurchase(id: number, input: PurchaseInput) {
  const old = await db().prepare("SELECT asset_id, transaction_id FROM purchases WHERE id = ?").get(id) as { asset_id: number; transaction_id: number | null } | undefined;
  if (!old) {
    throw new UserError("That purchase doesn't exist.");
  }
  const { asset, total } = await checkPurchase(input);
  if (asset.archived && asset.id !== old.asset_id) {
    throw new UserError("That asset is archived.");
  }
  const description = purchaseDescription(asset, input.quantity);
  await db().transaction(async () => {
    let txId = old.transaction_id;
    if (txId && input.accountId) {
      await db().prepare("UPDATE transactions SET account_id = ?, date = ?, amount_cents = ?, description = ? WHERE id = ?").run(input.accountId, input.date, -total, description, txId);
    } else if (txId) {
      await db().prepare("DELETE FROM transactions WHERE id = ?").run(txId);
      txId = null;
    } else if (input.accountId) {
      txId = await insertTransaction({ accountId: input.accountId, date: input.date, amountCents: -total, description, source: "purchase" });
    }
    await db()
      .prepare("UPDATE purchases SET asset_id = ?, date = ?, quantity = ?, unit_price_eur = ?, fee_cents = ?, total_cents = ?, account_id = ?, transaction_id = ?, note = ? WHERE id = ?")
      .run(asset.id, input.date, input.quantity, input.unitPriceEur, input.feeCents, total, input.accountId, txId, input.note, id);
  })();
}

export async function deletePurchase(id: number) {
  const p = await db().prepare("SELECT transaction_id FROM purchases WHERE id = ?").get(id) as { transaction_id: number | null } | undefined;
  if (!p) {
    throw new UserError("That purchase doesn't exist.");
  }
  await db().transaction(async () => {
    await db().prepare("DELETE FROM purchases WHERE id = ?").run(id);
    if (p.transaction_id) {
      await db().prepare("DELETE FROM transactions WHERE id = ?").run(p.transaction_id);
    }
  })();
}

export async function holdings(): Promise<Holding[]> {
  const sums = await db()
    .prepare("SELECT asset_id, sum(quantity) AS quantity, sum(total_cents) AS cost_cents, count(*) AS n FROM purchases GROUP BY asset_id")
    .all() as { asset_id: number; quantity: number; cost_cents: number; n: number }[];
  const byAsset = new Map(sums.map((s) => [s.asset_id, s]));
  return (await listAssets())
    .map((a) => {
      const s = byAsset.get(a.id);
      const quantity = s?.quantity ?? 0;
      const cost = s?.cost_cents ?? 0;
      const value = a.price_eur !== null ? Math.round(quantity * a.price_eur * 100) : null;
      const pnl = value !== null ? value - cost : null;
      const dayChange = a.price_eur !== null && a.prev_price_eur !== null ? Math.round(quantity * (a.price_eur - a.prev_price_eur) * 100) : null;
      return {
        ...a,
        quantity,
        cost_cents: cost,
        purchases: s?.n ?? 0,
        avg_price_eur: quantity > 0 ? cost / 100 / quantity : null,
        value_cents: value,
        pnl_cents: pnl,
        pnl_pct: pnl !== null && cost > 0 ? (pnl / cost) * 100 : null,
        day_change_cents: dayChange,
        day_change_pct: a.price_eur !== null && a.prev_price_eur ? ((a.price_eur - a.prev_price_eur) / a.prev_price_eur) * 100 : null,
      };
    })
    .sort((a, b) => (b.value_cents ?? 0) - (a.value_cents ?? 0));
}

export async function portfolioTotals(given?: Holding[]) {
  const list = given ?? (await holdings());
  const value = list.reduce((s, h) => s + (h.value_cents ?? 0), 0);
  const cost = list.reduce((s, h) => s + h.cost_cents, 0);
  const day = list.reduce((s, h) => s + (h.day_change_cents ?? 0), 0);
  const prevValue = value - day;
  return {
    value_cents: value,
    cost_cents: cost,
    pnl_cents: value - cost,
    pnl_pct: cost > 0 ? ((value - cost) / cost) * 100 : null,
    day_change_cents: day,
    day_change_pct: prevValue > 0 ? (day / prevValue) * 100 : null,
  };
}

export async function snapshotPortfolio(date = today()) {
  const totals = await portfolioTotals();
  await db()
    .prepare("INSERT INTO portfolio_snapshots (date, value_cents, cost_cents) VALUES (?, ?, ?) ON CONFLICT(date) DO UPDATE SET value_cents = excluded.value_cents, cost_cents = excluded.cost_cents")
    .run(date, totals.value_cents, totals.cost_cents);
}

export async function portfolioHistory(days = 365) {
  return (await db()
    .prepare("SELECT date, value_cents, cost_cents FROM portfolio_snapshots ORDER BY date DESC LIMIT ?")
    .all(days))
    .reverse() as { date: string; value_cents: number; cost_cents: number }[];
}
