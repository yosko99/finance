/**
 * External dependencies
 */
import { ArrowRight, BarChart3, BellRing, CalendarClock, PieChart, Wallet } from "lucide-react";
import Link from "next/link";

/**
 * Internal dependencies
 */
import { markBillPaidAction } from "@/app/actions";
import { LineChart } from "@/components/charts";
import { CashFlowSankey, Donut, NetWorthChart } from "@/components/client/dashboard-charts";
import { ActionButton } from "@/components/client/forms";
import { HideMoneyToggle } from "@/components/client/hide-money";
import { Change, EmptyState, Money, Page, Panel, Stat } from "@/components/kit";
import { ReminderBadge } from "@/components/reminders";
import { TransactionList } from "@/components/transactions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { t, tp } from "@/i18n";
import { formatDate, formatMonth } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { CASH_FLOW_DAYS, cashFlow, overview } from "@/server/dashboard";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ flow?: string }> }) {
  const params = await searchParams;
  const days = CASH_FLOW_DAYS.find((n) => String(n) === params.flow) ?? 90;
  const d = overview();
  const flow = cashFlow(days);
  const saved = d.month.income_cents - d.month.spent_cents;
  return (
    <Page title={t("Dashboard")} subtitle={formatMonth(d.month.month)}>
      <section className="card-hero rounded-lg border border-border bg-card" aria-labelledby="nw-title">
        <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <h2 id="nw-title" className="eyebrow">
                {t("Net worth")}
              </h2>
              <HideMoneyToggle className="-my-1" />
            </div>
            <p className="stat-number mt-1 text-4xl tracking-[-0.03em] sm:text-5xl">
              <Money cents={d.net_worth_cents} />
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
              {d.change_30d_cents !== null ? (
                <>
                  <Change cents={d.change_30d_cents} pct={d.change_30d_pct} /> <span className="text-muted-foreground">{t("in 30 days")}</span>
                </>
              ) : (
                <span className="text-muted-foreground">{t("The 30-day change shows once there is a month of history.")}</span>
              )}
            </p>
            <div className="mt-4">
              <NetWorthChart points={d.net_worth_history} />
            </div>
          </div>
          <div className="space-y-5 lg:border-l lg:border-border lg:pl-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              <Link href="/accounts" className="rounded-md bg-secondary p-3 hover:bg-accent">
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Wallet className="h-4 w-4" aria-hidden /> {t("Money in accounts")}
                </p>
                <Money cents={d.cash_cents} className="mt-1 block text-lg font-semibold" />
              </Link>
              <Link href="/portfolio" className="rounded-md bg-secondary p-3 hover:bg-accent">
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <PieChart className="h-4 w-4" aria-hidden /> {t("Investments")}
                </p>
                <Money cents={d.portfolio.value_cents} className="mt-1 block text-lg font-semibold" />
                {d.portfolio.cost_cents > 0 ? (
                  <>
                    <Change pct={d.portfolio.pnl_pct} className="mt-0.5 whitespace-nowrap text-xs sm:hidden" />
                    <Change cents={d.portfolio.pnl_cents} pct={d.portfolio.pnl_pct} className="mt-0.5 hidden whitespace-nowrap text-xs sm:inline-flex" />
                  </>
                ) : null}
              </Link>
            </div>
            <Donut slices={d.breakdown} label={t("Net worth by type")} />
          </div>
        </div>
      </section>

      <Panel
        title={t("Cash flow")}
        description={t("Where your money came from and where it went, {from} to {to}. Transfers between your accounts and investment purchases are left out.", { from: formatDate(flow.from), to: formatDate(flow.to) })}
        action={
          <nav className="grid grid-flow-col gap-1 rounded-sm bg-secondary p-0.5 text-xs" aria-label={t("Cash flow period")}>
            {CASH_FLOW_DAYS.map((n) => (
              <Link key={n} href={n === 90 ? "/" : `/?flow=${n}`} scroll={false} aria-current={n === days ? "page" : undefined} className={cn("rounded-[8px] px-2.5 py-1.5 text-muted-foreground", n === days && "bg-card text-foreground card-soft")}>
                {n === 365 ? t("Year") : tp("{n} day", "{n} days", n)}
              </Link>
            ))}
          </nav>
        }
      >
        {flow.income.length || flow.expenses.length ? (
          <CashFlowSankey data={flow} />
        ) : (
          <EmptyState icon={Wallet} title={t("No money in or out yet")} text={t("Income, bills, subscriptions and spending in this period show up here.")} />
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("Income this month")} value={<Money cents={d.month.income_cents} />} hint={<>{t("Planned per month:")} <Money cents={d.plan.income_cents} /></>} />
        <Stat label={t("Spent this month")} value={<Money cents={d.month.spent_cents} />} hint={t("Investments and transfers not counted")} />
        <Stat label={t("Saved this month")} value={<Money cents={saved} tone="auto" />} hint={d.month.income_cents > 0 ? t("{pct}% of income", { pct: Math.round((saved / d.month.income_cents) * 100) }) : undefined} />
        <Stat label={t("Left after fixed costs")} value={<Money cents={d.plan.left_cents} tone="auto" />} hint={t("Monthly income − bills − subscriptions")} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel
          title={t("Coming up")}
          description={t("Next 14 days, reminders and anything overdue")}
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/plan">
                {t("All bills")} <ArrowRight />
              </Link>
            </Button>
          }
        >
          {d.bills.length || d.upcoming_auto.length || d.reminders.length ? (
            <ul className="divide-y divide-border">
              {d.reminders.map((r) => (
                <li key={`m${r.id}`}>
                  <Link href={r.vehicle_id ? `/car?id=${r.vehicle_id}` : `/property?id=${r.property_id}`} className="flex items-center gap-3 py-2.5 hover:text-primary-text">
                    <div className="w-14 shrink-0 text-xs text-muted-foreground">{formatDate(r.due_date, { day: "numeric", month: "short" })}</div>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                        <BellRing className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                        {r.label}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t("Reminder")} · {r.owner_name}
                      </p>
                    </div>
                    <ReminderBadge r={r} />
                    {r.amount_cents ? <Money cents={-r.amount_cents} className="text-sm" /> : null}
                  </Link>
                </li>
              ))}
              {d.bills.map((b) => (
                <li key={`b${b.bill.id}-${b.due_date}`} className="flex items-center gap-3 py-2.5">
                  <div className="w-14 shrink-0 text-xs text-muted-foreground">{formatDate(b.due_date, { day: "numeric", month: "short" })}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{b.bill.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t("Bill")} · {b.bill.account_name}
                    </p>
                  </div>
                  {b.status === "overdue" ? <Badge tone="danger">{t("Overdue")}</Badge> : null}
                  <Money cents={-b.amount_cents} className="text-sm" />
                  <ActionButton action={markBillPaidAction.bind(null, b.bill.id, b.due_date)} done={t("{name} marked as paid", { name: b.bill.name })}>
                    {t("Paid")}
                  </ActionButton>
                </li>
              ))}
              {d.upcoming_auto.map((r) => (
                <li key={`r${r.id}`} className="flex items-center gap-3 py-2.5">
                  <div className="w-14 shrink-0 text-xs text-muted-foreground">{formatDate(r.next_date, { day: "numeric", month: "short" })}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{r.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.kind === "income" ? t("Income") : t("Subscription")} · {t("added automatically")} · {r.account_name}
                    </p>
                  </div>
                  <Money cents={r.kind === "income" ? r.amount_cents : -r.amount_cents} tone={r.kind === "income" ? "auto" : undefined} sign className="text-sm" />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={CalendarClock} title={t("Nothing due soon")} text={t("Add income, bills and subscriptions to see what's coming.")} />
          )}
        </Panel>

        <Panel
          title={t("Accounts")}
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/accounts">
                {t("Manage")} <ArrowRight />
              </Link>
            </Button>
          }
        >
          {d.accounts.length ? (
            <ul className="divide-y divide-border">
              {d.accounts.map((a) => (
                <li key={a.id}>
                  <Link href={`/accounts?account=${a.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-primary-text">
                    <span className="truncate text-sm font-medium">{a.name}</span>
                    <Money cents={a.balance_cents} tone={a.balance_cents < 0 ? "auto" : undefined} className="text-sm" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Wallet}
              title={t("Add your first account")}
              text={t("A bank account, cash or savings, with today's balance.")}
              action={
                <Button asChild>
                  <Link href="/accounts">{t("Add account")}</Link>
                </Button>
              }
            />
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title={t("Portfolio value")}
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/portfolio">
                {t("Portfolio")} <ArrowRight />
              </Link>
            </Button>
          }
        >
          {d.history.length ? (
            <LineChart label={t("Portfolio value over time")} points={d.history.map((h) => ({ date: h.date, value: h.value_cents, base: h.cost_cents }))} />
          ) : (
            <EmptyState icon={BarChart3} title={t("No investments yet")} text={t("Add an asset and a purchase on the Portfolio page.")} />
          )}
        </Panel>
        <Panel title={t("Recent transactions")}>
          {d.recent.length ? <TransactionList items={d.recent} editable={false} /> : <p className="py-6 text-center text-sm text-muted-foreground">{t("No transactions yet.")}</p>}
        </Panel>
      </div>
    </Page>
  );
}
