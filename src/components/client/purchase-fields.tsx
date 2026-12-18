"use client";

/**
 * External dependencies
 */
import { useState } from "react";

/**
 * Internal dependencies
 */
import { Field } from "@/components/kit";
import { Input, NativeSelect } from "@/components/ui/input";
import { t } from "@/i18n";
import { today } from "@/lib/dates";
import { formatEur, formatPrice, parseDecimal } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Account } from "@/server/accounts";
import type { Asset, Purchase } from "@/server/portfolio";

function initialPrice(purchase?: Purchase): { mode: "unit" | "total"; price: string } {
  if (!purchase) {
    return { mode: "unit", price: "" };
  }
  const unit = purchase.unit_price_eur;
  if (Number(unit.toFixed(4)) === unit) {
    return { mode: "unit", price: String(unit) };
  }
  return { mode: "total", price: (purchase.total_cents / 100).toFixed(2) };
}

export function PurchaseFields({ assets, accounts, defaultAssetId, purchase }: { assets: Asset[]; accounts: Account[]; defaultAssetId?: number; purchase?: Purchase }) {
  const initial = initialPrice(purchase);
  const [assetId, setAssetId] = useState(String(purchase?.asset_id ?? defaultAssetId ?? assets[0]?.id ?? ""));
  const [mode, setMode] = useState<"unit" | "total">(initial.mode);
  const [quantity, setQuantity] = useState(purchase ? String(purchase.quantity) : "");
  const [price, setPrice] = useState(initial.price);
  const [fee, setFee] = useState(purchase?.fee_cents ? (purchase.fee_cents / 100).toFixed(2) : "");
  const asset = assets.find((a) => String(a.id) === assetId);
  const q = parseDecimal(quantity);
  const p = parseDecimal(price);
  const f = parseDecimal(fee) ?? 0;
  const total = q && p !== null ? (mode === "unit" ? q * p + f : p) : null;
  const unit = q && p !== null ? (mode === "unit" ? p : (p - f) / q) : null;

  return (
    <>
      <input type="hidden" name="price_mode" value={mode} />
      <Field label={t("Asset")}>
        <NativeSelect name="asset_id" value={assetId} onChange={(e) => setAssetId(e.target.value)} required>
          {assets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
              {a.symbol ? ` (${a.symbol})` : ""}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Quantity")} hint={asset?.type === "metal" ? t("Troy ounces") : undefined}>
          <Input name="quantity" inputMode="decimal" required value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="0.5" className="stat-number" />
        </Field>
        <Field label={t("Date")}>
          <Input type="date" name="date" required defaultValue={purchase?.date ?? today()} />
        </Field>
      </div>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">{mode === "unit" ? t("Price per unit (€)") : t("Total paid incl. fee (€)")}</span>
          <div className="grid grid-flow-col gap-1 rounded-sm bg-secondary p-0.5 text-xs">
            {(["unit", "total"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={cn("rounded-[8px] px-2 py-1 text-muted-foreground", mode === m && "bg-card text-foreground card-soft")}>
                {m === "unit" ? t("Per unit") : t("Total")}
              </button>
            ))}
          </div>
        </div>
        <Input name="price" inputMode="decimal" required value={price} onChange={(e) => setPrice(e.target.value)} placeholder={asset?.price_eur ? String(Number(asset.price_eur.toFixed(4))) : "0.00"} className="stat-number" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Fee (€, optional)")}>
          <Input name="fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="0.00" className="stat-number" />
        </Field>
        <Field label={t("Paid from")}>
          <NativeSelect name="account_id" defaultValue={purchase ? String(purchase.account_id ?? "") : String(accounts[0]?.id ?? "")}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
            <option value="">{t("Don't change a balance (already owned)")}</option>
          </NativeSelect>
        </Field>
      </div>
      <Field label={t("Note (optional)")}>
        <Input name="note" defaultValue={purchase?.note ?? ""} />
      </Field>
      {total !== null ? (
        <p className="rounded-sm bg-secondary px-3 py-2 text-sm">
          {t("Total")} <span className="stat-number">{formatEur(total)}</span>
          {unit !== null ? (
            <span className="text-muted-foreground">
              {" "}
              · <span className="stat-number">{formatPrice(unit)}</span> {t("per unit")}
            </span>
          ) : null}
        </p>
      ) : null}
    </>
  );
}
