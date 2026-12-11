import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

globalThis.Utils = {
  isNwjs: () => false,
  RPGMAKER_NAME: "MZ",
};

const { Alert } =
  await import("../../cheat-engine/www/cheat/js/AlertHelper.js");

// CheatHelper 模块加载时会注册 500ms 重试定时器，这里用假定时器吞掉。
const originalSetInterval = globalThis.setInterval;
const originalClearInterval = globalThis.clearInterval;
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};

const { GeneralCheat } =
  await import("../../cheat-engine/www/cheat/js/CheatHelper.js");
globalThis.setInterval = originalSetInterval;
globalThis.clearInterval = originalClearInterval;

const CheatWindowPopout =
  await import("../../cheat-engine/www/cheat/js/CheatWindowPopout.js");

function captureAlerts() {
  const messages = [];
  Alert.setHandler((level, msg, err) => messages.push({ level, msg, err }));
  return messages;
}

function reset() {
  CheatWindowPopout.close();
  delete globalThis.nw;
  delete globalThis.window;
  Alert.handler = null;
  Alert.pending = [];
}

beforeEach(reset);
afterEach(reset);

test("open：非 NW.js 环境提示不支持", () => {
  const alerts = captureAlerts();

  assert.equal(CheatWindowPopout.isPopoutSupported(), false);
  assert.equal(CheatWindowPopout.open(), false);
  assert.equal(alerts.at(-1).level, "warn");
});

test("open / close：打开子窗口、聚焦已有窗口并在关闭时恢复嵌入窗口", () => {
  const alerts = captureAlerts();
  const calls = [];
  let restored = 0;

  const win = {
    closed: false,
    focus() {
      calls.push("focus");
    },
    close() {
      calls.push(["close"]);
      this.closed = true;
    },
  };

  globalThis.window = {
    location: { href: "http://localhost/www/index.html?x=1#frag" },
    open(url, name, features) {
      calls.push(["open", url, name, features]);
      return win;
    },
  };
  globalThis.nw = { Window: { open() {} } };

  const originalOpen = GeneralCheat.openCheatModal;
  GeneralCheat.openCheatModal = () => {
    restored++;
  };

  try {
    assert.equal(CheatWindowPopout.isPopoutSupported(), true);
    assert.equal(CheatWindowPopout.open(), true);

    const opened = calls.find((item) => item[0] === "open");
    assert.match(opened[1], /\/www\/cheat\/standalone\.html$/);
    assert.equal(opened[2], "cheat-popout");
    assert.match(opened[3], /width=920/);
    assert.equal(CheatWindowPopout.isPopoutOpen(), true);

    // 已经打开时只聚焦，不再新建窗口
    const openCount = calls.filter((item) => item[0] === "open").length;
    assert.equal(CheatWindowPopout.open(), true);
    assert.equal(calls.filter((item) => item[0] === "open").length, openCount);
    assert.equal(calls.at(-1), "focus");

    // beforeunload 回调：清空引用并恢复嵌入窗口
    globalThis.window.__CHEAT_POPOUT_CLOSED__();
    assert.equal(CheatWindowPopout.isPopoutOpen(), false);
    assert.equal(restored, 1);

    // 再次打开后主动 close()
    assert.equal(CheatWindowPopout.open(), true);
    assert.equal(CheatWindowPopout.close(), true);
    assert.deepEqual(calls.at(-1), ["close"]);
    assert.equal(CheatWindowPopout.isPopoutOpen(), false);
    assert.equal(alerts.length, 0);
  } finally {
    GeneralCheat.openCheatModal = originalOpen;
  }
});

test("open：window.open 抛错时提示并清空引用", () => {
  const alerts = captureAlerts();

  globalThis.window = {
    location: { href: "http://localhost/index.html" },
    open() {
      throw new Error("boom");
    },
  };
  globalThis.nw = { Window: { open() {} } };

  assert.equal(CheatWindowPopout.open(), false);
  assert.equal(CheatWindowPopout.isPopoutOpen(), false);
  assert.equal(alerts.at(-1).level, "error");
});

test("open：window.open 返回空时提示并清空引用", () => {
  const alerts = captureAlerts();

  globalThis.window = {
    location: { href: "http://localhost/index.html" },
    open() {
      return null;
    },
  };
  globalThis.nw = { Window: { open() {} } };

  assert.equal(CheatWindowPopout.open(), false);
  assert.equal(CheatWindowPopout.isPopoutOpen(), false);
  assert.equal(alerts.at(-1).level, "error");
});

test("close：没有子窗口时安全返回", () => {
  assert.equal(CheatWindowPopout.close(), false);
});

test("closeForGameShutdown：关闭独立窗口且不再恢复嵌入窗口", () => {
  const calls = [];
  let restored = 0;

  const win = {
    closed: false,
    close() {
      calls.push("close");
      this.closed = true;
    },
    focus() {},
  };

  globalThis.window = {
    location: { href: "http://localhost/www/index.html" },
    open() {
      return win;
    },
  };
  globalThis.nw = { Window: { open() {} } };

  const originalOpen = GeneralCheat.openCheatModal;
  GeneralCheat.openCheatModal = () => {
    restored++;
  };

  try {
    assert.equal(CheatWindowPopout.open(), true);
    assert.equal(CheatWindowPopout.closeForGameShutdown(), true);
    assert.deepEqual(calls, ["close"]);
    assert.equal(CheatWindowPopout.isPopoutOpen(), false);

    // 子窗口 beforeunload 回调不能把嵌入窗口重新打开
    globalThis.window.__CHEAT_POPOUT_CLOSED__();
    assert.equal(restored, 0);
  } finally {
    GeneralCheat.openCheatModal = originalOpen;
  }
});

test("游戏窗口关闭 / 刷新时同步关闭独立窗口", () => {
  const listeners = {};
  let restored = 0;

  const win = {
    closed: false,
    close() {
      this.closed = true;
    },
    focus() {},
  };

  globalThis.window = {
    location: { href: "http://localhost/www/index.html" },
    open() {
      return win;
    },
    addEventListener(type, handler) {
      listeners[type] = handler;
    },
  };
  globalThis.nw = { Window: { open() {} } };

  const originalOpen = GeneralCheat.openCheatModal;
  GeneralCheat.openCheatModal = () => {
    restored++;
  };

  try {
    assert.equal(CheatWindowPopout.open(), true);
    assert.equal(typeof listeners.beforeunload, "function");
    assert.equal(typeof listeners.pagehide, "function");
    assert.equal(typeof listeners.unload, "function");

    // 刷新 / 关闭时触发页面卸载事件
    listeners.beforeunload();
    assert.equal(win.closed, true);
    assert.equal(CheatWindowPopout.isPopoutOpen(), false);

    // 重复触发其它卸载事件仍然安全
    assert.doesNotThrow(() => listeners.pagehide());
    assert.doesNotThrow(() => listeners.unload());

    // 子窗口关闭回调不应恢复嵌入窗口
    globalThis.window.__CHEAT_POPOUT_CLOSED__();
    assert.equal(restored, 0);
  } finally {
    GeneralCheat.openCheatModal = originalOpen;
  }
});
