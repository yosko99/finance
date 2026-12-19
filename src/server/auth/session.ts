/**
 * External dependencies
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "finance_session";
export const CHALLENGE_COOKIE = "finance_challenge";
export const SESSION_DAYS = 90;
export const CHALLENGE_MINUTES = 5;

export function authDisabled(): boolean {
  return process.env.AUTH_DISABLED === "1" && !process.env.VERCEL;
}

export function authSecret(): string | null {
  const secret = process.env.AUTH_SECRET?.trim();
  return secret && secret.length >= 32 ? secret : null;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function sealValue(value: string, ttlMs: number): string | null {
  const secret = authSecret();
  if (!secret) {
    return null;
  }
  const payload = `${value}.${Date.now() + ttlMs}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function openValue(token: string | undefined | null): string | null {
  const secret = authSecret();
  if (!secret || !token) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }
  const [value, expires, signature] = parts;
  if (!sameText(signature, sign(`${value}.${expires}`, secret))) {
    return null;
  }
  if (!(Number(expires) > Date.now())) {
    return null;
  }
  return value;
}

export function newSessionToken(): string | null {
  return sealValue("owner", SESSION_DAYS * 24 * 60 * 60 * 1000);
}

export function validSession(token: string | undefined | null): boolean {
  return authDisabled() || openValue(token) === "owner";
}
