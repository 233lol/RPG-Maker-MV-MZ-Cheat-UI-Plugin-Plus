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

const windowMock = makeWindow();

globalThis.window = windowMock;

const { GameSpeedCheat, subscribeGameSpeed } =
  await import("../../cheat-engine/www/cheat/js/cheat/game-speed.js");

const originalApplyEffective = GameSpeedCheat.applyEffective;
const originalRate = GameSpeedCheat.rate;
const originalSceneOption = GameSpeedCheat.sceneOption;

GameSpeedCheat.applyEffective = () => {};

after(() => {
  GameSpeedCheat.applyEffective = originalApplyEffective;
  GameSpeedCheat.rate = originalRate;
  GameSpeedCheat.sceneOption = originalSceneOption;
  delete globalThis.window;
});

test("另一个窗口修改倍速后通知本地订阅者", () => {
  GameSpeedCheat.rate = 3;
  GameSpeedCheat.sceneOption = GameSpeedCheat.sceneOptions().battle;

  const seen = [];
  const unsubscribe = subscribeGameSpeed((rate, sceneKey) =>
    seen.push([rate, sceneKey]),
  );

  try {
    windowMock.dispatchEvent(
      new CustomEvent("cheat:settings-changed", {
        detail: { kind: "game-speed", source: "another-window" },
      }),
    );

    assert.deepEqual(seen, [[3, "battle"]]);
  } finally {
    unsubscribe();
  }
});

test("setGameSpeed 更新基础倍速并保持场景选项", () => {
  GameSpeedCheat.rate = 1;
  GameSpeedCheat.sceneOption = GameSpeedCheat.sceneOptions().all;

  GameSpeedCheat.setGameSpeed(2.5, GameSpeedCheat.sceneOptions().all);

  assert.equal(GameSpeedCheat.getRate(), 2.5);
  assert.equal(GameSpeedCheat.sceneOptionKey(), "all");
});
