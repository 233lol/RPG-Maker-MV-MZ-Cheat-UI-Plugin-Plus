import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "../CrossWindowState.js";

const STORAGE_KEY = "data";

export interface MapLayers {
  background: boolean;
  grid: boolean;
  shadows: boolean;
  upperTiles: boolean;
  npcs: boolean;
  enemies: boolean;
  treasures: boolean;
  events: boolean;
  player: boolean;
  labels: boolean;
  sprites: boolean;
  savedPoints: boolean;
  blockedCells: boolean;
  markerScale: number;
}

export const MAP_LAYER_DEFAULTS: Readonly<MapLayers> = Object.freeze({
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
  sprites: true,
  savedPoints: true,
  blockedCells: false,
  markerScale: 1,
});

const MARKER_SCALES = [0.75, 1, 1.25, 1.5];

let defaultStorage: KeyValueStorage | null = null;
const listeners = new Set<(layers: MapLayers) => void>();

function getDefaultStorage() {
  if (!defaultStorage) {
    defaultStorage = new KeyValueStorage(
      getCheatSettingsPath("map-layers.json"),
    );
  }

  return defaultStorage;
}

export function normalizeMapLayers(value: unknown): MapLayers {
  const source: Record<string, unknown> =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};

  const result: Record<string, boolean | number> = {};

  for (const [key, fallback] of Object.entries(MAP_LAYER_DEFAULTS)) {
    if (key === "markerScale") {
      const number = source[key];
      result[key] =
        typeof number === "number" && MARKER_SCALES.includes(number)
          ? number
          : (fallback as number);
      continue;
    }

    result[key] =
      typeof source[key] === "boolean"
        ? (source[key] as boolean)
        : (fallback as boolean);
  }

  return result as unknown as MapLayers;
}

export function readMapLayers(
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = getDefaultStorage(),
): MapLayers {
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
  patch: Partial<MapLayers>,
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = getDefaultStorage(),
): MapLayers {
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

  notifySettingsChanged("map-layers");

  return next;
}

function readMapLayersFresh(): MapLayers {
  try {
    const store: any = getDefaultStorage();
    const raw =
      typeof store.getItemFresh === "function"
        ? store.getItemFresh(STORAGE_KEY)
        : store.getItem(STORAGE_KEY);

    return raw ? normalizeMapLayers(JSON.parse(raw)) : normalizeMapLayers(null);
  } catch (error: any) {
    return normalizeMapLayers(null);
  }
}

// 另一个窗口改了图层：重新读盘并通知本窗口订阅者（地图面板 / 小地图）。
subscribeSettingsChanged((kind) => {
  if (kind !== "map-layers") {
    return;
  }

  const next = readMapLayersFresh();

  for (const listener of listeners) {
    try {
      listener(next);
    } catch (error: any) {
      console.warn("[cheat plugin] 地图图层监听器执行失败", error);
    }
  }
});

export function resetMapLayers(
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = getDefaultStorage(),
): MapLayers {
  return writeMapLayers(MAP_LAYER_DEFAULTS, store);
}

export function subscribeMapLayers(
  listener: (layers: MapLayers) => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
