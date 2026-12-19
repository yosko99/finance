export const migrations: string[] = [
  `
  CREATE TABLE accounts (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'bank' CHECK (type IN ('bank', 'cash', 'savings', 'card', 'other')),
    opening_balance_cents INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE categories (
    id INTEGER PRIMARY KEY,
    key TEXT UNIQUE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
    monthly_budget_cents INTEGER,
    color TEXT NOT NULL DEFAULT 'chart-8',
    archived INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE transactions (
    id INTEGER PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'income', 'bill', 'subscription', 'purchase', 'property', 'car', 'transfer', 'adjustment')),
    transfer_group TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX transactions_account_date ON transactions(account_id, date);
  CREATE INDEX transactions_date ON transactions(date);

  CREATE TABLE recurring (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('income', 'bill', 'subscription')),
    name TEXT NOT NULL,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    frequency TEXT NOT NULL CHECK (frequency IN ('once', 'weekly', 'monthly', 'quarterly', 'yearly')),
    start_date TEXT NOT NULL,
    end_date TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE recurring_postings (
    id INTEGER PRIMARY KEY,
    recurring_id INTEGER NOT NULL REFERENCES recurring(id) ON DELETE CASCADE,
    due_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('posted', 'paid', 'skipped')),
    amount_cents INTEGER NOT NULL,
    transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (recurring_id, due_date)
  );

  CREATE TABLE properties (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    usage TEXT NOT NULL DEFAULT 'home' CHECK (usage IN ('home', 'rented', 'rental', 'other')),
    address TEXT,
    note TEXT,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE vehicles (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    make TEXT,
    model TEXT,
    year INTEGER,
    plate TEXT,
    note TEXT,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE costs (
    id INTEGER PRIMARY KEY,
    property_id INTEGER REFERENCES properties(id) ON DELETE CASCADE,
    vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    date TEXT NOT NULL,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    note TEXT,
    mileage INTEGER,
    transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK ((property_id IS NULL) <> (vehicle_id IS NULL))
  );
  CREATE INDEX costs_property ON costs(property_id, date);
  CREATE INDEX costs_vehicle ON costs(vehicle_id, date);

  CREATE TABLE assets (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('etf', 'stock', 'crypto', 'metal', 'other')),
    symbol TEXT,
    exchange TEXT,
    coingecko_id TEXT,
    price_source TEXT NOT NULL CHECK (price_source IN ('marketstack', 'coingecko', 'manual')),
    price_eur REAL,
    price_native REAL,
    price_currency TEXT,
    price_date TEXT,
    prev_price_eur REAL,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE purchases (
    id INTEGER PRIMARY KEY,
    asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    quantity REAL NOT NULL CHECK (quantity > 0),
    unit_price_eur REAL NOT NULL CHECK (unit_price_eur >= 0),
    fee_cents INTEGER NOT NULL DEFAULT 0,
    total_cents INTEGER NOT NULL,
    account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
    transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX purchases_asset ON purchases(asset_id, date);

  CREATE TABLE price_history (
    asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    price_eur REAL NOT NULL,
    PRIMARY KEY (asset_id, date)
  );

  CREATE TABLE portfolio_snapshots (
    date TEXT PRIMARY KEY,
    value_cents INTEGER NOT NULL,
    cost_cents INTEGER NOT NULL
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  INSERT INTO categories (key, name, kind, color) VALUES
    ('salary', 'Salary', 'income', 'chart-3'),
    ('other_income', 'Other income', 'income', 'chart-6'),
    ('groceries', 'Groceries', 'expense', 'chart-1'),
    ('eating_out', 'Eating out', 'expense', 'chart-5'),
    ('home', 'Home', 'expense', 'chart-2'),
    ('utilities', 'Utilities', 'expense', 'chart-6'),
    ('car', 'Car', 'expense', 'chart-4'),
    ('transport', 'Transport', 'expense', 'chart-7'),
    ('subscriptions', 'Subscriptions', 'expense', 'chart-2'),
    ('health', 'Health', 'expense', 'chart-3'),
    ('shopping', 'Shopping', 'expense', 'chart-7'),
    ('fun', 'Entertainment', 'expense', 'chart-5'),
    ('travel', 'Travel', 'expense', 'chart-4'),
    ('other', 'Other', 'expense', 'chart-8');
  `,
  `
  CREATE TABLE reminders (
    id INTEGER PRIMARY KEY,
    property_id INTEGER REFERENCES properties(id) ON DELETE CASCADE,
    vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    title TEXT,
    due_date TEXT NOT NULL,
    every_months INTEGER CHECK (every_months IS NULL OR every_months BETWEEN 1 AND 120),
    remind_days_before INTEGER NOT NULL DEFAULT 14 CHECK (remind_days_before BETWEEN 0 AND 90),
    amount_cents INTEGER CHECK (amount_cents IS NULL OR amount_cents > 0),
    note TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    last_done TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK ((property_id IS NULL) <> (vehicle_id IS NULL))
  );
  CREATE INDEX reminders_vehicle ON reminders(vehicle_id, due_date);
  CREATE INDEX reminders_property ON reminders(property_id, due_date);
  `,
  `
  CREATE TABLE passkeys (
    id TEXT PRIMARY KEY,
    public_key TEXT NOT NULL,
    counter INTEGER NOT NULL DEFAULT 0,
    transports TEXT,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_used TEXT
  );
  `,
];
