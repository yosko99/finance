/**
 * External dependencies
 */
import { FlaskConical } from "lucide-react";

/**
 * Internal dependencies
 */
import { setDemoModeAction } from "@/app/actions";
import { ActionButton } from "@/components/client/forms";
import { demoModeOn } from "@/db";
import { t } from "@/i18n";

export function DemoBanner() {
  if (!demoModeOn()) {
    return null;
  }
  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-border bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
      <span className="flex items-center gap-2">
        <FlaskConical className="h-4 w-4 shrink-0" aria-hidden />
        {t("Demo data: these numbers are made up. Your own data is untouched.")}
      </span>
      <ActionButton action={setDemoModeAction.bind(null, false)} variant="link" size="sm" className="h-auto p-0 text-primary-foreground underline">
        {t("Back to my data")}
      </ActionButton>
    </div>
  );
}
