/**
 * External dependencies
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

/**
 * Internal dependencies
 */
import { migrations } from "./migrations";

export type DB = Database.Database;

const globalForDb = globalThis as unknown as { financeDb?: DB };

export function dbPath(): string {
  if (process.env.FINANCE_DB) {
    return path.resolve(process.env.FINANCE_DB);
  }
  return path.join(process.env.FINANCE_ROOT ?? process.cwd(), "data", "finance.db");
}

function open(): DB {
  const file = dbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

function migrate(db: DB) {
  const current = db.pragma("user_version", { simple: true }) as number;
  for (let i = current; i < migrations.length; i++) {
    db.transaction(() => {
      db.exec(migrations[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
}

let migrated = false;

export function db(): DB {
  if (!globalForDb.financeDb) {
    globalForDb.financeDb = open();
    migrated = true;
  }
  if (!migrated) {
    migrate(globalForDb.financeDb);
    migrated = true;
  }
  return globalForDb.financeDb;
}

export function getSetting(key: string): string | null {
  const row = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string) {
  db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}
