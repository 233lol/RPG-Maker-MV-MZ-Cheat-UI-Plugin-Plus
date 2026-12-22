// 本地数据占用统计与清理：扫描 cheat-settings 目录（NW.js）或 localStorage
// （浏览器 / RMO），按类别汇总大小，并提供清理损坏文件和临时文件的入口。
import { getCheatSettingsDir } from "./SettingsPath.js";
import { isNwjsRuntime } from "./Runtime.js";

export type StorageUsageMode = "filesystem" | "browser" | "unavailable";

export type StorageCategoryId =
  | "saveBackups"
  | "snapshots"
  | "messageLog"
  | "corrupt"
  | "temporary"
  | "other";

export const STORAGE_CATEGORY_IDS: readonly StorageCategoryId[] = [
  "saveBackups",
  "snapshots",
  "messageLog",
  "corrupt",
  "temporary",
  "other",
];

export interface StorageUsageEntry {
  id: StorageCategoryId;
  bytes: number;
  files: number;
}

export interface StorageUsageSnapshot {
  mode: StorageUsageMode;
  totalBytes: number;
  entries: StorageUsageEntry[];
  settingsDir: string;
}

export interface CleanupResult {
  removed: number;
  bytes: number;
}

export interface StorageUsageOptions {
  settingsDir?: string;
  fs?: any;
  path?: any;
  storage?: any;
  forceFilesystem?: boolean;
}

function emptyEntries(): StorageUsageEntry[] {
  return STORAGE_CATEGORY_IDS.map((id) => ({ id, bytes: 0, files: 0 }));
}

function addEntry(
  entries: StorageUsageEntry[],
  id: StorageCategoryId,
  bytes: number,
  files = 1,
): void {
  const entry = entries.find((item) => item.id === id);

  if (!entry) {
    return;
  }

  entry.bytes += Math.max(0, Number(bytes) || 0);
  entry.files += Math.max(0, Number(files) || 0);
}

function resolvePathModule(options: StorageUsageOptions): any {
  if (options.path) {
    return options.path;
  }

  try {
    if (typeof require === "function") {
      return require("path");
    }
  } catch (error: any) {
    // ignore
  }

  return null;
}

function resolveFsModule(options: StorageUsageOptions): any {
  if (options.fs) {
    return options.fs;
  }

  try {
    if (typeof require === "function") {
      return require("fs");
    }
  } catch (error: any) {
    // ignore
  }

  return null;
}

function resolveStorage(options: StorageUsageOptions): any {
  if (options.storage) {
    return options.storage;
  }

  try {
    if (typeof localStorage !== "undefined" && localStorage) {
      return localStorage;
    }
  } catch (error: any) {
    // ignore
  }

  return null;
}

function isFilesystemMode(
  options: StorageUsageOptions,
  fs: any,
  path: any,
): boolean {
  if (options.forceFilesystem) {
    return true;
  }

  if (options.fs || options.settingsDir) {
    return !!(fs && path);
  }

  try {
    return !!(fs && path && typeof require === "function" && isNwjsRuntime());
  } catch (error: any) {
    return false;
  }
}

function directorySize(
  fs: any,
  path: any,
  target: string,
): { bytes: number; files: number } {
  let bytes = 0;
  let files = 0;

  try {
    const stat = fs.statSync(target);

    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(target)) {
        const child = directorySize(fs, path, path.join(target, name));
        bytes += child.bytes;
        files += child.files;
      }
    } else if (stat.isFile()) {
      bytes += Number(stat.size) || 0;
      files += 1;
    }
  } catch (error: any) {
    // 读不到的文件不阻塞整个统计
  }

  return { bytes, files };
}

function removeTarget(fs: any, target: string): boolean {
  try {
    const stat = fs.statSync(target);

    if (stat.isDirectory()) {
      fs.rmSync(target, { recursive: true, force: true });
    } else {
      fs.unlinkSync(target);
    }

    return true;
  } catch (error: any) {
    return false;
  }
}

function cleanupBlockedBrowserKeys(
  storage: any,
  id: StorageCategoryId,
  matcher: (key: string) => boolean,
): CleanupResult {
  let removed = 0;
  let bytes = 0;
  const keys: string[] = [];

  try {
    if (!storage || typeof storage.length !== "number") {
      return { removed, bytes };
    }

    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);

      if (typeof key !== "string" || !matcher(key)) {
        continue;
      }

      keys.push(key);
    }

    for (const key of keys) {
      const value = storage.getItem(key) || "";
      bytes += (key.length + value.length) * 2;
      storage.removeItem(key);
      removed += 1;
    }
  } catch (error: any) {
    // ignore
  }

  void id;
  return { removed, bytes };
}

function cleanupBlockedFiles(
  fs: any,
  path: any,
  dir: string,
  matcher: (name: string) => boolean,
): CleanupResult {
  let removed = 0;
  let bytes = 0;

  const visit = (target: string) => {
    let names: string[];

    try {
      names = fs.readdirSync(target);
    } catch (error: any) {
      return;
    }

    for (const name of names) {
      const full = path.join(target, name);
      let stat: any;

      try {
        stat = fs.statSync(full);
      } catch (error: any) {
        continue;
      }

      if (stat.isDirectory()) {
        visit(full);
        continue;
      }

      if (!matcher(name)) {
        continue;
      }

      const size = Number(stat.size) || 0;

      if (removeTarget(fs, full)) {
        removed += 1;
        bytes += size;
      }
    }
  };

  visit(dir);
  return { removed, bytes };
}

