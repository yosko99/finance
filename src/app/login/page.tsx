/**
 * External dependencies
 */
import { Lock } from "lucide-react";

/**
 * Internal dependencies
 */
import { PasskeyLogin } from "@/components/client/passkeys";
import { refreshSettings } from "@/db";
import { t } from "@/i18n";
import { hasPasskeys } from "@/server/auth/passkeys";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  await refreshSettings();
  const { next } = await searchParams;
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const setup = !(await hasPasskeys());
  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-lg border bg-card p-6 card-hero">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-secondary">
            <Lock className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h1 className="text-lg font-semibold">{t("Finance")}</h1>
            <p className="text-sm text-muted-foreground">{setup ? t("Create a passkey to protect your data.") : t("Sign in with Face ID, Touch ID or your device's passkey.")}</p>
          </div>
        </div>
        <PasskeyLogin setup={setup} next={target} />
      </div>
    </div>
  );
}
