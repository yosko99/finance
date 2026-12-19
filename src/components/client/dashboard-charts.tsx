"use client";

/**
 * External dependencies
 */
import { useEffect, useId, useRef, useState } from "react";

/**
 * Internal dependencies
 */
import { useHideMoney } from "@/components/client/hide-money";
import { intlLocale, t } from "@/i18n";
import { addDays, daysBetween, formatDate } from "@/lib/dates";
import { MASK } from "@/lib/hide-money";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { BreakdownSlice, CashFlow, FlowNode, NetWorthPoint, TargetProgress } from "@/server/dashboard";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (lo === hi) {
    lo -= Math.max(100, Math.abs(lo) * 0.1);
    hi += Math.max(100, Math.abs(hi) * 0.1);
  }
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) {
    ticks.push(v);
  }
  return ticks;
}

function axisMoney(cents: number): string {
  const eur = cents / 100;
  if (Math.abs(eur) >= 1000) {
    return `${(eur / 1000).toLocaleString(intlLocale(), { maximumFractionDigits: 1 })}k`;
  }
  return String(Math.round(eur));
}

export function NetWorthChart({ points, target, height = 220 }: { points: NetWorthPoint[]; target?: TargetProgress | null; height?: number }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const hidden = useHideMoney();
  const gradient = `nw-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;

  if (points.length < 2) {
    return <p className="rounded-md border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{t("The chart starts once you have a transaction or a purchase.")}</p>;
  }

  const last = points.length - 1;
  const values = points.map((p) => p.cents);
  const etaDays = target?.eta ? daysBetween(points[last].date, target.eta) : null;
  const project = etaDays !== null && etaDays > 0;
  const horizon = Math.round(Math.min(730, Math.max(365, last * 2.5)));
  const reachesInView = project && (etaDays as number) <= horizon;
  const futureDays = project ? Math.min(etaDays as number, horizon) : 0;
  const projEnd = last + futureDays;
  const projValue = target && project ? points[last].cents + (target.target_cents - points[last].cents) * (futureDays / (etaDays as number)) : 0;
  const showTarget = !!target && (project || target.target_cents <= Math.max(...values) * 1.25);
  const targetValues = target && showTarget ? [target.target_cents] : [];
  const span = project ? projEnd + (reachesInView ? Math.max(10, Math.round(projEnd * 0.05)) : 0) : last;
  const ticks = niceTicks(Math.min(...values, ...targetValues), Math.max(...values, ...targetValues));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const left = 44;
  const bottom = 22;
  const plotW = Math.max(0, width - left - 8);
  const plotH = height - bottom - 8;
  const x = (i: number) => left + (i / (span || 1)) * plotW;
  const y = (v: number) => 8 + (1 - (v - lo) / (hi - lo || 1)) * plotH;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.cents).toFixed(1)}`).join(" ");
  const area = `${line} L${x(last).toFixed(1)},${8 + plotH} L${left},${8 + plotH} Z`;
  const histW = x(last) - left;
  const labelCount = Math.max(2, Math.min(8, Math.floor(histW / 80)));
  const labelIdx = [...new Set(Array.from({ length: labelCount }, (_, i) => Math.round((i / (labelCount - 1)) * last)))].filter((i) => !project || i === last || x(last) - x(i) > 56);
  const endLabel = project && left + plotW - x(last) > 80 ? formatDate(addDays(points[0].date, span), { month: "short", year: "numeric" }) : null;
  const pillText = target ? (hidden ? t("Target") : t("Target {amount}", { amount: `€${axisMoney(target.target_cents)}` })) : "";
  const pillW = pillText.length * 6.4 + 18;
  const endX = x(projEnd);
  const a = active !== null ? points[active] : null;

  return (
    <div ref={box} className="relative w-full" style={{ height }}>
      {width > 0 ? (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={
            hidden
              ? t("Net worth over time")
              : t("Net worth from {from} to {to}: {start} to {end}", {
                  from: formatDate(points[0].date),
                  to: formatDate(points[points.length - 1].date),
                  start: formatCents(points[0].cents),
                  end: formatCents(points[points.length - 1].cents),
                })
          }
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - rect.left - left) / (plotW || 1)) * span);
            setActive(Math.min(last, Math.max(0, i)));
          }}
          onPointerLeave={() => setActive(null)}
        >
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          {project ? <rect x={x(last)} y={8} width={Math.max(0, left + plotW - x(last))} height={plotH} fill="var(--muted)" opacity={0.6} /> : null}
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={left} x2={left + plotW} y1={y(tick)} y2={y(tick)} stroke="var(--border)" strokeDasharray="3 3" />
              <text x={left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px]">
                {hidden ? "" : axisMoney(tick)}
              </text>
            </g>
          ))}
          {labelIdx.map((i, n) => (
            <text key={i} x={x(i)} y={height - 4} textAnchor={n === 0 ? "start" : n === labelIdx.length - 1 && !project ? "end" : "middle"} className="fill-muted-foreground text-[11px]">
              {project && i === last ? t("Today") : formatDate(points[i].date, { day: "numeric", month: "short" })}
            </text>
          ))}
          {endLabel ? (
            <text x={left + plotW} y={height - 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
              {endLabel}
            </text>
          ) : null}
          <path d={area} fill={`url(#${gradient})`} />
          <path d={line} fill="none" stroke="var(--chart-1)" strokeWidth={2.5} strokeLinejoin="round" />
          {target && showTarget ? (
            <g>
              <line x1={left} x2={left + plotW} y1={y(target.target_cents)} y2={y(target.target_cents)} stroke="var(--muted-foreground)" strokeOpacity={0.7} strokeDasharray="5 4" />
              <rect x={left + 6} y={y(target.target_cents) - 10} width={pillW} height={20} rx={10} fill="var(--secondary)" stroke="var(--border)" />
              <text x={left + 6 + pillW / 2} y={y(target.target_cents)} dy="0.34em" textAnchor="middle" className="fill-foreground text-[11px]">
                {pillText}
              </text>
            </g>
          ) : null}
          {target?.eta && project ? (
            <g>
              <path d={`M${x(last)},${y(points[last].cents)} L${endX},${y(projValue)}`} stroke="var(--chart-1)" strokeWidth={2} strokeDasharray="1 5" strokeLinecap="round" fill="none" />
              <circle cx={x(last)} cy={y(points[last].cents)} r={4} fill="var(--chart-1)" stroke="var(--card)" strokeWidth={2} />
              {reachesInView ? <circle cx={endX} cy={y(projValue)} r={5.5} fill="var(--card)" stroke="var(--chart-1)" strokeWidth={2} /> : null}
              <text x={reachesInView ? endX : endX - 4} y={y(projValue) + (reachesInView ? 22 : 18)} textAnchor={left + plotW - endX < 32 ? "end" : "middle"} className="fill-foreground text-[11px]">
                {formatDate(target.eta, { month: "short", year: "numeric" })}
                {reachesInView ? "" : " →"}
              </text>
            </g>
          ) : null}
          {a && active !== null ? (
            <g>
              <line x1={x(active)} x2={x(active)} y1={8} y2={8 + plotH} stroke="var(--border)" />
              <circle cx={x(active)} cy={y(a.cents)} r={5} fill="var(--chart-1)" stroke="var(--card)" strokeWidth={3} />
            </g>
          ) : null}
        </svg>
      ) : null}
      {a && active !== null ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-md border border-border bg-popover px-3 py-2 text-xs card-hero"
          style={{ left: Math.min(Math.max(0, x(active) - 70), Math.max(0, width - 150)) }}
        >
          <p className="text-muted-foreground">{formatDate(a.date)}</p>
          <p className="stat-number text-sm font-semibold">{formatCents(a.cents)}</p>
        </div>
      ) : null}
    </div>
  );
}

