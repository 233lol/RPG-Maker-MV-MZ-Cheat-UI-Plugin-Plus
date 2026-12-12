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
