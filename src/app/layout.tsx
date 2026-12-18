/**
 * External dependencies
 */
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import type { Metadata } from "next";
import Script from "next/script";
import type { ReactNode } from "react";

/**
 * Internal dependencies
 */
import { Nav } from "@/components/client/nav";
import { Toaster } from "@/components/client/toast";
import { DemoBanner } from "@/components/demo-banner";
import { HIDE_MONEY_SCRIPT } from "@/lib/hide-money";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Finance",
  description: "Personal finance, entered by hand.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Script id="hide-money" strategy="beforeInteractive">
          {HIDE_MONEY_SCRIPT}
        </Script>
        <div className="flex min-h-dvh flex-col lg:flex-row">
          <Nav />
          <main className="min-w-0 flex-1">
            <DemoBanner />
            {children}
          </main>
        </div>
        <Toaster />
      </body>
    </html>
  );
}
