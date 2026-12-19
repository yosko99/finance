"use server";

/**
 * External dependencies
 */
import { revalidatePath } from "next/cache";

/**
 * Internal dependencies
 */
import { refreshSettings, setDemoMode, setLanguage } from "@/db";
import { isLang, t, tp } from "@/i18n";
import { requireSession } from "@/server/auth/passkeys";
import { ensureDemoData, resetDemoData } from "@/server/demo";
import { parseAmountToCents, parseDecimal } from "@/lib/money";
import { type AccountType, correctBalance, createAccount, deleteAccount, updateAccount } from "@/server/accounts";
import { archiveCategory, createCategory, updateCategory } from "@/server/categories";
import { addCost, archiveOwner, type CostInput, deleteCost, type Owner, saveProperty, saveVehicle, updateCost } from "@/server/costs";
import { setNetWorthTarget } from "@/server/dashboard";
import { errorMessage, UserError } from "@/server/errors";
import { addPurchase, type AssetInput, type AssetType, createAsset, deleteAsset, deletePurchase, type PriceSource, type PurchaseInput, updateAsset, updatePurchase } from "@/server/portfolio";
import { type CoinResult, searchCoins, updateCryptoPrices, updateMarketstackPrices } from "@/server/prices";
import { completeReminder, deleteReminder, saveReminder } from "@/server/reminders";
import {
  createRecurring,
  deleteRecurring,
  markBillPaid,
  postDueRecurring,
  type RecurringInput,
  type RecurringKind,
  setRecurringActive,
  skipBill,
  undoBill,
  updateRecurring,
} from "@/server/recurring";
import { addTransaction, addTransfer, deleteTransaction, updateTransaction } from "@/server/transactions";
import { formatDate, type Frequency } from "@/lib/dates";

export type ActionResult = { ok: true; message?: string } | { error: string };

