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

const testWindow = makeWindow();
globalThis.window = testWindow;

after(() => {
  delete globalThis.window;
});

const { getGameWindow, getMessageHistory, installMessageHistory } =
  await import("../../cheat-engine/www/cheat/js/message/MessageLogRuntime.js");

test("getGameWindow：独立窗口优先使用 opener", () => {
  const opener = { name: "game" };
  const standalone = { __CHEAT_STANDALONE__: true, opener };
  const normal = { name: "normal" };

  assert.equal(getGameWindow(standalone), opener);
  assert.equal(getGameWindow(normal), normal);

  const noOpener = { __CHEAT_STANDALONE__: true };
  assert.equal(getGameWindow(noOpener), noOpener);
});

test("getMessageHistory：读取当前窗口或 opener 的运行时", () => {
  const history = { list: () => [] };
  const opener = { __CHEAT_MESSAGE_HISTORY__: history };
  const standalone = {
    __CHEAT_STANDALONE__: true,
    opener,
  };

  assert.equal(getMessageHistory(standalone), history);
  assert.equal(
    getMessageHistory({ __CHEAT_MESSAGE_HISTORY__: history }),
    history,
  );
  assert.equal(getMessageHistory({}), null);
});

test("getGameWindow / installMessageHistory：空窗口与 opener 访问失败", () => {
  const original = globalThis.window;
  delete globalThis.window;

  try {
    assert.equal(getGameWindow(null), null);
    assert.equal(getMessageHistory(null), null);
    assert.equal(installMessageHistory(null), null);
  } finally {
    globalThis.window = original;
  }

  const broken = { __CHEAT_STANDALONE__: true };
  Object.defineProperty(broken, "opener", {
    get() {
      throw new Error("opener closed");
    },
  });

  assert.equal(getGameWindow(broken), broken);

  const history = {
    installs: 0,
    install() {
      this.installs += 1;
    },
  };
  const target = { __CHEAT_MESSAGE_HISTORY__: history };

  assert.equal(installMessageHistory(target), history);
  assert.equal(history.installs, 1, "已安装的历史没有重新 install");
});

test("消息记录设置跨窗口变更后重新配置游戏窗口的历史实例", () => {
  const calls = [];
  const previous = testWindow.__CHEAT_MESSAGE_HISTORY__;
  const history = {
    configure(preferences) {
      calls.push(preferences);
    },
  };

  testWindow.__CHEAT_MESSAGE_HISTORY__ = history;

  try {
    testWindow.dispatchEvent(
      new CustomEvent("cheat:settings-changed", {
        detail: { kind: "message-log", source: "other-window" },
      }),
    );

    assert.equal(calls.length, 1);
    assert.equal(typeof calls[0], "object");
  } finally {
    if (previous === undefined) {
      delete testWindow.__CHEAT_MESSAGE_HISTORY__;
    } else {
      testWindow.__CHEAT_MESSAGE_HISTORY__ = previous;
    }
  }
});

test("消息记录设置同步失败时记录警告", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  const previous = testWindow.__CHEAT_MESSAGE_HISTORY__;
  testWindow.__CHEAT_MESSAGE_HISTORY__ = {
    configure() {
      throw new Error("configure boom");
    },
  };

  try {
    testWindow.dispatchEvent(
      new CustomEvent("cheat:settings-changed", {
        detail: { kind: "message-log", source: "other-window" },
      }),
    );

    assert.ok(
      warnings.some((entry) =>
        String(entry[0]).includes("同步消息记录设置失败"),
      ),
    );
  } finally {
    console.warn = originalWarn;

    if (previous === undefined) {
      delete testWindow.__CHEAT_MESSAGE_HISTORY__;
    } else {
      testWindow.__CHEAT_MESSAGE_HISTORY__ = previous;
    }
  }
});

test("installMessageHistory：安装一次并在目标窗口暴露历史", () => {
  class Game_Message {
    constructor() {
      this._texts = [];
    }

    add(text) {
      this._texts.push(text);
    }

    clear() {
      this._texts = [];
    }
  }

  const queue = new Game_Message();
  const target = {
    Game_Message,
    $gameMessage: queue,
    $dataActors: [],
    $gameActors: { _data: {} },
    $gameParty: { _actors: [] },
    $gameVariables: { value: () => "" },
    $dataSystem: { currencyUnit: "G" },
    $gameMap: { mapId: () => 0, displayName: () => "" },
    $dataMapInfos: [],
    $gameScreen: { maxPictures: () => 0, picture: () => null },
    addEventListener() {},
  };

  const history = installMessageHistory(target);

  assert.ok(history);
  assert.equal(target.__CHEAT_MESSAGE_HISTORY__, history);
  assert.equal(installMessageHistory(target), history);

  queue.add("Hello");
  assert.equal(history.list().length, 1);
  assert.equal(history.list()[0].text, "Hello");

  history.clear();
  assert.equal(history.list().length, 0);
});
