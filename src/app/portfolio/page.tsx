/**
 * External dependencies
 */
import { BarChart3, Pencil, Plus, RefreshCw, ShoppingCart, Trash2 } from "lucide-react";

/**
 * Internal dependencies
 */
import { addPurchaseAction, deleteAssetAction, deletePurchaseAction, saveAssetAction, updatePricesAction, updatePurchaseAction } from "@/app/actions";
import { LineChart } from "@/components/charts";
import { AssetFields } from "@/components/client/asset-fields";
import { ActionButton, FormDialog } from "@/components/client/forms";
import { PurchaseFields } from "@/components/client/purchase-fields";
import { Change, EmptyState, Money, Page, Panel, Stat } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { formatPct, formatPrice, formatQuantity } from "@/lib/money";
import { listAccounts } from "@/server/accounts";
import { ASSET_TYPES, type Asset, getAsset, holdings, listAssets, listPurchases, type Purchase, portfolioHistory, portfolioTotals } from "@/server/portfolio";
import { lastRun } from "@/server/prices";

function AssetDialog({ asset }: { asset?: Asset }) {
  return (
    <FormDialog
      title={asset ? `Edit ${asset.name}` : "Add asset"}
      description={asset ? undefined : "An ETF, stock, coin or anything else you invest in. Add purchases to it after."}
      action={saveAssetAction.bind(null, asset?.id ?? null)}
      done={asset ? "Saved" : "Asset added"}
      trigger={
        asset ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${asset.name}`}>
            <Pencil />
          </Button>
        ) : (
          <Button variant="outline">
            <Plus /> Add asset
          </Button>
        )
      }
    >
      <AssetFields asset={asset} hasMarketstackKey={!!process.env.MARKETSTACK_KEY} />
    </FormDialog>
  );
}

function PurchaseDialog({ assets, defaultAssetId, compact }: { assets: Asset[]; defaultAssetId?: number; compact?: boolean }) {
  const accounts = listAccounts();
  return (
    <FormDialog
      title="Add purchase"
      description="Adds to the asset and takes the money from the account."
      action={addPurchaseAction}
      done="Purchase added"
      trigger={
        compact ? (
          <Button variant="ghost" size="icon-sm" aria-label="Add purchase" title="Add purchase">
            <ShoppingCart />
          </Button>
        ) : (
          <Button>
            <ShoppingCart /> Add purchase
          </Button>
        )
      }
    >
      <PurchaseFields assets={assets} accounts={accounts} defaultAssetId={defaultAssetId} />
    </FormDialog>
  );
}

function EditPurchaseDialog({ assets, purchase }: { assets: Asset[]; purchase: Purchase }) {
  const accounts = listAccounts();
  const options = assets.some((a) => a.id === purchase.asset_id) ? assets : [...assets, getAsset(purchase.asset_id)];
  return (
    <FormDialog
      title="Edit purchase"
      description="The account's balance follows the change."
      action={updatePurchaseAction.bind(null, purchase.id)}
      done="Purchase saved"
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label="Edit purchase" title="Edit purchase">
          <Pencil />
        </Button>
      }
    >
      <PurchaseFields assets={options} accounts={accounts} purchase={purchase} />
    </FormDialog>
  );
}

export default function PortfolioPage() {
  const list = holdings();
  const assets = listAssets();
  const totals = portfolioTotals(list);
  const history = portfolioHistory(365);
  const purchases = listPurchases(undefined, 50);
  const crypto = lastRun("crypto");
  const stocks = lastRun("marketstack");
  const hasCrypto = assets.some((a) => a.price_source === "coingecko");
  const hasStocks = assets.some((a) => a.price_source === "marketstack");

  return (
    <Page
      title="Portfolio"
      subtitle="Prices update at the end of each day: ETFs from Marketstack on trading days, crypto and metals from CoinGecko."
      actions={
        <>
          <AssetDialog />
          {assets.length ? <PurchaseDialog assets={assets} /> : null}
        </>
      }
    >
      {!assets.length ? (
        <Panel>
          <EmptyState icon={BarChart3} title="No assets yet" text="Add an ETF, coin or other asset, then record each purchase. Its value follows the end-of-day price." action={<AssetDialog />} />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Value" value={<Money cents={totals.value_cents} />} />
            <Stat label="Put in" value={<Money cents={totals.cost_cents} />} hint="Purchases incl. fees" />
            <Stat label="Profit / loss" value={<Money cents={totals.pnl_cents} tone="auto" sign />} hint={formatPct(totals.pnl_pct)} />
            <Stat label="Last day" value={<Money cents={totals.day_change_cents} tone="auto" sign />} hint={formatPct(totals.day_change_pct)} />
          </div>

          <Panel
            title="Holdings"
            action={
              <>
                {hasStocks ? (
                  <ActionButton action={updatePricesAction.bind(null, "marketstack")} confirm="Fetch ETF/stock prices from Marketstack now? This uses 1 request per exchange from your monthly allowance.">
                    <RefreshCw /> ETF prices
                  </ActionButton>
                ) : null}
                {hasCrypto ? (
                  <ActionButton action={updatePricesAction.bind(null, "crypto")}>
                    <RefreshCw /> Crypto prices
                  </ActionButton>
                ) : null}
              </>
            }
          >
            <div className="hidden overflow-x-auto xl:block">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="pb-2 font-medium">Asset</th>
                    <th className="pb-2 text-right font-medium">Quantity</th>
                    <th className="pb-2 text-right font-medium">Avg. cost</th>
                    <th className="pb-2 text-right font-medium">Price</th>
                    <th className="pb-2 text-right font-medium">Value</th>
                    <th className="pb-2 text-right font-medium">Profit / loss</th>
                    <th className="pb-2 text-right font-medium">Last day</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {list.map((h) => (
                    <tr key={h.id}>
                      <td className="py-3 pr-3">
                        <p className="font-medium">{h.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {[h.symbol, h.exchange, ASSET_TYPES.find((t) => t.value === h.type)?.label].filter(Boolean).join(" · ")}
                        </p>
                      </td>
                      <td className="stat-number py-3 text-right">{formatQuantity(h.quantity)}</td>
                      <td className="stat-number py-3 text-right">{formatPrice(h.avg_price_eur)}</td>
                      <td className="py-3 text-right">
                        <span className="stat-number">{formatPrice(h.price_eur)}</span>
                        <p className="text-xs text-muted-foreground">
                          {h.price_source === "manual" ? "manual · " : ""}
                          {formatDate(h.price_date, { day: "numeric", month: "short" })}
                        </p>
                      </td>
                      <td className="py-3 text-right">
                        <Money cents={h.value_cents} />
                      </td>
                      <td className="py-3 text-right">{h.quantity > 0 ? <Change cents={h.pnl_cents} pct={h.pnl_pct} className="justify-end" /> : "—"}</td>
                      <td className="py-3 text-right">{h.quantity > 0 ? <Change pct={h.day_change_pct} className="justify-end" /> : "—"}</td>
                      <td className="py-3 pl-2">
                        <div className="flex justify-end gap-0.5">
                          <PurchaseDialog assets={assets} defaultAssetId={h.id} compact />
                          <AssetDialog asset={h} />
                          <ActionButton variant="ghost" size="icon-sm" title="Remove" action={deleteAssetAction.bind(null, h.id)} confirm={h.purchases ? `Archive ${h.name}? Its purchases stay recorded.` : `Delete ${h.name}?`}>
                            <Trash2 />
                          </ActionButton>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-border xl:hidden">
              {list.map((h) => (
                <li key={h.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{h.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatQuantity(h.quantity)} × {formatPrice(h.price_eur)} · {h.symbol ?? ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <Money cents={h.value_cents} />
                      {h.quantity > 0 ? <Change cents={h.pnl_cents} pct={h.pnl_pct} className="flex justify-end text-xs" /> : null}
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Last day {formatPct(h.day_change_pct)}</span>
                    <div className="flex gap-0.5">
                      <PurchaseDialog assets={assets} defaultAssetId={h.id} compact />
                      <AssetDialog asset={h} />
                      <ActionButton variant="ghost" size="icon-sm" title="Remove" action={deleteAssetAction.bind(null, h.id)} confirm={h.purchases ? `Archive ${h.name}? Its purchases stay recorded.` : `Delete ${h.name}?`}>
                        <Trash2 />
                      </ActionButton>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
              {stocks ? (
                <span>
                  ETF prices {formatDate(stocks.at)}: {stocks.ok ? stocks.message : <span className="text-destructive">{stocks.message}</span>}
                </span>
              ) : null}
              {crypto ? (
                <span>
                  Crypto prices {formatDate(crypto.at)}: {crypto.ok ? crypto.message : <span className="text-destructive">{crypto.message}</span>}
                </span>
              ) : null}
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Panel title="Value over time" description="One point per day after the end-of-day update">
              <LineChart label="Portfolio value" points={history.map((h) => ({ date: h.date, value: h.value_cents, base: h.cost_cents }))} />
            </Panel>
            <Panel title="Purchases" description="Newest first">
              {purchases.length ? (
                <ul className="divide-y divide-border">
                  {purchases.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-2.5">
                      <div className="w-14 shrink-0 text-xs text-muted-foreground">{formatDate(p.date, { day: "numeric", month: "short" })}</div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{p.asset_name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatQuantity(p.quantity)} × {formatPrice(p.unit_price_eur)}
                          {p.fee_cents ? ` + fee` : ""} · {p.account_name ?? <Badge className="py-0">no account</Badge>}
                        </p>
                      </div>
                      <Money cents={-p.total_cents} className="text-sm" />
                      <EditPurchaseDialog assets={assets} purchase={p} />
                      <ActionButton variant="ghost" size="icon-sm" title="Delete purchase" action={deletePurchaseAction.bind(null, p.id)} confirm="Delete this purchase? The money goes back to the account.">
                        <Trash2 />
                      </ActionButton>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">No purchases yet.</p>
              )}
            </Panel>
          </div>
        </>
      )}
    </Page>
  );
}
