import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { KeyValueStorage } from "../../cheat-engine/www/cheat/js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../../cheat-engine/www/cheat/js/SettingsPath.js";

// PanelState 的 cache / legacyDataLoaded 是模块级的，所以这个文件只准备
// 一次初始存储，再按顺序验证旧格式迁移与损坏数据降级。
const values = new Map();
let throwFor = null;

globalThis.window = {
  addEventListener() {},
  removeEventListener() {},
};

globalThis.localStorage = {
  getItem(key) {
    if (throwFor && throwFor(String(key))) {
      throw new Error("storage read failed");
    }

    return values.has(key) ? values.get(key) : null;
  },
  setItem(key, value) {
    values.set(key, String(value));
  },
  removeItem(key) {
    values.delete(key);
  },
};

const storage = new KeyValueStorage(getCheatSettingsPath("panel-state.json"));

const legacy = { search: "old", page: 2, enabled: "bad" };
const corruptLegacy = { search: "corrupt-legacy" };
const nonObjectLegacy = { search: "non-object-legacy" };
const throwingLegacy = { search: "throwing-legacy" };

storage.setItem(
  "panels",
  JSON.stringify({
    legacy,
    notObject: "bad",
    array: [1],
    corrupt: corruptLegacy,
    nonObject: nonObjectLegacy,
    throwing: throwingLegacy,
  }),
);
storage.setItem("panel:corrupt", "{not json");
storage.setItem("panel:nonObject", JSON.stringify([1, 2]));

const { flushPanelState, loadPanelState, savePanelState } =
  await import("../../cheat-engine/www/cheat/js/PanelState.js");

function readPanelKey(panelId) {
  const raw = storage.getItem(`panel:${panelId}`);
  return raw === null ? null : JSON.parse(raw);
}

const originalWarn = console.warn;
let warnings = [];

beforeEach(() => {
  warnings = [];
  console.warn = (...args) => warnings.push(args);
});

afterEach(() => {
  console.warn = originalWarn;
  warnings = [];
  throwFor = null;
});

test("PanelState：旧版 panels 数据懒迁移到按面板 key", () => {
  const defaults = { search: "", page: 1, enabled: true };

  // 旧格式在读取时按默认值收敛；非对象条目直接回退默认值。
  assert.deepEqual(loadPanelState("legacy", defaults), {
    search: "old",
    page: 2,
    enabled: true,
  });
  assert.deepEqual(loadPanelState("notObject", defaults), defaults);
  assert.deepEqual(loadPanelState("array", defaults), defaults);

  // 迁移是防抖的：读取阶段不立即写盘。
  assert.equal(readPanelKey("legacy"), null);
  assert.equal(readPanelKey("notObject"), null);
  assert.equal(readPanelKey("array"), null);

  flushPanelState();

  // 只迁移可用的对象条目，旧 `panels` key 保留给尚未打开的面板继续迁移。
  assert.deepEqual(readPanelKey("legacy"), legacy);
  assert.equal(readPanelKey("notObject"), null);
  assert.equal(readPanelKey("array"), null);
  assert.notEqual(storage.getItem("panels"), null);
});

test("PanelState：损坏的按面板 key 会告警并回退到旧格式", () => {
  assert.deepEqual(loadPanelState("corrupt", { search: "" }), corruptLegacy);
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /读取面板状态 corrupt 失败/);

  // flush 会用有效的 JSON 修复损坏的 key。
  flushPanelState();
  assert.deepEqual(readPanelKey("corrupt"), corruptLegacy);
});

test("PanelState：按面板 key 不是对象时静默回退到旧格式", () => {
  assert.deepEqual(loadPanelState("nonObject", { search: "" }), {
    ...nonObjectLegacy,
  });
  assert.deepEqual(warnings, []);

  flushPanelState();
  assert.deepEqual(readPanelKey("nonObject"), nonObjectLegacy);
});

test("PanelState：按面板 key 读取抛错时回退到旧格式且不重复告警", () => {
  throwFor = (key) => key.endsWith(":panel:throwing");

  assert.deepEqual(loadPanelState("throwing", { search: "" }), throwingLegacy);
  assert.deepEqual(warnings, []);

  throwFor = null;
  flushPanelState();
  assert.deepEqual(readPanelKey("throwing"), throwingLegacy);
});

test("PanelState：旧 panels 全部处理完后清理冗余 key", () => {
  // 前面的用例已经依次打开旧格式里的 legacy / notObject / array /
  // corrupt / nonObject / throwing；最后一次 flush 应删除旧 key。
  flushPanelState();
  assert.equal(storage.getItem("panels"), null);
});

test("PanelState：默认状态无法 JSON 序列化时原样返回", () => {
  const circular = { search: "" };
  circular.self = circular;

  assert.equal(loadPanelState("missing-circular", circular), circular);
});

test("PanelState：连续保存会重置防抖定时器并合并写入", () => {
  savePanelState("first", { search: "a" });
  savePanelState("second", { search: "b" });
  flushPanelState();

  assert.deepEqual(readPanelKey("first"), { search: "a" });
  assert.deepEqual(readPanelKey("second"), { search: "b" });

  // 新 key 写入后再次读取走按面板 key 的路径。
  assert.deepEqual(loadPanelState("second", { search: "" }), {
    search: "b",
  });
});
