/**
 * External dependencies
 */
import { ArrowRight, BarChart3, Flag, PieChart, Target, Wallet } from "lucide-react";
import Link from "next/link";

/**
 * Internal dependencies
 */
import { prepareRequest } from "@/server/request";
import { addCostForAction, addPurchaseAction, addTransactionAction, setNetWorthTargetAction } from "@/app/actions";
import { LineChart } from "@/components/charts";
import { CashFlowSankey, Donut, NetWorthChart } from "@/components/client/dashboard-charts";
import { FormDialog } from "@/components/client/forms";
import { HideMoneyToggle } from "@/components/client/hide-money";
import { PurchaseFields } from "@/components/client/purchase-fields";
import { QuickAdd, type QuickAddItem } from "@/components/client/quick-add";
import { TransactionFields } from "@/components/client/transaction-fields";
import { ComingUp } from "@/components/coming-up";
import { QuickCostFields } from "@/components/cost-tracker";
import { AmountInput } from "@/components/fields";
import { Change, EmptyState, Field, Money, Page, Panel, ProgressBar, Stat } from "@/components/kit";
import { TransactionList } from "@/components/transactions";
import { Button } from "@/components/ui/button";
import { t, tp } from "@/i18n";
import { formatDate, formatMonth } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { listAccounts } from "@/server/accounts";
import { listCategories } from "@/server/categories";
import { listProperties, listVehicles } from "@/server/costs";
import { CASH_FLOW_DAYS, cashFlow, overview } from "@/server/dashboard";
import { listAssets } from "@/server/portfolio";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ flow?: string }> }) {
  await prepareRequest();
  const params = await searchParams;
  const days = CASH_FLOW_DAYS.find((n) => String(n) === params.flow) ?? 90;
  const d = await overview();
  const flow = await cashFlow(days);
  const saved = d.month.income_cents - d.month.spent_cents;
  const target = d.target;
  const [accounts, categories, assets, properties, vehicles] = await Promise.all([listAccounts(), listCategories(), listAssets(), listProperties(), listVehicles()]);
  const quick: QuickAddItem[] = [];
  if (accounts.length) {
    quick.push({
      key: "spending",
      label: t("Add spending"),
      title: t("Add spending"),
      description: t("Groceries, a dinner, a gift… taken from the account straight away."),
      done: t("Spending added"),
      action: addTransactionAction,
      fields: <TransactionFields accounts={accounts} categories={categories} kinds={["out"]} />,
    });
  }
  if (assets.length) {
    quick.push({
      key: "purchase",
      label: t("Add purchase"),
      title: t("Add purchase"),
      description: t("Adds to the asset and takes the money from the account."),
      done: t("Purchase added"),
      action: addPurchaseAction,
      fields: <PurchaseFields assets={assets} accounts={accounts} />,
    });
  }
  if (properties.length) {
    quick.push({
      key: "property",
      label: t("Add cost or rent"),
      title: properties.length === 1 ? t("Add cost · {name}", { name: properties[0].name }) : t("Add cost or rent"),
      description: t("Taken from the account you pick (rent received is added to it)."),
      done: t("Cost added"),
      action: addCostForAction.bind(null, "property"),
      fields: <QuickCostFields owner="property" items={properties} accounts={accounts} />,
    });
  }
  if (vehicles.length) {
    quick.push({
      key: "car",
      label: t("Add cost"),
      title: vehicles.length === 1 ? t("Add cost · {name}", { name: vehicles[0].name }) : t("Add cost"),
      description: t("Taken from the account you pick (rent received is added to it)."),
      done: t("Cost added"),
      action: addCostForAction.bind(null, "vehicle"),
      fields: <QuickCostFields owner="vehicle" items={vehicles} accounts={accounts} />,
    });
  }
  return (
    <Page title={t("Dashboard")} subtitle={formatMonth(d.month.month)} actions={quick.length ? <QuickAdd items={quick} /> : undefined}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_20rem]">
        <section className="@container card-hero rounded-lg border border-border bg-card p-4 sm:p-6" aria-labelledby="nw-title">
          <div className="flex flex-col gap-4 @xl:flex-row @xl:items-start @xl:justify-between">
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
            </div>
            {target ? (
              <div className="relative -m-1.5 rounded-md p-1.5 text-xs hover:bg-secondary @xl:w-64 @xl:shrink-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1 text-muted-foreground">
                    <Flag className="h-3 w-3 shrink-0" aria-hidden /> {t("Target")} <Money cents={target.target_cents} className="font-semibold text-foreground" />
                  </span>
                  <span className="stat-number">{Math.min(100, Math.floor(target.pct))}%</span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar goal value={d.net_worth_cents} max={target.target_cents} label={t("Progress to net worth target")} className="h-1.5" />
                </div>
                <p className="mt-1.5 text-muted-foreground">
                  {target.reached ? (
                    <span className="font-medium text-success">{t("Target reached")}</span>
                  ) : (
                    <>
                      <span className="whitespace-nowrap">
                        <Money cents={target.left_cents} /> {t("to go")}
                      </span>{" "}
                      ·{" "}
                      <span className="whitespace-nowrap">
                        {target.eta
                          ? t("on pace for {date}", { date: formatDate(target.eta, { month: "short", year: "numeric" }) })
                          : target.pace_per_month_cents === null
                            ? t("ETA after 2 months of history")
                            : t("no growth in 6 months")}
                      </span>
                    </>
                  )}
                </p>
                <FormDialog
                  title={t("Net worth target")}
                  description={t("The net worth you are working towards. Leave it empty to remove the target.")}
                  action={setNetWorthTargetAction}
                  trigger={<button type="button" className="absolute inset-0 rounded-md" aria-label={t("Edit target")} />}
                >
                  <Field label={t("Target amount")}>
                    <AmountInput name="target" required={false} defaultCents={target.target_cents} />
                  </Field>
                </FormDialog>
              </div>
            ) : (
              <FormDialog
                title={t("Net worth target")}
                description={t("The net worth you are working towards. Leave it empty to remove the target.")}
                action={setNetWorthTargetAction}
                trigger={
                  <Button variant="ghost" size="sm" className="-my-1.5 self-start">
                    <Target /> {t("Set target")}
                  </Button>
                }
              >
                <Field label={t("Target amount")}>
                  <AmountInput name="target" required={false} />
                </Field>
              </FormDialog>
            )}
          </div>
          <div className="mt-4">
            <NetWorthChart points={d.net_worth_history} target={target} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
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
        </section>

        {d.breakdown.length ? (
          <Panel className="order-last lg:order-none" title={t("Net worth by type")}>
            <Donut slices={d.breakdown} label={t("Net worth by type")} />
          </Panel>
        ) : null}

        <ComingUp d={d} className="max-h-[28rem] lg:col-start-1 lg:row-start-2 lg:max-h-none lg:min-h-0" />

        <Panel
          className="flex max-h-[28rem] flex-col lg:col-start-2 lg:row-start-2 lg:max-h-none lg:min-h-0"
          bodyClassName="min-h-0 flex-1 overflow-y-auto"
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("Income this month")} value={<Money cents={d.month.income_cents} />} hint={<>{t("Planned per month:")} <Money cents={d.plan.income_cents} /></>} />
        <Stat label={t("Spent this month")} value={<Money cents={d.month.spent_cents} />} hint={t("Investments and transfers not counted")} />
        <Stat label={t("Saved this month")} value={<Money cents={saved} tone="auto" />} hint={d.month.income_cents > 0 ? t("{pct}% of income", { pct: Math.round((saved / d.month.income_cents) * 100) }) : undefined} />
        <Stat label={t("Left after fixed costs")} value={<Money cents={d.plan.left_cents} tone="auto" />} hint={t("Monthly income − bills − subscriptions")} />
      </div>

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
