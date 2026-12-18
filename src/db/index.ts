/**
 * External dependencies
 */
import Database from "better-sqlite3";
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";

/**
 * Internal dependencies
 */
import { migrations } from "./migrations";

export type DB = Database.Database;

type Which = "real" | "demo";

const globalForDb = globalThis as unknown as { financeDbs?: { real?: DB; demo?: DB; demoMode?: boolean } };
const conns = (globalForDb.financeDbs ??= {});
const migrated = new Set<DB>();
const forced = new AsyncLocalStorage<Which>();

function root(): string {
  return process.env.FINANCE_ROOT ?? process.cwd();
}

export function dbPath(): string {
  if (process.env.FINANCE_DB) {
    return path.resolve(process.env.FINANCE_DB);
  }
  return path.join(root(), "data", "finance.db");
}

export function demoDbPath(): string {
  if (process.env.FINANCE_DEMO_DB) {
    return path.resolve(process.env.FINANCE_DEMO_DB);
  }
  return path.join(root(), "data", "demo.db");
}

function open(file: string): DB {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const conn = new Database(file);
  conn.pragma("journal_mode = WAL");
  conn.pragma("busy_timeout = 5000");
  conn.pragma("foreign_keys = ON");
  return conn;
}

function migrate(conn: DB) {
  const current = conn.pragma("user_version", { simple: true }) as number;
  for (let i = current; i < migrations.length; i++) {
    conn.transaction(() => {
      conn.exec(migrations[i]);
      conn.pragma(`user_version = ${i + 1}`);
    })();
  }
}

function connection(which: Which): DB {
  let conn = conns[which];
  if (!conn) {
    conn = open(which === "real" ? dbPath() : demoDbPath());
    conns[which] = conn;
  }
  if (!migrated.has(conn)) {
    migrate(conn);
    migrated.add(conn);
  }
  return conn;
}

function demoSupported(): boolean {
  return process.env.FINANCE_MCP !== "1";
}

export function demoModeOn(): boolean {
  if (!demoSupported()) {
    return false;
  }
  if (conns.demoMode === undefined) {
    const row = connection("real").prepare("SELECT value FROM settings WHERE key = 'demo_mode'").get() as { value: string } | undefined;
    conns.demoMode = row?.value === "1";
  }
  return conns.demoMode;
}

export function setDemoMode(on: boolean) {
  connection("real")
    .prepare("INSERT INTO settings (key, value) VALUES ('demo_mode', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(on ? "1" : "0");
  conns.demoMode = on;
}

export function db(): DB {
  const which = forced.getStore() ?? (demoModeOn() ? "demo" : "real");
  return connection(which);
}

export function withRealDb<T>(fn: () => T): T {
  return forced.run("real", fn);
}

export function withDemoDb<T>(fn: () => T): T {
  return forced.run("demo", fn);
}

export function deleteDemoDb() {
  const conn = conns.demo;
  if (conn) {
    conn.close();
    migrated.delete(conn);
    conns.demo = undefined;
  }
  const file = demoDbPath();
  if (file === dbPath()) {
    throw new Error("The demo database path is the same as the real one; refusing to delete it.");
  }
  for (const f of [file, `${file}-wal`, `${file}-shm`]) {
    fs.rmSync(f, { force: true });
  }
}

export function getSetting(key: string): string | null {
  const row = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string) {
  db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

export function isDemoData(): boolean {
  return getSetting("demo") === "1";
}
