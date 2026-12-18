"use client";

/**
 * External dependencies
 */
import { Loader2, Search } from "lucide-react";
import { useState, useTransition } from "react";

/**
 * Internal dependencies
 */
import { searchCoinsAction } from "@/app/actions";
import { Field } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { labelled, t } from "@/i18n";
import { cn } from "@/lib/utils";
import type { CoinResult } from "@/server/prices";
import type { Asset, AssetType, PriceSource } from "@/server/portfolio";

const TYPES: { value: AssetType; readonly label: string }[] = [
  labelled("etf", "ETF"),
  labelled("stock", "Stock"),
  labelled("crypto", "Crypto"),
  labelled("metal", "Gold / silver"),
  labelled("other", "Other"),
];

const METALS = [
  {
    id: "pax-gold",
    symbol: "XAU",
    get name() {
      return t("Gold");
    },
  },
  {
    id: "kinesis-silver",
    symbol: "XAG",
    get name() {
      return t("Silver");
    },
  },
];

function defaultSource(type: AssetType): PriceSource {
  if (type === "etf" || type === "stock") {
    return "marketstack";
  }
  if (type === "crypto" || type === "metal") {
    return "coingecko";
  }
  return "manual";
}

export function AssetFields({ asset, hasMarketstackKey }: { asset?: Asset; hasMarketstackKey: boolean }) {
  const [type, setType] = useState<AssetType>(asset?.type ?? "etf");
  const [source, setSource] = useState<PriceSource>(asset?.price_source ?? defaultSource("etf"));
  const [name, setName] = useState(asset?.name ?? "");
  const [symbol, setSymbol] = useState(asset?.symbol ?? "");
  const [coinId, setCoinId] = useState(asset?.coingecko_id ?? "");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CoinResult[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();

  const search = () => {
    startSearch(async () => {
      const res = await searchCoinsAction(query);
      if ("error" in res) {
        setSearchError(res.error);
        setResults(null);
      } else {
        setSearchError(null);
        setResults(res);
      }
    });
  };

  return (
    <>
      <input type="hidden" name="price_source" value={source} />
      <input type="hidden" name="coingecko_id" value={source === "coingecko" ? coinId : ""} />
      <Field label={t("Type")}>
        <NativeSelect
          name="type"
          value={type}
          onChange={(e) => {
            const next = e.target.value as AssetType;
            setType(next);
            setSource(defaultSource(next));
            if (next === "metal") {
              setCoinId(METALS[0].id);
              setName(METALS[0].name);
              setSymbol(METALS[0].symbol);
            }
          }}
        >
          {TYPES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      </Field>

      {type === "crypto" && source === "coingecko" ? (
        <div className="grid gap-2">
          <span className="text-sm font-medium">{t("Find the coin")}</span>
          <div className="flex gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="bitcoin, ETH, solana…"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  search();
                }
              }}
            />
            <Button type="button" variant="outline" onClick={search} disabled={searching || query.trim().length < 2}>
              {searching ? <Loader2 className="animate-spin" /> : <Search />} {t("Search")}
            </Button>
          </div>
          {searchError ? <p className="text-sm text-destructive">{searchError}</p> : null}
          {results ? (
            results.length ? (
              <ul className="grid max-h-56 gap-1 overflow-y-auto rounded-md border border-border p-1">
                {results.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setCoinId(c.id);
                        setName(c.name);
                        setSymbol(c.symbol);
                        setResults(null);
                        setQuery(c.name);
                      }}
                      className={cn("flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent", coinId === c.id && "bg-secondary")}
                    >
                      {c.thumb ? <img src={c.thumb} alt="" className="h-5 w-5 rounded-full" /> : null}
                      <span className="flex-1 truncate">{c.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {c.symbol}
                        {c.rank ? ` · #${c.rank}` : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("No coins found.")}</p>
            )
          ) : null}
          {coinId ? <p className="text-xs text-muted-foreground">{t("CoinGecko id: {id}", { id: coinId })}</p> : null}
        </div>
      ) : null}

      {type === "metal" ? (
        <Field label={t("Metal")} hint={t("Priced by CoinGecko through a gold/silver-backed token: 1 unit = 1 troy ounce.")}>
          <NativeSelect
            value={coinId}
            onChange={(e) => {
              const m = METALS.find((x) => x.id === e.target.value) ?? METALS[0];
              setCoinId(m.id);
              setName(m.name);
              setSymbol(m.symbol);
            }}
          >
            {METALS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Name")}>
          <Input name="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder={type === "etf" ? "Vanguard FTSE All-World" : undefined} />
        </Field>
        <Field label={type === "etf" || type === "stock" ? t("Ticker") : t("Symbol")}>
          <Input name="symbol" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder={type === "etf" ? "VWCE" : undefined} required={source === "marketstack"} />
        </Field>
      </div>
      {(type === "etf" || type === "stock") && source === "marketstack" ? (
        <p className="-mt-2 text-xs text-muted-foreground">
          {t("Use the ticker as Marketstack lists it. Listings outside the US have a suffix, e.g. ISDU.L for the London listing of ISDU.")}
        </p>
      ) : null}

      {(type === "etf" || type === "stock") && source === "marketstack" ? (
        <Field
          label={t("Exchange (optional)")}
          hint={
            <>
              {t("Market code, e.g. XETR for Xetra, XAMS for Amsterdam, XLON for London. Prices come from Marketstack once a trading day.")}
              {!hasMarketstackKey ? ` ${t("MARKETSTACK_KEY is not set yet, so prices won't update until it is.")}` : ""}
            </>
          }
        >
          <Input name="exchange" defaultValue={asset?.exchange ?? ""} placeholder="XETR" />
        </Field>
      ) : null}

      {type !== "other" ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={source === "manual"} onChange={(e) => setSource(e.target.checked ? "manual" : defaultSource(type))} className="h-4 w-4 accent-[var(--primary-text)]" />
          {t("I'll enter the price myself")}
        </label>
      ) : null}

      {source === "manual" ? (
        <Field label={t("Current price per unit (€)")} hint={asset?.price_eur ? t("Leave as is to keep the last price.") : t("You can update it any time.")}>
          <Input name="manual_price" inputMode="decimal" defaultValue={asset?.price_eur ?? undefined} className="stat-number" />
        </Field>
      ) : null}
    </>
  );
}
