// 监视列表：把开关 / 变量 / 角色属性 / 物品数量 / 全局变量路径 / 游戏统计
// 固定到 Watch 面板和游戏内浮层，并实时刷新。
//
// 只保存“观察目标”和别名，不保存值；值始终从当前游戏读取，避免监视面板
// 和游戏脱节。旧版 `{type,id}` 数据可以直接读取。
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";
import { t } from "./strings.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "./CrossWindowState.js";
import {
  actorFieldLabel,
  actorWatchName,
  globalWatchName,
  isItemWatchType,
  itemWatchName,
  normalizeActorField,
  normalizeSystemField,
  normalizeWatchPath,
  normalizeWatchType,
  readActorWatchValue,
  readGlobalWatchValue,
  readItemWatchValue,
  readSystemWatchValue,
  readWatchStats,
  systemWatchName,
  watchSourceFor,
  watchTypeLabel,
} from "./watch/WatchSources.js";
import type { WatchSource, WatchType } from "./watch/WatchSources.js";

export type { WatchSource, WatchType } from "./watch/WatchSources.js";

const STORAGE_KEY = "data";
const OVERLAY_STORAGE_KEY = "overlay";
const MAX_ENTRIES = 100;
const MAX_VALUE_TEXT = 64;
const MAX_ALIAS_TEXT = 64;

export interface WatchOverlaySettings {
  enabled: boolean;
  opacity: number;
  x: number | null;
  y: number | null;
  interactive: boolean;
  collapsed: boolean;
}

export const WATCH_OVERLAY_DEFAULTS: Readonly<WatchOverlaySettings> =
  Object.freeze({
    enabled: false,
    opacity: 0.9,
    x: null,
    y: null,
    interactive: true,
    collapsed: false,
  });

export interface WatchEntry {
  type: WatchType;
  id?: number;
  field?: string;
  path?: string[];
  alias?: string;
}

export interface WatchExtra {
  field?: unknown;
  path?: unknown;
}

export interface WatchRow {
  key: string;
  type: WatchType;
  id: number;
  field: string;
  path: string[];
  alias: string;
  name: string;
  defaultName: string;
  value: any;
  valueText: string;
  editable: boolean;
  source: WatchSource | null;
}

function overlayPosition(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return null;
  }

  return Math.round(Math.min(20000, number));
}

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
    x: overlayPosition(source.x),
    y: overlayPosition(source.y),
    interactive: source.interactive !== false,
    collapsed: source.collapsed === true,
  };
}

export function normalizeWatchAlias(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, MAX_ALIAS_TEXT) : "";
}

const overlayListeners = new Set<(settings: WatchOverlaySettings) => void>();
const listListeners = new Set<(entries: WatchEntry[]) => void>();

function emitOverlay(settings: WatchOverlaySettings): void {
  for (const listener of overlayListeners) {
    try {
      listener(settings);
    } catch (error: any) {
      console.warn("[cheat plugin] 监视浮层监听器执行失败", error);
    }
  }
}

function emitWatchList(entries: WatchEntry[]): void {
  for (const listener of listListeners) {
    try {
      listener(entries);
    } catch (error: any) {
      console.warn("[cheat plugin] 监视列表监听器执行失败", error);
    }
  }
}

function createWatchEntry(
  type: unknown,
  id: unknown,
  extra: WatchExtra = {},
): WatchEntry | null {
  const normalized = normalizeWatchType(type);

  if (!normalized) {
    return null;
  }

  if (normalized === "global") {
    const path = normalizeWatchPath(extra.path);

    return path.length > 0 ? { type: "global", path } : null;
  }

  if (normalized === "actor") {
    const field = normalizeActorField(extra.field);
    const actorId = Number(id);

    return field && Number.isInteger(actorId) && actorId > 0
      ? { type: "actor", id: actorId, field }
      : null;
  }

  if (normalized === "system") {
    const field = normalizeSystemField(extra.field);

    return field ? { type: "system", field } : null;
  }

  const numericId = Number(id);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    return null;
  }

  return { type: normalized, id: numericId };
}

