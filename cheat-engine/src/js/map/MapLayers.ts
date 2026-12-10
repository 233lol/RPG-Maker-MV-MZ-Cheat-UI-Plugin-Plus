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

let defaultStorage: KeyValueStorage | null = null;
const listeners = new Set<(layers: typeof MAP_LAYER_DEFAULTS) => void>();

function getDefaultStorage() {
  if (!defaultStorage) {
    defaultStorage = new KeyValueStorage(
      getCheatSettingsPath("map-layers.json"),
    );
  }

  return defaultStorage;
}

export function normalizeMapLayers(value: unknown): typeof MAP_LAYER_DEFAULTS {
  const source: Record<string, unknown> =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};

  const result: Record<string, boolean> = {};

  for (const [key, fallback] of Object.entries(MAP_LAYER_DEFAULTS)) {
    result[key] =
      typeof source[key] === "boolean"
        ? (source[key] as boolean)
        : (fallback as boolean);
  }

  return result as typeof MAP_LAYER_DEFAULTS;
}

export function readMapLayers(
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = getDefaultStorage(),
): typeof MAP_LAYER_DEFAULTS {
  try {
    const raw = store.getItem(STORAGE_KEY);

    if (!raw) {
      return normalizeMapLayers(null);
    }

    return normalizeMapLayers(JSON.parse(raw));
  } catch (error: any) {
    console.warn("[cheat plugin] 读取地图图层设置失败，使用默认值", error);
    return normalizeMapLayers(null);
  }
}

export function writeMapLayers(
  patch: Partial<typeof MAP_LAYER_DEFAULTS>,
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = getDefaultStorage(),
): typeof MAP_LAYER_DEFAULTS {
  const next = normalizeMapLayers({ ...readMapLayers(store), ...patch });

  try {
    store.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error: any) {
    console.warn("[cheat plugin] 保存地图图层设置失败", error);
  }

  for (const listener of listeners) {
    try {
      listener(next);
    } catch (error: any) {
      console.warn("[cheat plugin] 地图图层监听器执行失败", error);
    }
  }

  return next;
}

export function resetMapLayers(
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = getDefaultStorage(),
): typeof MAP_LAYER_DEFAULTS {
  return writeMapLayers(MAP_LAYER_DEFAULTS, store);
}

export function subscribeMapLayers(
  listener: (layers: typeof MAP_LAYER_DEFAULTS) => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