type Placed = FlowNode & { y: number; h: number; fill: string };

const NODE_W = 12;
const GAP = 10;
const LABEL_GAP = 34;
const MIN_WIDTH = 560;

function place(nodes: (FlowNode & { fill: string })[], k: number, height: number): Placed[] {
  const total = nodes.reduce((s, n) => s + Math.max(2, n.cents * k), 0) + GAP * Math.max(0, nodes.length - 1);
  let y = (height - total) / 2;
  return nodes.map((n) => {
    const h = Math.max(2, n.cents * k);
    const p = { ...n, y, h };
    y += h + GAP;
    return p;
  });
}

function labelYs(nodes: Placed[], height: number): number[] {
  const ys = nodes.map((n) => n.y + n.h / 2);
  for (let i = 1; i < ys.length; i++) {
    ys[i] = Math.max(ys[i], ys[i - 1] + LABEL_GAP);
  }
  const overflow = ys.length ? ys[ys.length - 1] - (height - 14) : 0;
  if (overflow > 0) {
    for (let i = 0; i < ys.length; i++) {
      ys[i] -= overflow;
    }
  }
  for (let i = 0; i < ys.length; i++) {
    ys[i] = Math.max(ys[i], 14 + i * LABEL_GAP);
  }
  return ys;
}

function band(x0: number, y0: number, x1: number, y1: number, h: number): string {
  const xm = (x0 + x1) / 2;
  return `M${x0},${y0} C${xm},${y0} ${xm},${y1} ${x1},${y1} L${x1},${y1 + h} C${xm},${y1 + h} ${xm},${y0 + h} ${x0},${y0 + h} Z`;
}

