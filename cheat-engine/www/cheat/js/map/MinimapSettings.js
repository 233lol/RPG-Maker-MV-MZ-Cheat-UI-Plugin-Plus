// @ts-check
import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";

const STORAGE_KEY = "data";

/**
 * @typedef {object} MinimapSettings
 * @property {boolean} enabled
 * @property {string} corner
 * @property {number} width
 * @property {number} height
 * @property {number} opacity
 * @property {boolean} showMarkers
 * @property {"follow" | "full"} mode
 */

/** @type {MinimapSettings} */
export const MINIMAP_DEFAULTS = Object.freeze({
  enabled: false,
  corner: "bottom-right",
  width: 240,
  height: 160,
  opacity: 0.85,
  showMarkers: true,
  mode: "follow",
});

export const MINIMAP_CORNERS = Object.freeze([
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
]);

/** @type {KeyValueStorage | null} */
let defaultStorage = null;
const listeners = new Set();

function getDefaultStorage() {
  if (!defaultStorage) {
    defaultStorage = new KeyValueStorage(
      getCheatSettingsPath("map-minimap.json"),
    );
  }

  return defaultStorage;
}

/**
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
function integer(value, min, max, fallback) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.round(Math.min(max, Math.max(min, number)));
}

/**
 * @param {unknown} value
 * @returns {MinimapSettings}
 */
export function normalizeMinimapSettings(value) {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? /** @type {Record<string, unknown>} */ (value)
      : {};

  return {
    enabled: source.enabled === true,
    corner: MINIMAP_CORNERS.includes(String(source.corner))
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
  };
}

/**
 * @param {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} [store]
 * @returns {MinimapSettings}
 */
export function readMinimapSettings(store = getDefaultStorage()) {
  try {
    const raw = store.getItem(STORAGE_KEY);

    if (!raw) {
      return normalizeMinimapSettings(null);
    }

    return normalizeMinimapSettings(JSON.parse(raw));
  } catch (error) {
    console.warn("[cheat plugin] 读取小地图设置失败，使用默认值", error);
    return normalizeMinimapSettings(null);
  }
}

/**
 * @param {Partial<MinimapSettings>} patch
 * @param {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} [store]
 * @returns {MinimapSettings}
 */
export function writeMinimapSettings(patch, store = getDefaultStorage()) {
  const next = normalizeMinimapSettings({
    ...readMinimapSettings(store),
    ...patch,
  });

  try {
    store.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    console.warn("[cheat plugin] 保存小地图设置失败", error);
  }

  for (const listener of listeners) {
    try {
      listener(next);
    } catch (error) {
      console.warn("[cheat plugin] 小地图监听器执行失败", error);
    }
  }

  return next;
}

/**
 * @param {(settings: MinimapSettings) => void} listener
 * @returns {() => void}
 */
export function subscribeMinimap(listener) {
  if (typeof listener !== "function") {
    return () => {};
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

/**
 * @param {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} [store]
 * @returns {MinimapSettings}
 */
export function toggleMinimap(store = getDefaultStorage()) {
  try {
    if (
      typeof window !== "undefined" &&
      window.__CHEAT_STANDALONE__ &&
      window.opener &&
      typeof window.opener.__CHEAT_TOGGLE_MINIMAP__ === "function"
    ) {
      return window.opener.__CHEAT_TOGGLE_MINIMAP__();
    }
  } catch (error) {
    // 独立窗口桥接失败时退回本窗口设置
  }

  const current = readMinimapSettings(store);
  return writeMinimapSettings({ enabled: !current.enabled }, store);
}
