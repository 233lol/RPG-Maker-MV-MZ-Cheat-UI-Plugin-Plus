import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";
import path from "node:path";
import { collectDirEntries } from "./pack-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const [type, outfile] = process.argv.slice(2);
if (type !== "mv" && type !== "mz") {
  console.error("usage: node tools/pack.mjs <mv|mz> <output.zip>");
  process.exit(1);
}

// MV games keep their files inside a top-level www/ directory, MZ games don't.
const prefix = type === "mv" ? "www/" : "";
const entries = collectDirEntries(
  path.join(rootDir, "cheat-engine", "www", "cheat"),
  `${prefix}cheat/`,
);

entries[`${prefix}js/main.js`] = readFileSync(
  path.join(
    rootDir,
    "cheat-engine",
    "www",
    "_cheat_initialize",
    type,
    "js",
    "main.js",
  ),
);

writeFileSync(outfile, zipSync(entries, { level: 9 }));
console.log(`Packed ${Object.keys(entries).length} files into ${outfile}`);
