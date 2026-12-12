// 开关 / 变量收藏。
//
// 收藏只影响列表排序，不改变游戏数据；持久化到 cheat-settings/favorites.json，
// 与锁定表分开，避免“收藏”被当成“锁定”写回游戏。
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "./CrossWindowState.js";

const STORAGE_KEY = "data";
const VALID_KINDS = ["switch", "variable"] as const;

export type FavoriteKind = (typeof VALID_KINDS)[number];

export function favoriteKey(kind: string, id: unknown): string {
  const normalizedKind = String(kind || "").toLowerCase();
  const numericId = Number(id);

  if (
    !VALID_KINDS.includes(normalizedKind as FavoriteKind) ||
    !Number.isInteger(numericId) ||
    numericId <= 0
  ) {
    return "";
  }

  return `${normalizedKind}:${numericId}`;
}

export function normalizeFavoriteKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of raw) {
    if (typeof value !== "string") {
      continue;
    }

    const [kind = "", idText = ""] = value.split(":");
    const key = favoriteKey(kind, idText);

    if (!key || seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(key);
  }

  return result;
}

export function toggleFavoriteKey(
  keys: readonly string[],
  kind: string,
  id: unknown,
): string[] {
  const key = favoriteKey(kind, id);

  if (!key) {
    return normalizeFavoriteKeys(keys);
  }

  const list = normalizeFavoriteKeys(keys);
  const index = list.indexOf(key);

  if (index >= 0) {
    list.splice(index, 1);
  } else {
    list.push(key);
  }

  return list;
}

export function sortRowsByFavorite<T extends { favorite?: boolean }>(
  rows: readonly T[],
): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const favoriteDelta = Number(!!b.row.favorite) - Number(!!a.row.favorite);

      return favoriteDelta || a.index - b.index;
    })
    .map((entry) => entry.row);
}

export class FavoriteService {
  declare static loaded: boolean;
  declare static storage: KeyValueStorage;
  declare static keys: string[];

  static ensureLoaded() {
    if (this.loaded) {
      return this;
    }

    this.loaded = true;
    this.storage = new KeyValueStorage(getCheatSettingsPath("favorites.json"));
    this.keys = normalizeFavoriteKeys(this.readStorage());

    return this;
  }

  static readStorage(): unknown {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);

      return raw ? JSON.parse(raw) : [];
    } catch (error: any) {
      console.warn("[cheat plugin] 读取收藏设置失败，按空设置处理", error);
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
      console.warn("[cheat plugin] 重新读取收藏设置失败", error);
      return [];
    }
  }

  static writeStorage() {
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.keys));
    } catch (error: any) {
      console.warn("[cheat plugin] 写入收藏设置失败", error);
    }

    notifySettingsChanged("favorites");
  }

  static reload() {
    this.ensureLoaded();
    this.keys = normalizeFavoriteKeys(this.readStorageFresh());
    return this;
  }

  static getKeys(): string[] {
    this.ensureLoaded();

    return this.keys.slice();
  }

  static has(kind: string, id: unknown): boolean {
    this.ensureLoaded();

    const key = favoriteKey(kind, id);

    return !!key && this.keys.includes(key);
  }

  static toggle(kind: string, id: unknown): boolean {
    this.ensureLoaded();

    this.keys = toggleFavoriteKey(this.keys, kind, id);
    this.writeStorage();

    return this.has(kind, id);
  }

  static setKeys(keys: unknown): string[] {
    this.ensureLoaded();

    this.keys = normalizeFavoriteKeys(keys);
    this.writeStorage();

    return this.keys.slice();
  }
}

FavoriteService.ensureLoaded();

// 另一个窗口修改收藏后重新读取；表格面板再据此刷新行上的收藏标记。
subscribeSettingsChanged((kind) => {
  if (kind !== "favorites") {
    return;
  }

  FavoriteService.reload();
});
