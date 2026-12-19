# Finance

A small personal finance app, everything entered by hand. Next.js 16 + SQLite (libSQL / Turso), hosted on
Vercel and locked with passkeys, or run on your own computer.

## Run locally

```bash
npm install
cp .env.example .env.local   # add MARKETSTACK_KEY; AUTH_DISABLED=1 skips sign-in on this computer
npm run dev                  # http://localhost:3100
```

Without `TURSO_DATABASE_URL` the app uses the local file `data/finance.db`. With it, it uses the same Turso
database as the hosted site.

## Host on Vercel

1. **Turso database** (free plan: 5 GB, 500M row reads, 10M row writes a month). Create it in Frankfurt to
   sit next to Vercel's `fra1` region (see `vercel.json`). To bring your local data along, checkpoint the file
   and import it:
   ```bash
   sqlite3 data/finance.db "PRAGMA wal_checkpoint(TRUNCATE);"
   turso db import data/finance.db
   turso db tokens create finance
   ```
2. **Vercel project** from this repo, with these environment variables (see `.env.example`):
   `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `AUTH_SECRET` (32+ random characters), `AUTH_SETUP_CODE`,
   `CRON_SECRET`, `APP_TIMEZONE` (e.g. `Europe/Sofia`; servers run on UTC and `TZ` is reserved),
   `MARKETSTACK_KEY`, optionally `AUTH_HOST` (your domain) and `COINGECKO_KEY`.
3. **First passkey:** open the site on your phone, enter the setup code and confirm with Face ID. Add more
   devices later from Settings → Sign-in while signed in. Rotating `AUTH_SECRET` signs every device out.

## Scheduled jobs (Vercel Cron)

`vercel.json` calls `/api/cron/<job>` with `Authorization: Bearer $CRON_SECRET`. On the Hobby plan each job
runs once a day, at some point within the scheduled hour (times are UTC):

| Job | Schedule (UTC) | What |
|---|---|---|
| `recurring` | 03:00 daily | Post due income/subscriptions, then catch up stale prices |
| `prices-stocks` | 19:00 Mon–Fri | Marketstack end-of-day prices |
| `prices-crypto` | 20:00 daily | CoinGecko prices, then a portfolio snapshot |

Due income and subscriptions are also posted when you open the app. Run a job by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-app.vercel.app/api/cron/recurring
```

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

- ETFs/stocks: Marketstack `v2/eod/latest`, one request per exchange per run. Capped by `MARKETSTACK_MONTHLY_LIMIT` (default 90).
- Crypto and gold/silver: CoinGecko. Gold = PAX Gold, silver = Kinesis Silver (1 unit = 1 troy oz).
- Non-EUR prices are converted with Frankfurter (ECB rates).

## MCP

Runs on your computer and reads `.env.local`, so with the Turso variables set there it sees the hosted data.

```bash
claude mcp add finance -- "$PWD/node_modules/.bin/tsx" --tsconfig "$PWD/tsconfig.json" "$PWD/mcp/server.ts"
```

Read tools plus add-only write tools; set `FINANCE_MCP_READONLY=1` to allow reading only.

## Data

Turso (`TURSO_DATABASE_URL`) or a local SQLite file, `data/finance.db` (`FINANCE_DB` forces a file). Schema in
`src/db/migrations.ts`: append a new string to add a migration, never edit an old one. The applied version is
kept in the `schema_version` table.
