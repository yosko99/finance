"use client";

/**
 * External dependencies
 */
import { useState } from "react";

/**
 * Internal dependencies
 */
import { Dot, Money } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { useHideMoney } from "@/components/client/hide-money";
import { t, tp } from "@/i18n";
import { daysInMonth, formatDate, parseIso } from "@/lib/dates";
import { MASK } from "@/lib/hide-money";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

export type BarDatum = {
  label: string;
  title?: string;
  values: { cents: number; color: string; name: string }[];
  note?: string;
};

export function Bars({ data, label }: { data: BarDatum[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const hidden = useHideMoney();
  const max = Math.max(1, ...data.flatMap((d) => d.values.map((v) => v.cents)));
  return (
    <div role="group" aria-label={label} className="flex h-40 items-end gap-1 sm:gap-1.5" onMouseLeave={() => setActive(null)}>
      {data.map((d, i) => {
        const align = i === 0 ? "left-0" : i === data.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2";
        return (
          <div
            key={d.label + i}
            tabIndex={0}
            aria-label={`${d.title ?? d.label}: ${d.values.map((v) => `${v.name} ${hidden ? MASK : formatCents(v.cents)}`).join(", ")}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className={cn("relative flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end gap-1 rounded-sm px-0.5 pt-1 outline-none focus-visible:ring-2 focus-visible:ring-ring", active === i && "bg-muted")}
          >
            {active === i ? (
              <div role="tooltip" className={cn("pointer-events-none absolute bottom-full z-20 mb-2 min-w-40 whitespace-nowrap rounded-md border border-border bg-popover px-3 py-2 text-xs card-hero", align)}>
                <p className="mb-1 font-semibold">{d.title ?? d.label}</p>
                {d.values.map((v) => (
                  <p key={v.name} className="flex items-center gap-2 py-0.5">
                    <Dot color={v.color} />
                    <span className="text-muted-foreground">{v.name}</span>
                    <span className="stat-number ml-auto pl-3">{formatCents(v.cents)}</span>
                  </p>
                ))}
                {d.note && !hidden ? <p className="mt-1 border-t border-border pt-1 text-muted-foreground">{d.note}</p> : null}
              </div>
            ) : null}
            <div className="flex h-full w-full items-end justify-center gap-0.5">
              {d.values.map((v) => (
                <div key={v.name} className="w-full max-w-5 rounded-t-[4px]" style={{ height: `${Math.max(v.cents > 0 ? 2 : 0, (v.cents / max) * 100)}%`, background: `var(--${v.color})` }} />
              ))}
            </div>
            <span className="truncate text-[11px] text-muted-foreground">{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export type DayItem = {
  id: number;
  date: string;
  description: string;
  category_name: string | null;
  category_color: string | null;
  account_name: string;
  amount_cents: number;
  source_label: string | null;
};

export function SpendingCalendar({ month, daily, items }: { month: string; daily: { date: string; spent_cents: number; n: number }[]; items: DayItem[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const hidden = useHideMoney();
  const [y, m] = month.split("-").map(Number);
  const days = daysInMonth(y, m - 1);
  const firstWeekday = (parseIso(`${month}-01`).getDay() + 6) % 7;
  const byDate = new Map(daily.map((d) => [d.date, d]));
  const values = daily.map((d) => d.spent_cents).sort((a, b) => a - b);
  const q = (p: number) => values[Math.min(values.length - 1, Math.floor(p * values.length))] ?? 0;
  const thresholds = [q(0.25), q(0.5), q(0.75)];
  const level = (c: number) => (c <= 0 ? 0 : c <= thresholds[0] ? 1 : c <= thresholds[1] ? 2 : c <= thresholds[2] ? 3 : 4);
  const cells = [...Array.from({ length: firstWeekday }, () => null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  const dayItems = open ? items.filter((item) => item.date === open) : [];
  const dayTotal = dayItems.reduce((s, item) => s - item.amount_cents, 0);

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] text-muted-foreground">
        {[t("Mon"), t("Tue"), t("Wed"), t("Thu"), t("Fri"), t("Sat"), t("Sun")].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-1.5">
        {cells.map((date, i) => {
          if (!date) {
            return <span key={`e${i}`} />;
          }
          const d = byDate.get(date);
          const lv = level(d?.spent_cents ?? 0);
          const style = { background: `var(--heat-${lv})`, color: lv >= 3 ? "var(--card)" : "var(--foreground)" };
          const content = (
            <>
              <span className="font-medium">{Number(date.slice(8))}</span>
              {d ? <span className="stat-number hidden truncate text-[10px] sm:block">{Math.round(d.spent_cents / 100)}</span> : null}
            </>
          );
          if (!d) {
            return (
              <div key={date} className="flex aspect-square min-h-8 flex-col justify-between rounded-sm p-1 text-left text-[11px] sm:p-1.5" style={style} title={t("{date}: nothing spent", { date: formatDate(date) })}>
                {content}
              </div>
            );
          }
          return (
            <button
              key={date}
              type="button"
              onClick={() => setOpen(date)}
              className="flex aspect-square min-h-8 cursor-pointer flex-col justify-between rounded-sm p-1 text-left text-[11px] outline-none transition-shadow hover:ring-2 hover:ring-foreground/30 focus-visible:ring-2 focus-visible:ring-ring sm:p-1.5"
              style={style}
              aria-label={tp("{date}: {amount} in {n} payment", "{date}: {amount} in {n} payments", d.n, { date: formatDate(date), amount: hidden ? MASK : formatCents(d.spent_cents) })}
            >
              {content}
            </button>
          );
        })}
      </div>

      <Dialog
        open={open !== null}
        onOpenChange={(v) => {
          if (!v) {
            setOpen(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader
            title={open ? formatDate(open, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ""}
            description={tp("{amount} spent in {n} payment", "{amount} spent in {n} payments", dayItems.length, { amount: hidden ? MASK : formatCents(dayTotal) })}
          />
          <ul className="divide-y divide-border">
            {dayItems.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.description || item.source_label || t("Payment")}</p>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    {item.category_name ? (
                      <span className="inline-flex items-center gap-1">
                        <Dot color={item.category_color} />
                        {item.category_name}
                      </span>
                    ) : (
                      <span>{t("No category")}</span>
                    )}
                    <span>{item.account_name}</span>
                    {item.source_label ? <Badge className="py-0 text-[11px]">{item.source_label}</Badge> : null}
                  </p>
                </div>
                <Money cents={item.amount_cents} className="text-sm" />
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
