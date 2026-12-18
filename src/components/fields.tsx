/**
 * Internal dependencies
 */
import { Field } from "@/components/kit";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { FREQUENCIES, type Frequency, today } from "@/lib/dates";
import type { Account } from "@/server/accounts";
import type { Category } from "@/server/categories";

export function AccountSelect({ accounts, defaultValue, name = "account_id", label = "Account", noneLabel, hint }: {
  accounts: Account[];
  defaultValue?: number | null;
  name?: string;
  label?: string;
  noneLabel?: string;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <NativeSelect name={name} defaultValue={defaultValue === null && noneLabel ? "" : String(defaultValue ?? accounts[0]?.id ?? "")} required={!noneLabel}>
        {noneLabel ? <option value="">{noneLabel}</option> : null}
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
}

export function CategorySelect({ categories, defaultValue, label = "Category" }: { categories: Category[]; defaultValue?: number | null; label?: string }) {
  return (
    <Field label={label}>
      <NativeSelect name="category_id" defaultValue={defaultValue ? String(defaultValue) : ""}>
        <option value="">No category</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
}

export function AmountInput({ name = "amount", defaultCents, placeholder = "0.00", required = true }: { name?: string; defaultCents?: number | null; placeholder?: string; required?: boolean }) {
  return (
    <Input
      name={name}
      inputMode="decimal"
      autoComplete="off"
      placeholder={placeholder}
      required={required}
      defaultValue={defaultCents !== null && defaultCents !== undefined ? (defaultCents / 100).toFixed(2) : undefined}
      className="stat-number"
    />
  );
}

export function RecurringFields({ kind, accounts, categories, item }: {
  kind: "income" | "bill" | "subscription";
  accounts: Account[];
  categories: Category[];
  item?: { name: string; amount_cents: number; account_id: number; category_id: number | null; frequency: Frequency; start_date: string; end_date: string | null; note: string | null };
}) {
  const auto = kind !== "bill";
  return (
    <>
      <Field label="Name">
        <Input name="name" required defaultValue={item?.name} placeholder={kind === "income" ? "Salary" : kind === "bill" ? "Rent" : "Netflix"} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (€)">
          <AmountInput defaultCents={item?.amount_cents} />
        </Field>
        <Field label="Repeats">
          <NativeSelect name="frequency" defaultValue={item?.frequency ?? "monthly"}>
            {FREQUENCIES.filter((f) => kind === "bill" || f.value !== "once").map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={kind === "income" ? "First payday" : kind === "bill" ? "First due date" : "Next charge date"}
          hint={auto ? "Sets the day it repeats on. Dates up to today are added straight away." : "Sets the day it repeats on."}
        >
          <Input type="date" name="start_date" required defaultValue={item?.start_date ?? today()} />
        </Field>
        <Field label="Ends (optional)">
          <Input type="date" name="end_date" defaultValue={item?.end_date ?? undefined} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <AccountSelect accounts={accounts} defaultValue={item?.account_id} label={kind === "income" ? "Paid into" : "Paid from"} />
        <CategorySelect categories={categories} defaultValue={item?.category_id} />
      </div>
      <Field label="Note (optional)">
        <Textarea name="note" defaultValue={item?.note ?? undefined} rows={2} />
      </Field>
    </>
  );
}
