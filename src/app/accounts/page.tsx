/**
 * External dependencies
 */
import { ArrowLeftRight, Pencil, Plus, Scale, Trash2, Wallet } from "lucide-react";
import Link from "next/link";

/**
 * Internal dependencies
 */
import { prepareRequest } from "@/server/request";
import { addTransactionAction, correctBalanceAction, deleteAccountAction, saveAccountAction } from "@/app/actions";
import { ActionButton, FormDialog } from "@/components/client/forms";
import { TransactionFields } from "@/components/client/transaction-fields";
import { AmountInput } from "@/components/fields";
import { EmptyState, Field, Money, Page, Panel } from "@/components/kit";
import { TransactionList } from "@/components/transactions";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { t } from "@/i18n";
import { today } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { type Account, ACCOUNT_TYPES, listAccounts } from "@/server/accounts";
import { listCategories } from "@/server/categories";
import { listTransactions } from "@/server/transactions";

function AccountDialog({ account }: { account?: Account }) {
  return (
    <FormDialog
      title={account ? t("Edit {name}", { name: account.name }) : t("Add account")}
      description={account ? undefined : t("Enter what's in the account today. Everything from now on adds to or subtracts from it.")}
      action={saveAccountAction.bind(null, account?.id ?? null)}
      trigger={
        account ? (
          <Button variant="ghost" size="icon-sm" aria-label={t("Edit {name}", { name: account.name })}>
            <Pencil />
          </Button>
        ) : (
          <Button variant="outline">
            <Plus /> {t("Add account")}
          </Button>
        )
      }
    >
      <Field label={t("Name")}>
        <Input name="name" required defaultValue={account?.name} placeholder={t("Main bank account")} />
      </Field>
      <Field label={t("Type")}>
        <NativeSelect name="type" defaultValue={account?.type ?? "bank"}>
          {ACCOUNT_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {account ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="archived" defaultChecked={!!account.archived} className="h-4 w-4 accent-[var(--primary-text)]" />
          {t("Archived (hidden, not counted in the total)")}
        </label>
      ) : (
        <Field label={t("Balance today (€)")} hint={t("Negative for a credit card you owe on, e.g. -250.00")}>
          <AmountInput name="balance" required={false} />
        </Field>
      )}
    </FormDialog>
  );
}

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  await prepareRequest();
  const params = await searchParams;
  const all = await listAccounts({ includeArchived: true });
  const accounts = all.filter((a) => !a.archived);
  const selected = all.find((a) => String(a.id) === params.account);
  const categories = await listCategories();
  const transactions = await listTransactions({ accountId: selected?.id, limit: 300 });
  const total = accounts.reduce((s, a) => s + a.balance_cents, 0);

  return (
    <Page
      title={t("Accounts")}
      subtitle={t("Bank accounts, cash and savings. Their sum is your cash balance.")}
      actions={
        <>
          <AccountDialog />
          {accounts.length ? (
            <FormDialog
              title={t("Add transaction")}
              action={addTransactionAction}
              done={t("Transaction added")}
              trigger={
                <Button>
                  <Plus /> {t("Add transaction")}
                </Button>
              }
            >
              <TransactionFields accounts={accounts} categories={categories} defaultAccountId={selected?.id} kinds={accounts.length > 1 ? ["out", "in", "transfer"] : ["out", "in"]} />
            </FormDialog>
          ) : null}
        </>
      }
    >
      {!all.length ? (
        <Panel>
          <EmptyState icon={Wallet} title={t("No accounts yet")} text={t("Add a bank account, cash or savings with today's balance.")} action={<AccountDialog />} />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Panel
            title={t("Balances")}
            description={<>{t("Total")} <Money cents={total} /></>}
            action={
              accounts.length > 1 ? (
                <FormDialog
                  title={t("Transfer money")}
                  description={t("Moves money from one of your accounts to another. It doesn't count as spending or income.")}
                  action={addTransactionAction}
                  done={t("Transfer added")}
                  trigger={
                    <Button variant="outline" size="sm">
                      <ArrowLeftRight /> {t("Transfer")}
                    </Button>
                  }
                >
                  <TransactionFields accounts={accounts} categories={categories} defaultAccountId={selected?.id} defaultKind="transfer" kinds={["transfer"]} />
                </FormDialog>
              ) : null
            }
          >
            <ul className="grid gap-1">
              <li>
                <Link href="/accounts" className={cn("flex items-center justify-between rounded-md px-3 py-2 text-sm hover:bg-accent", !selected && "bg-secondary font-medium")}>
                  {t("All accounts")}
                  <Money cents={total} />
                </Link>
              </li>
              {all.map((a) => (
                <li key={a.id} className={cn("flex items-center gap-1 rounded-md pr-1 hover:bg-accent", selected?.id === a.id && "bg-secondary", a.archived && "opacity-60")}>
                  <Link href={`/accounts?account=${a.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{a.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {ACCOUNT_TYPES.find((type) => type.value === a.type)?.label}
                        {a.archived ? ` · ${t("archived")}` : ""}
                      </span>
                    </span>
                    <Money cents={a.balance_cents} tone={a.balance_cents < 0 ? "auto" : undefined} />
                  </Link>
                  <FormDialog
                    title={t("Correct {name}", { name: a.name })}
                    description={t("Enter the real balance. The difference is booked as a correction, so past entries stay as they are.")}
                    action={correctBalanceAction.bind(null, a.id)}
                    done={t("Balance corrected")}
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={t("Correct balance of {name}", { name: a.name })} title={t("Correct balance")}>
                        <Scale />
                      </Button>
                    }
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={t("Real balance (€)")}>
                        <AmountInput name="balance" defaultCents={a.balance_cents} />
                      </Field>
                      <Field label={t("Date")}>
                        <Input type="date" name="date" defaultValue={today()} />
                      </Field>
                    </div>
                  </FormDialog>
                  <AccountDialog account={a} />
                  {a.tx_count === 0 ? (
                    <ActionButton variant="ghost" size="icon-sm" title={t("Delete {name}", { name: a.name })} action={deleteAccountAction.bind(null, a.id)} confirm={t("Delete {name}?", { name: a.name })}>
                      <Trash2 />
                    </ActionButton>
                  ) : null}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={selected ? selected.name : t("All transactions")} description={selected ? <>{t("Balance")} <Money cents={selected.balance_cents} /> · {t("opening")} <Money cents={selected.opening_balance_cents} /></> : t("Newest first")}>
            {transactions.length ? <TransactionList items={transactions} categories={categories} showAccount={!selected} /> : <p className="py-8 text-center text-sm text-muted-foreground">{t("No transactions yet.")}</p>}
          </Panel>
        </div>
      )}
    </Page>
  );
}
