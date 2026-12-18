/**
 * Internal dependencies
 */
import { moneyLocale } from "@/i18n";

const formatters = new Map<string, Intl.NumberFormat>();

function nf(options: Intl.NumberFormatOptions, locale = moneyLocale()): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, options);
    formatters.set(key, f);
  }
  return f;
}

export function formatCents(cents: number, opts: { sign?: boolean } = {}): string {
  const text = nf({ style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);
  if (opts.sign && cents > 0) {
    return `+${text}`;
  }
  return text;
}

export function formatEur(value: number, opts: { sign?: boolean } = {}): string {
  return formatCents(Math.round(value * 100), opts);
}

export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "—";
  }
  const digits = Math.abs(value) >= 1 ? 2 : Math.abs(value) >= 0.01 ? 4 : 8;
  return nf({ style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: digits }).format(value);
}

export function formatQuantity(value: number): string {
  return nf({ maximumFractionDigits: 8 }).format(value);
}

export function formatPct(value: number | null | undefined, opts: { sign?: boolean } = { sign: true }): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const text = `${nf({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}%`;
  return opts.sign && value > 0 ? `+${text}` : text;
}

export function parseAmountToCents(input: unknown): number | null {
  if (typeof input === "number") {
    return Number.isFinite(input) ? Math.round(input * 100) : null;
  }
  if (typeof input !== "string") {
    return null;
  }
  const cleaned = input.replace(/[\s\u00a0\u202f]/g, "").replace(/€/g, "");
  if (!cleaned) {
    return null;
  }
  const normalised = /,\d{1,2}$/.test(cleaned) ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned.replace(/,/g, "");
  const n = Number(normalised);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

export function parseDecimal(input: unknown): number | null {
  if (typeof input === "number") {
    return Number.isFinite(input) ? input : null;
  }
  if (typeof input !== "string" || !input.trim()) {
    return null;
  }
  const n = Number(input.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