let measureCtx: CanvasRenderingContext2D | null = null;

function textWidth(text: string, mono = false): number {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) {
    return text.length * 7;
  }
  const family = getComputedStyle(document.documentElement).getPropertyValue(mono ? "--font-mono" : "--font-sans");
  measureCtx.font = `500 ${mono ? 11 : 12}px ${family}`;
  return measureCtx.measureText(text).width;
}

function fitText(text: string, max: number): string {
  if (textWidth(text) <= max) {
    return text;
  }
  let end = text.length - 1;
  while (end > 1 && textWidth(`${text.slice(0, end)}…`) > max) {
    end--;
  }
  return `${text.slice(0, end)}…`;
}

function Label({ x, y, label, cents, anchor = "start", bold, hidden }: { x: number; y: number; label: string; cents: number; anchor?: "start" | "end"; bold?: boolean; hidden: boolean }) {
  return (
    <text x={x} y={y} textAnchor={anchor} className="fill-foreground text-[12px]">
      <tspan x={x} dy="-0.2em" fontWeight={bold ? 600 : 500}>
        {label}
      </tspan>
      <tspan x={x} dy="1.25em" className="stat-number fill-muted-foreground text-[11px]">
        {hidden ? MASK : formatCents(cents)}
      </tspan>
    </text>
  );
}

export function CashFlowSankey({ data }: { data: CashFlow }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const hidden = useHideMoney();
  const money = (cents: number) => (hidden ? MASK : formatCents(cents));
  const left = data.income.map((n) => ({ ...n, fill: "var(--success)" }));
  const right = data.expenses.map((n) => ({ ...n, fill: `var(--${n.color})` }));
  if (data.net_cents > 0) {
    right.push({ key: "left-over", label: t("Left over"), cents: data.net_cents, color: "success", fill: "var(--success)" });
  }
  if (data.net_cents < 0) {
    left.push({ key: "savings", label: t("From savings"), cents: -data.net_cents, color: "destructive", fill: "var(--destructive)" });
  }
  const total = Math.max(data.income_cents, data.expenses_cents);
  const wide = width >= MIN_WIDTH;
  const label = t("Money in {in}, money out {out}", { in: money(data.income_cents), out: money(data.expenses_cents) });

  let chart = null;
  if (width > 0 && total > 0 && wide) {
    const height = Math.max(300, Math.max(left.length, right.length) * (LABEL_GAP + 4));
    const usable = height - 8;
    const k = Math.min((usable - GAP * Math.max(0, left.length - 1)) / total, (usable - GAP * Math.max(0, right.length - 1)) / total);
    const L = place(left, k, height);
    const R = place(right, k, height);
    const midH = total * k;
    const midY = (height - midH) / 2;
    const xM = Math.round(width / 2 - NODE_W / 2);
    const xR = width - NODE_W;
    const lYs = labelYs(L, height);
    const rYs = labelYs(R, height);
    let inY = midY;
    let outY = midY;
    chart = (
      <svg width={width} height={height} role="img" aria-label={label}>
        {L.map((n) => {
          const h = n.cents * k;
          const d = band(NODE_W, n.y, xM, inY, h);
          inY += h;
          return (
            <path key={`l-${n.key}`} d={d} fill={n.fill} opacity={0.16}>
              <title>{`${n.label}: ${money(n.cents)}`}</title>
            </path>
          );
        })}
        {R.map((n) => {
          const h = n.cents * k;
          const d = band(xM + NODE_W, outY, xR, n.y, h);
          outY += h;
          return (
            <path key={`r-${n.key}`} d={d} fill={n.fill} opacity={0.16}>
              <title>{`${n.label}: ${money(n.cents)}`}</title>
            </path>
          );
        })}
        {L.map((n) => (
          <rect key={n.key} x={0} y={n.y} width={NODE_W} height={n.h} rx={2} fill={n.fill} />
        ))}
        {R.map((n) => (
          <rect key={n.key} x={xR} y={n.y} width={NODE_W} height={n.h} rx={2} fill={n.fill} />
        ))}
        <rect x={xM} y={midY} width={NODE_W} height={midH} rx={2} fill="var(--success)" />
        {L.map((n, i) => (
          <Label key={`lt-${n.key}`} x={NODE_W + 8} y={lYs[i]} label={n.label} cents={n.cents} hidden={hidden} />
        ))}
        <Label x={xM + NODE_W + 8} y={height / 2} label={t("Cash flow")} cents={total} bold hidden={hidden} />
        {R.map((n, i) => (
          <Label key={`rt-${n.key}`} x={xR - 8} y={rYs[i]} label={n.label} cents={n.cents} anchor="end" hidden={hidden} />
        ))}
      </svg>
    );
  }
  if (width > 0 && total > 0 && !wide) {
    const textW = Math.max(...right.map((n) => Math.max(textWidth(n.label), textWidth(formatCents(n.cents), true))));
    const labelW = Math.min(Math.round(width * 0.42), Math.ceil(textW) + 10);
    const xR = width - labelW - NODE_W;
    const height = Math.max(260, right.length * (LABEL_GAP + 4));
    const k = (height - 8 - GAP * Math.max(0, right.length - 1)) / total;
    const R = place(right, k, height);
    const rYs = labelYs(R, height);
    const inTop = (height - total * k) / 2;
    let segY = inTop;
    let outY = inTop;
    chart = (
      <svg width={width} height={height} role="img" aria-label={label}>
        {R.map((n) => {
          const h = n.cents * k;
          const d = band(NODE_W, outY, xR, n.y, h);
          outY += h;
          return (
            <path key={`m-${n.key}`} d={d} fill={n.fill} opacity={0.18}>
              <title>{`${n.label}: ${money(n.cents)}`}</title>
            </path>
          );
        })}
        {left.map((n) => {
          const h = n.cents * k;
          const y = segY;
          segY += h;
          return <rect key={n.key} x={0} y={y} width={NODE_W} height={Math.max(1, h - 1)} fill={n.fill} />;
        })}
        {R.map((n) => (
          <rect key={n.key} x={xR} y={n.y} width={NODE_W} height={n.h} rx={2} fill={n.fill} />
        ))}
        {R.map((n, i) => (
          <Label key={`mt-${n.key}`} x={xR + NODE_W + 6} y={rYs[i]} label={fitText(n.label, labelW - 8)} cents={n.cents} hidden={hidden} />
        ))}
      </svg>
    );
  }

  return (
    <div className="space-y-4">
      <div ref={box} className="w-full">
        {chart}
      </div>
      <div className={wide ? "sr-only" : undefined}>
        <FlowList title={t("Money in")} total={data.income_cents} items={left} />
      </div>
      <div className="sr-only">
        <FlowList title={t("Money out")} total={data.expenses_cents} items={right} />
      </div>
    </div>
  );
}

