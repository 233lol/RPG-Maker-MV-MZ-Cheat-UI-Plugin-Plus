import test from "node:test";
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

// 旧版 panels 顶层是数组（损坏数据）：按空状态处理，不尝试迁移。
storage.setItem("panels", JSON.stringify(["bad"]));

const { flushPanelState, loadPanelState, savePanelState } =
  await import("../../cheat-engine/www/cheat/js/PanelState.js");

function readPanelKey(panelId) {
  const raw = storage.getItem(`panel:${panelId}`);
  return raw === null ? null : JSON.parse(raw);
}

test("PanelState：旧版 panels 顶层不是对象时不迁移", () => {
  const defaults = { search: "", page: 1 };

  assert.deepEqual(loadPanelState("any", defaults), defaults);
  assert.deepEqual(loadPanelState("other", defaults), defaults);

  flushPanelState();
  assert.equal(readPanelKey("any"), null);
  assert.equal(readPanelKey("other"), null);

  // 之后保存新状态时仍然使用按面板 key。
  savePanelState("fresh", { search: "new" });
  flushPanelState();
  assert.deepEqual(readPanelKey("fresh"), { search: "new" });
});
