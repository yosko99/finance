/**
 * External dependencies
 */
import { ImageResponse } from "next/og";

/**
 * Internal dependencies
 */
import { AppIconArt } from "@/lib/app-icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<AppIconArt size={size.width} art={0.6} />, size);
}