function FlowList({ title, total, items }: { title: string; total: number; items: (FlowNode & { fill: string })[] }) {
  return (
    <div>
      <p className="mb-2 flex justify-between text-sm font-medium">
        <span>{title}</span>
        <span className="stat-number">{formatCents(total)}</span>
      </p>
      <ul className="space-y-1.5 text-sm">
        {items.map((n) => (
          <li key={n.key} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: n.fill }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{n.label}</span>
            <span className="stat-number text-muted-foreground">{formatCents(n.cents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Donut({ slices, size = 160, label }: { slices: BreakdownSlice[]; size?: number; label: string }) {
  const [active, setActive] = useState<string | null>(null);
  const total = slices.reduce((s, x) => s + x.cents, 0);
  if (!total) {
    return null;
  }
  const stroke = 24;
  const r = (size - stroke - 8) / 2;
  const c = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2 : 0;
  const pct = (cents: number) => Math.round((cents / total) * 100);
  const current = slices.find((s) => s.key === active) ?? null;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-4" onMouseLeave={() => setActive(null)}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {slices.map((s) => {
              const len = (s.cents / total) * c;
              const el = (
                <circle
                  key={s.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={`var(--${s.color})`}
                  strokeWidth={active === s.key ? stroke + 8 : stroke}
                  strokeDasharray={`${Math.max(0.5, len - gap)} ${c}`}
                  strokeDashoffset={-offset}
                  opacity={active && active !== s.key ? 0.35 : 1}
                  className="cursor-pointer transition-[opacity,stroke-width] duration-150"
                  onPointerEnter={() => setActive(s.key)}
                />
              );
              offset += len;
              return el;
            })}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="max-w-[88px] truncate text-xs text-muted-foreground">{current ? current.label : t("Total")}</span>
          <span className="stat-number text-sm font-semibold">{formatCents(current ? current.cents : total)}</span>
          {current ? <span className="stat-number text-xs text-muted-foreground">{pct(current.cents)}%</span> : null}
        </div>
      </div>
      <ul className="@container w-full space-y-0.5 text-sm" aria-label={label}>
        {slices.map((s) => (
          <li
            key={s.key}
            tabIndex={0}
            onMouseEnter={() => setActive(s.key)}
            onFocus={() => setActive(s.key)}
            onBlur={() => setActive(null)}
            className={cn("flex cursor-default items-center gap-2 rounded-sm px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring", active === s.key && "bg-muted")}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: `var(--${s.color})` }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{s.label}</span>
            <span className="stat-number hidden w-10 shrink-0 text-right text-muted-foreground @[15rem]:block">{pct(s.cents)}%</span>
            <span className="stat-number shrink-0 text-right">{formatCents(s.cents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
