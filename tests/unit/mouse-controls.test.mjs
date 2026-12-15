import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  initializeMouseControls,
  isMouseControlsEnabled,
  setMouseControlsEnabled,
  stopMouseControls,
} from "../../cheat-engine/www/cheat/js/MouseControls.js";

function makeGame() {
  const touchInput = {
    _mousePressed: true,
    _screenPressed: false,
    _triggered: true,
    _pressedTime: 20,
    _cancelled: false,
    _moved: false,
    _released: false,
    _wheelX: 3,
    _wheelY: 4,
    keyRepeatWait: 24,
    keyRepeatInterval: 6,
    x: 100,
    y: 80,
    isPressed: () => false,
    isTriggered: () => false,
    isRepeated: () => false,
    isLongPressed: () => false,
    isCancelled: () => false,
    isMoved: () => false,
    isReleased: () => false,
  };

  const original = {
    updateDestination() {},
    processMapTouch() {},
    onMapTouch() {},
  };
  const sceneMap = { prototype: { ...original } };
  const destinations = [];
  const game = {
    TouchInput: touchInput,
    Scene_Map: sceneMap,
    $gamePlayer: { canMove: () => true },
    $gameTemp: {
      setDestination(x, y) {
        destinations.push([x, y]);
      },
      clearDestination() {},
    },
    $gameMap: {
      canvasToMapX: (x) => Math.floor(x / 48),
      canvasToMapY: (y) => Math.floor(y / 48),
    },
  };

  return { game, touchInput, sceneMap, original, destinations };
}

beforeEach(() => {
  setMouseControlsEnabled(false);
});

afterEach(() => {
  stopMouseControls();
  delete globalThis.window;
});

test("MouseControls：开启后恢复鼠标查询与地图点击移动", () => {
  const { game, touchInput, sceneMap, original, destinations } = makeGame();
  globalThis.window = game;

  assert.equal(setMouseControlsEnabled(true), true);
  assert.equal(isMouseControlsEnabled(), true);

  assert.equal(touchInput.isPressed(), true);
  assert.equal(touchInput.isTriggered(), true);
  assert.equal(touchInput.wheelX, 3);
  assert.equal(touchInput.wheelY, 4);

  assert.notEqual(sceneMap.prototype.onMapTouch, original.onMapTouch);

  sceneMap.prototype.processMapTouch.call(sceneMap.prototype);
  sceneMap.prototype.onMapTouch.call({});
  assert.deepEqual(destinations, [
    [2, 1],
    [2, 1],
  ]);

  setMouseControlsEnabled(false);
  assert.notEqual(touchInput.isPressed, undefined);
  assert.equal(sceneMap.prototype.onMapTouch, original.onMapTouch);

  // 重复开启 / 关闭不会丢失原始方法
  setMouseControlsEnabled(true);
  setMouseControlsEnabled(true);
  setMouseControlsEnabled(false);
  setMouseControlsEnabled(false);
  assert.equal(sceneMap.prototype.onMapTouch, original.onMapTouch);
});

test("MouseControls：关闭状态不会修改游戏对象", () => {
  const { game, touchInput, sceneMap, original } = makeGame();
  globalThis.window = game;

  setMouseControlsEnabled(false);
  assert.equal(touchInput.isPressed(), false);
  assert.equal(sceneMap.prototype.onMapTouch, original.onMapTouch);
});

test("MouseControls：缺少 TouchInput / Scene_Map 时安全返回", () => {
  globalThis.window = {};

  assert.doesNotThrow(() => initializeMouseControls());
  assert.doesNotThrow(() => setMouseControlsEnabled(true));
  assert.doesNotThrow(() => setMouseControlsEnabled(false));
  assert.doesNotThrow(() => stopMouseControls());
});

