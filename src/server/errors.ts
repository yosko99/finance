/**
 * Internal dependencies
 */
import { t } from "@/i18n";

export class UserError extends Error {
  constructor(message: string, vars?: Record<string, string | number>) {
    super(t(message, vars));
    this.name = "UserError";
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof UserError) {
    return e.message;
  }
  console.error(e);
  return t("Something went wrong. Check the server log.");
}
