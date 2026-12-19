/**
 * External dependencies
 */
import { cache } from "react";

/**
 * Internal dependencies
 */
import { refreshSettings } from "@/db";
import { today } from "@/lib/dates";
import { postDueRecurringOnce } from "./jobs";

export const prepareRequest = cache(async () => {
  await refreshSettings();
  await postDueRecurringOnce(today());
});
