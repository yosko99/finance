"use client";

/**
 * External dependencies
 */
import { Eye, EyeOff } from "lucide-react";
import { useSyncExternalStore } from "react";

/**
 * Internal dependencies
 */
import { t } from "@/i18n";
import { HIDE_MONEY_ATTR, HIDE_MONEY_KEY } from "@/lib/hide-money";
import { cn } from "@/lib/utils";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isHidden(): boolean {
  return document.documentElement.hasAttribute(HIDE_MONEY_ATTR);
}

function setHidden(hidden: boolean) {
  document.documentElement.toggleAttribute(HIDE_MONEY_ATTR, hidden);
  try {
    if (hidden) {
      localStorage.setItem(HIDE_MONEY_KEY, "1");
    } else {
      localStorage.removeItem(HIDE_MONEY_KEY);
    }
  } catch {}
  listeners.forEach((l) => l());
}

export function useHideMoney(): boolean {
  return useSyncExternalStore(subscribe, isHidden, () => false);
}

export function HideMoneyToggle({ variant = "icon", className }: { variant?: "icon" | "row"; className?: string }) {
  const hidden = useHideMoney();
  const Icon = hidden ? EyeOff : Eye;
  const label = hidden ? t("Show amounts") : t("Hide amounts");
  if (variant === "row") {
    return (
      <button
        type="button"
        onClick={() => setHidden(!hidden)}
        aria-pressed={hidden}
        className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
      >
        <Icon className="h-4 w-4" aria-hidden />
        {label}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setHidden(!hidden)}
      aria-pressed={hidden}
      aria-label={label}
      title={label}
      className={cn("inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden />
    </button>
  );
}
