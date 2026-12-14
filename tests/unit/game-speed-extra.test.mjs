import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

const listeners = new Map();

const windowMock = {
  __CHEAT_STANDALONE__: false,
  opener: null,
  addEventListener(type, handler) {
    const list = listeners.get(type) || [];
    list.push(handler);
    listeners.set(type, list);
  },
  removeEventListener(type, handler) {
    listeners.set(
      type,
      (listeners.get(type) || []).filter((item) => item !== handler),
    );
  },
  dispatchEvent(event) {
    for (const handler of listeners.get(event.type) || []) {
      handler(event);
    }

    return true;
  },
};

const originalLocalStorage = globalThis.localStorage;
const originalSceneManager = globalThis.SceneManager;
const originalSceneBattle = globalThis.Scene_Battle;

globalThis.window = windowMock;

const { GameSpeedCheat, subscribeGameSpeed } =
  await import("../../cheat-engine/www/cheat/js/cheat/game-speed.js");

let storage;

beforeEach(() => {
  storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };

  globalThis.SceneManager = {
    _scene: null,
    updateScene() {},
    updateInputData() {},
    changeScene() {},
  };
  globalThis.Scene_Battle = class Scene_Battle {};
  GameSpeedCheat.overrides = undefined;
  GameSpeedCheat.rate = undefined;
  GameSpeedCheat.sceneOption = undefined;
  GameSpeedCheat.isApplied = false;
  GameSpeedCheat.origin_SceneManager_updateScene = undefined;
});

afterEach(() => {
  windowMock.__CHEAT_STANDALONE__ = false;
  windowMock.opener = null;
  GameSpeedCheat.removeApplied();
  GameSpeedCheat.overrides = undefined;
  GameSpeedCheat.rate = undefined;
  GameSpeedCheat.sceneOption = undefined;
  GameSpeedCheat.isApplied = false;
  GameSpeedCheat.origin_SceneManager_updateScene = undefined;

  globalThis.localStorage = originalLocalStorage;
  globalThis.SceneManager = originalSceneManager;
  globalThis.Scene_Battle = originalSceneBattle;
});

test("GameSpeedCheat：订阅游戏倍速并忽略非函数监听器", () => {
  const seen = [];
  const noop = subscribeGameSpeed(null);
  assert.equal(typeof noop, "function");
  noop();

  GameSpeedCheat.rate = 3;
  GameSpeedCheat.sceneOption = GameSpeedCheat.sceneOptions().battle;

  const unsubscribe = subscribeGameSpeed((rate, sceneKey) =>
    seen.push([rate, sceneKey]),
  );

  windowMock.dispatchEvent(
    new CustomEvent("cheat:settings-changed", {
      detail: { kind: "game-speed", source: "another-window" },
    }),
  );

  assert.deepEqual(seen, [[3, "battle"]]);

  unsubscribe();
  windowMock.dispatchEvent(
    new CustomEvent("cheat:settings-changed", {
      detail: { kind: "game-speed", source: "another-window" },
    }),
  );
  assert.deepEqual(seen, [[3, "battle"]]);
});

test("GameSpeedCheat：监听器抛错时只记录警告", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  const unsubscribe = subscribeGameSpeed(() => {
    throw new Error("listener failed");
  });

  try {
    GameSpeedCheat.rate = 1;
    windowMock.dispatchEvent(
      new CustomEvent("cheat:settings-changed", {
        detail: { kind: "game-speed", source: "another-window" },
      }),
    );

    assert.equal(warnings.length, 1);
  } finally {
    unsubscribe();
    console.warn = originalWarn;
  }
});

test("GameSpeedCheat：场景选项与键名", () => {
  const options = GameSpeedCheat.sceneOptions();
  assert.equal(GameSpeedCheat.sceneOptions(), options);
  assert.equal(options.all(), true);

  globalThis.SceneManager._scene = new globalThis.Scene_Battle();
  assert.equal(options.battle(), true);
  globalThis.SceneManager._scene = {};
  assert.equal(options.battle(), false);

  assert.equal(GameSpeedCheat.sceneOptionKey(options.battle), "battle");
  assert.equal(GameSpeedCheat.sceneOptionKey(options.all), "all");
  assert.equal(GameSpeedCheat.sceneOptionKey("other"), "all");

  assert.equal(GameSpeedCheat.normalizeRate(2.5), 2.5);
  assert.equal(GameSpeedCheat.normalizeRate(0), 1);
  assert.equal(GameSpeedCheat.normalizeRate(-2), 1);
  assert.equal(GameSpeedCheat.normalizeRate("x"), 1);
  assert.equal(GameSpeedCheat.normalizeRate(Infinity), 1);

  assert.equal(
    GameSpeedCheat.normalizeSceneOption(options.battle),
    options.battle,
  );
  assert.equal(GameSpeedCheat.normalizeSceneOption("x"), options.all);
});

