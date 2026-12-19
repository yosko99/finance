"use server";

/**
 * External dependencies
 */
import type { AuthenticationResponseJSON, PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

/**
 * Internal dependencies
 */
import { refreshSettings } from "@/db";
import { t } from "@/i18n";
import { authenticationOptions, deletePasskey, finishAuthentication, finishRegistration, registrationOptions, signOut } from "@/server/auth/passkeys";
import { errorMessage } from "@/server/errors";

type Result<T = undefined> = { ok: true; data: T; message?: string } | { error: string };

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    await refreshSettings();
    return { ok: true, data: await fn() };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function loginOptionsAction(): Promise<Result<PublicKeyCredentialRequestOptionsJSON>> {
  return attempt(() => authenticationOptions());
}

export async function loginAction(response: AuthenticationResponseJSON): Promise<Result> {
  return attempt(async () => {
    await finishAuthentication(response);
    return undefined;
  });
}

export async function registerOptionsAction(setupCode: string | null): Promise<Result<PublicKeyCredentialCreationOptionsJSON>> {
  return attempt(() => registrationOptions(setupCode));
}

export async function registerAction(response: RegistrationResponseJSON, name: string, setupCode: string | null): Promise<Result> {
  const result = await attempt(async () => {
    await finishRegistration(response, name, setupCode);
    return undefined;
  });
  if ("ok" in result) {
    revalidatePath("/settings");
    return { ...result, message: t("Passkey added") };
  }
  return result;
}

export async function deletePasskeyAction(id: string): Promise<{ ok: true; message?: string } | { error: string }> {
  const result = await attempt(() => deletePasskey(id));
  if ("ok" in result) {
    revalidatePath("/settings");
    return { ok: true, message: t("Passkey removed") };
  }
  return result;
}

export async function signOutAction() {
  await signOut();
  redirect("/login");
}
