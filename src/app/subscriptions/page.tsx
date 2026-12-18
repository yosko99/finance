/**
 * External dependencies
 */
import { Repeat, Wallet } from "lucide-react";
import Link from "next/link";

/**
 * Internal dependencies
 */
import { EmptyState, Money, Page, Panel, Stat } from "@/components/kit";
import { RecurringDialog, RecurringList } from "@/components/recurring";
import { TransactionList } from "@/components/transactions";
import { Button } from "@/components/ui/button";
import { addDays, formatDate, today } from "@/lib/dates";
import { listAccounts } from "@/server/accounts";
import { listCategories } from "@/server/categories";
import { listRecurring } from "@/server/recurring";
import { listTransactions } from "@/server/transactions";

export default function SubscriptionsPage() {
  const accounts = listAccounts();
  const categories = listCategories();
  const subs = listRecurring("subscription");
  const active = subs.filter((s) => s.active);
  const monthly = active.reduce((s, r) => s + r.monthly_cents, 0);
  const t = today();
  const soon = active.filter((s) => s.next_date && s.next_date <= addDays(t, 7)).sort((a, b) => (a.next_date as string).localeCompare(b.next_date as string));
  const charges = listTransactions({ limit: 500, from: addDays(t, -365) }).filter((x) => x.source === "subscription");
  const yearCharged = charges.reduce((s, x) => s - x.amount_cents, 0);

  if (!accounts.length) {
    return (
      <Page title="Subscriptions">
        <Panel>
          <EmptyState
            icon={Wallet}
            title="Add an account first"
            text="Subscriptions are taken from an account."
            action={
              <Button asChild>
                <Link href="/accounts">Go to accounts</Link>
              </Button>
            }
          />
        </Panel>
      </Page>
    );
  }

  return (
    <Page title="Subscriptions" subtitle="Taken from the account automatically on each charge date." actions={<RecurringDialog kind="subscription" accounts={accounts} categories={categories} />}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="A month" value={<Money cents={monthly} />} hint={`${active.length} active`} icon={Repeat} />
        <Stat label="A year" value={<Money cents={monthly * 12} />} hint="At today's prices" />
        <Stat
          label="Next 7 days"
          value={<Money cents={soon.reduce((s, r) => s + r.amount_cents, 0)} />}
          hint={soon.length ? soon.map((s) => `${s.name} ${formatDate(s.next_date, { day: "numeric", month: "short" })}`).join(", ") : "Nothing renews this week"}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Your subscriptions">
          {subs.length ? (
            <RecurringList items={subs} accounts={accounts} categories={categories} />
          ) : (
            <EmptyState icon={Repeat} title="No subscriptions yet" text="Streaming, phone, gym, cloud storage… add them and they're charged on their date." action={<RecurringDialog kind="subscription" accounts={accounts} categories={categories} />} />
          )}
        </Panel>
        <Panel title="Charged in the last 12 months" description={<>Total <Money cents={yearCharged} /></>}>
          {charges.length ? <TransactionList items={charges.slice(0, 30)} categories={categories} /> : <p className="py-6 text-center text-sm text-muted-foreground">No charges yet.</p>}
        </Panel>
      </div>
    </Page>
  );
}
