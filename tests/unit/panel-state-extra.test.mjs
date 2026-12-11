import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { KeyValueStorage } from "../../cheat-engine/www/cheat/js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../../cheat-engine/www/cheat/js/SettingsPath.js";

// 单独一个文件：PanelState 的 cache 是模块级的，这里准备一份可写的
// localStorage，覆盖数组模板收敛、deactivated / beforeunload 落盘和写入重试。
const values = new Map();
let failWrites = 0;
const listeners = new Map();

globalThis.window = {
  addEventListener(type, handler) {
    listeners.set(type, handler);
  },
  removeEventListener(type) {
    listeners.delete(type);
  },
};

globalThis.localStorage = {
  getItem(key) {
    return values.has(key) ? values.get(key) : null;
  },
  setItem(key, value) {
    if (failWrites > 0) {
      failWrites -= 1;
      throw new Error("write failed");
    }

    values.set(key, String(value));
  },
  removeItem(key) {
    values.delete(key);
  },
};

const { flushPanelState, loadPanelState, panelStateMixin, savePanelState } =
  await import("../../cheat-engine/www/cheat/js/PanelState.js");

const storage = new KeyValueStorage(getCheatSettingsPath("panel-state.json"));

const originalWarn = console.warn;
let warnings = [];

beforeEach(() => {
  warnings = [];
  console.warn = (...args) => warnings.push(args);
});

afterEach(() => {
  console.warn = originalWarn;
  failWrites = 0;
  flushPanelState();
});

function readPanelKey(panelId) {
  const raw = storage.getItem(`panel:${panelId}`);
  return raw === null ? null : JSON.parse(raw);
}

test("PanelState：数组默认值里的对象模板会逐项收敛", () => {
  const panelId = "unit-array-template";
  const defaults = {
    items: [{ id: 0, name: "" }],
    flags: [false],
    list: [],
  };

  savePanelState(panelId, {
    items: [{ id: 2, name: "a" }, null, { id: "bad", name: 3 }],
    flags: [true, "bad"],
    list: ["x"],
  });

  assert.deepEqual(loadPanelState(panelId, defaults), {
    items: [
      { id: 2, name: "a" },
      { id: 0, name: "" },
      { id: 0, name: "" },
    ],
    flags: [true, "bad"],
    list: ["x"],
  });
});

test("PanelState.deactivated：立即把待写入状态落盘", () => {
  const panelId = "unit-deactivated";

  savePanelState(panelId, { search: "pending" });
  assert.equal(readPanelKey(panelId), null, "保存是防抖的，不应立即写盘");

  panelStateMixin.deactivated.call({});
  assert.deepEqual(readPanelKey(panelId), { search: "pending" });
});

test("PanelState：beforeunload 监听器会 flush 待写入状态", () => {
  const handler = listeners.get("beforeunload");
  assert.equal(typeof handler, "function");

  savePanelState("unit-beforeunload", { page: 4 });
  handler();

  assert.deepEqual(readPanelKey("unit-beforeunload"), { page: 4 });
});

test("PanelState：写入失败时保留待写入状态，下次 flush 重试", () => {
  failWrites = 1;

  savePanelState("unit-retry", { search: "retry" });
  flushPanelState();

  assert.equal(readPanelKey("unit-retry"), null, "写入失败不应产生半份数据");
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /写入面板状态失败/);

  flushPanelState();

  assert.deepEqual(readPanelKey("unit-retry"), { search: "retry" });
});
