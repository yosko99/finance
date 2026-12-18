# Finance

A small personal finance app, everything entered by hand. Next.js 16 + SQLite, runs on your own computer.

## Setup

```bash
npm install
cp .env.example .env.local   # add MARKETSTACK_KEY
npm run dev                  # http://localhost:3100
```

`npm run build && npm start` for the production server. The cron jobs run inside the Next.js server process,
so keep it running (anything missed is caught up on the next start).

## How money moves

| What | When it changes the balance |
|---|---|
| Income (salary…) | Automatically on each payday |
| Subscriptions | Automatically on each charge date |
| Bills | Only when you press **Paid** (amount/date/account can be changed) |
| Budget spending | When you add it |
| Property / car costs | When you add them (or pick "Don't change a balance") |
| Portfolio purchases | When you add them (or "already owned") |

## Prices

- ETFs/stocks: Marketstack `v2/eod/latest`, one request per exchange, 23:30 Mon–Fri. Capped by `MARKETSTACK_MONTHLY_LIMIT` (default 90).
- Crypto and gold/silver: CoinGecko, 23:50 daily. Gold = PAX Gold, silver = Kinesis Silver (1 unit = 1 troy oz).
- Non-EUR prices are converted with Frankfurter (ECB rates).

## MCP

```bash
claude mcp add finance -- "$PWD/node_modules/.bin/tsx" --tsconfig "$PWD/tsconfig.json" "$PWD/mcp/server.ts"
```

Settings shows the exact config for Claude Desktop / Cursor. Read tools plus add-only write tools; set
`FINANCE_MCP_READONLY=1` to allow reading only.

## Data

One SQLite file, `data/finance.db` (or `FINANCE_DB`). Schema in `src/db/migrations.ts`: append a new string to
add a migration, never edit an old one.
