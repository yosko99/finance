"use client";

/**
 * External dependencies
 */
import { useState } from "react";

/**
 * Internal dependencies
 */
import { AmountInput } from "@/components/fields";
import { Field } from "@/components/kit";
import { Input, NativeSelect } from "@/components/ui/input";
import { t } from "@/i18n";
import { today } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Account } from "@/server/accounts";
import type { Category } from "@/server/categories";

export function TransactionFields({ accounts, categories, defaultKind = "out", defaultAccountId, kinds = ["out", "in", "transfer"] }: {
  accounts: Account[];
  categories: Category[];
  defaultKind?: "out" | "in" | "transfer";
  defaultAccountId?: number;
  kinds?: ("out" | "in" | "transfer")[];
}) {
  const [kind, setKind] = useState(defaultKind);
  const [fromId, setFromId] = useState(String((accounts.find((a) => a.id === defaultAccountId) ?? accounts[0])?.id ?? ""));
  const labels = { out: t("Expense"), in: t("Income"), transfer: t("Transfer") };
  const cats = categories.filter((c) => (kind === "in" ? c.kind === "income" : c.kind === "expense"));
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      {kinds.length > 1 ? (
        <div className="grid grid-flow-col gap-1 rounded-md bg-secondary p-1" role="radiogroup" aria-label={t("Type")}>
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={cn("rounded-sm px-3 py-1.5 text-sm font-medium text-muted-foreground", kind === k && "bg-card text-foreground card-soft")}
            >
              {labels[k]}
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Amount (€)")}>
          <AmountInput />
        </Field>
        <Field label={t("Date")}>
          <Input type="date" name="date" required defaultValue={today()} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={kind === "transfer" ? t("From") : kind === "in" ? t("Into account") : t("From account")}>
          <NativeSelect name="account_id" value={fromId} onChange={(e) => setFromId(e.target.value)} required>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {kind === "transfer" ? (
          <Field label={t("To")}>
            <NativeSelect name="to_account_id" required>
              {accounts
                .filter((a) => String(a.id) !== fromId)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </NativeSelect>
          </Field>
        ) : (
          <Field label={t("Category")}>
            <NativeSelect name="category_id" key={kind} defaultValue="">
              <option value="">{t("No category")}</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
      </div>
      <Field label={t("Description")}>
        <Input name="description" placeholder={kind === "transfer" ? t("Optional") : t("What was it?")} />
      </Field>
    </>
  );
}
