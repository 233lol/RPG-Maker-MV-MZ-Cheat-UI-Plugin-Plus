import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { SpeedCheat } from "../../cheat-engine/www/cheat/js/cheat/speed.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";

const originalSetInterval = globalThis.setInterval;
const originalClearInterval = globalThis.clearInterval;
const originalLocalStorage = globalThis.localStorage;
const originalWindow = globalThis.window;

let intervals;
let cleared;
let storage;

function installGame() {
  globalThis.$gamePlayer = {
    _moveSpeed: 4,
    _realMoveSpeed: 4,
    setMoveSpeed(speed) {
      this._moveSpeed = speed;
    },
  };
  globalThis.$gameParty = {};
  globalThis.$gameMap = {};
  globalThis.$gameSystem = {};
}

function captureAlerts() {
  const alerts = [];
  Alert.setHandler((level, msg) => alerts.push({ level, msg }));
  return alerts;
}

beforeEach(() => {
  intervals = [];
  cleared = [];
  storage = new Map();
  globalThis.window = {};
  globalThis.localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  globalThis.setInterval = (callback) => {
    intervals.push(callback);
    return intervals.length;
  };
  globalThis.clearInterval = (id) => cleared.push(id);
  SpeedCheat.fixed = undefined;
  SpeedCheat.forceFixed = false;
  SpeedCheat.forceTargetSpeed = 4;
  SpeedCheat.forcePatchInstalled = false;
  SpeedCheat.__forceOriginalUpdate = null;
});

afterEach(() => {
  globalThis.setInterval = originalSetInterval;
  globalThis.clearInterval = originalClearInterval;
  globalThis.localStorage = originalLocalStorage;
  globalThis.window = originalWindow;
  delete globalThis.$gamePlayer;
  delete globalThis.$gameParty;
  delete globalThis.$gameMap;
  delete globalThis.$gameSystem;
  delete globalThis.Game_Player;
  SpeedCheat.fixed = undefined;
  SpeedCheat.forceFixed = false;
  SpeedCheat.forcePatchInstalled = false;
  SpeedCheat.__forceOriginalUpdate = null;
  Alert.handler = null;
  Alert.pending = [];
});

test("SpeedCheat：固定速度定时器替换与清理", () => {
  assert.equal(SpeedCheat.isFixed(), false);

  SpeedCheat.setFixSpeedInterval(5);
  assert.equal(SpeedCheat.isFixed(), true);
  assert.equal(SpeedCheat.forceTargetSpeed, 5);
  assert.equal(intervals.length, 1);

  installGame();
  intervals[0]();
  assert.equal(globalThis.$gamePlayer._moveSpeed, 5);

  SpeedCheat.setFixSpeedInterval(7);
  assert.deepEqual(cleared, [1], "重新设置时先清理旧定时器");
  assert.equal(intervals.length, 2);

  SpeedCheat.removeFixSpeedInterval();
  assert.deepEqual(cleared, [1, 2]);
  assert.equal(SpeedCheat.isFixed(), false);

  SpeedCheat.removeFixSpeedInterval();
  assert.deepEqual(cleared, [1, 2], "没有定时器时不重复清理");
});

test("SpeedCheat：强力锁定补丁安装与还原", () => {
  assert.equal(
    SpeedCheat.applyForceSpeedPatch(6),
    false,
    "没有 Game_Player 时返回 false",
  );
  assert.equal(SpeedCheat.forceFixed, true);

  globalThis.Game_Player = class {
    update() {
      return "original";
    }
  };

  // 已有 update 方法：安装补丁
  const originalUpdate = globalThis.Game_Player.prototype.update;
  assert.equal(SpeedCheat.applyForceSpeedPatch(6), true);
  assert.equal(SpeedCheat.forcePatchInstalled, true);
  assert.equal(SpeedCheat.__forceOriginalUpdate, originalUpdate);
  assert.notEqual(globalThis.Game_Player.prototype.update, originalUpdate);

  const patched = globalThis.Game_Player.prototype.update;
  assert.equal(patched.__cheatForceSpeed, true);
  assert.equal(patched.call({}), "original");

  assert.equal(
    SpeedCheat.applyForceSpeedPatch(8),
    true,
    "重复安装直接复用补丁",
  );
  assert.equal(globalThis.Game_Player.prototype.update, patched);

  const player = { _moveSpeed: 1, _realMoveSpeed: 2 };
  globalThis.$gamePlayer = player;
  patched.call(player);
  assert.equal(player._moveSpeed, 8);
  assert.equal(player._realMoveSpeed, 8);

  patched.call({});
  assert.equal(player._moveSpeed, 8);

  SpeedCheat.disableForceSpeedPatch();
  assert.equal(SpeedCheat.forceFixed, false);
  assert.equal(SpeedCheat.forcePatchInstalled, false);
  assert.notEqual(globalThis.Game_Player.prototype.update, patched);
  assert.equal(globalThis.Game_Player.prototype.update(), "original");

  SpeedCheat.forcePatchInstalled = false;
  SpeedCheat.disableForceSpeedPatch();
});

