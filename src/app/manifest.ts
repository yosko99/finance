/**
 * External dependencies
 */
import type { MetadataRoute } from "next";

/**
 * Internal dependencies
 */
import { refreshSettings } from "@/db";
import { t } from "@/i18n";
import { ICON_BACKGROUND } from "@/lib/app-icon";

export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  await refreshSettings();
  return {
    id: "/",
    name: t("Finance"),
    short_name: t("Finance"),
    description: t("Personal finance, entered by hand."),
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: ICON_BACKGROUND,
    theme_color: ICON_BACKGROUND,
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
