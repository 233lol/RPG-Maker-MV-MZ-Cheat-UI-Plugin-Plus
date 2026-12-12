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
