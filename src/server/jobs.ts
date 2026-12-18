/**
 * External dependencies
 */
import { Cron } from "croner";

/**
 * Internal dependencies
 */
import { snapshotPortfolio } from "./portfolio";
import { catchUpPrices, updateCryptoPrices, updateMarketstackPrices } from "./prices";
import { postDueRecurring } from "./recurring";

const globalForJobs = globalThis as unknown as { financeJobs?: Cron[] };

function runRecurring() {
  try {
    const n = postDueRecurring();
    if (n > 0) {
      console.log(`[jobs] posted ${n} income/subscription entries`);
    }
  } catch (e) {
    console.error("[jobs] recurring failed", e);
  }
}

export function startJobs() {
  if (globalForJobs.financeJobs) {
    return;
  }
  const opts = { protect: true, catch: (e: unknown) => console.error("[jobs]", e) };
  globalForJobs.financeJobs = [
    new Cron("1 0 * * *", { ...opts, name: "recurring-midnight" }, runRecurring),
    new Cron("7 * * * *", { ...opts, name: "recurring-hourly" }, runRecurring),
    new Cron("30 23 * * 1-5", { ...opts, name: "prices-marketstack" }, async () => {
      console.log("[jobs] marketstack:", (await updateMarketstackPrices()).message);
    }),
    new Cron("50 23 * * *", { ...opts, name: "prices-crypto" }, async () => {
      console.log("[jobs] crypto:", (await updateCryptoPrices()).message);
      snapshotPortfolio();
    }),
  ];
  runRecurring();
  catchUpPrices().catch((e) => console.error("[jobs] price catch-up failed", e));
  console.log("[jobs] scheduled: recurring hourly, ETF prices 23:30 Mon–Fri, crypto 23:50 daily");
}
