// 地图事件面板的设置读写与归一化。
import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";
import type {
  EventKindFilter,
  EventSortMode,
  EventStateFilter,
} from "./inspector.js";

const SETTINGS_FILE = "map-event.json";

let settingsStorage: any = null;

export function getSharedSettingsStorage() {
  if (!settingsStorage) {
    settingsStorage = new KeyValueStorage(getCheatSettingsPath(SETTINGS_FILE));
  }

  return settingsStorage;
}

// 设置文件可能被旧版本 / 手动编辑损坏，读取后统一收敛类型，
// 避免非法 viewMode 让两个视图分支都不渲染、字符串 "false" 被当成 true。
export function loadMapEventSetting(
  storage: any,
  key: string,
  defaultValue: any,
): any {
  try {
    const saved = storage.getItem(key);

    if (saved === null || saved === undefined) {
      return defaultValue;
    }

    const parsed = JSON.parse(saved);
    return parsed === undefined ? defaultValue : parsed;
  } catch (error: any) {
    console.warn("Failed to load setting:", key, error);
    return defaultValue;
  }
}

export function saveMapEventSetting(
  storage: any,
  key: string,
  value: any,
): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (error: any) {
    console.warn("Failed to save setting:", key, error);
  }
}

export function normalizeBooleanSetting(
  value: unknown,
  fallback: boolean,
): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function normalizeViewMode(value: unknown): "realistic" | "radar" {
  return value === "radar" ? "radar" : "realistic";
}

export function normalizeEventKindFilter(value: unknown): EventKindFilter {
  const kind = String(value || "");

  return ["npc", "enemy", "treasure", "event"].includes(kind)
    ? (kind as EventKindFilter)
    : "all";
}

export function normalizeEventStateFilter(value: unknown): EventStateFilter {
  const state = String(value || "");

  return ["active", "inactive", "erased"].includes(state)
    ? (state as EventStateFilter)
    : "all";
}

export function normalizeEventSort(value: unknown): EventSortMode {
  const sort = String(value || "");

  return ["distance", "name"].includes(sort) ? (sort as EventSortMode) : "id";
}

export function normalizeReadIntervalValue(value: unknown): number {
  const parsed = Number.parseInt(String(value), 10);

  if (!Number.isFinite(parsed)) {
    return 500;
  }

  return Math.min(1000, Math.max(100, parsed));
}

// 0 表示沿用旧版的自动尺寸；正数限制在可用的像素范围内。
export function normalizeCanvasSize(value: unknown): number {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const parsed = Number.parseInt(String(value), 10);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }

  return Math.min(1200, Math.max(300, parsed));
}
