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
import { formatDate, today } from "@/lib/dates";
import type { Account } from "@/server/accounts";
import type { Owner } from "@/server/costs";
import { listReminders, type Reminder, reminderHint, reminderKinds } from "@/server/reminders";

const REPEATS = [
  { value: "", label: "Doesn't repeat" },
  { value: "1", label: "Every month" },
  { value: "3", label: "Every 3 months" },
  { value: "6", label: "Every 6 months" },
  { value: "12", label: "Every year" },
  { value: "24", label: "Every 2 years" },
];

const LEAD_DAYS = [0, 3, 7, 14, 30, 60];

const DEFAULT_KIND: Record<Owner, string> = { vehicle: "insurance", property: "tax" };

const TEXTS: Record<Owner, { description: string; empty: string; placeholder: string }> = {
  vehicle: {
    description: "Insurance, vignette, inspection, service and other dates not to miss",
    empty: "No reminders yet. Add insurance, the vignette or the next inspection so they don't sneak up on you.",
    placeholder: "e.g. Civil liability",
  },
  property: {
    description: "Property tax, insurance, rent, building fees and other dates not to miss",
    empty: "No reminders yet. Add the property tax, home insurance or a contract renewal so they don't sneak up on you.",
    placeholder: "e.g. Home insurance",
  },
};

export function repeatLabel(months: number | null): string {
  if (!months) {
    return "Once";
  }
  return REPEATS.find((r) => r.value === String(months))?.label ?? `Every ${months} months`;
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
      title={reminder ? `Edit ${reminder.label}` : "Add reminder"}
      description="Shows on this page and the dashboard when it's close. Mark it done to log the cost and move to the next date."
      action={saveReminderAction.bind(null, owner, ownerId, reminder?.id ?? null)}
      done={reminder ? "Reminder saved" : "Reminder added"}
      trigger={
        reminder ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${reminder.label}`}>
            <Pencil />
          </Button>
        ) : (
          <Button variant="outline" size="sm">
            <Plus /> Add reminder
          </Button>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="For">
          <NativeSelect name="kind" defaultValue={reminder?.kind ?? DEFAULT_KIND[owner]}>
            {reminderKinds(owner).map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Name (optional)">
          <Input name="title" defaultValue={reminder?.title ?? undefined} placeholder={TEXTS[owner].placeholder} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Due date">
          <Input type="date" name="due_date" required defaultValue={reminder?.due_date ?? today()} />
        </Field>
        <Field label="Repeats">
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
        <Field label="Remind me">
          <NativeSelect name="remind_days_before" defaultValue={String(reminder?.remind_days_before ?? 14)}>
            {LEAD_DAYS.map((d) => (
              <option key={d} value={d}>
                {d === 0 ? "On the day" : `${d} days before`}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Expected cost (€, optional)">
          <AmountInput required={false} defaultCents={reminder?.amount_cents} placeholder="Optional" />
        </Field>
      </div>
      <Field label="Note (optional)">
        <Textarea name="note" rows={2} defaultValue={reminder?.note ?? undefined} />
      </Field>
    </FormDialog>
  );
}

function DoneDialog({ owner, reminder, accounts }: { owner: Owner; reminder: Reminder; accounts: Account[] }) {
  return (
    <FormDialog
      title={`Done: ${reminder.label}`}
      description={
        reminder.every_months
          ? `Logs the cost (if you enter one) and moves the reminder ${repeatLabel(reminder.every_months).toLowerCase()} from ${formatDate(reminder.due_date)}.`
          : "Logs the cost (if you enter one) and closes the reminder."
      }
      action={completeReminderAction.bind(null, reminder.id)}
      submitLabel="Mark as done"
      trigger={
        <Button variant={reminder.status === "later" ? "outline" : "default"} size="sm">
          <CheckCircle2 /> Done
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Done on">
          <Input type="date" name="date" required defaultValue={today()} />
        </Field>
        <Field label="Amount paid (€)" hint="Leave empty to log no cost">
          <AmountInput required={false} defaultCents={reminder.amount_cents} placeholder="Optional" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <AccountSelect accounts={accounts} noneLabel="Don't change a balance" defaultValue={accounts[0]?.id ?? null} label="Paid from" />
        {owner === "vehicle" ? (
          <Field label="Odometer (km, optional)">
            <Input name="mileage" inputMode="numeric" />
          </Field>
        ) : null}
      </div>
      <Field label="Note (optional)">
        <Input name="note" />
      </Field>
    </FormDialog>
  );
}

export function RemindersPanel({ owner, ownerId, accounts }: { owner: Owner; ownerId: number; accounts: Account[] }) {
  const reminders = listReminders(owner, ownerId);
  return (
    <Panel title="Reminders" description={TEXTS[owner].description} action={<ReminderDialog owner={owner} ownerId={ownerId} />}>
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
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {r.label}
                  <ReminderBadge r={r} />
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[formatDate(r.due_date), repeatLabel(r.every_months), r.last_done ? `last done ${formatDate(r.last_done)}` : null, r.note].filter(Boolean).join(" · ")}
                </p>
              </div>
              {r.amount_cents ? <Money cents={-r.amount_cents} className="text-sm text-muted-foreground" /> : null}
              <div className="flex shrink-0 items-center gap-0.5">
                <DoneDialog owner={owner} reminder={r} accounts={accounts} />
                <ReminderDialog owner={owner} ownerId={ownerId} reminder={r} />
                <ActionButton variant="ghost" size="icon-sm" title={`Delete ${r.label}`} action={deleteReminderAction.bind(null, r.id)} confirm={`Delete the ${r.label} reminder?`}>
                  <Trash2 />
                </ActionButton>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-sm text-muted-foreground">{TEXTS[owner].empty}</p>
      )}
    </Panel>
  );
}
