/**
 * External dependencies
 */
import { ArrowDownLeft, ArrowRight, BellRing, CalendarClock, type LucideIcon, Receipt, Repeat } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Internal dependencies
 */
import { markBillPaidAction } from "@/app/actions";
import { ActionButton } from "@/components/client/forms";
import { EmptyState, Money, Panel } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { addDays, formatDate, today } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { overview } from "@/server/dashboard";

type Overview = Awaited<ReturnType<typeof overview>>;

type Item = {
  key: string;
  date: string;
  icon: LucideIcon;
  name: string;
  meta: string;
  cents: number | null;
  href?: string;
  action?: ReactNode;
};

function items(d: Overview): Item[] {
  const list: Item[] = [
    ...d.reminders.map((r) => ({
      key: `m${r.id}`,
      date: r.due_date,
      icon: BellRing,
      name: r.label,
      meta: `${t("Reminder")} · ${r.owner_name}`,
      cents: r.amount_cents ? -r.amount_cents : null,
      href: r.vehicle_id ? `/car?id=${r.vehicle_id}` : `/property?id=${r.property_id}`,
    })),
    ...d.bills.map((b) => ({
      key: `b${b.bill.id}-${b.due_date}`,
      date: b.due_date,
      icon: Receipt,
      name: b.bill.name,
      meta: `${t("Bill")} · ${b.bill.account_name}`,
      cents: -b.amount_cents,
      action: (
        <ActionButton action={markBillPaidAction.bind(null, b.bill.id, b.due_date)} done={t("{name} marked as paid", { name: b.bill.name })}>
          {t("Paid")}
        </ActionButton>
      ),
    })),
    ...d.upcoming_auto.map((r) => ({
      key: `r${r.id}`,
      date: r.next_date as string,
      icon: r.kind === "income" ? ArrowDownLeft : Repeat,
      name: r.name,
      meta: `${r.kind === "income" ? t("Income") : t("Subscription")} · ${t("added automatically")} · ${r.account_name}`,
      cents: r.kind === "income" ? r.amount_cents : -r.amount_cents,
    })),
  ];
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

export function ComingUp({ d, className }: { d: Overview; className?: string }) {
  const now = today();
  const week = addDays(now, 7);
  const all = items(d);
  const groups = [
    { key: "overdue", label: t("Overdue"), items: all.filter((i) => i.date < now) },
    { key: "today", label: t("Today"), items: all.filter((i) => i.date === now) },
    { key: "week", label: t("Next 7 days"), items: all.filter((i) => i.date > now && i.date <= week) },
    { key: "later", label: t("Later"), items: all.filter((i) => i.date > week) },
  ].filter((g) => g.items.length);
  const out = all.reduce((s, i) => s + (i.cents && i.cents < 0 ? -i.cents : 0), 0);
  const into = all.reduce((s, i) => s + (i.cents && i.cents > 0 ? i.cents : 0), 0);
  const overdue = groups.find((g) => g.key === "overdue")?.items.length ?? 0;
  return (
    <Panel
      className={cn("flex flex-col", className)}
      bodyClassName="flex min-h-0 flex-1 flex-col"
      title={t("Coming up")}
      action={
        <Button variant="ghost" size="sm" asChild>
          <Link href="/plan">
            {t("All bills")} <ArrowRight />
          </Link>
        </Button>
      }
    >
      {all.length ? (
        <>
          <dl className={cn("grid gap-2", overdue ? "grid-cols-3" : "grid-cols-2")}>
            <div className="min-w-0 rounded-md bg-secondary px-2.5 py-2 sm:px-3">
              <dt className="text-xs text-muted-foreground">{t("Money out")}</dt>
              <dd>
                <Money cents={out} className="text-sm font-semibold sm:text-base" />
              </dd>
            </div>
            <div className="min-w-0 rounded-md bg-secondary px-2.5 py-2 sm:px-3">
              <dt className="text-xs text-muted-foreground">{t("Money in")}</dt>
              <dd>
                <Money cents={into} className="text-sm font-semibold sm:text-base" />
              </dd>
            </div>
            {overdue ? (
              <div className="min-w-0 rounded-md bg-destructive/10 px-2.5 py-2 text-destructive sm:px-3">
                <dt className="text-xs">{t("Overdue")}</dt>
                <dd className="stat-number text-sm font-semibold sm:text-base">{overdue}</dd>
              </div>
            ) : null}
          </dl>
          <div className="-mr-2 mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto pr-2">
            {groups.map((g) => (
              <section key={g.key} aria-labelledby={`coming-${g.key}`}>
                <h3 id={`coming-${g.key}`} className={cn("eyebrow sticky top-0 z-10 bg-card py-1.5", g.key === "overdue" && "text-destructive")}>
                  {g.label}
                </h3>
                <ul className="divide-y divide-border">
                  {g.items.map((i) => (
                    <ComingUpRow key={i.key} item={i} overdue={g.key === "overdue"} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      ) : (
        <EmptyState icon={CalendarClock} title={t("Nothing due soon")} text={t("Add income, bills and subscriptions to see what's coming.")} />
      )}
    </Panel>
  );
}

function ComingUpRow({ item, overdue }: { item: Item; overdue: boolean }) {
  const Icon = item.icon;
  const body = (
    <>
      <div className={cn("flex w-11 shrink-0 flex-col items-center rounded-md py-1 leading-tight", overdue ? "bg-destructive/10 text-destructive" : "bg-secondary")}>
        <span className={cn("text-[10px] uppercase", !overdue && "text-muted-foreground")}>{formatDate(item.date, overdue ? { month: "short" } : { weekday: "short" })}</span>
        <span className="text-sm font-semibold">{formatDate(item.date, { day: "numeric" })}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.name}</p>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Icon className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">{item.meta}</span>
        </p>
      </div>
      {item.cents !== null ? <Money cents={item.cents} tone={item.cents > 0 ? "auto" : undefined} sign={item.cents > 0} className="text-sm" /> : null}
    </>
  );
  if (item.href) {
    return (
      <li>
        <Link href={item.href} className="flex items-center gap-3 py-2.5 hover:text-primary-text">
          {body}
        </Link>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 py-2.5">
      {body}
      {item.action}
    </li>
  );
}
