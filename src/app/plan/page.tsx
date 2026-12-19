/**
 * External dependencies
 */
import { Banknote, Check, ReceiptText, SkipForward, Undo2, Wallet } from "lucide-react";
import Link from "next/link";

/**
 * Internal dependencies
 */
import { prepareRequest } from "@/server/request";
import { markBillPaidAction, skipBillAction, undoBillAction } from "@/app/actions";
import { ActionButton, FormDialog } from "@/components/client/forms";
import { AccountSelect, AmountInput } from "@/components/fields";
import { EmptyState, Field, Money, Page, Panel, Stat } from "@/components/kit";
import { RecurringDialog, RecurringList } from "@/components/recurring";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";
import { addDays, currentMonth, formatDate, today } from "@/lib/dates";
import { listAccounts } from "@/server/accounts";
import { listCategories } from "@/server/categories";
import { type BillStatus, billOccurrences, listRecurring, planSummary } from "@/server/recurring";

const STATUS: Record<BillStatus, { readonly label: string; tone: "danger" | "warning" | "neutral" | "success" }> = {
  overdue: {
    get label() {
      return t("Overdue");
    },
    tone: "danger",
  },
  due: {
    get label() {
      return t("Due soon");
    },
    tone: "warning",
  },
  upcoming: {
    get label() {
      return t("Upcoming");
    },
    tone: "neutral",
  },
  paid: {
    get label() {
      return t("Paid");
    },
    tone: "success",
  },
  skipped: {
    get label() {
      return t("Skipped");
    },
    tone: "neutral",
  },
};

export default async function PlanPage() {
  await prepareRequest();
  const accounts = await listAccounts();
  const categories = await listCategories();
  const income = await listRecurring("income");
  const bills = await listRecurring("bill");
  const plan = await planSummary();
  const month = currentMonth();
  const now = today();
  const occurrences = (await billOccurrences({ from: addDays(now, -365), to: addDays(now, 31) })).filter(
    (o) => o.status === "overdue" || o.status === "due" || o.status === "upcoming" || o.due_date.startsWith(month),
  );
  const open = occurrences.filter((o) => o.status !== "paid" && o.status !== "skipped");
  const done = occurrences.filter((o) => o.status === "paid" || o.status === "skipped");
  const dueThisMonth = occurrences.filter((o) => o.due_date.startsWith(month) || o.status === "overdue");
  const unpaidCents = dueThisMonth.filter((o) => o.status !== "paid" && o.status !== "skipped").reduce((s, o) => s + o.amount_cents, 0);

  if (!accounts.length) {
    return (
      <Page title={t("Income & bills")}>
        <Panel>
          <EmptyState
            icon={Wallet}
            title={t("Add an account first")}
            text={t("Income is paid into an account and bills are paid from one.")}
            action={
              <Button asChild>
                <Link href="/accounts">{t("Go to accounts")}</Link>
              </Button>
            }
          />
        </Panel>
      </Page>
    );
  }

  return (
    <Page
      title={t("Income & bills")}
      subtitle={t("Income is added on payday by itself. Bills wait until you press Paid.")}
      actions={
        <>
          <RecurringDialog kind="income" accounts={accounts} categories={categories} />
          <RecurringDialog kind="bill" accounts={accounts} categories={categories} />
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("Income a month")} value={<Money cents={plan.income_cents} />} icon={Banknote} />
        <Stat label={t("Bills a month")} value={<Money cents={plan.bills_cents} />} icon={ReceiptText} />
        <Stat label={t("Still to pay")} value={<Money cents={unpaidCents} />} hint={t("This month and overdue")} />
        <Stat label={t("Left after fixed costs")} value={<Money cents={plan.left_cents} tone="auto" />} hint={<>{t("Includes subscriptions:")} <Money cents={plan.subscriptions_cents} /></>} />
      </div>

      <Panel title={t("Bills to pay")} description={t("Overdue, this month and the next 31 days")}>
        {occurrences.length ? (
          <ul className="divide-y divide-border">
            {[...open, ...done].map((o) => {
              const settled = o.status === "paid" || o.status === "skipped";
              return (
                <li key={`${o.bill.id}-${o.due_date}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <div className="w-16 shrink-0 text-xs text-muted-foreground">{formatDate(o.due_date, { day: "numeric", month: "short" })}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{o.bill.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.bill.account_name}
                      {o.bill.category_name ? ` · ${o.bill.category_name}` : ""}
                    </p>
                  </div>
                  <Badge tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Badge>
                  <Money cents={-o.amount_cents} className="w-24 text-right text-sm" />
                  <div className="flex shrink-0 gap-1">
                    {settled ? (
                      <ActionButton action={undoBillAction.bind(null, o.bill.id, o.due_date)} confirm={o.status === "paid" ? t("Undo this payment? The money goes back to the account.") : undefined} done={t("Undone")}>
                        <Undo2 /> {t("Undo")}
                      </ActionButton>
                    ) : (
                      <>
                        <ActionButton variant="default" action={markBillPaidAction.bind(null, o.bill.id, o.due_date)} done={t("{name} paid", { name: o.bill.name })}>
                          <Check /> {t("Paid")}
                        </ActionButton>
                        <FormDialog
                          title={t("Pay {name}", { name: o.bill.name })}
                          description={t("Due {date}. Change the amount, date or account if it was different.", { date: formatDate(o.due_date) })}
                          action={markBillPaidAction.bind(null, o.bill.id, o.due_date)}
                          done={t("{name} paid", { name: o.bill.name })}
                          submitLabel={t("Mark as paid")}
                          trigger={<Button variant="outline" size="sm">{t("Paid…")}</Button>}
                        >
                          <div className="grid gap-4 sm:grid-cols-2">
                            <Field label={t("Amount paid (€)")}>
                              <AmountInput defaultCents={o.amount_cents} />
                            </Field>
                            <Field label={t("Paid on")}>
                              <Input type="date" name="date" defaultValue={now} />
                            </Field>
                          </div>
                          <AccountSelect accounts={accounts} defaultValue={o.bill.account_id} label={t("Paid from")} />
                        </FormDialog>
                        <ActionButton variant="ghost" size="icon-sm" title={t("Skip this one")} action={skipBillAction.bind(null, o.bill.id, o.due_date)} done={t("Skipped")}>
                          <SkipForward />
                        </ActionButton>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={ReceiptText} title={t("No bills due")} text={t("Add rent, utilities, loans or any bill you pay yourself.")} />
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title={t("Income")} description={t("Added to the account automatically")} action={<RecurringDialog kind="income" accounts={accounts} categories={categories} />}>
          {income.length ? <RecurringList items={income} accounts={accounts} categories={categories} /> : <p className="py-6 text-center text-sm text-muted-foreground">{t("No income yet. Add your salary.")}</p>}
        </Panel>
        <Panel title={t("All bills")} action={<RecurringDialog kind="bill" accounts={accounts} categories={categories} />}>
          {bills.length ? <RecurringList items={bills} accounts={accounts} categories={categories} /> : <p className="py-6 text-center text-sm text-muted-foreground">{t("No bills yet.")}</p>}
        </Panel>
      </div>
    </Page>
  );
}
