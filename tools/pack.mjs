import {
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const [type, outfile] = process.argv.slice(2);
if (type !== "mv" && type !== "mz") {
  console.error("usage: node tools/pack.mjs <mv|mz> <output.zip>");
  process.exit(1);
}

// MV games keep their files inside a top-level www/ directory, MZ games don't.
const prefix = type === "mv" ? "www/" : "";
const entries = {};

// Files that must never ship: the git placeholder, Finder/Explorer junk and VCS
// metadata. Everything else — including other dotfiles — is packed on purpose.
const JUNK = new Set([
  ".gitkeep", // placeholder keeping an empty dir in git
  ".ds_store", // macOS Finder metadata
  "thumbs.db", // Windows Explorer thumbnail cache
  "desktop.ini", // Windows folder config
  ".git", // VCS metadata, should never be inside the game dir anyway
  ".svn",
  ".hg",
]);
const isJunk = (name) => JUNK.has(name.toLowerCase());

function addDir(dir, archiveDir, seen = new Set()) {
  // 目录本身可能是软链；用 realpath 去重，避免指向同一目标时重复打包
  // 或软链环导致无限递归。
  let realDir;

  try {
    realDir = realpathSync(dir);
  } catch (error) {
    return;
  }

  if (seen.has(realDir)) {
    return;
  }

  seen.add(realDir);

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (isJunk(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    const archivePath = archiveDir + entry.name;
    let isDirectory = entry.isDirectory();
    let isFile = entry.isFile();

    // readdir 的 Dirent 对符号链接两个都返回 false；dev 环境用软链放
    // vendor 文件时会静默漏打包。这里补一次 stat。
    if (entry.isSymbolicLink()) {
      try {
        const stats = statSync(fullPath);
        isDirectory = stats.isDirectory();
        isFile = stats.isFile();
      } catch (error) {
        continue; // 断链
      }
    }

    if (isDirectory) {
      addDir(fullPath, archivePath + "/", seen);
    } else if (isFile) {
      entries[archivePath] = readFileSync(fullPath);
    }
  }
}

addDir(path.join(rootDir, "cheat-engine", "www", "cheat"), `${prefix}cheat/`);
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