test("GameSpeedCheat：临时覆盖按 owner 栈式生效", () => {
  const applied = [];
  const originalApplyEffective = GameSpeedCheat.applyEffective;
  GameSpeedCheat.applyEffective = () =>
    applied.push(GameSpeedCheat.peekOverride());

  try {
    GameSpeedCheat.rate = 1;

    assert.equal(GameSpeedCheat.peekOverride(), null);

    GameSpeedCheat.pushOverride("", 3, null);
    GameSpeedCheat.pushOverride(null, 3, null);
    assert.equal(applied.length, 0);

    const all = GameSpeedCheat.sceneOptions().all;
    GameSpeedCheat.pushOverride("hold", 2, null);
    assert.deepEqual(GameSpeedCheat.peekOverride(), {
      rate: 2,
      sceneOption: all,
    });
    assert.equal(applied.length, 1);

    GameSpeedCheat.pushOverride("skip", 4, null);
    assert.equal(GameSpeedCheat.peekOverride().rate, 4);
    assert.equal(GameSpeedCheat.getEffectiveRate(), 4);

    GameSpeedCheat.popOverride("missing");
    assert.equal(applied.length, 2, "未命中的 key 不重新应用");

    GameSpeedCheat.popOverride("skip");
    assert.equal(GameSpeedCheat.peekOverride().rate, 2);
    assert.equal(GameSpeedCheat.getEffectiveRate(), 2);

    GameSpeedCheat.popOverride("hold");
    assert.equal(GameSpeedCheat.peekOverride(), null);
    assert.equal(GameSpeedCheat.getEffectiveRate(), 1);
  } finally {
    GameSpeedCheat.applyEffective = originalApplyEffective;
  }
});

test("GameSpeedCheat：子窗口通过引擎桥读写倍速与覆盖", () => {
  const calls = [];
  let state = { rate: 3, effectiveRate: 5, sceneKey: "battle" };

  windowMock.__CHEAT_STANDALONE__ = true;
  windowMock.opener = {
    __CHEAT_ENGINE_BRIDGE__: {
      call(name, ...args) {
        calls.push([name, ...args]);

        if (name === "getGameSpeed") {
          return state;
        }

        return undefined;
      },
    },
  };

  try {
    assert.equal(GameSpeedCheat.getRate(), 3);
    assert.equal(GameSpeedCheat.getEffectiveRate(), 5);
    assert.equal(
      GameSpeedCheat.getSceneOption(),
      GameSpeedCheat.sceneOptions().battle,
    );

    state = { rate: 0, effectiveRate: "x", sceneKey: "map" };
    assert.equal(GameSpeedCheat.getRate(), 1);
    assert.equal(GameSpeedCheat.getEffectiveRate(), 1);
    assert.equal(
      GameSpeedCheat.getSceneOption(),
      GameSpeedCheat.sceneOptions().all,
    );

    state = {};
    assert.equal(GameSpeedCheat.getRate(), 1);

    GameSpeedCheat.pushOverride(
      "hold",
      2,
      GameSpeedCheat.sceneOptions().battle,
    );
    GameSpeedCheat.popOverride("hold");
    GameSpeedCheat.setGameSpeed(3, GameSpeedCheat.sceneOptions().battle);

    const forwarded = calls.filter(([name]) => name !== "getGameSpeed");
    assert.deepEqual(forwarded.slice(0, 2), [
      ["pushGameSpeedOverride", "hold", 2, "battle"],
      ["popGameSpeedOverride", "hold"],
    ]);
    assert.deepEqual(forwarded.at(-1), ["setGameSpeed", 3, "battle"]);
  } finally {
    windowMock.__CHEAT_STANDALONE__ = false;
    windowMock.opener = null;
  }
});

