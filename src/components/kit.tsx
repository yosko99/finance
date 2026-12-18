/**
 * External dependencies
 */
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { ElementType, ReactNode } from "react";

/**
 * Internal dependencies
 */
import { formatCents, formatPct } from "@/lib/money";
import { cn } from "@/lib/utils";

export function Page({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-[28px]">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

export function Panel({ title, description, action, children, className, bodyClassName }: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("card-soft rounded-lg border border-border bg-card", className)}>
      {title || action ? (
        <header className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-5">
          <div className="min-w-0">
            {title ? <h2 className="text-[17px] font-semibold leading-tight">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
        </header>
      ) : null}
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Money({ cents, tone, sign, className }: { cents: number | null | undefined; tone?: "auto"; sign?: boolean; className?: string }) {
  if (cents === null || cents === undefined) {
    return <span className={cn("stat-number text-muted-foreground", className)}>—</span>;
  }
  const color = tone === "auto" ? (cents > 0 ? "text-success" : cents < 0 ? "text-destructive" : "") : "";
  return <span className={cn("stat-number whitespace-nowrap", color, className)}>{formatCents(cents, { sign })}</span>;
}

export function Change({ cents, pct, className }: { cents?: number | null; pct?: number | null; className?: string }) {
  const n = cents ?? pct;
  if (n === null || n === undefined) {
    return <span className={cn("text-sm text-muted-foreground", className)}>—</span>;
  }
  const up = n >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("stat-number inline-flex items-center gap-1 text-sm", up ? "text-success" : "text-destructive", className)}>
      <Icon className="h-4 w-4" aria-hidden />
      {cents !== undefined && cents !== null ? <span>{formatCents(cents, { sign: true })}</span> : null}
      {pct !== undefined && pct !== null ? <span>{cents !== undefined && cents !== null ? `(${formatPct(pct)})` : formatPct(pct)}</span> : null}
    </span>
  );
}

export function Stat({ label, value, hint, icon: Icon, className }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ElementType; className?: string }) {
  return (
    <div className={cn("card-soft rounded-lg border border-border bg-card px-4 py-3.5", className)}>
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        {Icon ? (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-sm bg-secondary text-foreground">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        ) : null}
        {label}
      </div>
      <div className="stat-number mt-1.5 text-2xl tracking-[-0.02em]">{value}</div>
      {hint ? <div className="mt-1 text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon?: ElementType; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      {Icon ? (
        <span className="mb-1 inline-flex h-12 w-12 items-center justify-center rounded-sm bg-secondary">
          <Icon className="h-6 w-6" aria-hidden />
        </span>
      ) : null}
      <p className="font-semibold">{title}</p>
      {text ? <p className="max-w-md text-sm text-muted-foreground">{text}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ProgressBar({ value, max, label, goal, className }: { value: number; max: number; label: string; goal?: boolean; className?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min((value / max) * 100, 100)) : 0;
  const over = max > 0 && value > max;
  const fill = goal ? (pct >= 100 ? "bg-success" : "bg-chart-1") : over ? "bg-destructive" : pct >= 85 ? "bg-warning" : "bg-primary";
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <div className={cn("h-full rounded-full", fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("grid gap-1.5", className)}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function Dot({ color }: { color: string | null | undefined }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: `var(--${color ?? "chart-8"})` }} aria-hidden />;
}
