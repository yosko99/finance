/**
 * External dependencies
 */
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import type { ReactNode } from "react";

/**
 * Internal dependencies
 */
import { LanguageProvider } from "@/components/client/language";
import { Nav } from "@/components/client/nav";
import { Toaster } from "@/components/client/toast";
import { TopLoader } from "@/components/client/top-loader";
import { DemoBanner } from "@/components/demo-banner";
import { language, refreshSettings } from "@/db";
import { t } from "@/i18n";
import { HIDE_MONEY_SCRIPT } from "@/lib/hide-money";
import { isSignedIn } from "@/server/auth/passkeys";
import { prepareRequest } from "@/server/request";
import "./globals.css";

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1115" },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  await refreshSettings();
  return {
    title: t("Finance"),
    description: t("Personal finance, entered by hand."),
    robots: { index: false, follow: false, nocache: true },
    appleWebApp: { capable: true, title: t("Finance"), statusBarStyle: "default" },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const signedIn = await isSignedIn();
  if (signedIn) {
    await prepareRequest();
  } else {
    await refreshSettings();
  }
  const lang = language();
  return (
    <html lang={lang} suppressHydrationWarning>
      <body>
        <Script id="hide-money" strategy="beforeInteractive">
          {HIDE_MONEY_SCRIPT}
        </Script>
        <TopLoader />
        <LanguageProvider key={lang} lang={lang}>
          {signedIn ? (
            <div className="flex min-h-dvh flex-col lg:flex-row">
              <Nav />
              <main className="min-w-0 flex-1">
                <DemoBanner />
                {children}
              </main>
            </div>
          ) : (
            <main>{children}</main>
          )}
          <Toaster />
        </LanguageProvider>
      </body>
    </html>
  );
}
