// 监视列表：把开关 / 变量固定到 Watch 面板并实时刷新。
//
// 只保存类型和 ID，不保存值；值始终从当前游戏读取，避免监视面板和游戏脱节。
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "./CrossWindowState.js";

const STORAGE_KEY = "data";
const MAX_ENTRIES = 100;

export type WatchType = "switch" | "variable";

export interface WatchEntry {
  type: WatchType;
  id: number;
}

export function watchKey(type: string, id: unknown): string {
  const normalizedType = String(type || "").toLowerCase();
  const numericId = Number(id);

  if (
    (normalizedType !== "switch" && normalizedType !== "variable") ||
    !Number.isInteger(numericId) ||
    numericId <= 0
  ) {
    return "";
  }

  return `${normalizedType}:${numericId}`;
}

export function normalizeWatchEntries(raw: unknown): WatchEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const seen = new Set<string>();
  const entries: WatchEntry[] = [];

  for (const value of raw) {
    if (!value || typeof value !== "object") {
      continue;
    }

    const type = (value as any).type;
    const id = (value as any).id;
    const key = watchKey(type, id);

    if (!key || seen.has(key)) {
      continue;
    }

    seen.add(key);
    entries.push({
      type: type === "variable" ? "variable" : "switch",
      id: Number(id),
    });

    if (entries.length >= MAX_ENTRIES) {
      break;
    }
  }

  return entries;
}

export function toggleWatchEntry(
  entries: readonly WatchEntry[],
  type: string,
  id: unknown,
): WatchEntry[] {
  const key = watchKey(type, id);
  const list = normalizeWatchEntries(entries);

  if (!key) {
    return list;
  }

  const index = list.findIndex(
    (entry) => watchKey(entry.type, entry.id) === key,
  );

  if (index >= 0) {
    list.splice(index, 1);
    return list;
  }

  if (list.length >= MAX_ENTRIES) {
    return list;
  }

  list.push({
    type: type === "variable" ? "variable" : "switch",
    id: Number(id),
  });

  return list;
}

export class WatchService {
  declare static loaded: boolean;
  declare static storage: KeyValueStorage;
  declare static entries: WatchEntry[];

  static ensureLoaded() {
    if (this.loaded) {
      return this;
    }

    this.loaded = true;
    this.storage = new KeyValueStorage(getCheatSettingsPath("watcher.json"));
    this.entries = normalizeWatchEntries(this.readStorage());

    return this;
  }

  static readStorage(): unknown {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);

      return raw ? JSON.parse(raw) : [];
    } catch (error: any) {
      console.warn("[cheat plugin] 读取监视列表失败，按空列表处理", error);
      return [];
    }
  }

  // 另一个窗口刚写入时绕过 KeyValueStorage 的模块缓存。
  static readStorageFresh(): unknown {
    try {
      const raw =
        typeof this.storage.getItemFresh === "function"
          ? this.storage.getItemFresh(STORAGE_KEY)
          : this.storage.getItem(STORAGE_KEY);

      return raw ? JSON.parse(raw) : [];
    } catch (error: any) {
      console.warn("[cheat plugin] 重新读取监视列表失败，按空列表处理", error);
      return [];
    }
  }

  static writeStorage() {
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch (error: any) {
      console.warn("[cheat plugin] 写入监视列表失败", error);
    }

    notifySettingsChanged("watch-list");
  }

  static reload() {
    this.ensureLoaded();
    this.entries = normalizeWatchEntries(this.readStorageFresh());
    return this;
  }

  static getEntries(): WatchEntry[] {
    this.ensureLoaded();

    return this.entries.map((entry) => ({ ...entry }));
  }

  static has(type: string, id: unknown): boolean {
    this.ensureLoaded();

    const key = watchKey(type, id);

    return (
      !!key &&
      this.entries.some((entry) => watchKey(entry.type, entry.id) === key)
    );
  }

  static toggle(type: string, id: unknown): boolean {
    this.ensureLoaded();

    this.entries = toggleWatchEntry(this.entries, type, id);
    this.writeStorage();

    return this.has(type, id);
  }

  static remove(type: string, id: unknown): void {
    this.ensureLoaded();

    const key = watchKey(type, id);

    if (!key) {
      return;
    }

    this.entries = this.entries.filter(
      (entry) => watchKey(entry.type, entry.id) !== key,
    );
    this.writeStorage();
  }

  static clear(): void {
    this.ensureLoaded();
    this.entries = [];
    this.writeStorage();
  }
}

WatchService.ensureLoaded();

// 另一个窗口修改监视列表后重新读取，面板下次轮询就能看到新数据。
subscribeSettingsChanged((kind) => {
  if (kind !== "watch-list") {
    return;
  }

  WatchService.reload();
});
