import test from "node:test";
import assert from "node:assert/strict";

import {
  loadMapEventSetting,
  normalizeBooleanSetting,
  normalizeCanvasSize,
  normalizeEventKindFilter,
  normalizeEventSort,
  normalizeEventStateFilter,
  normalizeReadIntervalValue,
  normalizeViewMode,
  saveMapEventSetting,
} from "../../cheat-engine/www/cheat/js/map-event/settings.js";

test("loadMapEventSetting：读取 JSON，缺失时返回默认值", () => {
  const values = new Map();
  const storage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };

  assert.equal(loadMapEventSetting(storage, "grid", true), true);
  assert.equal(loadMapEventSetting(storage, "missing", "fallback"), "fallback");

  saveMapEventSetting(storage, "grid", false);
  assert.equal(values.get("grid"), "false");
  assert.equal(loadMapEventSetting(storage, "grid", true), false);

  saveMapEventSetting(storage, "canvasSize", 480);
  assert.equal(loadMapEventSetting(storage, "canvasSize", 0), 480);

  storage.getItem = () => undefined;
  assert.equal(loadMapEventSetting(storage, "undefined", "d"), "d");
});

test("loadMapEventSetting / saveMapEventSetting：异常只记录警告", (t) => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  t.after(() => {
    console.warn = originalWarn;
  });

  const broken = {
    getItem() {
      throw new Error("read failed");
    },
    setItem() {
      throw new Error("write failed");
    },
  };

  assert.equal(loadMapEventSetting(broken, "key", 12), 12);
  assert.doesNotThrow(() => saveMapEventSetting(broken, "key", 12));
  assert.equal(warnings.length, 2);

  const invalidJson = { getItem: () => "{" };
  assert.equal(loadMapEventSetting(invalidJson, "bad", "default"), "default");
  assert.equal(warnings.length, 3);
});

test("normalizeBooleanSetting：只接受布尔值", () => {
  assert.equal(normalizeBooleanSetting(true, false), true);
  assert.equal(normalizeBooleanSetting(false, true), false);
  assert.equal(normalizeBooleanSetting("true", true), true);
  assert.equal(normalizeBooleanSetting(1, false), false);
  assert.equal(normalizeBooleanSetting(null, true), true);
});

test("normalizeViewMode：仅 radar 生效", () => {
  assert.equal(normalizeViewMode("radar"), "radar");
  assert.equal(normalizeViewMode("realistic"), "realistic");
  assert.equal(normalizeViewMode("other"), "realistic");
  assert.equal(normalizeViewMode(null), "realistic");
});

test("事件筛选 / 状态 / 排序：合法值保留，非法值回退 all / id", () => {
  for (const kind of ["npc", "enemy", "treasure", "event"]) {
    assert.equal(normalizeEventKindFilter(kind), kind);
  }

  assert.equal(normalizeEventKindFilter("boss"), "all");
  assert.equal(normalizeEventKindFilter(""), "all");
  assert.equal(normalizeEventKindFilter(null), "all");

  for (const state of ["active", "inactive", "erased"]) {
    assert.equal(normalizeEventStateFilter(state), state);
  }

  assert.equal(normalizeEventStateFilter("dead"), "all");
  assert.equal(normalizeEventStateFilter(undefined), "all");

  assert.equal(normalizeEventSort("distance"), "distance");
  assert.equal(normalizeEventSort("name"), "name");
  assert.equal(normalizeEventSort("id"), "id");
  assert.equal(normalizeEventSort("level"), "id");
  assert.equal(normalizeEventSort(null), "id");
});

test("normalizeReadIntervalValue：默认 500，限制在 100..1000", () => {
  assert.equal(normalizeReadIntervalValue("200"), 200);
  assert.equal(normalizeReadIntervalValue("50"), 100);
  assert.equal(normalizeReadIntervalValue("5000"), 1000);
  assert.equal(normalizeReadIntervalValue(250.9), 250);
  assert.equal(normalizeReadIntervalValue("bad"), 500);
  assert.equal(normalizeReadIntervalValue(undefined), 500);
});

test("normalizeCanvasSize：0 表示自动，正数限制在 300..1200", () => {
  assert.equal(normalizeCanvasSize(null), 0);
  assert.equal(normalizeCanvasSize(undefined), 0);
  assert.equal(normalizeCanvasSize(""), 0);
  assert.equal(normalizeCanvasSize("0"), 0);
  assert.equal(normalizeCanvasSize(-10), 0);
  assert.equal(normalizeCanvasSize("bad"), 0);
  assert.equal(normalizeCanvasSize("100"), 300);
  assert.equal(normalizeCanvasSize(480), 480);
  assert.equal(normalizeCanvasSize(99999), 1200);
});
