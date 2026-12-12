import test from "node:test";
import assert from "node:assert/strict";

import {
  MINIMAP_CORNERS,
  MINIMAP_DEFAULTS,
  normalizeMinimapSettings,
  readMinimapSettings,
  subscribeMinimap,
  toggleMinimap,
  writeMinimapSettings,
} from "../../cheat-engine/www/cheat/js/map/MinimapSettings.js";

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

test("normalizeMinimapSettings：边界收敛", () => {
  assert.deepEqual(normalizeMinimapSettings(null), MINIMAP_DEFAULTS);
  assert.equal(MINIMAP_CORNERS.length, 4);

  const normalized = normalizeMinimapSettings({
    enabled: true,
    corner: "nope",
    width: 10,
    height: 999,
    opacity: 5,
    showMarkers: "yes",
    mode: "full",
  });

  assert.equal(normalized.enabled, true);
  assert.equal(normalized.corner, "bottom-right");
  assert.equal(normalized.width, 160);
  assert.equal(normalized.height, 360);
  assert.equal(normalized.opacity, 1);
  assert.equal(normalized.showMarkers, true);
  assert.equal(normalized.mode, "full");
  assert.equal(normalized.x, null);
  assert.equal(normalized.y, null);
  assert.equal(normalized.moveMode, false);
});

test("normalizeMinimapSettings：手动位置与移动模式", () => {
  const normalized = normalizeMinimapSettings({
    x: 120.6,
    y: -5,
    moveMode: true,
  });

  assert.equal(normalized.x, 121);
  assert.equal(normalized.y, null);
  assert.equal(normalized.moveMode, true);

  const fallback = normalizeMinimapSettings({ x: "abc", y: Infinity });
  assert.equal(fallback.x, null);
  assert.equal(fallback.y, null);

  const cleared = normalizeMinimapSettings({ x: null, y: "" });
  assert.equal(cleared.x, null);
  assert.equal(cleared.y, null);
});

test("read / write / toggle / subscribe", () => {
  const store = createStore();
  const seen = [];
  const unsubscribe = subscribeMinimap((settings) => seen.push(settings));

  assert.deepEqual(readMinimapSettings(store), MINIMAP_DEFAULTS);

  const written = writeMinimapSettings(
    { enabled: true, corner: "top-left", width: 300 },
    store,
  );
  assert.equal(written.enabled, true);
  assert.equal(written.corner, "top-left");
  assert.equal(seen.length, 1);

  const toggled = toggleMinimap(store);
  assert.equal(toggled.enabled, false);
  assert.equal(seen.length, 2);

  unsubscribe();
  toggleMinimap(store);
  assert.equal(seen.length, 2);
});

test("toggleMinimap：独立窗口交给游戏窗口处理", () => {
  const originalWindow = globalThis.window;
  const opener = {
    __CHEAT_TOGGLE_MINIMAP__: () => ({ enabled: true, delegated: true }),
  };

  globalThis.window = { __CHEAT_STANDALONE__: true, opener };

  try {
    const result = toggleMinimap(createStore());
    assert.equal(result.enabled, true);
    assert.equal(result.delegated, true);
  } finally {
    globalThis.window = originalWindow;
  }
});
