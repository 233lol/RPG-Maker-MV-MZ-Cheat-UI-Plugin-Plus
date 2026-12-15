import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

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

const windowMock = makeWindow();
const stored = new Map();
let failGetPart = null;
let failSetPart = null;

globalThis.window = windowMock;
globalThis.localStorage = {
  getItem(key) {
    if (failGetPart && key.includes(failGetPart)) {
      throw new Error("storage read failed");
    }

    return stored.has(key) ? stored.get(key) : null;
  },
  setItem(key, value) {
    if (failSetPart && key.includes(failSetPart)) {
      throw new Error("storage write failed");
    }

    stored.set(key, String(value));
  },
  removeItem(key) {
    stored.delete(key);
  },
};

const { getCheatSettingsPath } =
  await import("../../cheat-engine/www/cheat/js/SettingsPath.js");

const holdKey = `${getCheatSettingsPath("hold-speed-boost.json")}:data`;
const mouseKey = `${getCheatSettingsPath("mouse-controls.json")}:data`;

stored.set(holdKey, "{bad");
stored.set(mouseKey, "{bad");

const hold = await import("../../cheat-engine/www/cheat/js/HoldSpeedBoost.js");
const mouse = await import("../../cheat-engine/www/cheat/js/MouseControls.js");

function fireSettings(kind) {
  for (const handler of windowMock.listeners.get("cheat:settings-changed") ||
    []) {
    handler({ detail: { kind, source: "other-window" } });
  }
}

const originalWarn = console.warn;
const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;
let warnings = [];

beforeEach(() => {
  warnings = [];
  console.warn = (...args) => warnings.push(args);
  failGetPart = null;
  failSetPart = null;
  delete windowMock.__CHEAT_STANDALONE__;
  delete windowMock.opener;
  delete globalThis.document;
});

afterEach(() => {
  console.warn = originalWarn;
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
  failGetPart = null;
  failSetPart = null;
  delete windowMock.__CHEAT_STANDALONE__;
  delete windowMock.opener;
  delete globalThis.document;
});

test("HoldSpeedBoost：损坏设置回退默认值、重新读取异常、保存失败与桥处理器", async () => {
  assert.equal(hold.isHoldSpeedBoostEnabled(), true);
  assert.ok(
    warnings.some((entry) =>
      String(entry[0]).includes("读取 Ctrl 加速设置失败"),
    ),
  );

  failGetPart = "hold-speed-boost.json";
  fireSettings("hold-speed-boost");
  assert.ok(
    warnings.some((entry) =>
      String(entry[0]).includes("重新读取 Ctrl 加速设置失败"),
    ),
  );
  failGetPart = null;

  failSetPart = "hold-speed-boost.json";
  assert.equal(hold.setHoldSpeedBoostEnabled(false), false);
  assert.ok(
    warnings.some((entry) =>
      String(entry[0]).includes("保存 Ctrl 加速设置失败"),
    ),
  );
  failSetPart = null;

  windowMock.__CHEAT_ENGINE_BRIDGE__.call("setHoldSpeedBoost", true);
  assert.equal(hold.isHoldSpeedBoostEnabled(), true);
});

test("HoldSpeedBoost：子窗口分支与定时器触发前关闭、卸载监听异常", () => {
  stored.set(holdKey, JSON.stringify({ enabled: true }));
  windowMock.__CHEAT_STANDALONE__ = true;
  const calls = [];
  windowMock.opener = {
    __CHEAT_ENGINE_BRIDGE__: {
      call(name, ...args) {
        calls.push([name, ...args]);
      },
    },
  };
  const docListeners = [];
  globalThis.document = {
    addEventListener(...args) {
      docListeners.push(args);
    },
    removeEventListener() {},
  };

  hold.initializeHoldSpeedBoost();
  assert.equal(docListeners.length, 0);
  assert.equal(hold.setHoldSpeedBoostEnabled(false), false);
  assert.equal(hold.setHoldSpeedBoostEnabled(true), true);
  assert.deepEqual(calls, [
    ["setHoldSpeedBoost", false],
    ["setHoldSpeedBoost", true],
  ]);

  delete windowMock.__CHEAT_STANDALONE__;
  delete windowMock.opener;

  let timerCallback = null;
  globalThis.setTimeout = (callback) => {
    timerCallback = callback;
    return 42;
  };
  globalThis.clearTimeout = () => {};

  const activeListeners = new Map();
  globalThis.document = {
    addEventListener(type, handler) {
      activeListeners.set(type, handler);
    },
    removeEventListener() {
      throw new Error("document gone");
    },
  };

  hold.setHoldSpeedBoostEnabled(true);
  activeListeners.get("keydown")({
    key: "Control",
    location: 1,
    target: { closest: () => null },
  });
  assert.equal(typeof timerCallback, "function");
  assert.doesNotThrow(() => hold.setHoldSpeedBoostEnabled(false));
  assert.doesNotThrow(() => timerCallback());
});

test("MouseControls：损坏设置回退默认值、重新读取异常、保存失败、桥处理器与子窗口分支", () => {
  assert.equal(mouse.isMouseControlsEnabled(), false);
  assert.ok(
    warnings.some((entry) => String(entry[0]).includes("读取鼠标控制设置失败")),
  );

  failGetPart = "mouse-controls.json";
  fireSettings("mouse-controls");
  assert.ok(
    warnings.some((entry) =>
      String(entry[0]).includes("重新读取鼠标控制设置失败"),
    ),
  );
  failGetPart = null;

  failSetPart = "mouse-controls.json";
  assert.equal(mouse.setMouseControlsEnabled(true), true);
  assert.ok(
    warnings.some((entry) => String(entry[0]).includes("保存鼠标控制设置失败")),
  );
  failSetPart = null;

  windowMock.__CHEAT_ENGINE_BRIDGE__.call("setMouseControls", false);
  assert.equal(mouse.isMouseControlsEnabled(), false);

  stored.set(mouseKey, JSON.stringify({ enabled: false }));
  windowMock.__CHEAT_STANDALONE__ = true;
  const calls = [];
  windowMock.opener = {
    __CHEAT_ENGINE_BRIDGE__: {
      call(name, ...args) {
        calls.push([name, ...args]);
      },
    },
  };

  assert.doesNotThrow(() => mouse.initializeMouseControls());
  assert.doesNotThrow(() => mouse.stopMouseControls());
  assert.equal(mouse.setMouseControlsEnabled(true), true);
  assert.deepEqual(calls, [["setMouseControls", true]]);
});
