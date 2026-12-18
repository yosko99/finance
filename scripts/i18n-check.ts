/**
 * External dependencies
 */
import fs from "node:fs";
import path from "node:path";

/**
 * Internal dependencies
 */
import bg from "../src/i18n/bg";

const root = path.resolve(import.meta.dirname, "..", "src");
const patterns = [
  /\bt\(\s*"((?:[^"\\]|\\.)+)"/g,
  /\btp\(\s*"((?:[^"\\]|\\.)+)"\s*,\s*"((?:[^"\\]|\\.)+)"/g,
  /\blabelled\(\s*"[^"]*"\s*,\s*"((?:[^"\\]|\\.)+)"/g,
  /\bUserError\(\s*"((?:[^"\\]|\\.)+)"/g,
];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      return p.includes(`${path.sep}i18n`) ? [] : files(p);
    }
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

const used = new Map<string, string>();
for (const file of files(root)) {
  const src = fs.readFileSync(file, "utf8");
  for (const re of patterns) {
    for (const m of src.matchAll(re)) {
      for (const key of m.slice(1)) {
        if (key) {
          used.set(JSON.parse(`"${key}"`), path.relative(root, file));
        }
      }
    }
  }
}

const dbSrc = fs.readFileSync(path.join(root, "db", "index.ts"), "utf8");
const builtIns = dbSrc.match(/BUILT_IN_CATEGORIES[^{]*\{([^}]*)\}/)?.[1] ?? "";
for (const m of builtIns.matchAll(/:\s*"([^"]+)"/g)) {
  used.set(m[1], "db/index.ts");
}

const missing = [...used].filter(([key]) => !(key in bg));
const unused = Object.keys(bg).filter((key) => !used.has(key) && key !== "Something went wrong. Check the server log.");
for (const [key, file] of missing) {
  console.log(`missing  ${file}: ${JSON.stringify(key)}`);
}
for (const key of unused) {
  console.log(`unused   ${JSON.stringify(key)}`);
}
console.log(`${used.size} strings, ${missing.length} missing in bg, ${unused.length} unused`);
process.exitCode = missing.length ? 1 : 0;
