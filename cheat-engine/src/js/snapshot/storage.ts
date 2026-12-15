// 快照索引 / 单文件读写与归一化。
import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";
import { writeJsonAtomic } from "../AtomicFile.js";
import { t } from "../strings.js";
import {
  LEGACY_VERSION,
  MAX_SNAPSHOTS,
  STORAGE_KEY,
  VERSION,
} from "./types.js";
import type { Snapshot } from "./types.js";

let browserStorage: KeyValueStorage | null = null;
let readFailed = false;

export function getBrowserStorage(): KeyValueStorage {
  if (!browserStorage) {
    browserStorage = new KeyValueStorage(
      getCheatSettingsPath("snapshots-browser.json"),
    );
  }

  return browserStorage;
}

export function canUseFileSystem(): boolean {
  try {
    return (
      typeof require === "function" &&
      typeof process === "object" &&
      !!process.versions &&
      !!process.versions.node
    );
  } catch (error: any) {
    return false;
  }
}

export function getSnapshotDir(): string {
  return getCheatSettingsPath("snapshots");
}

export function snapshotFileName(id: string): string {
  return `${String(id).replace(/[^a-zA-Z0-9._-]/g, "_")}.json`;
}

export function isSnapshotFileName(name: string): boolean {
  return name.startsWith("snap-") && name.endsWith(".json");
}

export function snapshotFilePath(id: string): string {
  const path = require("path");

  return path.join(getSnapshotDir(), snapshotFileName(id));
}

export function recordOrUndefined(
  value: unknown,
): Record<string, any> | undefined {
  return value && typeof value === "object"
    ? (value as Record<string, any>)
    : undefined;
}

export function normalizeSnapshot(raw: unknown): Snapshot | null {
  const value = raw as any;

  if (!value || typeof value !== "object") {
    return null;
  }

  const version = Number(value.version);

  if (version !== LEGACY_VERSION && version !== VERSION) {
    return null;
  }

  if (typeof value.id !== "string" || !value.id) {
    return null;
  }

  const snapshot: Snapshot = {
    version,
    id: value.id,
    name: String(value.name || t("snapshot.defaultName")),
    description: String(value.description || ""),
    createdAt: Number(value.createdAt) || 0,
    mapId: Number(value.mapId) || 0,
    mapName: String(value.mapName || ""),
    playtime: Number(value.playtime) || 0,
    steps: Number(value.steps) || 0,
    gold: Number(value.gold) || 0,
    currencyUnit: String(value.currencyUnit || ""),
    variables:
      value.variables && typeof value.variables === "object"
        ? value.variables
        : {},
    switches:
      value.switches && typeof value.switches === "object"
        ? value.switches
        : {},
    actors:
      value.actors && typeof value.actors === "object" ? value.actors : {},
    party: Array.isArray(value.party) ? value.party : [],
    items: value.items && typeof value.items === "object" ? value.items : {},
  };

  if (version >= 2) {
    snapshot.selfSwitches = (recordOrUndefined(value.selfSwitches) ||
      {}) as Snapshot["selfSwitches"];
    snapshot.mapEvents = (recordOrUndefined(value.mapEvents) ||
      {}) as Snapshot["mapEvents"];
    snapshot.location = recordOrUndefined(
      value.location,
    ) as Snapshot["location"];
    snapshot.screen = recordOrUndefined(value.screen) as Snapshot["screen"];
    snapshot.system = recordOrUndefined(value.system) as Snapshot["system"];
    snapshot.battle = recordOrUndefined(value.battle) as Snapshot["battle"];
    snapshot.enemies = recordOrUndefined(value.enemies) as Snapshot["enemies"];
    snapshot.plugins = (recordOrUndefined(value.plugins) ||
      {}) as Snapshot["plugins"];
  }

  return snapshot;
}

export function readSnapshotsFromBrowser(): Snapshot[] {
  try {
    const raw = getBrowserStorage().getItem(STORAGE_KEY);

    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      readFailed = true;
      return [];
    }

    return parsed
      .map(normalizeSnapshot)
      .filter((snapshot): snapshot is Snapshot => !!snapshot)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error: any) {
    readFailed = true;
    console.warn("[cheat plugin] 读取快照失败", error);
    return [];
  }
}

