/**
 * Internal dependencies
 */
import { db } from "@/db";
import { t, tp } from "@/i18n";
import { addMonths, daysBetween, isIsoDate, today } from "@/lib/dates";
import { addCost, CAR_KINDS, kindLabel, type Owner, PROPERTY_KINDS } from "./costs";
import { UserError } from "./errors";

const NO_REMINDER_KINDS = new Set(["fuel", "parking", "wash", "fine", "rent_income"]);

export function reminderKinds(owner: Owner) {
  const list: readonly { value: string; label: string }[] = owner === "property" ? PROPERTY_KINDS : CAR_KINDS;
  return list.filter((k) => !NO_REMINDER_KINDS.has(k.value));
}

export type ReminderStatus = "overdue" | "soon" | "later";

export type Reminder = {
  id: number;
  property_id: number | null;
  vehicle_id: number | null;
  owner_name: string;
  kind: string;
  title: string | null;
  label: string;
  due_date: string;
  every_months: number | null;
  remind_days_before: number;
  amount_cents: number | null;
  note: string | null;
  active: number;
  last_done: string | null;
  days_left: number;
  status: ReminderStatus;
};

export type ReminderInput = {
  kind: string;
  title: string | null;
  dueDate: string;
  everyMonths: number | null;
  remindDaysBefore: number;
  amountCents: number | null;
  note: string | null;
};

type Row = Omit<Reminder, "label" | "days_left" | "status">;

function decorate(r: Row): Reminder {
  const owner: Owner = r.vehicle_id ? "vehicle" : "property";
  const daysLeft = daysBetween(today(), r.due_date);
  return {
    ...r,
    label: r.title || kindLabel(owner, r.kind),
    days_left: daysLeft,
    status: daysLeft < 0 ? "overdue" : daysLeft <= r.remind_days_before ? "soon" : "later",
  };
}

const SELECT = `SELECT r.*, coalesce(v.name, p.name) AS owner_name
  FROM reminders r LEFT JOIN vehicles v ON v.id = r.vehicle_id LEFT JOIN properties p ON p.id = r.property_id`;

export async function listReminders(owner: Owner, ownerId: number): Promise<Reminder[]> {
  const col = owner === "property" ? "property_id" : "vehicle_id";
  return (await db().prepare(`${SELECT} WHERE r.${col} = ? AND r.active = 1 ORDER BY r.due_date`).all(ownerId) as Row[]).map(decorate);
}

export async function dueReminders(): Promise<Reminder[]> {
  return (await db()
    .prepare(`${SELECT} WHERE r.active = 1 AND coalesce(v.archived, p.archived) = 0 AND r.due_date <= date(?, '+90 days') ORDER BY r.due_date`)
    .all(today()) as Row[])
    .map(decorate)
    .filter((r) => r.status !== "later");
}

async function getReminder(id: number): Promise<Reminder> {
  const row = await db().prepare(`${SELECT} WHERE r.id = ?`).get(id) as Row | undefined;
  if (!row) {
    throw new UserError("That reminder doesn't exist.");
  }
  return decorate(row);
}

function validate(owner: Owner, input: ReminderInput) {
  if (!reminderKinds(owner).some((k) => k.value === input.kind)) {
    throw new UserError("Pick what the reminder is for.");
  }
  if (!isIsoDate(input.dueDate)) {
    throw new UserError("Pick the due date.");
  }
  if (input.everyMonths !== null && !(Number.isInteger(input.everyMonths) && input.everyMonths >= 1 && input.everyMonths <= 120)) {
    throw new UserError("Repeat every 1 to 120 months, or leave it empty.");
  }
  if (!(Number.isInteger(input.remindDaysBefore) && input.remindDaysBefore >= 0 && input.remindDaysBefore <= 90)) {
    throw new UserError("Remind 0 to 90 days before.");
  }
  if (input.amountCents !== null && !(input.amountCents > 0)) {
    throw new UserError("The expected cost must be above zero, or empty.");
  }
}

export async function saveReminder(id: number | null, owner: Owner, ownerId: number, input: ReminderInput): Promise<number> {
  validate(owner, input);
  const values = [input.kind, input.title?.trim() || null, input.dueDate, input.everyMonths, input.remindDaysBefore, input.amountCents, input.note?.trim() || null];
  if (id) {
    await getReminder(id);
    await db().prepare("UPDATE reminders SET kind = ?, title = ?, due_date = ?, every_months = ?, remind_days_before = ?, amount_cents = ?, note = ? WHERE id = ?").run(...values, id);
    return id;
  }
  const table = owner === "property" ? "properties" : "vehicles";
  const exists = Boolean(await db().prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(ownerId));
  if (!exists && owner === "property") {
    throw new UserError("That property doesn't exist.");
  }
  if (!exists) {
    throw new UserError("That car doesn't exist.");
  }
  const col = owner === "property" ? "property_id" : "vehicle_id";
  return Number(
    (await db()
      .prepare(`INSERT INTO reminders (${col}, kind, title, due_date, every_months, remind_days_before, amount_cents, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(ownerId, ...values)).lastInsertRowid,
  );
}

export async function deleteReminder(id: number) {
  await getReminder(id);
  await db().prepare("DELETE FROM reminders WHERE id = ?").run(id);
}

export async function completeReminder(id: number, input: { date: string; amountCents: number | null; accountId: number | null; mileage: number | null; note: string | null }): Promise<{ next_due: string | null }> {
  const r = await getReminder(id);
  if (!r.active) {
    throw new UserError("That reminder is already done.");
  }
  if (!isIsoDate(input.date)) {
    throw new UserError("Pick the date it was done.");
  }
  const owner: Owner = r.vehicle_id ? "vehicle" : "property";
  let next: string | null = null;
  if (r.every_months) {
    let k = 1;
    next = addMonths(r.due_date, r.every_months);
    while (next <= input.date && k < 240) {
      k++;
      next = addMonths(r.due_date, r.every_months * k);
    }
  }
  await db().transaction(async () => {
    if (input.amountCents && input.amountCents > 0) {
      await addCost({
        owner,
        ownerId: (r.vehicle_id ?? r.property_id) as number,
        kind: r.kind,
        date: input.date,
        amountCents: input.amountCents,
        note: input.note?.trim() || r.title,
        mileage: input.mileage,
        accountId: input.accountId,
      });
    }
    if (next) {
      await db().prepare("UPDATE reminders SET due_date = ?, last_done = ? WHERE id = ?").run(next, input.date, id);
    } else {
      await db().prepare("UPDATE reminders SET active = 0, last_done = ? WHERE id = ?").run(input.date, id);
    }
  })();
  return { next_due: next };
}

export function reminderHint(r: Reminder): string {
  if (r.days_left < 0) {
    return tp("{n} day overdue", "{n} days overdue", -r.days_left);
  }
  if (r.days_left === 0) {
    return t("Due today");
  }
  if (r.days_left === 1) {
    return t("Due tomorrow");
  }
  return tp("In {n} day", "In {n} days", r.days_left);
}
