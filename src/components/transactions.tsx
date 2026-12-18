/**
 * External dependencies
 */
import { Pencil, Trash2 } from "lucide-react";

/**
 * Internal dependencies
 */
import { deleteTransactionAction, updateTransactionAction } from "@/app/actions";
import { ActionButton, FormDialog } from "@/components/client/forms";
import { AmountInput, CategorySelect } from "@/components/fields";
import { Dot, Field, Money } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/dates";
import type { Category } from "@/server/categories";
import { SOURCE_LABELS, type Transaction } from "@/server/transactions";

const EDITABLE = new Set(["manual", "income", "bill", "subscription", "adjustment"]);
const DELETABLE = new Set(["manual", "income", "bill", "subscription", "adjustment", "transfer"]);

export function TransactionList({ items, categories, showAccount = true, editable = true }: { items: Transaction[]; categories?: Category[]; showAccount?: boolean; editable?: boolean }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((t) => (
        <li key={t.id} className="flex items-center gap-3 py-2.5">
          <div className="w-14 shrink-0 text-xs text-muted-foreground">{formatDate(t.date, { day: "numeric", month: "short" })}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{t.description || SOURCE_LABELS[t.source]}</p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              {t.category_name ? (
                <span className="inline-flex items-center gap-1">
                  <Dot color={t.category_color} />
                  {t.category_name}
                </span>
              ) : null}
              {showAccount ? <span>{t.account_name}</span> : null}
              {t.source !== "manual" ? <Badge className="py-0 text-[11px]">{SOURCE_LABELS[t.source]}</Badge> : null}
            </p>
          </div>
          <Money cents={t.amount_cents} tone={t.amount_cents > 0 ? "auto" : undefined} sign className="text-sm" />
          {editable ? (
            <div className="flex shrink-0 gap-0.5">
              {categories && EDITABLE.has(t.source) ? (
                <FormDialog
                  title="Edit transaction"
                  action={updateTransactionAction.bind(null, t.id)}
                  trigger={
                    <Button variant="ghost" size="icon-sm" aria-label="Edit">
                      <Pencil />
                    </Button>
                  }
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Amount (€)">
                      <AmountInput defaultCents={Math.abs(t.amount_cents)} />
                    </Field>
                    <Field label="Date">
                      <Input type="date" name="date" required defaultValue={t.date} />
                    </Field>
                  </div>
                  <Field label="Description">
                    <Input name="description" defaultValue={t.description} />
                  </Field>
                  <CategorySelect categories={categories.filter((c) => (t.amount_cents > 0 ? c.kind === "income" : c.kind === "expense"))} defaultValue={t.category_id} />
                </FormDialog>
              ) : null}
              {DELETABLE.has(t.source) ? (
                <ActionButton
                  variant="ghost"
                  size="icon-sm"
                  title="Delete"
                  action={deleteTransactionAction.bind(null, t.id)}
                  confirm={t.source === "transfer" ? "Delete both sides of this transfer?" : t.source === "bill" ? "Delete this payment? The bill shows as unpaid again." : "Delete this transaction?"}
                >
                  <Trash2 />
                </ActionButton>
              ) : null}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
