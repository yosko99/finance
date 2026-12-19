/**
 * External dependencies
 */
import { type Client, createClient, type InValue, type ResultSet, type Transaction } from "@libsql/client";
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";

/**
 * Internal dependencies
 */
import { isLang, type Lang, setLanguageSource, t } from "@/i18n";
import { migrations } from "./migrations";

type Which = "real" | "demo";
type Executor = Client | Transaction;

export type RunResult = { lastInsertRowid: number; changes: number };

export type Statement = {
  get(...args: unknown[]): Promise<unknown>;
  all(...args: unknown[]): Promise<unknown[]>;
  run(...args: unknown[]): Promise<RunResult>;
};

export type DB = {
  prepare(sql: string): Statement;
  transaction<T>(fn: () => Promise<T>): () => Promise<T>;
};

type Settings = { demoMode: boolean; language: Lang; loadedAt: number };

const globalForDb = globalThis as unknown as { financeDbs?: { real?: Promise<Client>; demo?: Promise<Client>; settings?: Settings } };
const conns = (globalForDb.financeDbs ??= {});
const forced = new AsyncLocalStorage<Which>();
const inTransaction = new AsyncLocalStorage<{ which: Which; tx: Transaction }>();

const SETTINGS_TTL_MS = 10_000;

function root(): string {
  return process.env.FINANCE_ROOT ?? process.cwd();
}

function fileUrl(file: string): string {
  return `file:${path.resolve(root(), file)}`;
}

export function dbUrl(which: Which): string {
  if (which === "real") {
    if (process.env.FINANCE_DB) {
      console.log('her')
      return fileUrl(process.env.FINANCE_DB);
    }
    if (process.env.TURSO_DATABASE_URL) {
      return process.env.TURSO_DATABASE_URL;
    }
    if (process.env.VERCEL) {
      throw new Error("TURSO_DATABASE_URL is not set for this Vercel environment. Add it (and TURSO_AUTH_TOKEN) in the project's environment variables and redeploy.");
    }
    return fileUrl(path.join("data", "finance.db"));
  }
  if (process.env.TURSO_DEMO_DATABASE_URL) {
    return process.env.TURSO_DEMO_DATABASE_URL;
  }
  if (process.env.VERCEL) {
    return "file:/tmp/finance-demo.db";
  }
  return fileUrl(process.env.FINANCE_DEMO_DB || path.join("data", "demo.db"));
}

function authToken(which: Which): string | undefined {
  return (which === "demo" ? process.env.TURSO_DEMO_AUTH_TOKEN : undefined) || process.env.TURSO_AUTH_TOKEN || undefined;
}

function localFile(url: string): string | null {
  return url.startsWith("file:") ? url.slice("file:".length) : null;
}

export function describeDb(which: Which): string {
  const url = dbUrl(which);
  const file = localFile(url);
  return file ?? url.replace(/\?.*$/, "");
}

async function migrate(client: Client) {
  await client.execute("CREATE TABLE IF NOT EXISTS schema_version (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL)");
  const existing = await client.execute("SELECT version FROM schema_version WHERE id = 1");
  if (!existing.rows.length) {
    const legacy = await client.execute("PRAGMA user_version");
    const version = Number(legacy.rows[0]?.[0] ?? 0);
    await client.execute({ sql: "INSERT OR IGNORE INTO schema_version (id, version) VALUES (1, ?)", args: [version] });
  }
  for (let i = 0; i < migrations.length; i++) {
    const tx = await client.transaction("write");
    try {
      const row = await tx.execute("SELECT version FROM schema_version WHERE id = 1");
      if (Number(row.rows[0]?.[0] ?? 0) > i) {
        await tx.rollback();
        continue;
      }
      await tx.executeMultiple(migrations[i]);
      await tx.execute({ sql: "UPDATE schema_version SET version = ? WHERE id = 1", args: [i + 1] });
      await tx.commit();
    } catch (e) {
      await tx.rollback().catch(() => undefined);
      throw e;
    } finally {
      tx.close();
    }
  }
}

async function open(which: Which): Promise<Client> {
  const url = dbUrl(which);
  const file = localFile(url);
  if (file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }
  const client = createClient({ url, authToken: authToken(which) });
  if (file) {
    await client.execute("PRAGMA journal_mode = WAL");
  }
  await migrate(client);
  return client;
}

function connection(which: Which): Promise<Client> {
  let conn = conns[which];
  if (!conn) {
    conn = open(which);
    conn.catch(() => {
      if (conns[which] === conn) {
        conns[which] = undefined;
      }
    });
    conns[which] = conn;
  }
  return conn;
}

function demoSupported(): boolean {
  return process.env.FINANCE_MCP !== "1";
}

export async function refreshSettings(force = false): Promise<Settings> {
  const cached = conns.settings;
  if (cached && !force && Date.now() - cached.loadedAt < SETTINGS_TTL_MS) {
    return cached;
  }
  if (!demoSupported()) {
    conns.settings = { demoMode: false, language: "en", loadedAt: Date.now() };
    return conns.settings;
  }
  const client = await connection("real");
  const rs = await client.execute("SELECT key, value FROM settings WHERE key IN ('demo_mode', 'language')");
  const values = new Map(rs.rows.map((r) => [String(r[0]), String(r[1])]));
  const lang = values.get("language");
  conns.settings = { demoMode: values.get("demo_mode") === "1", language: isLang(lang) ? lang : "en", loadedAt: Date.now() };
  return conns.settings;
}

