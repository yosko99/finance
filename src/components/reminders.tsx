/**
 * External dependencies
 */
import { BellRing, CheckCircle2, Pencil, Plus, Trash2 } from "lucide-react";

/**
 * Internal dependencies
 */
import { completeReminderAction, deleteReminderAction, saveReminderAction } from "@/app/actions";
import { ActionButton, FormDialog } from "@/components/client/forms";
import { AccountSelect, AmountInput } from "@/components/fields";
import { Field, Money, Panel } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { labelled, t, tp } from "@/i18n";
import { formatDate, today } from "@/lib/dates";
import type { Account } from "@/server/accounts";
import type { Owner } from "@/server/costs";
import { listReminders, type Reminder, reminderHint, reminderKinds } from "@/server/reminders";

const REPEATS = [
  labelled("", "Doesn't repeat"),
  labelled("1", "Every month"),
  labelled("3", "Every 3 months"),
  labelled("6", "Every 6 months"),
  labelled("12", "Every year"),
  labelled("24", "Every 2 years"),
];

const LEAD_DAYS = [0, 3, 7, 14, 30, 60];

const DEFAULT_KIND: Record<Owner, string> = { vehicle: "insurance", property: "tax" };

function ownerTexts(owner: Owner): { description: string; empty: string; placeholder: string } {
  if (owner === "vehicle") {
    return {
      description: t("Insurance, vignette, inspection, service and other dates not to miss"),
      empty: t("No reminders yet. Add insurance, the vignette or the next inspection so they don't sneak up on you."),
      placeholder: t("e.g. Civil liability"),
    };
  }
  return {
    description: t("Property tax, insurance, rent, building fees and other dates not to miss"),
    empty: t("No reminders yet. Add the property tax, home insurance or a contract renewal so they don't sneak up on you."),
    placeholder: t("e.g. Home insurance"),
  };
}

export function repeatLabel(months: number | null): string {
  if (!months) {
    return t("Once");
  }
  return REPEATS.find((r) => r.value === String(months))?.label ?? t("Every {n} months", { n: months });
}

export function ReminderBadge({ r }: { r: Reminder }) {
  if (r.status === "overdue") {
    return <Badge tone="danger">{reminderHint(r)}</Badge>;
  }
  if (r.status === "soon") {
    return <Badge tone="warning">{reminderHint(r)}</Badge>;
  }
  return <Badge>{reminderHint(r)}</Badge>;
}

