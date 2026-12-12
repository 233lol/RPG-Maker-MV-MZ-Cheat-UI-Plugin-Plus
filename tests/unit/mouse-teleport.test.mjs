import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import * as MouseTeleport from "../../cheat-engine/www/cheat/js/MouseTeleport.js";

function captureAlerts() {
  const messages = [];
  Alert.setHandler((level, msg, err) => messages.push({ level, msg, err }));
  return messages;
}

function makeWindow() {
  const listeners = new Map();
  const doc = {
    addEventListener(type, handler, capture) {
      listeners.set(`${type}:${capture}`, handler);
    },
    removeEventListener(type, handler, capture) {
      if (listeners.get(`${type}:${capture}`) === handler) {
        listeners.delete(`${type}:${capture}`);
      }
    },
  };

  return {
    listeners,
    document: doc,
    __CHEAT_STANDALONE__: false,
  };
}

function makeGame() {
  const calls = [];
  const player = {
    setPosition(x, y) {
      calls.push(["setPosition", x, y]);
    },
    center(x, y) {
      calls.push(["center", x, y]);
    },
    makeEncounterCount() {
      calls.push(["makeEncounterCount"]);
    },
  };

  globalThis.$gamePlayer = player;
  globalThis.$gameParty = {};
  globalThis.$gameSystem = {};
  globalThis.$gameMap = {
    canvasToMapX: (x) => Math.floor(x / 48),
    canvasToMapY: (y) => Math.floor(y / 48),
    width: () => 10,
    height: () => 10,
  };
  globalThis.Graphics = {
    pageToCanvasX: (x) => x,
    pageToCanvasY: (y) => y,
  };

  return calls;
}

function makeCanvas() {
  return {
    tagName: "CANVAS",
    closest: () => null,
  };
}

function makeEvent(canvas, overrides = {}) {
  return {
    button: 0,
    target: canvas,
    clientX: 96,
    clientY: 144,
    prevented: false,
    stopped: false,
    preventDefault() {
      this.prevented = true;
    },
    stopPropagation() {
      this.stopped = true;
    },
    ...overrides,
  };
}

beforeEach(() => {
  MouseTeleport.stopMouseTeleport();
  Alert.handler = null;
  Alert.pending = [];

  for (const name of [
    "$gamePlayer",
    "$gameParty",
    "$gameSystem",
    "$gameMap",
    "Graphics",
    "window",
  ]) {
    delete globalThis[name];
  }
});

afterEach(() => {
  MouseTeleport.stopMouseTeleport();
  Alert.handler = null;
  Alert.pending = [];

  for (const name of [
    "$gamePlayer",
    "$gameParty",
    "$gameSystem",
    "$gameMap",
    "Graphics",
    "window",
  ]) {
    delete globalThis[name];
  }
});

test("开启 / 关闭：挂载和移除 pointerdown 监听，并提示状态", () => {
  const alerts = captureAlerts();
  globalThis.window = makeWindow();

  assert.equal(MouseTeleport.isMouseTeleportEnabled(), false);
  assert.equal(MouseTeleport.setMouseTeleportEnabled(true, true), true);
  assert.equal(MouseTeleport.isMouseTeleportEnabled(), true);
  assert.equal(globalThis.window.listeners.size, 1);
  assert.equal(alerts.at(-1).level, "success");

  // 重复设置同一状态不会重复挂监听
  MouseTeleport.setMouseTeleportEnabled(true);
  assert.equal(globalThis.window.listeners.size, 1);

  assert.equal(MouseTeleport.toggleMouseTeleport(), false);
  assert.equal(globalThis.window.listeners.size, 0);
});

test("点击画面：按引擎坐标换算移动角色并吞掉事件", () => {
  const calls = makeGame();
  globalThis.window = makeWindow();
  MouseTeleport.setMouseTeleportEnabled(true);

  const handler = globalThis.window.listeners.get("pointerdown:true");
  assert.equal(typeof handler, "function");

  const event = makeEvent(makeCanvas());
  handler(event);

  assert.deepEqual(calls, [
    ["setPosition", 2, 3],
    ["center", 2, 3],
    ["makeEncounterCount"],
  ]);
  assert.equal(event.prevented, true);
  assert.equal(event.stopped, true);
});

