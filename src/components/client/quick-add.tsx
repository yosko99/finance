"use client";

/**
 * External dependencies
 */
import { Car, ChevronDown, Home, Plus, ShoppingCart, Wallet } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { type ReactNode, useState } from "react";

/**
 * Internal dependencies
 */
import type { ActionResult } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { FormDialog } from "./forms";

export type QuickAddKey = "spending" | "purchase" | "property" | "car";

export type QuickAddItem = {
  key: QuickAddKey;
  label: string;
  title: string;
  description?: string;
  done: string;
  action: (fd: FormData) => Promise<ActionResult>;
  fields: ReactNode;
};

const ICONS = { spending: Wallet, purchase: ShoppingCart, property: Home, car: Car };

export function QuickAdd({ items }: { items: QuickAddItem[] }) {
  const [active, setActive] = useState<QuickAddKey | null>(null);
  return (
    <>
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild>
          <Button>
            <Plus /> {t("Add")} <ChevronDown className="-mr-1 opacity-70" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className="card-hero z-50 min-w-52 rounded-md border border-border bg-card p-1">
            {items.map((item) => {
              const Icon = ICONS[item.key];
              return (
                <DropdownMenu.Item
                  key={item.key}
                  onSelect={() => setActive(item.key)}
                  className="flex cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-accent"
                >
                  <Icon className="h-4 w-4 text-muted-foreground" aria-hidden /> {item.label}
                </DropdownMenu.Item>
              );
            })}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {items.map((item) => (
        <FormDialog
          key={item.key}
          open={active === item.key}
          onOpenChange={(v) => setActive(v ? item.key : null)}
          title={item.title}
          description={item.description}
          action={item.action}
          done={item.done}
        >
          {item.fields}
        </FormDialog>
      ))}
    </>
  );
}