function ReminderDialog({ owner, ownerId, reminder }: { owner: Owner; ownerId: number; reminder?: Reminder }) {
  const repeat = reminder ? (reminder.every_months ? String(reminder.every_months) : "") : "12";
  const repeatKnown = REPEATS.some((r) => r.value === repeat);
  return (
    <FormDialog
      title={reminder ? t("Edit {name}", { name: reminder.label }) : t("Add reminder")}
      description={t("Shows on this page and the dashboard when it's close. Mark it done to log the cost and move to the next date.")}
      action={saveReminderAction.bind(null, owner, ownerId, reminder?.id ?? null)}
      done={reminder ? t("Reminder saved") : t("Reminder added")}
      trigger={
        reminder ? (
          <Button variant="ghost" size="icon-sm" aria-label={t("Edit {name}", { name: reminder.label })}>
            <Pencil />
          </Button>
        ) : (
          <Button variant="outline" size="sm">
            <Plus /> {t("Add reminder")}
          </Button>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("For")}>
          <NativeSelect name="kind" defaultValue={reminder?.kind ?? DEFAULT_KIND[owner]}>
            {reminderKinds(owner).map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("Name (optional)")}>
          <Input name="title" defaultValue={reminder?.title ?? undefined} placeholder={ownerTexts(owner).placeholder} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Due date")}>
          <Input type="date" name="due_date" required defaultValue={reminder?.due_date ?? today()} />
        </Field>
        <Field label={t("Repeats")}>
          <NativeSelect name="every_months" defaultValue={repeat}>
            {REPEATS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
            {!repeatKnown ? <option value={repeat}>{repeatLabel(reminder?.every_months ?? null)}</option> : null}
          </NativeSelect>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Remind me")}>
          <NativeSelect name="remind_days_before" defaultValue={String(reminder?.remind_days_before ?? 14)}>
            {LEAD_DAYS.map((d) => (
              <option key={d} value={d}>
                {d === 0 ? t("On the day") : tp("{n} day before", "{n} days before", d)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("Expected cost (€, optional)")}>
          <AmountInput required={false} defaultCents={reminder?.amount_cents} placeholder={t("Optional")} />
        </Field>
      </div>
      <Field label={t("Note (optional)")}>
        <Textarea name="note" rows={2} defaultValue={reminder?.note ?? undefined} />
      </Field>
    </FormDialog>
  );
}

function DoneDialog({ owner, reminder, accounts }: { owner: Owner; reminder: Reminder; accounts: Account[] }) {
  return (
    <FormDialog
      title={t("Done: {name}", { name: reminder.label })}
      description={
        reminder.every_months
          ? t("Logs the cost (if you enter one) and moves the reminder {repeat} from {date}.", { repeat: repeatLabel(reminder.every_months).toLowerCase(), date: formatDate(reminder.due_date) })
          : t("Logs the cost (if you enter one) and closes the reminder.")
      }
      action={completeReminderAction.bind(null, reminder.id)}
      submitLabel={t("Mark as done")}
      trigger={
        <Button variant={reminder.status === "later" ? "outline" : "default"} size="sm">
          <CheckCircle2 /> {t("Done")}
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Done on")}>
          <Input type="date" name="date" required defaultValue={today()} />
        </Field>
        <Field label={t("Amount paid (€)")} hint={t("Leave empty to log no cost")}>
          <AmountInput required={false} defaultCents={reminder.amount_cents} placeholder={t("Optional")} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <AccountSelect accounts={accounts} noneLabel={t("Don't change a balance")} defaultValue={accounts[0]?.id ?? null} label={t("Paid from")} />
        {owner === "vehicle" ? (
          <Field label={t("Odometer (km, optional)")}>
            <Input name="mileage" inputMode="numeric" />
          </Field>
        ) : null}
      </div>
      <Field label={t("Note (optional)")}>
        <Input name="note" />
      </Field>
    </FormDialog>
  );
}

export async function RemindersPanel({ owner, ownerId, accounts }: { owner: Owner; ownerId: number; accounts: Account[] }) {
  const reminders = await listReminders(owner, ownerId);
  const texts = ownerTexts(owner);
  return (
    <Panel title={t("Reminders")} description={texts.description} action={<ReminderDialog owner={owner} ownerId={ownerId} />}>
      {reminders.length ? (
        <ul className="divide-y divide-border">
          {reminders.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <span
                className={
                  r.status === "overdue"
                    ? "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-destructive/12 text-destructive"
                    : r.status === "soon"
                      ? "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-warning/15 text-warning"
                      : "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-secondary text-muted-foreground"
                }
              >
                <BellRing className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 grow basis-40">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {r.label}
                  <ReminderBadge r={r} />
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[formatDate(r.due_date), repeatLabel(r.every_months), r.last_done ? t("last done {date}", { date: formatDate(r.last_done) }) : null, r.note].filter(Boolean).join(" · ")}
                </p>
              </div>
              {r.amount_cents ? <Money cents={-r.amount_cents} className="shrink-0 whitespace-nowrap text-sm text-muted-foreground" /> : null}
              <div className="flex shrink-0 items-center gap-0.5">
                <DoneDialog owner={owner} reminder={r} accounts={accounts} />
                <ReminderDialog owner={owner} ownerId={ownerId} reminder={r} />
                <ActionButton variant="ghost" size="icon-sm" title={t("Delete {name}", { name: r.label })} action={deleteReminderAction.bind(null, r.id)} confirm={t("Delete the {name} reminder?", { name: r.label })}>
                  <Trash2 />
                </ActionButton>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-sm text-muted-foreground">{texts.empty}</p>
      )}
    </Panel>
  );
}
