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
  const labels = { out: "Expense", in: "Income", transfer: "Transfer" };
  const cats = categories.filter((c) => (kind === "in" ? c.kind === "income" : c.kind === "expense"));
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      {kinds.length > 1 ? (
        <div className="grid grid-flow-col gap-1 rounded-md bg-secondary p-1" role="radiogroup" aria-label="Type">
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
        <Field label="Amount (€)">
          <AmountInput />
        </Field>
        <Field label="Date">
          <Input type="date" name="date" required defaultValue={today()} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={kind === "transfer" ? "From" : kind === "in" ? "Into account" : "From account"}>
          <NativeSelect name="account_id" defaultValue={String(defaultAccountId ?? accounts[0]?.id ?? "")} required>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {kind === "transfer" ? (
          <Field label="To">
            <NativeSelect name="to_account_id" defaultValue={String(accounts[1]?.id ?? "")} required>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        ) : (
          <Field label="Category">
            <NativeSelect name="category_id" key={kind} defaultValue="">
              <option value="">No category</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
      </div>
      <Field label="Description">
        <Input name="description" placeholder={kind === "transfer" ? "Optional" : "What was it?"} />
      </Field>
    </>
  );
}
