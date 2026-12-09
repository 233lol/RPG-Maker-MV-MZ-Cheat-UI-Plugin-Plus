// @ts-check
import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";

const STORAGE_KEY = "data";

export const MAP_LAYER_DEFAULTS = Object.freeze({
  background: true,
  grid: false,
  shadows: true,
  upperTiles: true,
  npcs: true,
  enemies: true,
  treasures: true,
  events: true,
  player: true,
  labels: false,
});

/** @type {KeyValueStorage | null} */
let defaultStorage = null;
const listeners = new Set();

function getDefaultStorage() {
  if (!defaultStorage) {
    defaultStorage = new KeyValueStorage(
      getCheatSettingsPath("map-layers.json"),
    );
  }

  return defaultStorage;
}

/**
 * @param {unknown} value
 * @returns {typeof MAP_LAYER_DEFAULTS}
 */
export function normalizeMapLayers(value) {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? /** @type {Record<string, unknown>} */ (value)
      : {};

  /** @type {Record<string, boolean>} */
  const result = {};

  for (const [key, fallback] of Object.entries(MAP_LAYER_DEFAULTS)) {
    result[key] = typeof source[key] === "boolean" ? source[key] : fallback;
  }

  return /** @type {typeof MAP_LAYER_DEFAULTS} */ (result);
}

/**
 * @param {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} [store]
 * @returns {typeof MAP_LAYER_DEFAULTS}
 */
export function readMapLayers(store = getDefaultStorage()) {
  try {
    const raw = store.getItem(STORAGE_KEY);

    if (!raw) {
      return normalizeMapLayers(null);
    }

    return normalizeMapLayers(JSON.parse(raw));
  } catch (error) {
    console.warn("[cheat plugin] 读取地图图层设置失败，使用默认值", error);
    return normalizeMapLayers(null);
  }
}

/**
 * @param {Partial<typeof MAP_LAYER_DEFAULTS>} patch
 * @param {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} [store]
 * @returns {typeof MAP_LAYER_DEFAULTS}
 */
export function writeMapLayers(patch, store = getDefaultStorage()) {
  const next = normalizeMapLayers({ ...readMapLayers(store), ...patch });

  try {
    store.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    console.warn("[cheat plugin] 保存地图图层设置失败", error);
  }

  for (const listener of listeners) {
    try {
      listener(next);
    } catch (error) {
      console.warn("[cheat plugin] 地图图层监听器执行失败", error);
    }
  }

  return next;
}

/**
 * @param {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} [store]
 * @returns {typeof MAP_LAYER_DEFAULTS}
 */
export function resetMapLayers(store = getDefaultStorage()) {
  return writeMapLayers(MAP_LAYER_DEFAULTS, store);
}

/**
 * @param {(layers: typeof MAP_LAYER_DEFAULTS) => void} listener
 * @returns {() => void}
 */
export function subscribeMapLayers(listener) {
  if (typeof listener !== "function") {
    return () => {};
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
