/**
 * External dependencies
 */
import { Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";

/**
 * Internal dependencies
 */
import { deleteRecurringAction, saveRecurringAction, setRecurringActiveAction } from "@/app/actions";
import { ActionButton, FormDialog } from "@/components/client/forms";
import { RecurringFields } from "@/components/fields";
import { Money } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, frequencyLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Account } from "@/server/accounts";
import type { Category } from "@/server/categories";
import type { Recurring, RecurringKind } from "@/server/recurring";

const NOUN: Record<RecurringKind, string> = { income: "income", bill: "bill", subscription: "subscription" };

export function RecurringDialog({ kind, accounts, categories, item, trigger }: { kind: RecurringKind; accounts: Account[]; categories: Category[]; item?: Recurring; trigger?: React.ReactNode }) {
  const descriptions: Record<RecurringKind, string> = {
    income: "Added to the account automatically on each payday.",
    bill: "Shows up when due. It's only taken from the balance when you press Paid.",
    subscription: "Taken from the account automatically on each charge date.",
  };
  return (
    <FormDialog
      title={item ? `Edit ${item.name}` : `Add ${NOUN[kind]}`}
      description={descriptions[kind]}
      action={saveRecurringAction.bind(null, kind, item?.id ?? null)}
      done={item ? "Saved" : `${kind === "income" ? "Income" : kind === "bill" ? "Bill" : "Subscription"} added`}
      trigger={
        trigger ?? (
          <Button variant={item ? "ghost" : "outline"} size={item ? "icon-sm" : "default"} aria-label={item ? `Edit ${item.name}` : undefined}>
            {item ? <Pencil /> : <Plus />}
            {item ? null : `Add ${NOUN[kind]}`}
          </Button>
        )
      }
    >
      <RecurringFields kind={kind} accounts={accounts} categories={categories.filter((c) => (kind === "income" ? c.kind === "income" : c.kind === "expense"))} item={item} />
    </FormDialog>
  );
}

export function RecurringList({ items, accounts, categories }: { items: Recurring[]; accounts: Account[]; categories: Category[] }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((r) => (
        <li key={r.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 py-3", !r.active && "opacity-60")}>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 truncate text-sm font-medium">
              {r.name}
              {!r.active ? <Badge>Paused</Badge> : null}
            </p>
            <p className="text-xs text-muted-foreground">
              {frequencyLabel(r.frequency)} · {r.account_name}
              {r.category_name ? ` · ${r.category_name}` : ""}
              {r.next_date ? ` · next ${formatDate(r.next_date)}` : r.active ? " · finished" : ""}
            </p>
          </div>
          <div className="text-right">
            <Money cents={r.kind === "income" ? r.amount_cents : -r.amount_cents} tone={r.kind === "income" ? "auto" : undefined} sign className="text-sm" />
            {r.frequency !== "monthly" && r.frequency !== "once" ? (
              <p className="text-xs text-muted-foreground">
                <Money cents={r.monthly_cents} /> / month
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 gap-0.5">
            <RecurringDialog kind={r.kind} accounts={accounts} categories={categories} item={r} />
            <ActionButton variant="ghost" size="icon-sm" title={r.active ? "Pause" : "Resume"} action={setRecurringActiveAction.bind(null, r.id, !r.active)} done={r.active ? `${r.name} paused` : `${r.name} resumed`}>
              {r.active ? <Pause /> : <Play />}
            </ActionButton>
            <ActionButton variant="ghost" size="icon-sm" title="Delete" action={deleteRecurringAction.bind(null, r.id)} confirm={`Delete ${r.name}? Entries already added to your accounts stay.`}>
              <Trash2 />
            </ActionButton>
          </div>
        </li>
      ))}
    </ul>
  );
}
