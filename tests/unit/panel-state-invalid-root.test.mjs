import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { KeyValueStorage } from "../../cheat-engine/www/cheat/js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../../cheat-engine/www/cheat/js/SettingsPath.js";

const values = new Map();

globalThis.window = {
  addEventListener() {},
  removeEventListener() {},
};

globalThis.localStorage = {
  getItem: (key) => (values.has(key) ? values.get(key) : null),
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: (key) => values.delete(key),
};

const storage = new KeyValueStorage(getCheatSettingsPath("panel-state.json"));

// 旧版 panels 整份数据损坏：模块加载后第一次读取应降级为空状态。
storage.setItem("panels", "{not json");

const { flushPanelState, loadPanelState, savePanelState } =
  await import("../../cheat-engine/www/cheat/js/PanelState.js");

function readPanelKey(panelId) {
  const raw = storage.getItem(`panel:${panelId}`);
  return raw === null ? null : JSON.parse(raw);
}

const originalWarn = console.warn;
const warnings = [];

beforeEach(() => {
  warnings.length = 0;
  console.warn = (...args) => warnings.push(args);
});

afterEach(() => {
  console.warn = originalWarn;
});

test("PanelState：旧版 panels JSON 损坏时按空状态处理并可继续保存", () => {
  const defaults = { search: "", page: 1 };

  assert.deepEqual(loadPanelState("broken", defaults), defaults);
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /读取面板状态失败/);

  // 读取失败不应影响后续保存：新状态仍然按面板 key 写入。
  savePanelState("broken", { search: "recovered", page: 2 });
  flushPanelState();

  assert.deepEqual(readPanelKey("broken"), { search: "recovered", page: 2 });
});