export function readSnapshotsFromFiles(): Snapshot[] {
  const fs = require("fs");
  const path = require("path");
  const dir = getSnapshotDir();
  let names: string[];

  try {
    names = fs.readdirSync(dir);
  } catch (error: any) {
    if (!error || error.code !== "ENOENT") {
      readFailed = true;
      console.warn("[cheat plugin] 读取快照目录失败", error);
    }

    return [];
  }

  const snapshots: Snapshot[] = [];
  let failed = false;

  for (const name of names) {
    if (!isSnapshotFileName(name)) {
      continue;
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, name), "utf-8"));
      const snapshot = normalizeSnapshot(parsed);

      if (snapshot) {
        snapshots.push(snapshot);
      } else {
        failed = true;
      }
    } catch (error: any) {
      failed = true;
      console.warn("[cheat plugin] 读取快照文件失败", name, error);
    }
  }

  if (failed) {
    readFailed = true;
  }

  return snapshots.sort((a, b) => b.createdAt - a.createdAt);
}

export function didSnapshotReadFail(): boolean {
  return readFailed;
}

export function readSnapshots(): Snapshot[] {
  readFailed = false;

  return canUseFileSystem()
    ? readSnapshotsFromFiles()
    : readSnapshotsFromBrowser();
}

export function writeSnapshotsToBrowser(list: Snapshot[]): void {
  try {
    getBrowserStorage().setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (error: any) {
    console.warn("[cheat plugin] 写入快照失败", error);
  }
}

export function writeSnapshotsToFiles(list: Snapshot[]): void {
  const fs = require("fs");
  const path = require("path");
  const dir = getSnapshotDir();
  const keep = new Set(list.map((snapshot) => snapshotFileName(snapshot.id)));

  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch (error: any) {
    console.warn("[cheat plugin] 创建快照目录失败", error);
    return;
  }

  try {
    for (const name of fs.readdirSync(dir)) {
      if (!isSnapshotFileName(name) || keep.has(name)) {
        continue;
      }

      try {
        fs.unlinkSync(path.join(dir, name));
      } catch (error: any) {
        console.warn("[cheat plugin] 删除旧快照文件失败", name, error);
      }
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 清理旧快照失败", error);
  }

  for (const snapshot of list) {
    try {
      writeJsonAtomic(snapshotFilePath(snapshot.id), snapshot);
    } catch (error: any) {
      console.warn("[cheat plugin] 写入快照失败", error);
    }
  }
}

export function writeSnapshots(snapshots: Snapshot[]): Snapshot[] {
  const list = Array.isArray(snapshots)
    ? snapshots.slice(0, MAX_SNAPSHOTS)
    : [];

  if (canUseFileSystem()) {
    writeSnapshotsToFiles(list);
  } else {
    writeSnapshotsToBrowser(list);
  }

  return list;
}

export function saveSnapshot(snapshot: Snapshot): Snapshot[] {
  const list = readSnapshots().filter((item) => item.id !== snapshot.id);

  list.unshift(snapshot);

  return writeSnapshots(list);
}

export function updateSnapshotSummary(
  id: string,
  patch: { name?: string; description?: string },
): Snapshot[] {
  const list = readSnapshots();
  const index = list.findIndex((item) => item.id === id);

  if (index < 0) {
    return list;
  }

  const current = list[index];

  if (!current) {
    return list;
  }

  list[index] = {
    ...current,
    name:
      patch.name !== undefined
        ? String(patch.name).trim() || t("snapshot.defaultName")
        : current.name,
    description:
      patch.description !== undefined
        ? String(patch.description).trim()
        : current.description,
  };

  return writeSnapshots(list);
}

export function deleteSnapshot(id: string): Snapshot[] {
  return writeSnapshots(readSnapshots().filter((item) => item.id !== id));
}