export function demoModeOn(): boolean {
  return demoSupported() && (conns.settings?.demoMode ?? false);
}

async function upsertRealSetting(key: string, value: string) {
  const client = await connection("real");
  await client.execute({ sql: "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", args: [key, value] });
}

export async function setDemoMode(on: boolean) {
  await upsertRealSetting("demo_mode", on ? "1" : "0");
  await refreshSettings(true);
}

export function language(): Lang {
  if (!demoSupported()) {
    return "en";
  }
  return conns.settings?.language ?? "en";
}

export async function setLanguage(lang: Lang) {
  await upsertRealSetting("language", lang);
  await refreshSettings(true);
}

setLanguageSource(language);

const BUILT_IN_CATEGORIES: Record<string, string> = {
  salary: "Salary",
  other_income: "Other income",
  groceries: "Groceries",
  eating_out: "Eating out",
  home: "Home",
  utilities: "Utilities",
  car: "Car",
  transport: "Transport",
  subscriptions: "Subscriptions",
  health: "Health",
  shopping: "Shopping",
  fun: "Entertainment",
  travel: "Travel",
  other: "Other",
};

export function categoryName(key: string | null, name: string): string {
  return key && BUILT_IN_CATEGORIES[key] === name ? t(name) : name;
}

const sqlText = (s: string) => `'${s.replace(/'/g, "''")}'`;

export function catNameSql(keyCol: string, nameCol: string): string {
  const cases = Object.entries(BUILT_IN_CATEGORIES)
    .map(([key, name]) => [key, name, t(name)])
    .filter(([, name, translated]) => translated !== name)
    .map(([key, name, translated]) => `WHEN ${keyCol} = ${sqlText(key)} AND ${nameCol} = ${sqlText(name)} THEN ${sqlText(translated)}`);
  return cases.length ? `(CASE ${cases.join(" ")} ELSE ${nameCol} END)` : nameCol;
}

async function currentWhich(): Promise<Which> {
  const pinned = forced.getStore();
  if (pinned) {
    return pinned;
  }
  if (!demoSupported()) {
    return "real";
  }
  return (await refreshSettings()).demoMode ? "demo" : "real";
}

async function executor(): Promise<Executor> {
  const which = await currentWhich();
  const active = inTransaction.getStore();
  if (active && active.which === which) {
    return active.tx;
  }
  return connection(which);
}

function toArgs(args: unknown[]): InValue[] {
  return args.map((a) => (a === undefined ? null : (a as InValue)));
}

function toObjects(rs: ResultSet): Record<string, unknown>[] {
  return rs.rows.map((row) => {
    const out: Record<string, unknown> = {};
    rs.columns.forEach((col, i) => {
      out[col] = row[i];
    });
    return out;
  });
}

function statement(sql: string): Statement {
  return {
    async get(...args) {
      const rs = await (await executor()).execute({ sql, args: toArgs(args) });
      return toObjects(rs)[0];
    },
    async all(...args) {
      const rs = await (await executor()).execute({ sql, args: toArgs(args) });
      return toObjects(rs);
    },
    async run(...args) {
      const rs = await (await executor()).execute({ sql, args: toArgs(args) });
      return { lastInsertRowid: Number(rs.lastInsertRowid ?? 0), changes: rs.rowsAffected };
    },
  };
}

function transaction<T>(fn: () => Promise<T>): () => Promise<T> {
  return async () => {
    const which = await currentWhich();
    const active = inTransaction.getStore();
    if (active && active.which === which) {
      return fn();
    }
    const tx = await (await connection(which)).transaction("write");
    try {
      const out = await inTransaction.run({ which, tx }, fn);
      await tx.commit();
      return out;
    } catch (e) {
      await tx.rollback().catch(() => undefined);
      throw e;
    } finally {
      tx.close();
    }
  };
}

const handle: DB = { prepare: statement, transaction };

export function db(): DB {
  return handle;
}

export function withRealDb<T>(fn: () => T): T {
  return forced.run("real", fn);
}

export function withDemoDb<T>(fn: () => T): T {
  return forced.run("demo", fn);
}

export async function deleteDemoDb() {
  if (dbUrl("demo") === dbUrl("real")) {
    throw new Error("The demo database is the same as the real one; refusing to delete it.");
  }
  const file = localFile(dbUrl("demo"));
  const pending = conns.demo;
  conns.demo = undefined;
  if (file) {
    if (pending) {
      (await pending.catch(() => null))?.close();
    }
    for (const f of [file, `${file}-wal`, `${file}-shm`]) {
      fs.rmSync(f, { force: true });
    }
    return;
  }
  const client = createClient({ url: dbUrl("demo"), authToken: authToken("demo") });
  try {
    const tables = await client.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_litestream%'");
    await client.batch(tables.rows.map((r) => `DROP TABLE IF EXISTS "${String(r[0])}"`), "write");
  } finally {
    client.close();
  }
  if (pending) {
    (await pending.catch(() => null))?.close();
  }
}

export async function getSetting(key: string): Promise<string | null> {
  const row = (await db().prepare("SELECT value FROM settings WHERE key = ?").get(key)) as { value: string } | undefined;
  return row ? row.value : null;
}

export async function setSetting(key: string, value: string) {
  await db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

export async function isDemoData(): Promise<boolean> {
  return (await getSetting("demo")) === "1";
}
