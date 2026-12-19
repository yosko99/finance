"use client";

/**
 * External dependencies
 */
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { Fingerprint, KeyRound, Loader2, Plus } from "lucide-react";
import { useState, useTransition } from "react";

/**
 * Internal dependencies
 */
import { loginAction, loginOptionsAction, registerAction, registerOptionsAction } from "@/app/auth-actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { t } from "@/i18n";
import { toast } from "./toast";

function deviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) {
    return "iPhone";
  }
  if (/iPad/.test(ua)) {
    return "iPad";
  }
  if (/Android/.test(ua)) {
    return "Android";
  }
  if (/Mac/.test(ua)) {
    return "Mac";
  }
  if (/Windows/.test(ua)) {
    return "Windows";
  }
  return "Passkey";
}

function webAuthnError(e: unknown): string {
  if (e instanceof Error && (e.name === "NotAllowedError" || e.name === "AbortError")) {
    return t("Cancelled. Try again when you're ready.");
  }
  if (e instanceof Error && e.name === "InvalidStateError") {
    return t("This device already has a passkey for this site.");
  }
  return t("Your browser couldn't use a passkey here.");
}

async function register(setupCode: string | null): Promise<string | null> {
  const options = await registerOptionsAction(setupCode);
  if ("error" in options) {
    return options.error;
  }
  let response;
  try {
    response = await startRegistration({ optionsJSON: options.data });
  } catch (e) {
    return webAuthnError(e);
  }
  const result = await registerAction(response, deviceName(), setupCode);
  return "error" in result ? result.error : null;
}

export function PasskeyLogin({ setup, next }: { setup: boolean; next: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const supported = typeof window === "undefined" || browserSupportsWebAuthn();

  if (!supported) {
    return <p className="text-sm text-destructive">{t("This browser doesn't support passkeys.")}</p>;
  }

  if (setup) {
    return (
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const code = String(new FormData(e.currentTarget).get("setup_code") ?? "");
          setError(null);
          startTransition(async () => {
            const problem = await register(code);
            if (problem) {
              setError(problem);
            } else {
              window.location.assign(next);
            }
          });
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="setup_code">{t("Setup code")}</Label>
          <Input id="setup_code" name="setup_code" type="password" autoComplete="off" required />
          <p className="text-xs text-muted-foreground">{t("The AUTH_SETUP_CODE value from the environment variables. Only needed once.")}</p>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <KeyRound />} {t("Create passkey")}
        </Button>
      </form>
    );
  }

  return (
    <div className="grid gap-4">
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const options = await loginOptionsAction();
            if ("error" in options) {
              setError(options.error);
              return;
            }
            let response;
            try {
              response = await startAuthentication({ optionsJSON: options.data });
            } catch (e) {
              setError(webAuthnError(e));
              return;
            }
            const result = await loginAction(response);
            if ("error" in result) {
              setError(result.error);
            } else {
              window.location.assign(next);
            }
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <Fingerprint />} {t("Sign in with passkey")}
      </Button>
    </div>
  );
}

export function AddPasskeyButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const problem = await register(null);
          toast(problem ?? t("Passkey added"), problem ? "error" : "info");
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <Plus />} {t("Add a passkey on this device")}
    </Button>
  );
}
