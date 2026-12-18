/**
 * External dependencies
 */
import { CheckCircle2, CircleAlert, FlaskConical, Play, RefreshCw, RotateCcw } from "lucide-react";
import path from "node:path";

/**
 * Internal dependencies
 */
import { resetDemoAction, runRecurringAction, setDemoModeAction, setLanguageAction, updatePricesAction } from "@/app/actions";
import { ActionButton } from "@/components/client/forms";
import { Page, Panel } from "@/components/kit";
import { dbPath, demoDbPath, demoModeOn, language, withRealDb } from "@/db";
import { intlLocale, LANGUAGES, t } from "@/i18n";
import { formatDate } from "@/lib/dates";
import { lastRun, marketstackUsage } from "@/server/prices";

function Status({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const Icon = ok ? CheckCircle2 : CircleAlert;
  return (
    <p className="flex items-start gap-2 text-sm">
      <Icon className={ok ? "mt-0.5 h-4 w-4 shrink-0 text-success" : "mt-0.5 h-4 w-4 shrink-0 text-warning"} aria-hidden />
      <span>{children}</span>
    </p>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-md bg-secondary p-3 font-mono text-xs leading-relaxed">{children}</pre>;
}

export default function SettingsPage() {
  const { usage, crypto, stocks } = withRealDb(() => ({ usage: marketstackUsage(), crypto: lastRun("crypto"), stocks: lastRun("marketstack") }));
  const demo = demoModeOn();
  const root = process.cwd();
  const mcpScript = path.join(root, "mcp", "server.ts");
  const tsx = path.join(root, "node_modules", ".bin", "tsx");
  const tsconfig = path.join(root, "tsconfig.json");
  const desktopConfig = JSON.stringify({ mcpServers: { finance: { command: tsx, args: ["--tsconfig", tsconfig, mcpScript] } } }, null, 2);

  return (
    <Page title={t("Settings")} subtitle={t("Keys, scheduled jobs and connecting AI apps.")}>
      <Panel title={t("Language")} description={t("Used for the app's text, numbers and dates.")}>
        <div className="flex flex-wrap gap-2">
          {LANGUAGES.map((l) => (
            <ActionButton key={l.code} action={setLanguageAction.bind(null, l.code)} variant={l.code === language() ? "default" : "outline"}>
              {l.name}
            </ActionButton>
          ))}
        </div>
      </Panel>

      <Panel title={t("Price sources")} description={t("Keys live in .env.local in the project folder. Restart the app after changing them.")}>
        <div className="grid gap-3">
          <Status ok={!!process.env.MARKETSTACK_KEY}>
            {process.env.MARKETSTACK_KEY ? t("Marketstack key is set.") : t("Marketstack key is missing: add MARKETSTACK_KEY=… to .env.local.")}{" "}
            {t("Used this month: {used} of {limit} requests (one per exchange per trading day).", { used: usage.used, limit: usage.limit })}
          </Status>
          <Status ok>
            {process.env.COINGECKO_KEY ? t("CoinGecko works without a key (demo key set).") : t("CoinGecko works without a key.")} {t("Exchange rates come from Frankfurter (ECB).")}
          </Status>
          <div className="mt-2 grid gap-2 border-t border-border pt-3 text-sm text-muted-foreground">
            <p>
              {t("ETF prices:")} {stocks ? `${formatDate(stocks.at)} ${new Date(stocks.at).toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit" })} · ${stocks.message}` : t("not run yet")}
            </p>
            <p>
              {t("Crypto prices:")} {crypto ? `${formatDate(crypto.at)} ${new Date(crypto.at).toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit" })} · ${crypto.message}` : t("not run yet")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionButton action={updatePricesAction.bind(null, "marketstack")} confirm={t("Fetch ETF/stock prices now? Uses 1 Marketstack request per exchange.")}>
              <RefreshCw /> {t("Update ETF prices")}
            </ActionButton>
            <ActionButton action={updatePricesAction.bind(null, "crypto")}>
              <RefreshCw /> {t("Update crypto prices")}
            </ActionButton>
          </div>
        </div>
      </Panel>

      <Panel title={t("Scheduled jobs")} description={t("They run while the app is running. Anything missed is caught up when it starts again.")}>
        <ul className="grid gap-2 text-sm">
          <li>{t("Income and subscriptions: every hour and just after midnight")}</li>
          <li>{t("ETF and stock prices: 23:30, Monday to Friday")}</li>
          <li>{t("Crypto and metal prices: 23:50 every day, then a portfolio snapshot")}</li>
        </ul>
        <div className="mt-4">
          <ActionButton action={runRecurringAction}>
            <Play /> {t("Add due income & subscriptions now")}
          </ActionButton>
        </div>
      </Panel>

      <Panel title={t("Connect to AI apps (MCP)")} description={t("Claude Desktop, Claude Code, Cursor or Codex can read your data and add entries. Nothing is ever deleted through MCP.")}>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <p className="text-sm font-medium">Claude Code</p>
            <Code>{`claude mcp add finance -- ${tsx} --tsconfig ${tsconfig} ${mcpScript}`}</Code>
          </div>
          <div className="grid gap-2">
            <p className="text-sm font-medium">{t("Claude Desktop / Cursor (mcpServers in the config file)")}</p>
            <Code>{desktopConfig}</Code>
          </div>
          <p className="text-xs text-muted-foreground">{t("Set FINANCE_MCP_READONLY=1 in the env of that config to allow reading only.")}</p>
        </div>
      </Panel>

      <Panel title={t("Demo data")} description={t("Made-up accounts, spending, a flat, a car and a portfolio, kept in a separate file. Your own data is never changed.")}>
        <div className="flex flex-wrap items-center gap-2">
          {demo ? (
            <ActionButton action={setDemoModeAction.bind(null, false)} variant="default">
              {t("Back to my data")}
            </ActionButton>
          ) : (
            <ActionButton action={setDemoModeAction.bind(null, true)}>
              <FlaskConical /> {t("Use demo data")}
            </ActionButton>
          )}
          {demo ? (
            <ActionButton action={resetDemoAction} confirm={t("Rebuild the demo data from scratch? Anything you added to it is removed.")}>
              <RotateCcw /> {t("Rebuild demo data")}
            </ActionButton>
          ) : null}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {demo
            ? t("You are looking at demo data. Anything you add goes into the demo file. Prices are never fetched for it; scheduled price updates keep using your own data.")
            : t("Switch any time. AI apps connected through MCP always see your own data.")}
        </p>
      </Panel>

      <Panel title={t("Data")}>
        <p className="text-sm">
          {t("Everything is stored in one SQLite file:")} <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">{dbPath()}</code>
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{t("Back it up by copying that file while the app is stopped. Demo data lives in {path} and can be deleted any time.", { path: demoDbPath() })}</p>
      </Panel>
    </Page>
  );
}
