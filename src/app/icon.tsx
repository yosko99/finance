/**
 * External dependencies
 */
import { ImageResponse } from "next/og";

/**
 * Internal dependencies
 */
import { AppIconArt } from "@/lib/app-icon";

const SIZES = [32, 192, 512];

export function generateImageMetadata() {
  return SIZES.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: "image/png",
  }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const size = Number(await id);
  return new ImageResponse(<AppIconArt size={size} art={size <= 32 ? 0.75 : 0.56} />, {
    width: size,
    height: size,
  });
}
