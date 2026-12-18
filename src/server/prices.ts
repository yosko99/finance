/**
 * Internal dependencies
 */
import { db, getSetting, isDemoData, setSetting } from "@/db";
import { addDays, currentMonth, parseIso, today } from "@/lib/dates";
import { UserError } from "./errors";
import { applyPrice, type Asset, snapshotPortfolio } from "./portfolio";

export type JobLog = { at: string; ok: boolean; message: string };

function log(job: string, ok: boolean, message: string): JobLog {
  const entry = { at: new Date().toISOString(), ok, message };
  setSetting(`job:${job}`, JSON.stringify(entry));
  return entry;
}

export function lastRun(job: string): JobLog | null {
  const raw = getSetting(`job:${job}`);
  return raw ? (JSON.parse(raw) as JobLog) : null;
}

async function getJson(url: string, headers: Record<string, string> = {}): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, { headers: { accept: "application/json", ...headers }, signal: AbortSignal.timeout(20000) });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}

async function eurRates(): Promise<Record<string, number>> {
  const cached = getSetting("fx:eur");
  if (cached) {
    const parsed = JSON.parse(cached) as { date: string; rates: Record<string, number> };
    if (parsed.date === today()) {
      return parsed.rates;
    }
  }
  const { status, body } = await getJson("https://api.frankfurter.dev/v1/latest?base=EUR");
  if (status !== 200 || typeof body !== "object" || !body || !("rates" in body)) {
    throw new Error(`Exchange rates unavailable (HTTP ${status})`);
  }
  const rates = { EUR: 1, ...(body as { rates: Record<string, number> }).rates };
  setSetting("fx:eur", JSON.stringify({ date: today(), rates }));
  return rates;
}

async function toEur(price: number, currency: string): Promise<number> {
  let cur = currency.toUpperCase();
  let value = price;
  if (cur === "GBX" || cur === "GBP_PENCE") {
    cur = "GBP";
    value = price / 100;
  }
  if (cur === "EUR") {
    return value;
  }
  const rates = await eurRates();
  const rate = rates[cur];
  if (!rate) {
    throw new Error(`No exchange rate for ${cur}`);
  }
  return value / rate;
}

function assetsBySource(source: Asset["price_source"]): Asset[] {
  return db().prepare("SELECT * FROM assets WHERE archived = 0 AND price_source = ?").all(source) as Asset[];
}

const DEMO_MESSAGE = "Demo data: prices are made up, nothing is fetched.";

