import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "../CrossWindowState.js";

const STORAGE_KEY = "data";

interface MinimapSettings {
  enabled: boolean;
  corner: string;
  width: number;
  height: number;
  opacity: number;
  showMarkers: boolean;
  mode: "follow" | "full";
  // 手动拖动后的绝对位置（视口坐标）。为 null 时继续使用 corner。
  x: number | null;
  y: number | null;
  moveMode: boolean;
}

export const MINIMAP_DEFAULTS: MinimapSettings = Object.freeze({
  enabled: false,
  corner: "bottom-right",
  width: 240,
  height: 160,
  opacity: 0.85,
  showMarkers: true,
  mode: "follow",
  x: null,
  y: null,
  moveMode: false,
});

export type MinimapCorner =
  "top-left" | "top-right" | "bottom-left" | "bottom-right";

export const MINIMAP_CORNERS: readonly MinimapCorner[] = Object.freeze([
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
]);

let defaultStorage: KeyValueStorage | null = null;
const listeners = new Set<(settings: MinimapSettings) => void>();

function getDefaultStorage() {
  if (!defaultStorage) {
    defaultStorage = new KeyValueStorage(
      getCheatSettingsPath("map-minimap.json"),
    );
  }

  return defaultStorage;
}

function integer(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.round(Math.min(max, Math.max(min, number)));
}

function position(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return null;
  }

  return Math.round(Math.min(20000, number));
}

export function normalizeMinimapSettings(value: unknown): MinimapSettings {
  const source: Record<string, unknown> =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};

  return {
    enabled: source.enabled === true,
    corner: MINIMAP_CORNERS.some((corner) => corner === String(source.corner))
      ? String(source.corner)
      : MINIMAP_DEFAULTS.corner,
    width: integer(source.width, 160, 480, MINIMAP_DEFAULTS.width),
    height: integer(source.height, 120, 360, MINIMAP_DEFAULTS.height),
    opacity: Math.min(
      1,
      Math.max(0.2, Number(source.opacity) || MINIMAP_DEFAULTS.opacity),
    ),
    showMarkers: source.showMarkers !== false,
    mode: source.mode === "full" ? "full" : "follow",
    x: position(source.x),
    y: position(source.y),
    moveMode: source.moveMode === true,
  };
}

export function readMinimapSettings(
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = getDefaultStorage(),
): MinimapSettings {
  try {
    const raw = store.getItem(STORAGE_KEY);

    if (!raw) {
      return normalizeMinimapSettings(null);
    }

    return normalizeMinimapSettings(JSON.parse(raw));
  } catch (error: any) {
    console.warn("[cheat plugin] 读取小地图设置失败，使用默认值", error);
    return normalizeMinimapSettings(null);
  }
}

export function writeMinimapSettings(
  patch: Partial<MinimapSettings>,
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = getDefaultStorage(),
): MinimapSettings {
  const next = normalizeMinimapSettings({
    ...readMinimapSettings(store),
    ...patch,
  });

  try {
    store.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error: any) {
    console.warn("[cheat plugin] 保存小地图设置失败", error);
  }

  for (const listener of listeners) {
    try {
      listener(next);
    } catch (error: any) {
      console.warn("[cheat plugin] 小地图监听器执行失败", error);
    }
  }

  notifySettingsChanged("minimap");

  return next;
}

// 用 getItemFresh 绕过 KeyValueStorage 的模块缓存，读取另一个窗口刚写入的值。
function readMinimapSettingsFresh(): MinimapSettings {
  try {
    const store: any = getDefaultStorage();
    const raw =
      typeof store.getItemFresh === "function"
        ? store.getItemFresh(STORAGE_KEY)
        : store.getItem(STORAGE_KEY);

    return raw
      ? normalizeMinimapSettings(JSON.parse(raw))
      : normalizeMinimapSettings(null);
  } catch (error: any) {
    return normalizeMinimapSettings(null);
  }
}

// 另一个窗口改了设置：重新读盘并通知本窗口的订阅者（MinimapHost / Overlay）。
subscribeSettingsChanged((kind) => {
  if (kind !== "minimap") {
    return;
  }

  const next = readMinimapSettingsFresh();

  for (const listener of listeners) {
    try {
      listener(next);
    } catch (error: any) {
      console.warn("[cheat plugin] 小地图监听器执行失败", error);
    }
  }
});

export function subscribeMinimap(
  listener: (settings: MinimapSettings) => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function toggleMinimap(
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = getDefaultStorage(),
): MinimapSettings {
  try {
    if (
      typeof window !== "undefined" &&
      window.__CHEAT_STANDALONE__ &&
      window.opener &&
      typeof window.opener.__CHEAT_TOGGLE_MINIMAP__ === "function"
    ) {
      return window.opener.__CHEAT_TOGGLE_MINIMAP__();
    }
  } catch (error: any) {
    // 独立窗口桥接失败时退回本窗口设置
  }

  const current = readMinimapSettings(store);
  return writeMinimapSettings({ enabled: !current.enabled }, store);
}