test("点击作弊 UI / 非左键 / 越界 / 游戏未就绪时不动角色", () => {
  const calls = makeGame();
  globalThis.window = makeWindow();
  MouseTeleport.setMouseTeleportEnabled(true);
  const handler = globalThis.window.listeners.get("pointerdown:true");

  // 作弊 UI
  handler(
    makeEvent({
      tagName: "CANVAS",
      closest: (selector) => (selector === "#cheat-modal" ? {} : null),
    }),
  );

  // 右键
  handler(makeEvent(makeCanvas(), { button: 2 }));

  // 越界（1000 / 48 => 20 > 10）
  const outside = makeEvent(makeCanvas(), { clientX: 1000, clientY: 1000 });
  handler(outside);

  // 游戏未就绪
  delete globalThis.$gameMap;
  handler(makeEvent(makeCanvas()));

  assert.deepEqual(calls, []);
  assert.equal(outside.prevented, false);
});

test("关闭状态 / Graphics 缺失时使用画布矩形换算", () => {
  const calls = makeGame();
  delete globalThis.Graphics;
  globalThis.window = makeWindow();

  const canvas = {
    tagName: "CANVAS",
    closest: () => null,
    width: 480,
    height: 480,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 960,
      height: 960,
    }),
  };

  MouseTeleport.setMouseTeleportEnabled(true);
  const handler = globalThis.window.listeners.get("pointerdown:true");

  // 960 宽画布缩放到 480 内部像素：client 192 -> canvas 96 -> tile 2
  handler(makeEvent(canvas, { clientX: 192, clientY: 240 }));

  assert.deepEqual(calls, [
    ["setPosition", 2, 2],
    ["center", 2, 2],
    ["makeEncounterCount"],
  ]);
});

test("独立窗口：不挂监听，通过 EngineBridge 委托游戏窗口", () => {
  makeGame();
  const childWindow = makeWindow();
  const gameWindow = makeWindow();
  const bridgeCalls = [];

  gameWindow.__CHEAT_ENGINE_BRIDGE__ = {
    call(name, ...args) {
      bridgeCalls.push([name, ...args]);
    },
  };

  globalThis.window = childWindow;
  childWindow.__CHEAT_STANDALONE__ = true;
  childWindow.opener = gameWindow;

  MouseTeleport.setMouseTeleportEnabled(true);

  assert.equal(childWindow.listeners.size, 0);
  assert.equal(gameWindow.listeners.size, 0);
  assert.deepEqual(bridgeCalls, [["setMouseTeleport", true]]);
  assert.equal(MouseTeleport.isMouseTeleportEnabled(), true);
});

test("MouseTeleport：子窗口 hydrate 只更新 UI 状态", () => {
  globalThis.window = makeWindow();
  globalThis.window.__CHEAT_STANDALONE__ = true;

  try {
    MouseTeleport.hydrateMouseTeleportState(true);
    assert.equal(MouseTeleport.isMouseTeleportEnabled(), true);

    MouseTeleport.hydrateMouseTeleportState(false);
    assert.equal(MouseTeleport.isMouseTeleportEnabled(), false);
  } finally {
    MouseTeleport.stopMouseTeleport();
  }
});

test("坐标换算抛错时记录警告，不影响引擎继续处理点击", () => {
  const calls = makeGame();
  globalThis.window = makeWindow();
  MouseTeleport.setMouseTeleportEnabled(true);
  const handler = globalThis.window.listeners.get("pointerdown:true");
  const original = globalThis.$gameMap.canvasToMapX;
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  globalThis.$gameMap.canvasToMapX = () => {
    throw new Error("broken map");
  };

  try {
    const event = makeEvent(makeCanvas());
    handler(event);

    assert.deepEqual(calls, []);
    assert.equal(event.prevented, false);
    assert.equal(event.stopped, false);
    assert.equal(warnings.length, 1);
  } finally {
    globalThis.$gameMap.canvasToMapX = original;
    console.warn = originalWarn;
  }
});

test("目标文档不可用 / 画布尺寸为 0 时安全降级", () => {
  const calls = makeGame();
  globalThis.window = makeWindow();
  globalThis.window.document = null;

  assert.doesNotThrow(() => MouseTeleport.setMouseTeleportEnabled(true));
  assert.equal(globalThis.window.listeners.size, 0);
  MouseTeleport.setMouseTeleportEnabled(false);

  // 恢复文档，使用零尺寸画布：比例回退为 1。
  globalThis.window = makeWindow();
  delete globalThis.Graphics;
  MouseTeleport.setMouseTeleportEnabled(true);
  const handler = globalThis.window.listeners.get("pointerdown:true");
  const canvas = {
    tagName: "CANVAS",
    closest: () => null,
    width: 480,
    height: 480,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
  };

  handler(
    makeEvent(canvas, {
      clientX: 96,
      clientY: 144,
    }),
  );

  assert.deepEqual(calls, [
    ["setPosition", 2, 3],
    ["center", 2, 3],
    ["makeEncounterCount"],
  ]);
});
