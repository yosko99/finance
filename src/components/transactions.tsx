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
import { t } from "@/i18n";
import { formatDate } from "@/lib/dates";
import type { Category } from "@/server/categories";
import { SOURCE_LABELS, type Transaction } from "@/server/transactions";

const EDITABLE = new Set(["manual", "income", "bill", "subscription", "adjustment"]);
const DELETABLE = new Set(["manual", "income", "bill", "subscription", "adjustment", "transfer"]);

export function TransactionList({ items, categories, showAccount = true, editable = true }: { items: Transaction[]; categories?: Category[]; showAccount?: boolean; editable?: boolean }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((tx) => (
        <li key={tx.id} className="flex items-center gap-3 py-2.5">
          <div className="w-14 shrink-0 text-xs text-muted-foreground">{formatDate(tx.date, { day: "numeric", month: "short" })}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{tx.description || SOURCE_LABELS[tx.source]}</p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              {tx.category_name ? (
                <span className="inline-flex items-center gap-1">
                  <Dot color={tx.category_color} />
                  {tx.category_name}
                </span>
              ) : null}
              {showAccount ? <span>{tx.account_name}</span> : null}
              {tx.source !== "manual" ? <Badge className="py-0 text-[11px]">{SOURCE_LABELS[tx.source]}</Badge> : null}
            </p>
          </div>
          <Money cents={tx.amount_cents} tone={tx.amount_cents > 0 ? "auto" : undefined} sign className="text-sm" />
          {editable ? (
            <div className="flex shrink-0 gap-0.5">
              {categories && EDITABLE.has(tx.source) ? (
                <FormDialog
                  title={t("Edit transaction")}
                  action={updateTransactionAction.bind(null, tx.id)}
                  trigger={
                    <Button variant="ghost" size="icon-sm" aria-label={t("Edit")}>
                      <Pencil />
                    </Button>
                  }
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t("Amount (€)")}>
                      <AmountInput defaultCents={Math.abs(tx.amount_cents)} />
                    </Field>
                    <Field label={t("Date")}>
                      <Input type="date" name="date" required defaultValue={tx.date} />
                    </Field>
                  </div>
                  <Field label={t("Description")}>
                    <Input name="description" defaultValue={tx.description} />
                  </Field>
                  <CategorySelect categories={categories.filter((c) => (tx.amount_cents > 0 ? c.kind === "income" : c.kind === "expense"))} defaultValue={tx.category_id} />
                </FormDialog>
              ) : null}
              {DELETABLE.has(tx.source) ? (
                <ActionButton
                  variant="ghost"
                  size="icon-sm"
                  title={t("Delete")}
                  action={deleteTransactionAction.bind(null, tx.id)}
                  confirm={tx.source === "transfer" ? t("Delete both sides of this transfer?") : tx.source === "bill" ? t("Delete this payment? The bill shows as unpaid again.") : t("Delete this transaction?")}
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
