/**
 * Internal dependencies
 */
import bg from "./bg";

export const LANGUAGES = [
  { code: "en", name: "English", intl: "en-GB", money: "en-IE" },
  { code: "bg", name: "Български", intl: "bg-BG", money: "bg-BG" },
] as const;

export type Lang = (typeof LANGUAGES)[number]["code"];

export function isLang(value: unknown): value is Lang {
  return LANGUAGES.some((l) => l.code === value);
}

const DICTIONARIES: Record<Lang, Record<string, string>> = { en: {}, bg };

let source: () => Lang = () => "en";

export function setLanguageSource(fn: () => Lang) {
  source = fn;
}

export function getLanguage(): Lang {
  return source();
}

export function intlLocale(): string {
  const lang = getLanguage();
  return LANGUAGES.find((l) => l.code === lang)?.intl ?? "en-GB";
}

export function moneyLocale(): string {
  const lang = getLanguage();
  return LANGUAGES.find((l) => l.code === lang)?.money ?? "en-IE";
}

type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars): string {
  if (!vars) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

export function t(english: string, vars?: Vars): string {
  return fill(DICTIONARIES[getLanguage()][english] ?? english, vars);
}

export function tp(one: string, other: string, n: number, vars?: Vars): string {
  return t(n === 1 ? one : other, { n, ...vars });
}

export function labelled<V extends string>(value: V, english: string): { value: V; readonly label: string } {
  return {
    value,
    get label() {
      return t(english);
    },
  };
}
