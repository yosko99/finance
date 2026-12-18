"use client";

/**
 * External dependencies
 */
import { BarChart3, Car, CreditCard, Home, LayoutDashboard, PiggyBank, Repeat, Settings, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Internal dependencies
 */
import { HideMoneyToggle } from "@/components/client/hide-money";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/plan", label: "Income & bills", icon: CreditCard },
  { href: "/subscriptions", label: "Subscriptions", icon: Repeat },
  { href: "/budget", label: "Budget", icon: PiggyBank },
  { href: "/portfolio", label: "Portfolio", icon: BarChart3 },
  { href: "/property", label: "Property", icon: Home },
  { href: "/car", label: "Car", icon: Car },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Nav() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-card px-3 py-5 lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 px-3">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-sm bg-primary text-sm font-bold text-primary-foreground">F</span>
          <span className="text-[17px] font-semibold tracking-tight">Finance</span>
        </Link>
        <nav className="grid gap-0.5">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                isActive(l.href) && "bg-secondary text-foreground",
              )}
            >
              <l.icon className="h-4 w-4" aria-hidden />
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-border pt-3">
          <HideMoneyToggle variant="row" />
        </div>
      </aside>
      <header className="sticky top-0 z-30 flex items-center border-b border-border bg-card/95 backdrop-blur lg:hidden">
        <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none]">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium text-muted-foreground", isActive(l.href) && "bg-secondary text-foreground")}
            >
              <l.icon className="h-3.5 w-3.5" aria-hidden />
              {l.label}
            </Link>
          ))}
        </nav>
        <HideMoneyToggle className="mr-2" />
      </header>
    </>
  );
}
