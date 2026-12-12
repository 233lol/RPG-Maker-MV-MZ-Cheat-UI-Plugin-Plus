import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { KeyValueStorage } from "../../cheat-engine/www/cheat/js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../../cheat-engine/www/cheat/js/SettingsPath.js";

function makeWindow() {
  const listeners = new Map();

  return {
    listeners,
    addEventListener(type, handler) {
      const list = listeners.get(type) || [];
      list.push(handler);
      listeners.set(type, list);
    },
    removeEventListener(type, handler) {
      const list = listeners.get(type) || [];
      listeners.set(
        type,
        list.filter((item) => item !== handler),
      );
    },
    dispatchEvent(event) {
      for (const handler of listeners.get(event.type) || []) {
        handler(event);
      }

      return true;
    },
  };
}

const fakeWindow = makeWindow();
const stored = new Map();
let throwForPart = null;

globalThis.window = fakeWindow;
globalThis.localStorage = {
  getItem(key) {
    if (throwForPart && key.includes(throwForPart)) {
      throw new Error("storage read failed");
    }

    return stored.has(key) ? stored.get(key) : null;
  },
  setItem(key, value) {
    stored.set(key, String(value));
  },
  removeItem(key) {
    stored.delete(key);
  },
};

const mapLayersStore = new KeyValueStorage(
  getCheatSettingsPath("map-layers.json"),
);
const minimapStore = new KeyValueStorage(
  getCheatSettingsPath("map-minimap.json"),
);

const mapLayers =
  await import("../../cheat-engine/www/cheat/js/map/MapLayers.js");
const minimapSettings =
  await import("../../cheat-engine/www/cheat/js/map/MinimapSettings.js");

const originalWarn = console.warn;
let warnings = [];

beforeEach(() => {
  warnings = [];
  throwForPart = null;
  console.warn = (...args) => warnings.push(args);
  mapLayersStore.removeItem("data");
  minimapStore.removeItem("data");
  delete fakeWindow.__CHEAT_STANDALONE__;
  delete fakeWindow.opener;
});

afterEach(() => {
  console.warn = originalWarn;
  throwForPart = null;
  delete fakeWindow.__CHEAT_STANDALONE__;
  delete fakeWindow.opener;
});

function dispatchSettings(kind, source = "other-window") {
  fakeWindow.dispatchEvent(
    new CustomEvent("cheat:settings-changed", {
      detail: { kind, source },
    }),
  );
}

test("MapLayers：默认存储读写、跨窗口刷新与损坏数据回退", async () => {
  const mod = mapLayers;

  assert.deepEqual(mod.readMapLayers(), mod.MAP_LAYER_DEFAULTS);

  const seen = [];
  const unsubscribe = mod.subscribeMapLayers((layers) => seen.push(layers));

  try {
    const written = mod.writeMapLayers({ grid: true, labels: true });
    assert.equal(written.grid, true);
    assert.equal(written.labels, true);
    assert.equal(JSON.parse(mapLayersStore.getItem("data")).grid, true);
    assert.equal(seen.length, 1, "本窗口写入不应再次触发本地订阅");

    mapLayersStore.setItem(
      "data",
      JSON.stringify({ ...mod.MAP_LAYER_DEFAULTS, grid: false }),
    );
    dispatchSettings("map-layers");

    assert.equal(seen.length, 2);
    assert.equal(seen[1].grid, false, "没有重新读取另一个窗口写入的值");

    dispatchSettings("shortcuts");
    assert.equal(seen.length, 2, "无关的变更不应触发地图图层刷新");

    assert.doesNotThrow(() => mod.subscribeMapLayers(null));
    assert.equal(typeof mod.subscribeMapLayers(null), "function");
  } finally {
    unsubscribe();
  }

  mapLayersStore.setItem("data", "{not json");
  assert.deepEqual(
    mod.readMapLayers(),
    mod.MAP_LAYER_DEFAULTS,
    "损坏 JSON 应使用默认值",
  );
  assert.ok(warnings.length > 0);

  const throwingStorage = {
    getItem() {
      return null;
    },
    setItem() {
      throw new Error("write failed");
    },
  };

  assert.doesNotThrow(() =>
    mod.writeMapLayers({ grid: true }, throwingStorage),
  );
  assert.doesNotThrow(() => mod.resetMapLayers(throwingStorage));
  assert.ok(
    warnings.some((entry) => String(entry[0]).includes("保存地图图层设置失败")),
  );
});