export function watchEntryKey(
  entry: Partial<WatchEntry> | null | undefined,
): string {
  const type = normalizeWatchType(entry && entry.type);

  if (!type) {
    return "";
  }

  if (type === "global") {
    const path = normalizeWatchPath(entry && entry.path);

    return path.length > 0 ? `global:${JSON.stringify(path)}` : "";
  }

  if (type === "actor") {
    const field = normalizeActorField(entry && entry.field);
    const actorId = Number(entry && entry.id);

    return field && Number.isInteger(actorId) && actorId > 0
      ? `actor:${actorId}:${field}`
      : "";
  }

  if (type === "system") {
    const field = normalizeSystemField(entry && entry.field);

    return field ? `system:${field}` : "";
  }

  const numericId = Number(entry && entry.id);

  return Number.isInteger(numericId) && numericId > 0
    ? `${type}:${numericId}`
    : "";
}

export function watchKey(
  type: string,
  id?: unknown,
  extra: WatchExtra = {},
): string {
  const entry = createWatchEntry(type, id, extra);

  return entry ? watchEntryKey(entry) : "";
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
): WatchRow[] {
  if (!game) {
    return [];
  }

  const system = game.$dataSystem || {};
  const list = normalizeWatchEntries(entries);
  const stats = list.some((entry) => entry.type === "system")
    ? readWatchStats(game)
    : null;

  return list.map((entry) => {
    const key = watchEntryKey(entry);
    const id = Number(entry.id) || 0;
    let defaultName = "";
    let value: any = 0;
    let valueTextOverride = "";
    let editable = false;

    if (entry.type === "switch" || entry.type === "variable") {
      const names =
        entry.type === "variable" ? system.variables : system.switches;
      const fallback = `${watchTypeLabel(entry.type)} ${id}`;
      defaultName = (names && names[id]) || fallback;
      value = entry.type === "variable" ? 0 : false;

      try {
        value =
          entry.type === "variable"
            ? game.$gameVariables.value(id)
            : !!game.$gameSwitches.value(id);
      } catch (error: any) {
        value = entry.type === "variable" ? 0 : false;
      }

      editable = true;
    } else if (isItemWatchType(entry.type)) {
      defaultName = itemWatchName(game, entry.type, id);
      value = readItemWatchValue(game, entry.type, id);
    } else if (entry.type === "actor") {
      const field = normalizeActorField(entry.field);
      const fieldLabel = field
        ? actorFieldLabel(field)
        : String(entry.field || "");
      defaultName = `${actorWatchName(game, id)} · ${fieldLabel}`;
      value = readActorWatchValue(game, id, field);
    } else if (entry.type === "global") {
      const path = normalizeWatchPath(entry.path);
      defaultName = globalWatchName(path) || t("watch.typeGlobal");
      value = readGlobalWatchValue(game, path);

      if (value === undefined) {
        valueTextOverride = t("watch.unavailable");
      }
    } else if (entry.type === "system") {
      const field = normalizeSystemField(entry.field);
      defaultName = systemWatchName(field);
      const result = readSystemWatchValue(game, field, stats || undefined);
      value = result.value;

      if (result.text !== undefined) {
        valueTextOverride = result.text;
      }
    }

    const alias = normalizeWatchAlias(entry.alias);
    const name = alias || defaultName;
    const valueText = valueTextOverride || formatWatchValue(entry.type, value);

    return {
      key,
      type: entry.type,
      id,
      field: entry.field || "",
      path: Array.isArray(entry.path) ? entry.path.slice() : [],
      alias,
      name,
      defaultName,
      value,
      valueText,
      editable,
      source: watchSourceFor(entry),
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

    const source = value as Record<string, unknown>;
    const entry = createWatchEntry(source.type, source.id, {
      field: source.field,
      path: source.path,
    });

    if (!entry) {
      continue;
    }

    const key = watchEntryKey(entry);

    if (!key || seen.has(key)) {
      continue;
    }

    const alias = normalizeWatchAlias(source.alias);

    if (alias) {
      entry.alias = alias;
    }

    seen.add(key);
    entries.push(entry);

    if (entries.length >= MAX_ENTRIES) {
      break;
    }
  }

  return entries;
}

export function toggleWatchEntry(
  entries: readonly WatchEntry[],
  type: string,
  id?: unknown,
  extra: WatchExtra = {},
): WatchEntry[] {
  const entry = createWatchEntry(type, id, extra);
  const list = normalizeWatchEntries(entries);

  if (!entry) {
    return list;
  }

  const key = watchEntryKey(entry);
  const index = list.findIndex((item) => watchEntryKey(item) === key);

  if (index >= 0) {
    list.splice(index, 1);
    return list;
  }

  if (list.length >= MAX_ENTRIES) {
    return list;
  }

  list.push(entry);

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
    this.entries = normalizeWatchEntries(this.entries);

    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch (error: any) {
      console.warn("[cheat plugin] 写入监视列表失败", error);
    }

    emitWatchList(this.getEntries());
    notifySettingsChanged("watch-list");
  }

  static reload() {
    this.ensureLoaded();
    this.entries = normalizeWatchEntries(this.readStorageFresh());
    emitWatchList(this.getEntries());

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

    return this.entries.map((entry) => ({
      ...entry,
      ...(entry.path ? { path: entry.path.slice() } : {}),
    }));
  }

  static has(type: string, id?: unknown, extra: WatchExtra = {}): boolean {
    this.ensureLoaded();

    const key = watchKey(type, id, extra);

    return !!key && this.entries.some((entry) => watchEntryKey(entry) === key);
  }

  static toggle(type: string, id?: unknown, extra: WatchExtra = {}): boolean {
    this.ensureLoaded();

    this.entries = toggleWatchEntry(this.entries, type, id, extra);
    this.writeStorage();

    return this.has(type, id, extra);
  }

  static add(entry: WatchEntry | null | undefined): boolean {
    this.ensureLoaded();

    const normalized = normalizeWatchEntries([entry]);

    if (normalized.length === 0) {
      return false;
    }

    const next = normalized[0] as WatchEntry;
    const key = watchEntryKey(next);

    if (!key || this.entries.some((item) => watchEntryKey(item) === key)) {
      return false;
    }

    if (this.entries.length >= MAX_ENTRIES) {
      return false;
    }

    this.entries.push(next);
    this.writeStorage();

    return true;
  }

  static remove(type: string, id?: unknown, extra: WatchExtra = {}): void {
    this.ensureLoaded();

    const key = watchKey(type, id, extra);

    if (!key) {
      return;
    }

    this.entries = this.entries.filter((entry) => watchEntryKey(entry) !== key);
    this.writeStorage();
  }

  static removeByKey(key: string): void {
    this.ensureLoaded();

    const next = this.entries.filter((entry) => watchEntryKey(entry) !== key);

    if (next.length === this.entries.length) {
      return;
    }

    this.entries = next;
    this.writeStorage();
  }

  static setAlias(key: string, alias: unknown): boolean {
    this.ensureLoaded();

    const index = this.entries.findIndex(
      (entry) => watchEntryKey(entry) === key,
    );

    if (index < 0) {
      return false;
    }

    const entry = this.entries[index] as WatchEntry;
    const nextAlias = normalizeWatchAlias(alias);

    if (nextAlias) {
      entry.alias = nextAlias;
    } else {
      delete entry.alias;
    }

    this.writeStorage();

    return true;
  }

  static move(key: string, offset: number): boolean {
    this.ensureLoaded();

    const index = this.entries.findIndex(
      (entry) => watchEntryKey(entry) === key,
    );
    const target = index + Math.trunc(Number(offset) || 0);

    if (index < 0 || target < 0 || target >= this.entries.length) {
      return false;
    }

    const [entry] = this.entries.splice(index, 1);

    if (!entry) {
      return false;
    }

    this.entries.splice(target, 0, entry);
    this.writeStorage();

    return true;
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

export function subscribeWatchList(
  listener: (entries: WatchEntry[]) => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  listListeners.add(listener);

  return () => {
    listListeners.delete(listener);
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
