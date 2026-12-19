/**
 * Internal dependencies
 */
import { demoModeOn, refreshSettings, withDemoDb, withRealDb } from "@/db";
import { snapshotPortfolio } from "./portfolio";
import { catchUpPrices, updateCryptoPrices, updateMarketstackPrices } from "./prices";
import { postDueRecurring } from "./recurring";

export const JOBS = ["recurring", "prices-stocks", "prices-crypto"] as const;

export type Job = (typeof JOBS)[number];

export function isJob(value: string): value is Job {
  return (JOBS as readonly string[]).includes(value);
}

async function runRecurring(): Promise<string> {
  const n = await withRealDb(() => postDueRecurring());
  if ((await refreshSettings(true)).demoMode) {
    await withDemoDb(() => postDueRecurring());
  }
  return `posted ${n} income/subscription entries`;
}

export async function runJob(job: Job): Promise<string> {
  if (job === "recurring") {
    const posted = await runRecurring();
    await withRealDb(() => catchUpPrices());
    return posted;
  }
  if (job === "prices-stocks") {
    return (await withRealDb(() => updateMarketstackPrices())).message;
  }
  return withRealDb(async () => {
    const log = await updateCryptoPrices();
    await snapshotPortfolio();
    return log.message;
  });
}

const postedOn = new Set<string>();

export async function postDueRecurringOnce(day: string) {
  const key = `${demoModeOn() ? "demo" : "real"}:${day}`;
  if (postedOn.has(key)) {
    return;
  }
  await postDueRecurring();
  postedOn.add(key);
}
