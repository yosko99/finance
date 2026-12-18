/**
 * External dependencies
 */
import { CheckCircle2, CircleAlert, FlaskConical, Play, RefreshCw, RotateCcw } from "lucide-react";
import path from "node:path";

/**
 * Internal dependencies
 */
import { resetDemoAction, runRecurringAction, setDemoModeAction, updatePricesAction } from "@/app/actions";
import { ActionButton } from "@/components/client/forms";
import { Page, Panel } from "@/components/kit";
import { dbPath, demoDbPath, demoModeOn, withRealDb } from "@/db";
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
    <Page title="Settings" subtitle="Keys, scheduled jobs and connecting AI apps.">
      <Panel title="Price sources" description="Keys live in .env.local in the project folder. Restart the app after changing them.">
        <div className="grid gap-3">
          <Status ok={!!process.env.MARKETSTACK_KEY}>
            Marketstack {process.env.MARKETSTACK_KEY ? "key is set" : "key is missing: add MARKETSTACK_KEY=… to .env.local"}. Used this month: {usage.used} of {usage.limit} requests (one per exchange per trading day).
          </Status>
          <Status ok>CoinGecko works without a key{process.env.COINGECKO_KEY ? " (demo key set)" : ""}. Exchange rates come from Frankfurter (ECB).</Status>
          <div className="mt-2 grid gap-2 border-t border-border pt-3 text-sm text-muted-foreground">
            <p>ETF prices: {stocks ? `${formatDate(stocks.at)} ${new Date(stocks.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · ${stocks.message}` : "not run yet"}</p>
            <p>Crypto prices: {crypto ? `${formatDate(crypto.at)} ${new Date(crypto.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · ${crypto.message}` : "not run yet"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionButton action={updatePricesAction.bind(null, "marketstack")} confirm="Fetch ETF/stock prices now? Uses 1 Marketstack request per exchange.">
              <RefreshCw /> Update ETF prices
            </ActionButton>
            <ActionButton action={updatePricesAction.bind(null, "crypto")}>
              <RefreshCw /> Update crypto prices
            </ActionButton>
          </div>
        </div>
      </Panel>

      <Panel title="Scheduled jobs" description="They run while the app is running. Anything missed is caught up when it starts again.">
        <ul className="grid gap-2 text-sm">
          <li>Income and subscriptions: every hour and just after midnight</li>
          <li>ETF and stock prices: 23:30, Monday to Friday</li>
          <li>Crypto and metal prices: 23:50 every day, then a portfolio snapshot</li>
        </ul>
        <div className="mt-4">
          <ActionButton action={runRecurringAction}>
            <Play /> Add due income &amp; subscriptions now
          </ActionButton>
        </div>
      </Panel>

      <Panel title="Connect to AI apps (MCP)" description="Claude Desktop, Claude Code, Cursor or Codex can read your data and add entries. Nothing is ever deleted through MCP.">
        <div className="grid gap-4">
          <div className="grid gap-2">
            <p className="text-sm font-medium">Claude Code</p>
            <Code>{`claude mcp add finance -- ${tsx} --tsconfig ${tsconfig} ${mcpScript}`}</Code>
          </div>
          <div className="grid gap-2">
            <p className="text-sm font-medium">Claude Desktop / Cursor (mcpServers in the config file)</p>
            <Code>{desktopConfig}</Code>
          </div>
          <p className="text-xs text-muted-foreground">Set FINANCE_MCP_READONLY=1 in the env of that config to allow reading only.</p>
        </div>
      </Panel>

      <Panel title="Demo data" description="Made-up accounts, spending, a flat, a car and a portfolio, kept in a separate file. Your own data is never changed.">
        <div className="flex flex-wrap items-center gap-2">
          {demo ? (
            <ActionButton action={setDemoModeAction.bind(null, false)} variant="default">
              Back to my data
            </ActionButton>
          ) : (
            <ActionButton action={setDemoModeAction.bind(null, true)}>
              <FlaskConical /> Use demo data
            </ActionButton>
          )}
          {demo ? (
            <ActionButton action={resetDemoAction} confirm="Rebuild the demo data from scratch? Anything you added to it is removed.">
              <RotateCcw /> Rebuild demo data
            </ActionButton>
          ) : null}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {demo ? "You are looking at demo data. Anything you add goes into the demo file. Prices are never fetched for it; scheduled price updates keep using your own data." : "Switch any time. AI apps connected through MCP always see your own data."}
        </p>
      </Panel>

      <Panel title="Data">
        <p className="text-sm">
          Everything is stored in one SQLite file: <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">{dbPath()}</code>
        </p>
        <p className="mt-1 text-sm text-muted-foreground">Back it up by copying that file while the app is stopped. Demo data lives in {demoDbPath()} and can be deleted any time.</p>
      </Panel>
    </Page>
  );
}
