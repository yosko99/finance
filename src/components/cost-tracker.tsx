/**
 * External dependencies
 */
import { Archive, Car, Home, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";

/**
 * Internal dependencies
 */
import { addCostAction, archiveOwnerAction, deleteCostAction, savePropertyAction, saveVehicleAction, updateCostAction } from "@/app/actions";
import { Bars } from "@/components/client/charts";
import { RemindersPanel } from "@/components/reminders";
import { ActionButton, FormDialog } from "@/components/client/forms";
import { AccountSelect, AmountInput } from "@/components/fields";
import { EmptyState, Field, Money, Page, Panel, Stat } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { formatDate, formatMonth, today } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { type Account, listAccounts } from "@/server/accounts";
import { CAR_KINDS, type Cost, costSummary, kindLabel, listProperties, listVehicles, type Owner, PROPERTY_KINDS, type Property, USAGES, type Vehicle } from "@/server/costs";

function OwnerDialog({ owner, item }: { owner: Owner; item?: Property | Vehicle }) {
  const isProperty = owner === "property";
  const p = item as Property | undefined;
  const v = item as Vehicle | undefined;
  return (
    <FormDialog
      title={item ? `Edit ${item.name}` : isProperty ? "Add property" : "Add car"}
      action={isProperty ? savePropertyAction.bind(null, item?.id ?? null) : saveVehicleAction.bind(null, item?.id ?? null)}
      trigger={
        item ? (
          <Button variant="outline" size="sm">
            <Pencil /> Edit
          </Button>
        ) : (
          <Button variant="outline">
            <Plus /> {isProperty ? "Add property" : "Add car"}
          </Button>
        )
      }
    >
      <Field label="Name">
        <Input name="name" required defaultValue={item?.name} placeholder={isProperty ? "Flat in Sofia" : "Family car"} />
      </Field>
      {isProperty ? (
        <>
          <Field label="How you use it">
            <NativeSelect name="usage" defaultValue={p?.usage ?? "home"}>
              {USAGES.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Address (optional)">
            <Input name="address" defaultValue={p?.address ?? undefined} />
          </Field>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Make">
              <Input name="make" defaultValue={v?.make ?? undefined} placeholder="Toyota" />
            </Field>
            <Field label="Model">
              <Input name="model" defaultValue={v?.model ?? undefined} placeholder="Corolla" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Year">
              <Input name="year" inputMode="numeric" defaultValue={v?.year ?? undefined} />
            </Field>
            <Field label="Plate">
              <Input name="plate" defaultValue={v?.plate ?? undefined} />
            </Field>
          </div>
        </>
      )}
      <Field label="Note (optional)">
        <Textarea name="note" rows={2} defaultValue={item?.note ?? undefined} />
      </Field>
    </FormDialog>
  );
}

function CostFields({ owner, accounts, lastMileage, cost }: { owner: Owner; accounts: Account[]; lastMileage: number | null; cost?: Cost }) {
  const isProperty = owner === "property";
  const kinds: readonly { value: string; label: string }[] = isProperty ? PROPERTY_KINDS : CAR_KINDS;
  const account = <AccountSelect accounts={accounts} noneLabel="Don't change a balance" label="Account" defaultValue={cost ? cost.account_id : undefined} />;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <NativeSelect name="kind" defaultValue={cost?.kind ?? kinds[0].value}>
            {kinds.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Amount (€)">
          <AmountInput defaultCents={cost?.amount_cents} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date">
          <Input type="date" name="date" required defaultValue={cost?.date ?? today()} />
        </Field>
        {isProperty ? (
          account
        ) : (
          <Field label="Odometer (km, optional)">
            <Input name="mileage" inputMode="numeric" defaultValue={cost?.mileage ?? undefined} placeholder={lastMileage ? String(lastMileage) : undefined} />
          </Field>
        )}
      </div>
      {!isProperty ? account : null}
      <Field label="Note (optional)">
        <Input name="note" defaultValue={cost?.note ?? undefined} />
      </Field>
    </>
  );
}

export function CostTracker({ owner, selectedId }: { owner: Owner; selectedId?: string }) {
  const isProperty = owner === "property";
  const items: (Property | Vehicle)[] = isProperty ? listProperties() : listVehicles();
  const accounts = listAccounts();
  const basePath = isProperty ? "/property" : "/car";
  const current = items.find((i) => String(i.id) === selectedId) ?? items[0];
  const Icon = isProperty ? Home : Car;

  if (!current) {
    return (
      <Page title={isProperty ? "Property" : "Car"} subtitle={isProperty ? "Rent, mortgage, utilities, repairs and rent you receive." : "Fuel, insurance, service, tolls and every other car cost."}>
        <Panel>
          <EmptyState icon={Icon} title={isProperty ? "No property yet" : "No car yet"} text={isProperty ? "Add the home you live in or one you rent out." : "Add a car to track what it costs you."} action={<OwnerDialog owner={owner} />} />
        </Panel>
      </Page>
    );
  }

  const s = costSummary(owner, current.id);
  const vehicle = !isProperty ? (current as Vehicle) : null;
  const property = isProperty ? (current as Property) : null;
  const subtitle = property
    ? [USAGES.find((u) => u.value === property.usage)?.label, property.address].filter(Boolean).join(" · ")
    : [vehicle?.make, vehicle?.model, vehicle?.year, vehicle?.plate].filter(Boolean).join(" · ");

  return (
    <Page
      title={isProperty ? "Property" : "Car"}
      subtitle={isProperty ? "Rent, mortgage, utilities, repairs and rent you receive." : "Fuel, insurance, service, tolls and every other car cost."}
      actions={
        <>
          <OwnerDialog owner={owner} />
          <FormDialog
            title={`Add cost · ${current.name}`}
            description="Taken from the account you pick (rent received is added to it)."
            action={addCostAction.bind(null, owner, current.id)}
            done="Cost added"
            trigger={
              <Button>
                <Plus /> {isProperty ? "Add cost or rent" : "Add cost"}
              </Button>
            }
          >
            <CostFields owner={owner} accounts={accounts} lastMileage={s.last_mileage} />
          </FormDialog>
        </>
      }
    >
      {items.length > 1 ? (
        <nav className="flex flex-wrap gap-2" aria-label={isProperty ? "Properties" : "Cars"}>
          {items.map((i) => (
            <Link key={i.id} href={`${basePath}?id=${i.id}`} className={cn("rounded-full border border-border px-3.5 py-1.5 text-sm font-medium", i.id === current.id ? "bg-foreground text-background" : "bg-card hover:bg-accent")}>
              {i.name}
            </Link>
          ))}
        </nav>
      ) : null}

      <section className="card-hero flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-sm bg-primary text-primary-foreground">
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xl">{current.name}</h2>
            {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
        </div>
        <div className="flex gap-2">
          <OwnerDialog owner={owner} item={current} />
          <ActionButton action={archiveOwnerAction.bind(null, owner, current.id)} confirm={`Archive ${current.name}? Its costs stay in your accounts and budget.`}>
            <Archive /> Archive
          </ActionButton>
        </div>
      </section>

      <RemindersPanel owner={owner} ownerId={current.id} accounts={accounts} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="This month" value={<Money cents={s.this_month_cents} />} />
        <Stat label="This year" value={<Money cents={s.this_year_cents} />} />
        <Stat label="Average a month" value={<Money cents={s.avg_month_cents} />} hint="Last 12 months" />
        {isProperty ? (
          <Stat label="Rent received this year" value={<Money cents={s.income_year_cents} tone={s.income_year_cents ? "auto" : undefined} />} />
        ) : (
          <Stat label="Odometer" value={s.last_mileage ? `${s.last_mileage.toLocaleString("en-IE")} km` : "—"} hint="Highest reading entered" />
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Last 12 months">
          <Bars
            label="Costs per month"
            data={s.months.map((m) => ({
              label: formatMonth(m.month).slice(0, 3),
              title: formatMonth(m.month),
              note: isProperty && m.income_cents ? `Net ${formatCents(m.income_cents - m.spent_cents)}` : undefined,
              values: isProperty && s.income_year_cents ? [
                { name: "Costs", cents: m.spent_cents, color: "chart-1" },
                { name: "Rent received", cents: m.income_cents, color: "chart-3" },
              ] : [{ name: "Costs", cents: m.spent_cents, color: "chart-1" }],
            }))}
          />
        </Panel>
        <Panel title="Where it goes" description="Last 12 months">
          {s.by_kind.length ? (
            <ul className="space-y-3">
              {s.by_kind.map((k) => {
                const total = s.by_kind.reduce((sum, x) => sum + x.cents, 0);
                return (
                  <li key={k.kind}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>{k.label}</span>
                      <Money cents={k.cents} />
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${(k.cents / total) * 100}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No costs yet.</p>
          )}
        </Panel>
      </div>

      <Panel title="All entries">
        {s.costs.length ? (
          <ul className="divide-y divide-border">
            {s.costs.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5">
                <div className="w-20 shrink-0 text-xs text-muted-foreground">{formatDate(c.date)}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{kindLabel(owner, c.kind)}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[c.note, c.mileage ? `${c.mileage.toLocaleString("en-IE")} km` : null, c.account_name ?? "No account"].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {c.kind === "rent_income" ? <Badge tone="success">Income</Badge> : null}
                <Money cents={c.kind === "rent_income" ? c.amount_cents : -c.amount_cents} tone={c.kind === "rent_income" ? "auto" : undefined} sign className="text-sm" />
                <FormDialog
                  title={`Edit · ${kindLabel(owner, c.kind)}`}
                  description="The account's balance follows the change."
                  action={updateCostAction.bind(null, c.id)}
                  done="Saved"
                  trigger={
                    <Button variant="ghost" size="icon-sm" aria-label="Edit entry" title="Edit">
                      <Pencil />
                    </Button>
                  }
                >
                  <CostFields owner={owner} accounts={accounts} lastMileage={s.last_mileage} cost={c} />
                </FormDialog>
                <ActionButton variant="ghost" size="icon-sm" title="Delete" action={deleteCostAction.bind(null, c.id)} confirm="Delete this entry? Its amount goes back to the account.">
                  <Trash2 />
                </ActionButton>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={Icon} title="Nothing logged yet" text={isProperty ? "Add a utility bill, repair or the rent you received." : "Add fuel, insurance or a service."} />
        )}
      </Panel>
    </Page>
  );
}
