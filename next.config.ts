/**
 * External dependencies
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3", "croner"],
  devIndicators: false,
};

export default nextConfig;