test("MapLayers：监听器异常不会中断后续监听器", async () => {
  const mod = mapLayers;
  const seen = [];

  const unsubscribeBad = mod.subscribeMapLayers(() => {
    throw new Error("listener boom");
  });
  const unsubscribeGood = mod.subscribeMapLayers((layers) => seen.push(layers));

  try {
    mod.writeMapLayers({ shadows: false });

    assert.equal(seen.length, 1);
    assert.equal(seen[0].shadows, false);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("监听器执行失败")),
    );
  } finally {
    unsubscribeBad();
    unsubscribeGood();
  }
});

test("MinimapSettings：跨窗口刷新、读取失败回退与独立窗口兜底", async () => {
  const mod = minimapSettings;

  assert.deepEqual(mod.readMinimapSettings(), mod.MINIMAP_DEFAULTS);
  assert.equal(typeof mod.subscribeMinimap(null), "function");

  const seen = [];
  const unsubscribe = mod.subscribeMinimap((settings) => seen.push(settings));

  try {
    const written = mod.writeMinimapSettings({
      enabled: true,
      corner: "top-left",
      width: 300,
      height: 200,
    });

    assert.equal(written.enabled, true);
    assert.equal(written.corner, "top-left");
    assert.equal(
      JSON.parse(minimapStore.getItem("data")).width,
      300,
      "没有写入默认存储",
    );
    assert.equal(seen.length, 1);

    minimapStore.setItem(
      "data",
      JSON.stringify({ ...mod.MINIMAP_DEFAULTS, enabled: false }),
    );
    dispatchSettings("minimap");

    assert.equal(seen.length, 2);
    assert.equal(seen[1].enabled, false);

    // 另一个窗口刚写入的值无法读取时按默认值处理。
    throwForPart = "map-minimap.json";
    dispatchSettings("minimap");
    assert.equal(seen.length, 3);
    assert.deepEqual(seen[2], mod.MINIMAP_DEFAULTS);
    throwForPart = null;

    // 独立窗口里 opener 的桥接函数抛错时退回本窗口设置。
    fakeWindow.__CHEAT_STANDALONE__ = true;
    fakeWindow.opener = {
      get __CHEAT_TOGGLE_MINIMAP__() {
        throw new Error("opener unavailable");
      },
    };

    minimapStore.setItem(
      "data",
      JSON.stringify({ ...mod.MINIMAP_DEFAULTS, enabled: false }),
    );
    const toggled = mod.toggleMinimap();

    assert.equal(toggled.enabled, true);
  } finally {
    unsubscribe();
  }
});

test("MinimapSettings：写入失败与监听器异常", async () => {
  const mod = minimapSettings;
  const seen = [];

  const unsubscribeBad = mod.subscribeMinimap(() => {
    throw new Error("listener boom");
  });
  const unsubscribeGood = mod.subscribeMinimap((settings) =>
    seen.push(settings),
  );

  const throwingStorage = {
    getItem() {
      return null;
    },
    setItem() {
      throw new Error("write failed");
    },
  };

  try {
    assert.doesNotThrow(() =>
      mod.writeMinimapSettings({ enabled: true }, throwingStorage),
    );
    assert.equal(seen.length, 1);
    assert.equal(seen[0].enabled, true);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("保存小地图设置失败")),
    );
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("监听器执行失败")),
    );
  } finally {
    unsubscribeBad();
    unsubscribeGood();
  }
});

test("跨窗口重新读取失败与监听器抛错都安全回退", () => {
  const mapSeen = [];
  const minimapSeen = [];

  const stopMapBad = mapLayers.subscribeMapLayers(() => {
    throw new Error("map listener boom");
  });
  const stopMapGood = mapLayers.subscribeMapLayers((layers) =>
    mapSeen.push(layers),
  );
  const stopMinimapBad = minimapSettings.subscribeMinimap(() => {
    throw new Error("minimap listener boom");
  });
  const stopMinimapGood = minimapSettings.subscribeMinimap((settings) =>
    minimapSeen.push(settings),
  );

  try {
    // 另一个窗口写入后本窗口读盘失败：按默认值刷新，且异常监听器不中断后续。
    throwForPart = "map-layers.json";
    dispatchSettings("map-layers");
    assert.deepEqual(mapSeen.at(-1), mapLayers.MAP_LAYER_DEFAULTS);
    throwForPart = null;

    minimapStore.setItem("data", "{not json");
    assert.deepEqual(
      minimapSettings.readMinimapSettings(),
      minimapSettings.MINIMAP_DEFAULTS,
      "损坏的小地图 JSON 应使用默认值",
    );

    dispatchSettings("minimap");
    assert.deepEqual(minimapSeen.at(-1), minimapSettings.MINIMAP_DEFAULTS);
    assert.ok(
      warnings.filter((entry) => String(entry[0]).includes("监听器执行失败"))
        .length >= 2,
    );
  } finally {
    stopMapBad();
    stopMapGood();
    stopMinimapBad();
    stopMinimapGood();
  }
});
