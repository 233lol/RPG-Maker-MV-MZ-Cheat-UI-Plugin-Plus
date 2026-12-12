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

const gameWindow = makeWindow();

globalThis.window = gameWindow;

const {
  hydrateEngineState,
  publishEngineState,
  registerEngineStateApplier,
  registerEngineStateProvider,
} = await import("../../cheat-engine/www/cheat/js/EngineStateSync.js");

after(() => {
  delete globalThis.window;
});

test("游戏窗口：provider 汇总为 getEngineState 快照", () => {
  registerEngineStateProvider("test-a", () => ({ oneHitKill: true }));
  registerEngineStateProvider("test-b", () => ({ mouseTeleport: true }));

  const state = gameWindow.__CHEAT_ENGINE_BRIDGE__.call("getEngineState");

  assert.equal(state.oneHitKill, true);
  assert.equal(state.mouseTeleport, true);
});

test("子窗口：从 opener 拉取快照并交给 applier", () => {
  const seen = [];

  registerEngineStateApplier("test-a", (state) => {
    seen.push(state);
  });

  gameWindow.__CHEAT_STANDALONE__ = true;
  gameWindow.opener = {
    __CHEAT_ENGINE_BRIDGE__: {
      call(name) {
        return name === "getEngineState"
          ? { oneHitKill: true, disableRandomEncounter: true }
          : undefined;
      },
    },
  };

  try {
    hydrateEngineState();

    assert.equal(seen.length, 1);
    assert.equal(seen[0].oneHitKill, true);
    assert.equal(seen[0].disableRandomEncounter, true);

    // 子窗口自己发布状态只转发给 opener，不会循环 hydrate 自己
    seen.length = 0;
    publishEngineState();
    assert.equal(seen.length, 0);
  } finally {
    gameWindow.__CHEAT_STANDALONE__ = false;
    delete gameWindow.opener;
  }
});

test("provider / applier 抛错时记录警告并继续执行其它项", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  try {
    registerEngineStateProvider("test-throws", () => {
      throw new Error("provider boom");
    });
    registerEngineStateProvider("test-ok", () => ({ mouseTeleport: true }));
    registerEngineStateApplier("test-throws", () => {
      throw new Error("applier boom");
    });

    const state = gameWindow.__CHEAT_ENGINE_BRIDGE__.call("getEngineState");
    assert.equal(state.mouseTeleport, true);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("收集引擎状态失败")),
    );

    gameWindow.__CHEAT_STANDALONE__ = true;
    gameWindow.opener = {
      __CHEAT_ENGINE_BRIDGE__: {
        call() {
          return { oneHitKill: false };
        },
      },
    };

    hydrateEngineState();
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("应用引擎状态失败")),
    );
    assert.deepEqual(gameWindow.__CHEAT_ENGINE_STATE__, { oneHitKill: false });
  } finally {
    gameWindow.__CHEAT_STANDALONE__ = false;
    delete gameWindow.opener;
    delete gameWindow.__CHEAT_ENGINE_STATE__;
    console.warn = originalWarn;
  }
});

test("子窗口忽略 provider 注册；非子窗口 hydrate 不访问桥", () => {
  gameWindow.__CHEAT_STANDALONE__ = true;

  try {
    registerEngineStateProvider("test-child", () => ({ childOnly: true }));
    assert.equal(
      gameWindow.__CHEAT_ENGINE_BRIDGE__.call("getEngineState").childOnly,
      undefined,
      "子窗口不应注册 provider",
    );
  } finally {
    gameWindow.__CHEAT_STANDALONE__ = false;
  }

  // 游戏窗口直接 hydrate 不会读取 opener
  const before = gameWindow.__CHEAT_ENGINE_STATE__;
  hydrateEngineState();
  assert.equal(gameWindow.__CHEAT_ENGINE_STATE__, before);
});

test("响应 engine-state 广播时重新 hydrate", () => {
  const seen = [];
  registerEngineStateApplier("test-broadcast", (state) => {
    seen.push(state);
  });

  gameWindow.__CHEAT_STANDALONE__ = true;
  gameWindow.opener = {
    __CHEAT_ENGINE_BRIDGE__: {
      call() {
        return { mouseTeleport: true };
      },
    },
  };

  try {
    gameWindow.dispatchEvent(
      new CustomEvent("cheat:settings-changed", {
        detail: { kind: "engine-state", source: "game-window" },
      }),
    );

    assert.equal(seen.length, 1);
    assert.equal(seen[0].mouseTeleport, true);
  } finally {
    gameWindow.__CHEAT_STANDALONE__ = false;
    delete gameWindow.opener;
    delete gameWindow.__CHEAT_ENGINE_STATE__;
  }
});

test("hydrate 遇到 null 快照或非法 applier 时安全返回", () => {
  gameWindow.__CHEAT_STANDALONE__ = true;
  gameWindow.opener = {
    __CHEAT_ENGINE_BRIDGE__: {
      call() {
        return null;
      },
    },
  };

  try {
    registerEngineStateApplier("test-invalid", null);
    assert.doesNotThrow(() => hydrateEngineState());
  } finally {
    gameWindow.__CHEAT_STANDALONE__ = false;
    delete gameWindow.opener;
  }
});
