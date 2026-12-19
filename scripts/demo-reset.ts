/**
 * External dependencies
 */
import fs from "node:fs";

/**
 * Internal dependencies
 */
if (fs.existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

const { describeDb } = await import("../src/db");
const { resetDemoData } = await import("../src/server/demo");

await resetDemoData();
console.log(`Demo data rebuilt in ${describeDb("demo")}`);