test("MouseControls：地图不可点击 / 缺少地图对象时清理目标", () => {
  const { game, sceneMap } = makeGame();
  const cleared = [];
  game.$gameTemp.clearDestination = () => cleared.push(1);
  game.$gamePlayer.canMove = () => false;
  globalThis.window = game;

  setMouseControlsEnabled(true);
  sceneMap.prototype.updateDestination.call({
    isActive: () => true,
    processMapTouch: sceneMap.prototype.processMapTouch,
    onMapTouch: sceneMap.prototype.onMapTouch,
  });
  assert.deepEqual(cleared, [1]);

  game.$gamePlayer.canMove = () => true;
  sceneMap.prototype.updateDestination.call({
    isActive: () => true,
    processMapTouch: sceneMap.prototype.processMapTouch,
    onMapTouch: sceneMap.prototype.onMapTouch,
  });

  sceneMap.prototype.onMapTouch.call({});
  assert.equal(cleared.length, 1, "正常点击不会清理目标");

  game.TouchInput = null;
  assert.doesNotThrow(() => sceneMap.prototype.onMapTouch.call({}));
  game.TouchInput = { x: 0, y: 0 };
  game.$gameMap = null;
  assert.doesNotThrow(() => sceneMap.prototype.onMapTouch.call({}));

  game.TouchInput = {
    isTriggered: () => true,
    isPressed: () => false,
  };
  const holder = { _touchCount: 2 };
  sceneMap.prototype.processMapTouch.call(holder);
  assert.equal(holder._touchCount, 0);

  game.TouchInput = {
    isTriggered: () => false,
    isPressed: () => false,
  };
  const held = { _touchCount: 0 };
  sceneMap.prototype.processMapTouch.call(held);
  assert.equal(held._touchCount, 0);

  game.TouchInput = {
    isTriggered: () => false,
    isPressed: () => true,
  };
  const repeated = {
    _touchCount: 14,
    onMapTouch: sceneMap.prototype.onMapTouch,
  };
  sceneMap.prototype.processMapTouch.call(repeated);
  assert.equal(repeated._touchCount, 15);

  game.$gameMap = { canvasToMapX: () => 1 };
  game.TouchInput = { x: 1, y: 1 };
  assert.doesNotThrow(() => sceneMap.prototype.onMapTouch.call({}));
});

test("MouseControls：opener 访问失败时回退当前窗口", () => {
  const { touchInput } = makeGame();
  const target = { __CHEAT_STANDALONE__: true };

  Object.defineProperty(target, "opener", {
    get() {
      throw new Error("cross-origin");
    },
  });
  globalThis.window = target;

  try {
    setMouseControlsEnabled(true);
    assert.equal(typeof touchInput.isPressed, "function");
  } catch (error) {
    assert.fail(error);
  }
});

test("MouseControls：独立窗口通过 EngineBridge 委托给游戏窗口", () => {
  const { game, touchInput } = makeGame();
  const bridgeCalls = [];

  game.__CHEAT_ENGINE_BRIDGE__ = {
    call(name, ...args) {
      bridgeCalls.push([name, ...args]);
    },
  };
  globalThis.window = { __CHEAT_STANDALONE__: true, opener: game };

  assert.equal(setMouseControlsEnabled(true), true);
  assert.deepEqual(bridgeCalls, [["setMouseControls", true]]);
  // 子窗口不直接改写游戏窗口的 TouchInput 原型。
  assert.equal(touchInput.isPressed(), false);
});

test("MouseControls：替换后的重复、长按、取消、移动与释放查询", () => {
  const { game, touchInput } = makeGame();
  globalThis.window = game;

  try {
    setMouseControlsEnabled(true);

    touchInput._mousePressed = true;
    touchInput._triggered = false;
    touchInput._pressedTime = 25;
    assert.equal(touchInput.isRepeated(), false);
    assert.equal(touchInput.isLongPressed(), true);

    touchInput._pressedTime = 24;
    assert.equal(touchInput.isRepeated(), true);

    touchInput._triggered = true;
    touchInput._pressedTime = 1;
    assert.equal(touchInput.isRepeated(), true);
    assert.equal(touchInput.isLongPressed(), false);

    touchInput._mousePressed = false;
    touchInput._screenPressed = false;
    touchInput._triggered = false;
    assert.equal(touchInput.isPressed(), false);
    assert.equal(touchInput.isRepeated(), false);
    assert.equal(touchInput.isLongPressed(), false);

    touchInput._cancelled = true;
    touchInput._moved = true;
    touchInput._released = true;
    assert.equal(touchInput.isCancelled(), true);
    assert.equal(touchInput.isMoved(), true);
    assert.equal(touchInput.isReleased(), true);

    touchInput._cancelled = false;
    touchInput._moved = false;
    touchInput._released = false;
    assert.equal(touchInput.isCancelled(), false);
    assert.equal(touchInput.isMoved(), false);
    assert.equal(touchInput.isReleased(), false);
  } finally {
    setMouseControlsEnabled(false);
  }
});