function browserKeyMatchesCheatSettings(key: string): boolean {
  return key.includes("cheat-settings/") || key.includes("cheat-settings\\");
}

function categorizeBrowserKey(key: string): StorageCategoryId {
  if (key.includes(".corrupt-")) {
    return "corrupt";
  }

  if (/\.tmp$/i.test(key) || key.includes(".tmp:")) {
    return "temporary";
  }

  if (key.includes("save-backups")) {
    return "saveBackups";
  }

  if (key.includes("snapshots")) {
    return "snapshots";
  }

  if (key.includes("message-log")) {
    return "messageLog";
  }

  return "other";
}

export function collectStorageUsage(
  options: StorageUsageOptions = {},
): StorageUsageSnapshot {
  const pathModule = resolvePathModule(options);
  const fs = resolveFsModule(options);
  const settingsDir = options.settingsDir || getCheatSettingsDir();
  const entries = emptyEntries();

  if (isFilesystemMode(options, fs, pathModule)) {
    let totalBytes = 0;

    try {
      if (fs.existsSync(settingsDir)) {
        for (const name of fs.readdirSync(settingsDir)) {
          const full = pathModule.join(settingsDir, name);
          const size = directorySize(fs, pathModule, full);

          if (name.includes(".corrupt-")) {
            addEntry(entries, "corrupt", size.bytes, size.files);
          } else if (name.endsWith(".tmp")) {
            addEntry(entries, "temporary", size.bytes, size.files);
          } else if (name === "save-backups") {
            addEntry(entries, "saveBackups", size.bytes, size.files);
          } else if (name === "snapshots") {
            addEntry(entries, "snapshots", size.bytes, size.files);
          } else if (name === "message-log.json") {
            addEntry(entries, "messageLog", size.bytes, size.files);
          } else {
            addEntry(entries, "other", size.bytes, size.files);
          }

          totalBytes += size.bytes;
        }
      }

      return {
        mode: "filesystem",
        totalBytes,
        entries,
        settingsDir,
      };
    } catch (error: any) {
      return { mode: "unavailable", totalBytes: 0, entries, settingsDir };
    }
  }

  const storage = resolveStorage(options);

  if (!storage) {
    return { mode: "unavailable", totalBytes: 0, entries, settingsDir };
  }

  let totalBytes = 0;

  try {
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);

      if (typeof key !== "string" || !browserKeyMatchesCheatSettings(key)) {
        continue;
      }

      const value = storage.getItem(key) || "";
      const bytes = (key.length + value.length) * 2;

      addEntry(entries, categorizeBrowserKey(key), bytes, 1);
      totalBytes += bytes;
    }

    return {
      mode: "browser",
      totalBytes,
      entries,
      settingsDir,
    };
  } catch (error: any) {
    return { mode: "unavailable", totalBytes: 0, entries, settingsDir };
  }
}

export function cleanupCorruptSettings(
  options: StorageUsageOptions = {},
): CleanupResult {
  const pathModule = resolvePathModule(options);
  const fs = resolveFsModule(options);
  const settingsDir = options.settingsDir || getCheatSettingsDir();

  if (isFilesystemMode(options, fs, pathModule)) {
    if (!fs.existsSync(settingsDir)) {
      return { removed: 0, bytes: 0 };
    }

    return cleanupBlockedFiles(fs, pathModule, settingsDir, (name) =>
      name.includes(".corrupt-"),
    );
  }

  const storage = resolveStorage(options);

  if (!storage) {
    return { removed: 0, bytes: 0 };
  }

  return cleanupBlockedBrowserKeys(
    storage,
    "corrupt",
    (key) => browserKeyMatchesCheatSettings(key) && key.includes(".corrupt-"),
  );
}

export function cleanupTemporaryFiles(
  options: StorageUsageOptions = {},
): CleanupResult {
  const pathModule = resolvePathModule(options);
  const fs = resolveFsModule(options);
  const settingsDir = options.settingsDir || getCheatSettingsDir();

  if (isFilesystemMode(options, fs, pathModule)) {
    if (!fs.existsSync(settingsDir)) {
      return { removed: 0, bytes: 0 };
    }

    return cleanupBlockedFiles(fs, pathModule, settingsDir, (name) =>
      /\.tmp$/i.test(name),
    );
  }

  const storage = resolveStorage(options);

  if (!storage) {
    return { removed: 0, bytes: 0 };
  }

  return cleanupBlockedBrowserKeys(
    storage,
    "temporary",
    (key) =>
      browserKeyMatchesCheatSettings(key) &&
      (/\.tmp$/i.test(key) || key.includes(".tmp:")),
  );
}

export function formatStorageBytes(bytes: unknown): string {
  const value = Number(bytes);

  if (!Number.isFinite(value) || value <= 0) {
    return "0 B";
  }

  if (value < 1024) {
    return `${Math.round(value)} B`;
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }

  return `${(value / 1024 / 1024).toFixed(2)} MB`;
}
