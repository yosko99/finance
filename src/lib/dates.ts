/**
 * Internal dependencies
 */
import { intlLocale, labelled } from "@/i18n";

export type Frequency = "once" | "weekly" | "monthly" | "quarterly" | "yearly";

export const FREQUENCIES: { value: Frequency; readonly label: string }[] = [
  labelled("monthly", "Monthly"),
  labelled("weekly", "Weekly"),
  labelled("quarterly", "Every 3 months"),
  labelled("yearly", "Yearly"),
  labelled("once", "Once"),
];

const pad = (n: number) => String(n).padStart(2, "0");

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): string {
  const zone = typeof window === "undefined" ? process.env.APP_TIMEZONE : undefined;
  if (!zone) {
    return toIso(new Date());
  }
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  const d = parseIso(iso);
  d.setDate(d.getDate() + days);
  return toIso(d);
}

export function addMonths(iso: string, months: number): string {
  const s = parseIso(iso);
  const target = new Date(s.getFullYear(), s.getMonth() + months, 1);
  const day = Math.min(s.getDate(), daysInMonth(target.getFullYear(), target.getMonth()));
  return toIso(new Date(target.getFullYear(), target.getMonth(), day));
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseIso(to).getTime() - parseIso(from).getTime()) / 86400000);
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function currentMonth(): string {
  return today().slice(0, 7);
}

export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(daysInMonth(y, m - 1))}` };
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseIso(value).getTime());
}

const monthsPerStep: Record<Exclude<Frequency, "once" | "weekly">, number> = { monthly: 1, quarterly: 3, yearly: 12 };

function occurrenceAt(start: string, frequency: Frequency, n: number): string {
  if (frequency === "once") {
    return start;
  }
  if (frequency === "weekly") {
    return addDays(start, n * 7);
  }
  const s = parseIso(start);
  const anchorDay = s.getDate();
  const target = new Date(s.getFullYear(), s.getMonth() + n * monthsPerStep[frequency], 1);
  const day = Math.min(anchorDay, daysInMonth(target.getFullYear(), target.getMonth()));
  return toIso(new Date(target.getFullYear(), target.getMonth(), day));
}

export function occurrences(start: string, frequency: Frequency, from: string, to: string, end?: string | null): string[] {
  const last = end && end < to ? end : to;
  if (last < start) {
    return [];
  }
  if (frequency === "once") {
    return start >= from && start <= last ? [start] : [];
  }
  const out: string[] = [];
  let n = 0;
  if (from > start) {
    const s = parseIso(start);
    const f = parseIso(from);
    if (frequency === "weekly") {
      n = Math.max(0, Math.floor((f.getTime() - s.getTime()) / (7 * 86400000)) - 1);
    } else {
      const months = (f.getFullYear() - s.getFullYear()) * 12 + (f.getMonth() - s.getMonth());
      n = Math.max(0, Math.floor(months / monthsPerStep[frequency]) - 1);
    }
  }
  for (let guard = 0; guard < 2000; guard++, n++) {
    const date = occurrenceAt(start, frequency, n);
    if (date > last) {
      break;
    }
    if (date >= from) {
      out.push(date);
    }
  }
  return out;
}

export function nextOccurrence(start: string, frequency: Frequency, after: string, end?: string | null): string | null {
  const horizon = addDays(after, 400);
  return occurrences(start, frequency, after, horizon, end)[0] ?? null;
}

export function monthlyEquivalentCents(amountCents: number, frequency: Frequency): number {
  switch (frequency) {
    case "weekly":
      return Math.round((amountCents * 52) / 12);
    case "monthly":
      return amountCents;
    case "quarterly":
      return Math.round(amountCents / 3);
    case "yearly":
      return Math.round(amountCents / 12);
    default:
      return 0;
  }
}

export function formatDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): string {
  if (!iso) {
    return "—";
  }
  return parseIso(iso.slice(0, 10)).toLocaleDateString(intlLocale(), opts);
}

export function formatMonth(month: string): string {
  return parseIso(`${month}-01`).toLocaleDateString(intlLocale(), { month: "long", year: "numeric" });
}

export function frequencyLabel(f: Frequency): string {
  return FREQUENCIES.find((x) => x.value === f)?.label ?? f;
}