async function run(fn: () => unknown | Promise<unknown>): Promise<ActionResult> {
  try {
    await refreshSettings();
    await requireSession();
    const out = await fn();
    revalidatePath("/", "layout");
    return typeof out === "string" ? { ok: true, message: out } : { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

function str(fd: FormData, name: string): string {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim() : "";
}

function opt(fd: FormData, name: string): string | null {
  return str(fd, name) || null;
}

function idOf(fd: FormData, name: string): number | null {
  const n = Number(str(fd, name));
  return Number.isInteger(n) && n > 0 ? n : null;
}

function cents(fd: FormData, name: string, missing: "amount" | "balance" = "amount"): number {
  const c = parseAmountToCents(str(fd, name));
  if (c === null && missing === "balance") {
    throw new UserError("Enter the real balance.");
  }
  if (c === null) {
    throw new UserError("Enter an amount.");
  }
  return c;
}

function optCents(fd: FormData, name: string): number | null {
  const raw = str(fd, name);
  if (!raw) {
    return null;
  }
  const c = parseAmountToCents(raw);
  if (c === null) {
    throw new UserError("Check the amounts: use numbers like 12.50.");
  }
  return c;
}

function requireId(fd: FormData, name: string, message: string): number {
  const id = idOf(fd, name);
  if (!id) {
    throw new UserError(message);
  }
  return id;
}

export async function saveAccountAction(id: number | null, fd: FormData) {
  return run(async () => {
    const type = (str(fd, "type") || "bank") as AccountType;
    if (id) {
      await updateAccount(id, { name: str(fd, "name"), type, archived: fd.get("archived") === "on" });
    } else {
      await createAccount({ name: str(fd, "name"), type, openingBalanceCents: optCents(fd, "balance") ?? 0 });
    }
  });
}

export async function deleteAccountAction(id: number) {
  return run(() => deleteAccount(id));
}

export async function correctBalanceAction(id: number, fd: FormData) {
  return run(() => correctBalance(id, cents(fd, "balance", "balance"), opt(fd, "date") ?? undefined));
}

export async function addTransactionAction(fd: FormData) {
  return run(async () => {
    const kind = str(fd, "kind");
    if (kind === "transfer") {
      await addTransfer({
        fromId: requireId(fd, "account_id", t("Pick the account the money leaves.")),
        toId: requireId(fd, "to_account_id", t("Pick the account the money goes to.")),
        amountCents: cents(fd, "amount"),
        date: str(fd, "date"),
        description: str(fd, "description"),
      });
      return;
    }
    await addTransaction({
      accountId: requireId(fd, "account_id", t("Pick an account.")),
      date: str(fd, "date"),
      amountCents: cents(fd, "amount"),
      description: str(fd, "description"),
      categoryId: idOf(fd, "category_id"),
      direction: kind === "in" ? "in" : "out",
    });
  });
}

export async function updateTransactionAction(id: number, fd: FormData) {
  return run(() => updateTransaction(id, { date: str(fd, "date"), amountCents: cents(fd, "amount"), description: str(fd, "description"), categoryId: idOf(fd, "category_id") }));
}

export async function deleteTransactionAction(id: number) {
  return run(() => deleteTransaction(id));
}

function recurringInput(fd: FormData): RecurringInput {
  return {
    name: str(fd, "name"),
    amountCents: cents(fd, "amount"),
    accountId: requireId(fd, "account_id", t("Pick an account.")),
    categoryId: idOf(fd, "category_id"),
    frequency: (str(fd, "frequency") || "monthly") as Frequency,
    startDate: str(fd, "start_date"),
    endDate: opt(fd, "end_date"),
    note: opt(fd, "note"),
  };
}

export async function saveRecurringAction(kind: RecurringKind, id: number | null, fd: FormData) {
  return run(async () => {
    if (id) {
      await updateRecurring(id, recurringInput(fd));
    } else {
      await createRecurring(kind, recurringInput(fd));
    }
  });
}

export async function setRecurringActiveAction(id: number, active: boolean) {
  return run(() => setRecurringActive(id, active));
}

export async function deleteRecurringAction(id: number) {
  return run(() => deleteRecurring(id));
}

export async function markBillPaidAction(billId: number, dueDate: string, fd?: FormData) {
  return run(() =>
    markBillPaid(billId, dueDate, fd ? { amountCents: optCents(fd, "amount"), paidOn: opt(fd, "date"), accountId: idOf(fd, "account_id") } : {}),
  );
}

export async function skipBillAction(billId: number, dueDate: string) {
  return run(() => skipBill(billId, dueDate));
}

export async function undoBillAction(billId: number, dueDate: string) {
  return run(() => undoBill(billId, dueDate));
}

export async function runRecurringAction() {
  return run(async () => {
    const n = await postDueRecurring();
    return n ? tp("Added {n} entry.", "Added {n} entries.", n) : t("Nothing was due.");
  });
}

export async function saveCategoryAction(id: number | null, fd: FormData) {
  return run(async () => {
    if (id) {
      await updateCategory(id, { name: str(fd, "name"), monthlyBudgetCents: optCents(fd, "budget") });
    } else {
      await createCategory({ name: str(fd, "name"), kind: str(fd, "kind") === "income" ? "income" : "expense", monthlyBudgetCents: optCents(fd, "budget") });
    }
  });
}

export async function archiveCategoryAction(id: number) {
  return run(() => archiveCategory(id));
}

export async function savePropertyAction(id: number | null, fd: FormData) {
  return run(async () => {
    await saveProperty(id, { name: str(fd, "name"), usage: str(fd, "usage") || "home", address: opt(fd, "address"), note: opt(fd, "note") });
  });
}

export async function saveVehicleAction(id: number | null, fd: FormData) {
  return run(async () => {
    const year = Number(str(fd, "year"));
    await saveVehicle(id, { name: str(fd, "name"), make: opt(fd, "make"), model: opt(fd, "model"), year: Number.isInteger(year) && year > 1900 ? year : null, plate: opt(fd, "plate"), note: opt(fd, "note") });
  });
}

export async function archiveOwnerAction(owner: Owner, id: number) {
  return run(() => archiveOwner(owner, id));
}

function costInput(fd: FormData): CostInput {
  const mileage = Number(str(fd, "mileage"));
  return {
    kind: str(fd, "kind"),
    date: str(fd, "date"),
    amountCents: cents(fd, "amount"),
    note: opt(fd, "note"),
    mileage: str(fd, "mileage") && Number.isFinite(mileage) ? Math.round(mileage) : null,
    accountId: idOf(fd, "account_id"),
  };
}

export async function addCostAction(owner: Owner, ownerId: number, fd: FormData) {
  return run(async () => {
    await addCost({ owner, ownerId, ...costInput(fd) });
  });
}

export async function addCostForAction(owner: Owner, fd: FormData) {
  return run(async () => {
    const ownerId = requireId(fd, "owner_id", owner === "property" ? t("Pick a property.") : t("Pick a car."));
    await addCost({ owner, ownerId, ...costInput(fd) });
  });
}

export async function updateCostAction(id: number, fd: FormData) {
  return run(() => updateCost(id, costInput(fd)));
}

export async function deleteCostAction(id: number) {
  return run(() => deleteCost(id));
}

function optInt(fd: FormData, name: string, label: string): number | null {
  const raw = str(fd, name);
  if (!raw) {
    return null;
  }
  const n = Number(raw);
  if (!Number.isInteger(n)) {
    throw new UserError("{field} must be a whole number.", { field: label });
  }
  return n;
}

export async function saveReminderAction(owner: Owner, ownerId: number, id: number | null, fd: FormData) {
  return run(async () => {
    await saveReminder(id, owner, ownerId, {
      kind: str(fd, "kind"),
      title: opt(fd, "title"),
      dueDate: str(fd, "due_date"),
      everyMonths: optInt(fd, "every_months", t("Repeat every")),
      remindDaysBefore: optInt(fd, "remind_days_before", t("Remind me")) ?? 14,
      amountCents: optCents(fd, "amount"),
      note: opt(fd, "note"),
    });
  });
}

export async function deleteReminderAction(id: number) {
  return run(() => deleteReminder(id));
}

export async function completeReminderAction(id: number, fd: FormData) {
  return run(async () => {
    const res = await completeReminder(id, {
      date: str(fd, "date"),
      amountCents: optCents(fd, "amount"),
      accountId: idOf(fd, "account_id"),
      mileage: optInt(fd, "mileage", t("Odometer")),
      note: opt(fd, "note"),
    });
    return res.next_due ? t("Done. Next one is due {date}.", { date: formatDate(res.next_due) }) : t("Done.");
  });
}

function assetInput(fd: FormData): AssetInput {
  const type = (str(fd, "type") || "etf") as AssetType;
  const priceSource = (str(fd, "price_source") || "manual") as PriceSource;
  const manual = str(fd, "manual_price");
  const manualPrice = manual ? parseDecimal(manual) : null;
  if (manual && manualPrice === null) {
    throw new UserError("Check the price: use a number like 104.20.");
  }
  return { name: str(fd, "name"), type, symbol: opt(fd, "symbol"), exchange: opt(fd, "exchange"), coingeckoId: opt(fd, "coingecko_id"), priceSource, manualPriceEur: manualPrice };
}

export async function saveAssetAction(id: number | null, fd: FormData) {
  return run(async () => {
    if (id) {
      await updateAsset(id, assetInput(fd));
    } else {
      await createAsset(assetInput(fd));
    }
  });
}

export async function deleteAssetAction(id: number) {
  return run(() => deleteAsset(id));
}

function purchaseInput(fd: FormData): PurchaseInput {
  const quantity = parseDecimal(str(fd, "quantity"));
  if (quantity === null) {
    throw new UserError("Enter how many units you bought.");
  }
  const mode = str(fd, "price_mode");
  const priceRaw = parseDecimal(str(fd, "price"));
  if (priceRaw === null && mode === "total") {
    throw new UserError("Enter what you paid in total.");
  }
  if (priceRaw === null) {
    throw new UserError("Enter the price per unit.");
  }
  const fee = optCents(fd, "fee") ?? 0;
  return {
    assetId: requireId(fd, "asset_id", t("Pick the asset.")),
    date: str(fd, "date"),
    quantity,
    unitPriceEur: mode === "total" ? (priceRaw - fee / 100) / quantity : priceRaw,
    feeCents: fee,
    accountId: idOf(fd, "account_id"),
    note: opt(fd, "note"),
  };
}

export async function addPurchaseAction(fd: FormData) {
  return run(async () => {
    await addPurchase(purchaseInput(fd));
  });
}

export async function updatePurchaseAction(id: number, fd: FormData) {
  return run(() => updatePurchase(id, purchaseInput(fd)));
}

export async function deletePurchaseAction(id: number) {
  return run(() => deletePurchase(id));
}

export async function updatePricesAction(which: "crypto" | "marketstack") {
  return run(async () => {
    const res = which === "crypto" ? await updateCryptoPrices() : await updateMarketstackPrices();
    if (!res.ok) {
      throw new UserError(res.message);
    }
    return res.message;
  });
}

export async function searchCoinsAction(query: string): Promise<CoinResult[] | { error: string }> {
  try {
    await requireSession();
    return await searchCoins(query);
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function setNetWorthTargetAction(fd: FormData) {
  return run(async () => {
    const target = optCents(fd, "target");
    await setNetWorthTarget(target);
    return target === null ? t("Target removed") : t("Target saved");
  });
}

export async function setDemoModeAction(on: boolean) {
  return run(async () => {
    if (on) {
      await ensureDemoData();
    }
    await setDemoMode(on);
    return on ? t("Showing demo data. Your own data is untouched.") : t("Back to your own data.");
  });
}

export async function resetDemoAction() {
  return run(async () => {
    await resetDemoData();
    return t("Demo data rebuilt.");
  });
}

export async function setLanguageAction(lang: string) {
  return run(async () => {
    if (!isLang(lang)) {
      throw new UserError("Pick a language.");
    }
    await setLanguage(lang);
    return t("Language changed.");
  });
}
