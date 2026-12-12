// Shared directory walker for the zip packers.
// Reads regular files into memory (fflate needs the bytes) and follows symbolic
// links with realpath de-duplication so links cannot loop or duplicate entries.
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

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

/**
 * Collect a directory tree for zipping.
 *
 * @param {string} dir Directory to read.
 * @param {string} archiveDir Archive prefix, ending with "/".
 * @returns {Record<string, Buffer>} Archive path → file contents.
 */
export function collectDirEntries(dir, archiveDir) {
  /** @type {Record<string, Buffer>} */
  const entries = {};

  collect(dir, archiveDir, entries, new Set());

  return entries;
}

/**
 * @param {string} dir
 * @param {string} archiveDir
 * @param {Record<string, Buffer>} entries
 * @param {Set<string>} seen
 */
function collect(dir, archiveDir, entries, seen) {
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
      collect(fullPath, archivePath + "/", entries, seen);
    } else if (isFile) {
      entries[archivePath] = readFileSync(fullPath);
    }
  }
}
