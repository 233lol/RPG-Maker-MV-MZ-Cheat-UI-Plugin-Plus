import test, { after } from "node:test";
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

const childWindow = makeWindow();
const openerWindow = makeWindow();

globalThis.window = childWindow;

const {
  getSettingsWindowSource,
  installSettingsBridge,
  notifySettingsChanged,
  subscribeSettingsChanged,
} = await import("../../cheat-engine/www/cheat/js/CrossWindowState.js");

after(() => {
  delete globalThis.window;
});

test("本窗口发出的通知不会重复触发本地订阅者", () => {
  const seen = [];
  const unsubscribe = subscribeSettingsChanged((kind) => seen.push(kind));

  try {
    notifySettingsChanged("local-only");
    assert.deepEqual(seen, []);
  } finally {
    unsubscribe();
  }
});

test("其它窗口的事件会通知本地订阅者", () => {
  const seen = [];
  const unsubscribe = subscribeSettingsChanged((kind) => seen.push(kind));

  try {
    childWindow.dispatchEvent(
      new CustomEvent("cheat:settings-changed", {
        detail: { kind: "remote", source: "other-window" },
      }),
    );
    assert.deepEqual(seen, ["remote"]);
  } finally {
    unsubscribe();
  }
});

test("子窗口：事件转发到 opener，并通过 bridge 接收 opener 的变更", () => {
  childWindow.__CHEAT_STANDALONE__ = true;
  childWindow.opener = openerWindow;
  installSettingsBridge(openerWindow);

  const seen = [];
  const unsubscribe = subscribeSettingsChanged((kind) => seen.push(kind));
  const openerKinds = [];

  openerWindow.addEventListener("cheat:settings-changed", (event) => {
    openerKinds.push(event.detail.kind);
  });

  try {
    notifySettingsChanged("from-child");
    assert.deepEqual(openerKinds, ["from-child"]);
    assert.deepEqual(seen, [], "本窗口自己发出的通知不应再次触发本地订阅");

    openerWindow.dispatchEvent(
      new CustomEvent("cheat:settings-changed", {
        detail: { kind: "from-game", source: "game-window" },
      }),
    );
    assert.deepEqual(seen, ["from-game"]);
  } finally {
    unsubscribe();
    childWindow.__CHEAT_STANDALONE__ = false;
    delete childWindow.opener;
  }
});

test("getSettingsWindowSource 返回稳定的非空标识", () => {
  const source = getSettingsWindowSource();

  assert.equal(typeof source, "string");
  assert.ok(source.length > 0);
  assert.equal(source, getSettingsWindowSource());
});

test("非法订阅者 / 空 kind / 损坏 detail 都安全忽略", () => {
  assert.equal(typeof subscribeSettingsChanged(null), "function");

  const seen = [];
  const unsubscribe = subscribeSettingsChanged((kind) => seen.push(kind));

  try {
    notifySettingsChanged("");

    const broken = new CustomEvent("cheat:settings-changed");
    Object.defineProperty(broken, "detail", {
      get() {
        throw new Error("detail unavailable");
      },
    });
    childWindow.dispatchEvent(broken);

    assert.deepEqual(seen, [], "空 kind 和无法读取的 detail 不应触发订阅者");
  } finally {
    unsubscribe();
  }
});

test("订阅者抛错时记录警告并继续通知其它订阅者", () => {
  const originalWarn = console.warn;
  const warnings = [];
  const seen = [];
  console.warn = (...args) => warnings.push(args);

  const unsubscribeBad = subscribeSettingsChanged(() => {
    throw new Error("listener boom");
  });
  const unsubscribeGood = subscribeSettingsChanged((kind) => seen.push(kind));

  try {
    childWindow.dispatchEvent(
      new CustomEvent("cheat:settings-changed", {
        detail: { kind: "listener-error", source: "other-window" },
      }),
    );

    assert.deepEqual(seen, ["listener-error"]);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("监听器执行失败")),
    );
  } finally {
    unsubscribeBad();
    unsubscribeGood();
    console.warn = originalWarn;
  }
});

test("子窗口广播到 opener 失败时记录警告", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  childWindow.__CHEAT_STANDALONE__ = true;
  childWindow.opener = {
    dispatchEvent() {
      throw new Error("opener closed");
    },
  };

  try {
    notifySettingsChanged("from-child");
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("广播设置变更")),
    );
  } finally {
    childWindow.__CHEAT_STANDALONE__ = false;
    delete childWindow.opener;
    console.warn = originalWarn;
  }
});

test("installSettingsBridge：无 opener 时忽略，CustomEvent 不可用时直接调用订阅者", () => {
  assert.doesNotThrow(() => installSettingsBridge(null));
  assert.doesNotThrow(() => installSettingsBridge({}));

  const OriginalCustomEvent = globalThis.CustomEvent;
  const seen = [];
  const unsubscribe = subscribeSettingsChanged((kind) => seen.push(kind));

  globalThis.CustomEvent = undefined;

  try {
    openerWindow.dispatchEvent(
      new OriginalCustomEvent("cheat:settings-changed", {
        detail: { kind: "fallback-kind", source: "game-window" },
      }),
    );

    assert.deepEqual(seen, ["fallback-kind"]);
  } finally {
    globalThis.CustomEvent = OriginalCustomEvent;
    unsubscribe();
  }
});

test("没有窗口时 notifySettingsChanged 直接返回", () => {
  const originalWindow = globalThis.window;
  delete globalThis.window;

  try {
    assert.doesNotThrow(() => notifySettingsChanged("no-window"));
  } finally {
    globalThis.window = originalWindow;
  }
});