export async function updateCryptoPrices(): Promise<JobLog> {
  if (isDemoData()) {
    return log("crypto", true, DEMO_MESSAGE);
  }
  const assets = assetsBySource("coingecko").filter((a) => a.coingecko_id);
  if (!assets.length) {
    return log("crypto", true, "No coins to update.");
  }
  try {
    const ids = [...new Set(assets.map((a) => a.coingecko_id))].join(",");
    const key = process.env.COINGECKO_KEY?.trim();
    const { status, body } = await getJson(
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=eur`,
      key ? { "x-cg-demo-api-key": key } : {},
    );
    if (status !== 200 || typeof body !== "object" || !body) {
      throw new Error(`CoinGecko answered HTTP ${status}`);
    }
    const prices = body as Record<string, { eur?: number }>;
    const date = today();
    let updated = 0;
    for (const a of assets) {
      const eur = prices[a.coingecko_id as string]?.eur;
      if (typeof eur === "number") {
        applyPrice(a.id, eur, eur, "EUR", date);
        updated++;
      }
    }
    snapshotPortfolio(date);
    return log("crypto", true, `Updated ${updated} of ${assets.length} coins.`);
  } catch (e) {
    return log("crypto", false, e instanceof Error ? e.message : String(e));
  }
}

export function marketstackUsage(): { month: string; used: number; limit: number } {
  const month = currentMonth();
  const used = Number(getSetting(`marketstack:${month}`) ?? 0);
  const limit = Number(process.env.MARKETSTACK_MONTHLY_LIMIT || 90);
  return { month, used, limit };
}

function countMarketstackCall() {
  const { month, used } = marketstackUsage();
  setSetting(`marketstack:${month}`, String(used + 1));
}

type EodBar = { symbol: string; exchange?: string; exchange_code?: string; date: string; close: number; price_currency?: string | null };

function marketstackError(body: unknown): string | null {
  if (!body || typeof body !== "object" || !("error" in body)) {
    return null;
  }
  const err = (body as { error: { code?: unknown; type?: unknown; message?: unknown; info?: unknown } }).error;
  return String(err.message ?? err.info ?? err.type ?? err.code ?? "unknown error");
}

export async function updateMarketstackPrices(): Promise<JobLog> {
  if (isDemoData()) {
    return log("marketstack", true, DEMO_MESSAGE);
  }
  const key = process.env.MARKETSTACK_KEY?.trim();
  const assets = assetsBySource("marketstack").filter((a) => a.symbol);
  if (!assets.length) {
    return log("marketstack", true, "No ETFs or stocks to update.");
  }
  if (!key) {
    return log("marketstack", false, "MARKETSTACK_KEY is not set in .env.local.");
  }
  setSetting("marketstack:last_attempt", today());
  const groups = new Map<string, Asset[]>();
  for (const a of assets) {
    const ex = a.exchange ?? "";
    groups.set(ex, [...(groups.get(ex) ?? []), a]);
  }
  const notes: string[] = [];
  let updated = 0;
  try {
    for (const [exchange, list] of groups) {
      const usage = marketstackUsage();
      if (usage.used >= usage.limit) {
        notes.push(`Monthly limit of ${usage.limit} requests reached.`);
        break;
      }
      const params = new URLSearchParams({ access_key: key, symbols: list.map((a) => a.symbol).join(",") });
      if (exchange) {
        params.set("exchange", exchange);
      }
      countMarketstackCall();
      const { status, body } = await getJson(`https://api.marketstack.com/v2/eod/latest?${params}`);
      const err = marketstackError(body);
      if (status !== 200 || err) {
        if (err && /valid symbol/i.test(err)) {
          const symbols = list.map((a) => a.symbol).join(", ");
          throw new Error(`Marketstack doesn't know ${symbols}${exchange ? ` on ${exchange}` : ""}. Listings outside the US need a suffix, e.g. ISDU.L for London.`);
        }
        throw new Error(`Marketstack: ${err ?? `HTTP ${status}`}`);
      }
      const bars = ((body as { data?: EodBar[] }).data ?? []).filter((b) => typeof b.close === "number");
      for (const a of list) {
        const bar = bars.find((b) => b.symbol?.toUpperCase() === a.symbol?.toUpperCase());
        if (!bar) {
          notes.push(`${a.symbol}${exchange ? ` on ${exchange}` : ""} not found`);
          continue;
        }
        const currency = bar.price_currency || a.price_currency || "EUR";
        const eur = await toEur(bar.close, currency);
        applyPrice(a.id, eur, bar.close, currency, bar.date.slice(0, 10));
        updated++;
      }
    }
    snapshotPortfolio(today());
    return log("marketstack", updated > 0 || !notes.length, [`Updated ${updated} of ${assets.length} ETFs/stocks.`, ...notes].join(" "));
  } catch (e) {
    return log("marketstack", false, e instanceof Error ? e.message : String(e));
  }
}

function previousWeekday(iso: string): string {
  let d = addDays(iso, -1);
  while ([0, 6].includes(parseIso(d).getDay())) {
    d = addDays(d, -1);
  }
  return d;
}

export async function catchUpPrices() {
  if (isDemoData()) {
    return;
  }
  const t = today();
  const crypto = assetsBySource("coingecko");
  if (crypto.some((a) => !a.price_date || a.price_date < t)) {
    await updateCryptoPrices();
  }
  const stocks = assetsBySource("marketstack");
  const expected = previousWeekday(t);
  const stale = stocks.some((a) => !a.price_date || a.price_date < expected);
  if (stale && process.env.MARKETSTACK_KEY && getSetting("marketstack:last_attempt") !== t) {
    await updateMarketstackPrices();
  }
}

export type CoinResult = { id: string; name: string; symbol: string; thumb: string | null; rank: number | null };

export async function searchCoins(query: string): Promise<CoinResult[]> {
  const q = query.trim();
  if (q.length < 2) {
    return [];
  }
  const key = process.env.COINGECKO_KEY?.trim();
  const { status, body } = await getJson(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}`, key ? { "x-cg-demo-api-key": key } : {});
  if (status !== 200 || !body || typeof body !== "object") {
    throw new UserError("CoinGecko search is unavailable right now.");
  }
  const coins = (body as { coins?: { id: string; name: string; symbol: string; thumb?: string; market_cap_rank?: number | null }[] }).coins ?? [];
  return coins.slice(0, 8).map((c) => ({ id: c.id, name: c.name, symbol: c.symbol.toUpperCase(), thumb: c.thumb ?? null, rank: c.market_cap_rank ?? null }));
}
