/**
 * Internal dependencies
 */
import { demoDbPath } from "../src/db";
import { resetDemoData } from "../src/server/demo";

resetDemoData();
console.log(`Demo data rebuilt in ${demoDbPath()}`);
