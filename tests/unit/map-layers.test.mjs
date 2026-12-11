import test from "node:test";
import assert from "node:assert/strict";

import {
  MAP_LAYER_DEFAULTS,
  normalizeMapLayers,
  readMapLayers,
  resetMapLayers,
  subscribeMapLayers,
  writeMapLayers,
} from "../../cheat-engine/www/cheat/js/map/MapLayers.js";

function createStore(initial = {}) {
  const data = { ...initial };

  return {
    data,
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = value;
    },
  };
}

test("normalizeMapLayers：只接受布尔值并补齐默认值", () => {
  assert.deepEqual(normalizeMapLayers(null), MAP_LAYER_DEFAULTS);

  const normalized = normalizeMapLayers({
    grid: true,
    npcs: false,
    shadows: "no",
    unknown: true,
  });

  assert.equal(normalized.grid, true);
  assert.equal(normalized.npcs, false);
  assert.equal(normalized.shadows, true);
  assert.equal("unknown" in normalized, false);
});

test("normalizeMapLayers：标记大小只接受预设档位", () => {
  assert.equal(normalizeMapLayers({ markerScale: 1.25 }).markerScale, 1.25);
  assert.equal(normalizeMapLayers({ markerScale: 2 }).markerScale, 1);
  assert.equal(normalizeMapLayers({ markerScale: "1.5" }).markerScale, 1);
});

test("read / write / reset / subscribe：地图图层持久化", () => {
  const store = createStore();
  const seen = [];
  const unsubscribe = subscribeMapLayers((layers) => seen.push(layers));

  assert.deepEqual(readMapLayers(store), MAP_LAYER_DEFAULTS);

  const written = writeMapLayers({ grid: true, labels: true }, store);
  assert.equal(written.grid, true);
  assert.equal(written.labels, true);
  assert.equal(JSON.parse(store.getItem("data")).grid, true);
  assert.equal(seen.length, 1);

  const merged = writeMapLayers({ grid: false }, store);
  assert.equal(merged.labels, true);
  assert.equal(merged.grid, false);

  assert.deepEqual(resetMapLayers(store), MAP_LAYER_DEFAULTS);
  unsubscribe();
  writeMapLayers({ grid: true }, store);
  assert.equal(seen.length, 3);
});

test("read：损坏 JSON 回退默认值", () => {
  const store = createStore({ data: "{not json" });
  assert.deepEqual(readMapLayers(store), MAP_LAYER_DEFAULTS);
});
