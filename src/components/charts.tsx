/**
 * Internal dependencies
 */
import { t } from "@/i18n";
import { formatDate } from "@/lib/dates";

export function LineChart({ points, height = 180, label }: { points: { date: string; value: number; base?: number }[]; height?: number; label: string }) {
  if (points.length < 2) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{t("The chart fills in after a couple of daily price updates.")}</p>;
  }
  const w = 600;
  const h = height;
  const pad = 6;
  const values = points.flatMap((p) => (p.base !== undefined ? [p.value, p.base] : [p.value]));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => pad + (i / (points.length - 1)) * (w - pad * 2);
  const y = (v: number) => pad + (1 - (v - min) / span) * (h - pad * 2);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${h} L${x(0).toFixed(1)},${h} Z`;
  const base = points.every((p) => p.base !== undefined) ? points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.base as number).toFixed(1)}`).join(" ") : null;
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label={label} preserveAspectRatio="none" style={{ height }}>
        <path d={area} fill="var(--primary)" opacity={0.12} />
        {base ? <path d={base} fill="none" stroke="var(--chart-8)" strokeWidth={1.5} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" /> : null}
        <path d={line} fill="none" stroke="var(--primary-text)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{formatDate(first.date)}</span>
        {base ? <span>{t("Dashed: money put in")}</span> : null}
        <span>{formatDate(last.date)}</span>
      </figcaption>
    </figure>
  );
}
