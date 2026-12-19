/**
 * External dependencies
 */
import { Repeat, Wallet } from "lucide-react";
import Link from "next/link";

/**
 * Internal dependencies
 */
import { prepareRequest } from "@/server/request";
import { EmptyState, Money, Page, Panel, Stat } from "@/components/kit";
import { RecurringDialog, RecurringList } from "@/components/recurring";
import { TransactionList } from "@/components/transactions";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { addDays, formatDate, today } from "@/lib/dates";
import { listAccounts } from "@/server/accounts";
import { listCategories } from "@/server/categories";
import { listRecurring } from "@/server/recurring";
import { listTransactions } from "@/server/transactions";

export default async function SubscriptionsPage() {
  await prepareRequest();
  const accounts = await listAccounts();
  const categories = await listCategories();
  const subs = await listRecurring("subscription");
  const active = subs.filter((s) => s.active);
  const monthly = active.reduce((s, r) => s + r.monthly_cents, 0);
  const now = today();
  const soon = active.filter((s) => s.next_date && s.next_date <= addDays(now, 7)).sort((a, b) => (a.next_date as string).localeCompare(b.next_date as string));
  const charges = (await listTransactions({ limit: 500, from: addDays(now, -365) })).filter((x) => x.source === "subscription");
  const yearCharged = charges.reduce((s, x) => s - x.amount_cents, 0);

  if (!accounts.length) {
    return (
      <Page title={t("Subscriptions")}>
        <Panel>
          <EmptyState
            icon={Wallet}
            title={t("Add an account first")}
            text={t("Subscriptions are taken from an account.")}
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
    <Page title={t("Subscriptions")} subtitle={t("Taken from the account automatically on each charge date.")} actions={<RecurringDialog kind="subscription" accounts={accounts} categories={categories} />}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label={t("A month")} value={<Money cents={monthly} />} hint={t("Active: {n}", { n: active.length })} icon={Repeat} />
        <Stat label={t("A year")} value={<Money cents={monthly * 12} />} hint={t("At today's prices")} />
        <Stat
          label={t("Next 7 days")}
          value={<Money cents={soon.reduce((s, r) => s + r.amount_cents, 0)} />}
          hint={soon.length ? soon.map((s) => `${s.name} ${formatDate(s.next_date, { day: "numeric", month: "short" })}`).join(", ") : t("Nothing renews this week")}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title={t("Your subscriptions")}>
          {subs.length ? (
            <RecurringList items={subs} accounts={accounts} categories={categories} />
          ) : (
            <EmptyState icon={Repeat} title={t("No subscriptions yet")} text={t("Streaming, phone, gym, cloud storage… add them and they're charged on their date.")} action={<RecurringDialog kind="subscription" accounts={accounts} categories={categories} />} />
          )}
        </Panel>
        <Panel title={t("Charged in the last 12 months")} description={<>{t("Total")} <Money cents={yearCharged} /></>}>
          {charges.length ? <TransactionList items={charges.slice(0, 30)} categories={categories} /> : <p className="py-6 text-center text-sm text-muted-foreground">{t("No charges yet.")}</p>}
        </Panel>
      </div>
    </Page>
  );
}
