/**
 * External dependencies
 */
import { ChevronLeft, ChevronRight, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import Link from "next/link";

/**
 * Internal dependencies
 */
import { addTransactionAction, archiveCategoryAction, saveCategoryAction } from "@/app/actions";
import { Bars, SpendingCalendar } from "@/components/client/charts";
import { ActionButton, FormDialog } from "@/components/client/forms";
import { TransactionFields } from "@/components/client/transaction-fields";
import { AmountInput } from "@/components/fields";
import { Dot, EmptyState, Field, Money, Page, Panel, ProgressBar, Stat } from "@/components/kit";
import { TransactionList } from "@/components/transactions";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { currentMonth, formatMonth, isMonth, shiftMonth } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { listAccounts } from "@/server/accounts";
import { budgetMonth } from "@/server/budget";
import { listCategories } from "@/server/categories";
import { SOURCE_LABELS } from "@/server/transactions";

function ShareBar({ cents, total, color, label }: { cents: number; total: number; color: string; label: string }) {
  const pct = total > 0 ? (cents / total) * 100 : 0;
  return (
    <>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`${label}: ${Math.round(pct)}% of spending`}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: `var(--${color})` }} />
      </div>
      {cents > 0 ? <p className="mt-1 text-xs text-muted-foreground">{Math.round(pct)}% of spending · no budget set</p> : null}
    </>
  );
}

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const params = await searchParams;
  const month = isMonth(params.month) ? params.month : currentMonth();
  const data = budgetMonth(month);
  const accounts = listAccounts();
  const categories = listCategories();
  const tot = data.totals;
  const saved = tot.income_cents - tot.spent_cents;
  const isCurrent = month === currentMonth();

  return (
    <Page
      title="Budget"
      subtitle="Everything you spend: bills, subscriptions, property, car and day-to-day spending."
      actions={
        <>
          <div className="flex items-center gap-1 rounded-md border border-border bg-card p-1">
            <Button variant="ghost" size="icon-sm" asChild>
              <Link href={`/budget?month=${shiftMonth(month, -1)}`} aria-label="Previous month">
                <ChevronLeft />
              </Link>
            </Button>
            <span className="min-w-32 text-center text-sm font-medium">{formatMonth(month)}</span>
            <Button variant="ghost" size="icon-sm" asChild>
              <Link href={`/budget?month=${shiftMonth(month, 1)}`} aria-label="Next month">
                <ChevronRight />
              </Link>
            </Button>
          </div>
          {accounts.length ? (
            <FormDialog
              title="Add spending"
              description="Groceries, a dinner, a gift… taken from the account straight away."
              action={addTransactionAction}
              done="Spending added"
              trigger={
                <Button>
                  <Plus /> Add spending
                </Button>
              }
            >
              <TransactionFields accounts={accounts} categories={categories} kinds={["out"]} />
            </FormDialog>
          ) : null}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Income" value={<Money cents={tot.income_cents} />} />
        <Stat label="Spent" value={<Money cents={tot.spent_cents} />} hint={tot.budget_cents ? <>of <Money cents={tot.budget_cents} /> budget</> : "No budgets set"} />
        <Stat label="Saved" value={<Money cents={saved} tone="auto" />} hint={tot.income_cents > 0 ? `${Math.round((saved / tot.income_cents) * 100)}% of income` : undefined} />
        <Stat
          label={isCurrent ? "Budget left" : "Budget result"}
          value={tot.budget_cents ? <Money cents={tot.budget_cents - tot.spent_cents} tone="auto" /> : "—"}
          hint={tot.uncategorized_cents ? <><Money cents={tot.uncategorized_cents} /> has no category</> : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel
          title="By category"
          description="Without a budget, a bar shows its share of the month’s spending. Set one with the pencil."
          action={
            <FormDialog
              title="Add category"
              action={saveCategoryAction.bind(null, null)}
              trigger={
                <Button variant="outline" size="sm">
                  <Tags /> Add category
                </Button>
              }
            >
              <Field label="Name">
                <Input name="name" required />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Type">
                  <NativeSelect name="kind" defaultValue="expense">
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </NativeSelect>
                </Field>
                <Field label="Monthly budget (€)">
                  <AmountInput name="budget" required={false} placeholder="Optional" />
                </Field>
              </div>
            </FormDialog>
          }
        >
          <ul className="space-y-4">
            {data.categories.map((c) => (
              <li key={c.id} className="group">
                <div className="mb-1.5 flex items-center gap-2">
                  <Dot color={c.color} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.name}</span>
                  <span className="text-sm">
                    <Money cents={c.spent_cents} />
                    {c.budget_cents ? (
                      <span className="text-muted-foreground">
                        {" "}
                        / <Money cents={c.budget_cents} />
                      </span>
                    ) : null}
                  </span>
                  <FormDialog
                    title={`Edit ${c.name}`}
                    action={saveCategoryAction.bind(null, c.id)}
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${c.name}`}>
                        <Pencil />
                      </Button>
                    }
                  >
                    <Field label="Name">
                      <Input name="name" required defaultValue={c.name} />
                    </Field>
                    <Field label="Monthly budget (€)" hint="Leave empty for no budget">
                      <AmountInput name="budget" required={false} defaultCents={c.budget_cents} placeholder="No budget" />
                    </Field>
                  </FormDialog>
                  {!c.key ? (
                    <ActionButton variant="ghost" size="icon-sm" title={`Remove ${c.name}`} action={archiveCategoryAction.bind(null, c.id)} confirm={`Remove ${c.name}? Past spending keeps it.`}>
                      <Trash2 />
                    </ActionButton>
                  ) : null}
                </div>
                {c.budget_cents ? (
                  <>
                    <ProgressBar value={c.spent_cents} max={c.budget_cents} label={`${c.name} budget used`} />
                    <p className={c.spent_cents > c.budget_cents ? "mt-1 text-xs text-destructive" : "mt-1 text-xs text-muted-foreground"}>
                      {c.spent_cents > c.budget_cents ? <><Money cents={c.spent_cents - c.budget_cents} /> over budget</> : <><Money cents={c.budget_cents - c.spent_cents} /> left</>}
                    </p>
                  </>
                ) : (
                  <ShareBar cents={c.spent_cents} total={tot.spent_cents} color={c.color} label={c.name} />
                )}
              </li>
            ))}
            {tot.uncategorized_cents ? (
              <li>
                <div className="mb-1.5 flex items-center gap-2">
                  <Dot color="chart-8" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground">No category</span>
                  <Money cents={tot.uncategorized_cents} className="text-sm" />
                  <span className="w-8" />
                </div>
                <ShareBar cents={tot.uncategorized_cents} total={tot.spent_cents} color="chart-8" label="No category" />
              </li>
            ) : null}
          </ul>
        </Panel>
        <div className="space-y-4">
          <Panel title="Spending calendar" description="Darker days, more spent. Click a day to see the payments.">
            <SpendingCalendar
              month={month}
              daily={data.daily}
              items={data.spending.map((t) => ({
                id: t.id,
                date: t.date,
                description: t.description,
                category_name: t.category_name,
                category_color: t.category_color,
                account_name: t.account_name,
                amount_cents: t.amount_cents,
                source_label: t.source === "manual" ? null : SOURCE_LABELS[t.source],
              }))}
            />
          </Panel>
          <Panel title="Last 6 months" description="Income and spending">
            <Bars
              label="Income and spending, last 6 months"
              data={data.history.map((h) => ({
                label: formatMonth(h.month).slice(0, 3),
                title: formatMonth(h.month),
                note: h.income_cents || h.spent_cents ? `Saved ${formatCents(h.income_cents - h.spent_cents)}` : "Nothing recorded",
                values: [
                  { name: "Income", cents: h.income_cents, color: "chart-3" },
                  { name: "Spent", cents: h.spent_cents, color: "chart-1" },
                ],
              }))}
            />
          </Panel>
        </div>
      </div>

      <Panel title="Spending this month" description={`${data.spending.length} payments`}>
        {data.spending.length ? (
          <TransactionList items={data.spending} categories={categories} />
        ) : (
          <EmptyState icon={Plus} title="Nothing spent yet" text="Paid bills, subscriptions, property and car costs and anything you add here show up in this list." />
        )}
      </Panel>
    </Page>
  );
}
