/**
 * External dependencies
 */
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { cookies, headers } from "next/headers";

/**
 * Internal dependencies
 */
import { db, withRealDb } from "@/db";
import { UserError } from "../errors";
import { authDisabled, authSecret, CHALLENGE_COOKIE, CHALLENGE_MINUTES, newSessionToken, openValue, sealValue, SESSION_COOKIE, SESSION_DAYS, validSession } from "./session";

export type Passkey = { id: string; name: string; created_at: string; last_used: string | null };

type StoredPasskey = Passkey & { public_key: string; counter: number; transports: string | null };

const OWNER_ID = new TextEncoder().encode("finance-owner");

export async function listPasskeys(): Promise<Passkey[]> {
  return withRealDb(async () => (await db().prepare("SELECT id, name, created_at, last_used FROM passkeys ORDER BY created_at").all()) as Passkey[]);
}

export async function hasPasskeys(): Promise<boolean> {
  return withRealDb(async () => !!(await db().prepare("SELECT 1 AS x FROM passkeys LIMIT 1").get()));
}

async function storedPasskeys(): Promise<StoredPasskey[]> {
  return withRealDb(async () => (await db().prepare("SELECT * FROM passkeys").all()) as StoredPasskey[]);
}

async function site(): Promise<{ rpID: string; origin: string }> {
  const h = await headers();
  const host = process.env.AUTH_HOST || h.get("x-forwarded-host") || h.get("host") || "localhost";
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = local ? "http" : "https";
  return { rpID: host.replace(/:\d+$/, ""), origin: `${proto}://${host}` };
}

function requireSecret() {
  if (!authSecret()) {
    throw new UserError("AUTH_SECRET is missing or shorter than 32 characters. Add it to the environment variables.");
  }
}

async function secure(): Promise<boolean> {
  return (await site()).origin.startsWith("https://");
}

async function setChallenge(challenge: string) {
  const sealed = sealValue(challenge, CHALLENGE_MINUTES * 60 * 1000);
  (await cookies()).set(CHALLENGE_COOKIE, sealed ?? "", { httpOnly: true, secure: await secure(), sameSite: "strict", path: "/", maxAge: CHALLENGE_MINUTES * 60 });
}

async function takeChallenge(): Promise<string> {
  const jar = await cookies();
  const challenge = openValue(jar.get(CHALLENGE_COOKIE)?.value);
  jar.delete(CHALLENGE_COOKIE);
  if (!challenge) {
    throw new UserError("The sign-in request expired. Try again.");
  }
  return challenge;
}

async function startSession() {
  const token = newSessionToken();
  if (!token) {
    requireSecret();
    return;
  }
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: await secure(), sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 24 * 60 * 60 });
}

export async function isSignedIn(): Promise<boolean> {
  return validSession((await cookies()).get(SESSION_COOKIE)?.value);
}

export async function requireSession() {
  if (!(await isSignedIn())) {
    throw new UserError("Your session has ended. Sign in again.");
  }
}

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
}

async function mayRegister(setupCode: string | null) {
  if (await isSignedIn()) {
    return;
  }
  if (await hasPasskeys()) {
    throw new UserError("Sign in first to add another passkey.");
  }
  const expected = process.env.AUTH_SETUP_CODE?.trim();
  if (!expected) {
    throw new UserError("AUTH_SETUP_CODE is not set. Add it to the environment variables to create the first passkey.");
  }
  if (setupCode?.trim() !== expected) {
    throw new UserError("That setup code is wrong.");
  }
}

export async function registrationOptions(setupCode: string | null): Promise<PublicKeyCredentialCreationOptionsJSON> {
  requireSecret();
  await mayRegister(setupCode);
  const { rpID } = await site();
  const existing = await storedPasskeys();
  const options = await generateRegistrationOptions({
    rpName: "Finance",
    rpID,
    userName: "owner",
    userDisplayName: "Finance",
    userID: OWNER_ID,
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.id, transports: p.transports ? JSON.parse(p.transports) : undefined })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await setChallenge(options.challenge);
  return options;
}

export async function finishRegistration(response: RegistrationResponseJSON, name: string, setupCode: string | null) {
  requireSecret();
  await mayRegister(setupCode);
  const expectedChallenge = await takeChallenge();
  const { rpID, origin } = await site();
  const result = await verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }).catch(() => null);
  if (!result?.verified) {
    throw new UserError("The passkey could not be verified. Try again.");
  }
  const { credential } = result.registrationInfo;
  await withRealDb(() =>
    db()
      .prepare("INSERT INTO passkeys (id, public_key, counter, transports, name) VALUES (?, ?, ?, ?, ?)")
      .run(credential.id, Buffer.from(credential.publicKey).toString("base64url"), credential.counter, credential.transports ? JSON.stringify(credential.transports) : null, name.trim() || "Passkey"),
  );
  if (!(await isSignedIn())) {
    await startSession();
  }
}

export async function authenticationOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
  requireSecret();
  const { rpID } = await site();
  const options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
  await setChallenge(options.challenge);
  return options;
}

export async function finishAuthentication(response: AuthenticationResponseJSON) {
  requireSecret();
  const expectedChallenge = await takeChallenge();
  const passkey = (await storedPasskeys()).find((p) => p.id === response.id);
  if (!passkey) {
    throw new UserError("This passkey isn't registered here.");
  }
  const { rpID, origin } = await site();
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
    credential: { id: passkey.id, publicKey: new Uint8Array(Buffer.from(passkey.public_key, "base64url")), counter: passkey.counter, transports: passkey.transports ? JSON.parse(passkey.transports) : undefined },
  }).catch(() => null);
  if (!result?.verified) {
    throw new UserError("The passkey could not be verified. Try again.");
  }
  await withRealDb(() =>
    db().prepare("UPDATE passkeys SET counter = ?, last_used = datetime('now') WHERE id = ?").run(result.authenticationInfo.newCounter, passkey.id),
  );
  await startSession();
}

export async function deletePasskey(id: string) {
  await requireSession();
  const all = await storedPasskeys();
  if (!all.some((p) => p.id === id)) {
    throw new UserError("That passkey doesn't exist.");
  }
  if (all.length === 1 && !authDisabled()) {
    throw new UserError("This is your only passkey. Add another one before removing it.");
  }
  await withRealDb(() => db().prepare("DELETE FROM passkeys WHERE id = ?").run(id));
}
