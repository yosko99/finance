/**
 * External dependencies
 */
import { ChevronLeft, ChevronRight, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import Link from "next/link";

/**
 * Internal dependencies
 */
import { prepareRequest } from "@/server/request";
import { addTransactionAction, archiveCategoryAction, saveCategoryAction } from "@/app/actions";
import { Bars, SpendingCalendar } from "@/components/client/charts";
import { ActionButton, FormDialog } from "@/components/client/forms";
import { TransactionFields } from "@/components/client/transaction-fields";
import { AmountInput } from "@/components/fields";
import { Dot, EmptyState, Field, Money, Page, Panel, ProgressBar, Stat } from "@/components/kit";
import { TransactionList } from "@/components/transactions";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { t, tp } from "@/i18n";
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
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={t("{label}: {pct}% of spending", { label, pct: Math.round(pct) })}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: `var(--${color})` }} />
      </div>
      {cents > 0 ? <p className="mt-1 text-xs text-muted-foreground">{t("{pct}% of spending · no budget set", { pct: Math.round(pct) })}</p> : null}
    </>
  );
}

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await prepareRequest();
  const params = await searchParams;
  const month = isMonth(params.month) ? params.month : currentMonth();
  const data = await budgetMonth(month);
  const accounts = await listAccounts();
  const categories = await listCategories();
  const tot = data.totals;
  const saved = tot.income_cents - tot.spent_cents;
  const isCurrent = month === currentMonth();

  return (
    <Page
      title={t("Budget")}
      subtitle={t("Everything you spend: bills, subscriptions, property, car and day-to-day spending.")}
      actions={
        <>
          <div className="flex items-center gap-1 rounded-md border border-border bg-card p-1">
            <Button variant="ghost" size="icon-sm" asChild>
              <Link href={`/budget?month=${shiftMonth(month, -1)}`} aria-label={t("Previous month")}>
                <ChevronLeft />
              </Link>
            </Button>
            <span className="min-w-32 text-center text-sm font-medium">{formatMonth(month)}</span>
            <Button variant="ghost" size="icon-sm" asChild>
              <Link href={`/budget?month=${shiftMonth(month, 1)}`} aria-label={t("Next month")}>
                <ChevronRight />
              </Link>
            </Button>
          </div>
          {accounts.length ? (
            <FormDialog
              title={t("Add spending")}
              description={t("Groceries, a dinner, a gift… taken from the account straight away.")}
              action={addTransactionAction}
              done={t("Spending added")}
              trigger={
                <Button>
                  <Plus /> {t("Add spending")}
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
        <Stat label={t("Income")} value={<Money cents={tot.income_cents} />} />
        <Stat label={t("Spent")} value={<Money cents={tot.spent_cents} />} hint={tot.budget_cents ? <>{t("out of a budget of")} <Money cents={tot.budget_cents} /></> : t("No budgets set")} />
        <Stat label={t("Savings")} value={<Money cents={saved} tone="auto" />} hint={tot.income_cents > 0 ? t("{pct}% of income", { pct: Math.round((saved / tot.income_cents) * 100) }) : undefined} />
        <Stat
          label={isCurrent ? t("Budget left") : t("Budget result")}
          value={tot.budget_cents ? <Money cents={tot.budget_cents - tot.spent_cents} tone="auto" /> : "—"}
          hint={tot.uncategorized_cents ? <>{t("No category:")} <Money cents={tot.uncategorized_cents} /></> : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel
          title={t("By category")}
          description={t("Without a budget, a bar shows its share of the month’s spending. Set one with the pencil.")}
          action={
            <FormDialog
              title={t("Add category")}
              action={saveCategoryAction.bind(null, null)}
              trigger={
                <Button variant="outline" size="sm">
                  <Tags /> {t("Add category")}
                </Button>
              }
            >
              <Field label={t("Name")}>
                <Input name="name" required />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("Type")}>
                  <NativeSelect name="kind" defaultValue="expense">
                    <option value="expense">{t("Expense")}</option>
                    <option value="income">{t("Income")}</option>
                  </NativeSelect>
                </Field>
                <Field label={t("Monthly budget (€)")}>
                  <AmountInput name="budget" required={false} placeholder={t("Optional")} />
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
                    title={t("Edit {name}", { name: c.name })}
                    action={saveCategoryAction.bind(null, c.id)}
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={t("Edit {name}", { name: c.name })}>
                        <Pencil />
                      </Button>
                    }
                  >
                    <Field label={t("Name")}>
                      <Input name="name" required defaultValue={c.name} />
                    </Field>
                    <Field label={t("Monthly budget (€)")} hint={t("Leave empty for no budget")}>
                      <AmountInput name="budget" required={false} defaultCents={c.budget_cents} placeholder={t("No budget")} />
                    </Field>
                  </FormDialog>
                  {!c.key ? (
                    <ActionButton variant="ghost" size="icon-sm" title={t("Remove {name}", { name: c.name })} action={archiveCategoryAction.bind(null, c.id)} confirm={t("Remove {name}? Past spending keeps it.", { name: c.name })}>
                      <Trash2 />
                    </ActionButton>
                  ) : null}
                </div>
                {c.budget_cents ? (
                  <>
                    <ProgressBar value={c.spent_cents} max={c.budget_cents} label={t("{name}: budget used", { name: c.name })} />
                    <p className={c.spent_cents > c.budget_cents ? "mt-1 text-xs text-destructive" : "mt-1 text-xs text-muted-foreground"}>
                      {c.spent_cents > c.budget_cents ? <>{t("Over budget by")} <Money cents={c.spent_cents - c.budget_cents} /></> : <>{t("Left:")} <Money cents={c.budget_cents - c.spent_cents} /></>}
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
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground">{t("No category")}</span>
                  <Money cents={tot.uncategorized_cents} className="text-sm" />
                  <span className="w-8" />
                </div>
                <ShareBar cents={tot.uncategorized_cents} total={tot.spent_cents} color="chart-8" label={t("No category")} />
              </li>
            ) : null}
          </ul>
        </Panel>
        <div className="space-y-4">
          <Panel title={t("Spending calendar")} description={t("Darker days, more spent. Click a day to see the payments.")}>
            <SpendingCalendar
              month={month}
              daily={data.daily}
              items={data.spending.map((tx) => ({
                id: tx.id,
                date: tx.date,
                description: tx.description,
                category_name: tx.category_name,
                category_color: tx.category_color,
                account_name: tx.account_name,
                amount_cents: tx.amount_cents,
                source_label: tx.source === "manual" ? null : SOURCE_LABELS[tx.source],
              }))}
            />
          </Panel>
          <Panel title={t("Last 6 months")} description={t("Income and spending")}>
            <Bars
              label={t("Income and spending, last 6 months")}
              data={data.history.map((h) => ({
                label: formatMonth(h.month).slice(0, 3),
                title: formatMonth(h.month),
                note: h.income_cents || h.spent_cents ? t("Saved {amount}", { amount: formatCents(h.income_cents - h.spent_cents) }) : t("Nothing recorded"),
                values: [
                  { name: t("Income"), cents: h.income_cents, color: "chart-3" },
                  { name: t("Spent"), cents: h.spent_cents, color: "chart-1" },
                ],
              }))}
            />
          </Panel>
        </div>
      </div>

      <Panel title={t("Spending this month")} description={tp("{n} payment", "{n} payments", data.spending.length)}>
        {data.spending.length ? (
          <TransactionList items={data.spending} categories={categories} />
        ) : (
          <EmptyState icon={Plus} title={t("Nothing spent yet")} text={t("Paid bills, subscriptions, property and car costs and anything you add here show up in this list.")} />
        )}
      </Panel>
    </Page>
  );
}