test("GameSpeedCheat：setGameSpeed 保存基础倍速并通知", () => {
  const applied = [];
  const originalApplyEffective = GameSpeedCheat.applyEffective;
  GameSpeedCheat.applyEffective = () => applied.push(true);

  try {
    const all = GameSpeedCheat.sceneOptions().all;
    GameSpeedCheat.setGameSpeed("bad", "not-a-function");

    assert.equal(GameSpeedCheat.getRate(), 1);
    assert.equal(GameSpeedCheat.sceneOption, all);
    assert.equal(applied.length, 1);
  } finally {
    GameSpeedCheat.applyEffective = originalApplyEffective;
  }
});

test("GameSpeedCheat：applySetting 包装 updateScene 并处理战斗场景", () => {
  const originalUpdate = globalThis.SceneManager.updateScene;
  let originals = 0;
  let inputData = 0;
  let changes = 0;

  globalThis.SceneManager.updateScene = () => {
    originals++;
  };
  globalThis.SceneManager.updateInputData = () => {
    inputData++;
  };
  globalThis.SceneManager.changeScene = () => {
    changes++;
  };

  try {
    const all = GameSpeedCheat.sceneOptions().all;
    const battle = GameSpeedCheat.sceneOptions().battle;
    const wrapped = globalThis.SceneManager.updateScene;

    GameSpeedCheat.applySetting(2.5, all);
    assert.equal(GameSpeedCheat.isApplied, true);

    const fn = globalThis.SceneManager.updateScene;
    fn.call({});
    assert.equal(originals, 2);
    assert.equal(inputData, 1);
    assert.equal(changes, 1);

    fn.call({});
    assert.equal(originals, 5);
    assert.equal(inputData, 3);
    assert.equal(changes, 3);

    globalThis.SceneManager._scene = {};
    GameSpeedCheat.applySetting(2, battle);
    globalThis.SceneManager.updateScene.call({});
    assert.equal(originals, 6, "战斗场景外只执行原始帧");

    globalThis.SceneManager._scene = new globalThis.Scene_Battle();
    GameSpeedCheat.applySetting(1, battle);
    assert.equal(GameSpeedCheat.isApplied, false, "倍速 1 不包装");

    GameSpeedCheat.applySetting(0, all);
    assert.equal(GameSpeedCheat.isApplied, false, "非法倍速按 1 处理");

    GameSpeedCheat.isApplied = false;
    GameSpeedCheat.removeApplied();
    assert.equal(globalThis.SceneManager.updateScene, wrapped);
  } finally {
    globalThis.SceneManager.updateScene = originalUpdate;
  }
});

test("GameSpeedCheat：读写倍速配置并过滤损坏值", () => {
  const all = GameSpeedCheat.sceneOptions().all;
  const battle = GameSpeedCheat.sceneOptions().battle;
  const saved = [];
  const originalSetGameSpeed = GameSpeedCheat.setGameSpeed;
  GameSpeedCheat.setGameSpeed = (rate, sceneOption) =>
    saved.push([rate, sceneOption]);

  const writeRaw = (value) => {
    for (const key of storage.keys()) {
      if (key.endsWith(":data")) {
        storage.set(key, value);
        return;
      }
    }
  };

  try {
    GameSpeedCheat.__readSettings();
    assert.deepEqual(saved, [], "没有配置时保持默认");

    GameSpeedCheat.__writeSettings(4, battle);
    GameSpeedCheat.__readSettings();
    assert.deepEqual(saved, [[4, battle]]);

    writeRaw("{bad");
    GameSpeedCheat.__writeSettings(3, all);
    writeRaw("{bad");
    GameSpeedCheat.__readSettings();
    assert.equal(saved.length, 1);

    for (const value of [
      JSON.stringify({ rate: "3", sceneOption: "all" }),
      JSON.stringify({ rate: Infinity, sceneOption: "all" }),
      JSON.stringify({ rate: 0, sceneOption: "all" }),
      JSON.stringify({ rate: 11, sceneOption: "all" }),
    ]) {
      writeRaw(value);
      GameSpeedCheat.__readSettings();
    }
    assert.equal(saved.length, 1, "非法 rate 不应用");

    writeRaw(JSON.stringify({ rate: 2, sceneOption: "__proto__" }));
    GameSpeedCheat.__readSettings();
    assert.deepEqual(saved.at(-1), [2, all]);

    writeRaw(JSON.stringify({ rate: 5, sceneOption: "battle" }));
    GameSpeedCheat.__readSettings();
    assert.deepEqual(saved.at(-1), [5, battle]);
  } finally {
    GameSpeedCheat.setGameSpeed = originalSetGameSpeed;
  }
});
