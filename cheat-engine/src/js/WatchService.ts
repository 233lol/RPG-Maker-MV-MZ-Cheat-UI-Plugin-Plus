// 监视列表：把开关 / 变量固定到 Watch 面板并实时刷新。
//
// 只保存类型和 ID，不保存值；值始终从当前游戏读取，避免监视面板和游戏脱节。
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";
import { t } from "./strings.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "./CrossWindowState.js";

const STORAGE_KEY = "data";
const OVERLAY_STORAGE_KEY = "overlay";
const MAX_ENTRIES = 100;
const MAX_VALUE_TEXT = 64;

export interface WatchOverlaySettings {
  enabled: boolean;
  opacity: number;
}

export const WATCH_OVERLAY_DEFAULTS: Readonly<WatchOverlaySettings> =
  Object.freeze({
    enabled: false,
    opacity: 0.9,
  });

export function normalizeWatchOverlaySettings(
  value: unknown,
): WatchOverlaySettings {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const opacity = Number(source.opacity);

  return {
    enabled: source.enabled === true,
    opacity: Number.isFinite(opacity)
      ? Math.min(1, Math.max(0.2, opacity))
      : WATCH_OVERLAY_DEFAULTS.opacity,
  };
}

export type WatchType = "switch" | "variable";

export interface WatchEntry {
  type: WatchType;
  id: number;
}

const overlayListeners = new Set<(settings: WatchOverlaySettings) => void>();

function emitOverlay(settings: WatchOverlaySettings): void {
  for (const listener of overlayListeners) {
    try {
      listener(settings);
    } catch (error: any) {
      console.warn("[cheat plugin] 监视浮层监听器执行失败", error);
    }
  }
}

function formatWatchValue(type: WatchType, value: unknown): string {
  if (type === "switch") {
    return value ? t("watch.on") : t("watch.off");
  }

  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value).slice(0, MAX_VALUE_TEXT);
    } catch (error: any) {
      return "";
    }
  }

  return String(value).slice(0, MAX_VALUE_TEXT);
}

// 监视面板和游戏内浮层共用同一套行数据，避免两处对名称 / 值格式的处理
// 逐渐分叉。game 可以是游戏窗口，也可以是独立窗口的 opener。
export function readWatchRows(
  game: any,
  entries: readonly WatchEntry[] = WatchService.getEntries(),
): Array<{
  key: string;
  type: WatchType;
  id: number;
  name: string;
  value: any;
  valueText: string;
}> {
  if (!game) {
    return [];
  }

  const system = game.$dataSystem || {};

  return entries.map((entry) => {
    const names =
      entry.type === "variable" ? system.variables : system.switches;
    const fallback =
      entry.type === "variable"
        ? t("watch.typeVariable")
        : t("watch.typeSwitch");
    const name = (names && names[entry.id]) || `${fallback} ${entry.id}`;
    let value: any = entry.type === "variable" ? 0 : false;

    try {
      value =
        entry.type === "variable"
          ? game.$gameVariables.value(entry.id)
          : !!game.$gameSwitches.value(entry.id);
    } catch (error: any) {
      value = entry.type === "variable" ? 0 : false;
    }

    return {
      key: `${entry.type}:${entry.id}`,
      type: entry.type,
      id: entry.id,
      name,
      value,
      valueText: formatWatchValue(entry.type, value),
    };
  });
}

export function resolveGameWindow(): any {
  try {
    if (
      typeof window !== "undefined" &&
      (window as any).__CHEAT_STANDALONE__ &&
      window.opener
    ) {
      return window.opener;
    }
  } catch (error: any) {
    // 跨窗口访问失败时退回当前窗口
  }

  return typeof window !== "undefined" ? window : null;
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

  static readOverlaySettings(): WatchOverlaySettings {
    this.ensureLoaded();

    try {
      const raw = this.storage.getItem(OVERLAY_STORAGE_KEY);

      return raw
        ? normalizeWatchOverlaySettings(JSON.parse(raw))
        : normalizeWatchOverlaySettings(null);
    } catch (error: any) {
      console.warn("[cheat plugin] 读取监视浮层设置失败", error);
      return normalizeWatchOverlaySettings(null);
    }
  }

  static readOverlaySettingsFresh(): WatchOverlaySettings {
    this.ensureLoaded();

    try {
      const raw =
        typeof this.storage.getItemFresh === "function"
          ? this.storage.getItemFresh(OVERLAY_STORAGE_KEY)
          : this.storage.getItem(OVERLAY_STORAGE_KEY);

      return raw
        ? normalizeWatchOverlaySettings(JSON.parse(raw))
        : normalizeWatchOverlaySettings(null);
    } catch (error: any) {
      return normalizeWatchOverlaySettings(null);
    }
  }

  static writeOverlaySettings(
    patch: Partial<WatchOverlaySettings>,
  ): WatchOverlaySettings {
    this.ensureLoaded();

    const next = normalizeWatchOverlaySettings({
      ...this.readOverlaySettings(),
      ...patch,
    });

    try {
      this.storage.setItem(OVERLAY_STORAGE_KEY, JSON.stringify(next));
    } catch (error: any) {
      console.warn("[cheat plugin] 写入监视浮层设置失败", error);
    }

    emitOverlay(next);
    notifySettingsChanged("watch-overlay");

    return next;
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

export function subscribeWatchOverlay(
  listener: (settings: WatchOverlaySettings) => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  overlayListeners.add(listener);

  return () => {
    overlayListeners.delete(listener);
  };
}

// 另一个窗口修改监视列表后重新读取，面板下次轮询就能看到新数据。
subscribeSettingsChanged((kind) => {
  if (kind === "watch-list") {
    WatchService.reload();
    return;
  }

  if (kind === "watch-overlay") {
    emitOverlay(WatchService.readOverlaySettingsFresh());
  }
});