test("SpeedCheat：Game_Player 缺少 update / 被其他插件替换时不回写", () => {
  globalThis.Game_Player = class {};
  assert.equal(SpeedCheat.applyForceSpeedPatch(4), false);

  globalThis.Game_Player = class {
    update() {}
  };
  SpeedCheat.applyForceSpeedPatch(4);
  const patched = globalThis.Game_Player.prototype.update;

  globalThis.Game_Player.prototype.update = function replaced() {};
  SpeedCheat.disableForceSpeedPatch();
  assert.equal(
    globalThis.Game_Player.prototype.update.name,
    "replaced",
    "其他插件的补丁保留",
  );

  SpeedCheat.forcePatchInstalled = true;
  SpeedCheat.__forceOriginalUpdate = null;
  globalThis.Game_Player.prototype.update = patched;
  SpeedCheat.disableForceSpeedPatch();
  assert.equal(globalThis.Game_Player.prototype.update, patched);
  assert.equal(SpeedCheat.forcePatchInstalled, false);
});

test("SpeedCheat.setForceFixed：关闭时移除补丁，开启时安装", () => {
  globalThis.Game_Player = class {
    update() {}
  };

  SpeedCheat.setForceFixed(false, 5);
  assert.equal(SpeedCheat.forceFixed, false);

  SpeedCheat.setForceFixed(true, 5);
  assert.equal(SpeedCheat.forceFixed, true);
  assert.equal(SpeedCheat.forcePatchInstalled, true);
  assert.equal(SpeedCheat.forceTargetSpeed, 5);
});

test("SpeedCheat.__setSpeed：玩家尚未出现时忽略，出现后补装补丁", () => {
  globalThis.$gamePlayer = null;
  assert.doesNotThrow(() => SpeedCheat.__setSpeed(3));

  globalThis.Game_Player = class {
    update() {}
  };
  installGame();
  let called = 0;
  const originalApply = SpeedCheat.applyForceSpeedPatch;
  SpeedCheat.applyForceSpeedPatch = () => {
    called++;
    return true;
  };

  try {
    SpeedCheat.__setSpeed(3);
    assert.equal(globalThis.$gamePlayer._moveSpeed, 3);
    assert.equal(called, 0);

    SpeedCheat.forceFixed = true;
    SpeedCheat.forcePatchInstalled = false;
    SpeedCheat.__setSpeed(4);
    assert.equal(called, 1);
  } finally {
    SpeedCheat.applyForceSpeedPatch = originalApply;
  }
});

test("SpeedCheat.setSpeed：未就绪时提示，已就绪时按固定标记分支", () => {
  const alerts = captureAlerts();
  SpeedCheat.setSpeed(5);
  assert.equal(alerts.at(-1).level, "warn");

  installGame();
  const calls = [];
  const originalInterval = SpeedCheat.setFixSpeedInterval;
  const originalRemove = SpeedCheat.removeFixSpeedInterval;
  const originalForce = SpeedCheat.setForceFixed;
  const originalDisable = SpeedCheat.disableForceSpeedPatch;
  SpeedCheat.setFixSpeedInterval = (speed) => calls.push(["fix", speed]);
  SpeedCheat.removeFixSpeedInterval = () => calls.push(["unfix"]);
  SpeedCheat.setForceFixed = (force, speed) =>
    calls.push(["force", force, speed]);
  SpeedCheat.disableForceSpeedPatch = () => calls.push(["disable"]);

  try {
    SpeedCheat.setSpeed(6, true, true);
    assert.deepEqual(calls, [
      ["fix", 6],
      ["force", true, 6],
    ]);
    assert.equal(globalThis.$gamePlayer._moveSpeed, 6);

    calls.length = 0;
    SpeedCheat.setSpeed(7, false);
    assert.deepEqual(calls, [["unfix"], ["disable"]]);
  } finally {
    SpeedCheat.setFixSpeedInterval = originalInterval;
    SpeedCheat.removeFixSpeedInterval = originalRemove;
    SpeedCheat.setForceFixed = originalForce;
    SpeedCheat.disableForceSpeedPatch = originalDisable;
  }
});

test("SpeedCheat：读写移动速度配置并过滤损坏值", () => {
  const calls = [];
  const originalInterval = SpeedCheat.setFixSpeedInterval;
  const originalApply = SpeedCheat.applyForceSpeedPatch;
  SpeedCheat.setFixSpeedInterval = (speed) => calls.push(["fix", speed]);
  SpeedCheat.applyForceSpeedPatch = (speed) => calls.push(["force", speed]);

  const writeRaw = (value) => {
    for (const key of storage.keys()) {
      if (key.endsWith(":data")) {
        storage.set(key, value);
        return;
      }
    }
  };

  try {
    SpeedCheat.__readSettings();
    assert.deepEqual(calls, []);

    SpeedCheat.__writeSettings(5, true, true);
    SpeedCheat.__readSettings();
    assert.deepEqual(calls, [
      ["fix", 5],
      ["force", 5],
    ]);

    calls.length = 0;
    SpeedCheat.__writeSettings(3, false, false);
    SpeedCheat.__readSettings();
    assert.deepEqual(calls, []);

    writeRaw("{bad");
    SpeedCheat.__readSettings();
    assert.deepEqual(calls, []);

    for (const value of [
      JSON.stringify({ speed: "5", fixed: true }),
      JSON.stringify({ speed: Infinity, fixed: true }),
      JSON.stringify({ speed: 0, fixed: true }),
      JSON.stringify({ speed: 11, fixed: true }),
    ]) {
      writeRaw(value);
      SpeedCheat.__readSettings();
    }
    assert.deepEqual(calls, []);
  } finally {
    SpeedCheat.setFixSpeedInterval = originalInterval;
    SpeedCheat.applyForceSpeedPatch = originalApply;
  }
});
