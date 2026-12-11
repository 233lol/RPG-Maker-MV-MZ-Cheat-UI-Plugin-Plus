import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  boostRate,
  initializeHoldSpeedBoost,
  isHoldSpeedBoostEnabled,
  setHoldSpeedBoostEnabled,
  stopHoldSpeedBoost,
} from "../../cheat-engine/www/cheat/js/HoldSpeedBoost.js";
import { GameSpeedCheat } from "../../cheat-engine/www/cheat/js/cheat/game-speed.js";

function installDocument() {
  const listeners = new Map();

  const documentMock = {
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
  };

  const windowListeners = new Map();

  globalThis.document = documentMock;
  globalThis.window = {
    addEventListener(type, handler) {
      windowListeners.set(type, handler);
    },
    removeEventListener(type) {
      windowListeners.delete(type);
    },
    setTimeout,
    clearTimeout,
  };
  globalThis.SetTimeout = setTimeout;

  return { listeners, windowListeners };
}

function uninstallDocument() {
  stopHoldSpeedBoost();
  delete globalThis.document;
  delete globalThis.window;
}

const originalSetGameSpeed = GameSpeedCheat.setGameSpeed;
const originalGetRate = GameSpeedCheat.getRate;
const originalGetSceneOption = GameSpeedCheat.getSceneOption;

beforeEach(() => {
  GameSpeedCheat.rate = 1;
  GameSpeedCheat.sceneOption = GameSpeedCheat.sceneOptions().all;
  GameSpeedCheat.setGameSpeed = () => {};
});

afterEach(() => {
  uninstallDocument();
  GameSpeedCheat.rate = undefined;
  GameSpeedCheat.sceneOption = undefined;
  GameSpeedCheat.setGameSpeed = originalSetGameSpeed;
  GameSpeedCheat.getRate = originalGetRate;
  GameSpeedCheat.getSceneOption = originalGetSceneOption;
});

test("boostRate：至少提升到 2x，已经更快时保持原倍率", () => {
  assert.equal(boostRate(0.5), 2);
  assert.equal(boostRate(1), 2);
  assert.equal(boostRate(2), 2);
  assert.equal(boostRate(5), 5);
  assert.equal(boostRate(0), 2);
  assert.equal(boostRate(-1), 2);
  assert.equal(boostRate(Number.NaN), 2);
});

test("setHoldSpeedBoostEnabled：读写开关且不影响游戏数据", () => {
  assert.equal(isHoldSpeedBoostEnabled(), true);
  assert.equal(setHoldSpeedBoostEnabled(false), false);
  assert.equal(isHoldSpeedBoostEnabled(), false);
  assert.equal(setHoldSpeedBoostEnabled(true), true);
  assert.equal(isHoldSpeedBoostEnabled(), true);

  assert.doesNotThrow(() => initializeHoldSpeedBoost());
  assert.doesNotThrow(() => setHoldSpeedBoostEnabled(false));
  assert.doesNotThrow(() => initializeHoldSpeedBoost());
});

test("按住左 Ctrl 延迟后加速，松开恢复原倍率", async () => {
  const { listeners } = installDocument();
  const applied = [];
  const sceneOption = GameSpeedCheat.sceneOptions().all;

  GameSpeedCheat.getRate = () => 1;
  GameSpeedCheat.getSceneOption = () => sceneOption;
  GameSpeedCheat.setGameSpeed = (rate, option) => {
    applied.push([rate, option]);
  };

  setHoldSpeedBoostEnabled(true);
  initializeHoldSpeedBoost();

  listeners.get("keydown")({
    key: "Control",
    location: 1,
    target: { closest: () => null },
  });

  await new Promise((resolve) => setTimeout(resolve, 240));
  assert.deepEqual(applied, [[2, sceneOption]]);

  listeners.get("keyup")({ key: "Control" });
  assert.deepEqual(applied, [
    [2, sceneOption],
    [1, sceneOption],
  ]);
});

test("快速点按 / 右 Ctrl / 输入框内的 Ctrl 不触发加速", async () => {
  const { listeners } = installDocument();
  const applied = [];

  GameSpeedCheat.getRate = () => 1;
  GameSpeedCheat.getSceneOption = () => undefined;
  GameSpeedCheat.setGameSpeed = (...args) => applied.push(args);

  setHoldSpeedBoostEnabled(true);
  initializeHoldSpeedBoost();

  listeners.get("keydown")({
    key: "Control",
    location: 2,
    target: { closest: () => null },
  });
  listeners.get("keydown")({
    key: "Control",
    location: 1,
    target: { closest: () => ({}) },
  });
  listeners.get("keydown")({
    key: "Shift",
    location: 1,
    target: { closest: () => null },
  });

  await new Promise((resolve) => setTimeout(resolve, 240));
  assert.deepEqual(applied, []);

  listeners.get("keydown")({
    key: "Control",
    location: 1,
    target: { closest: () => null },
  });
  listeners.get("keyup")({ key: "Control" });

  await new Promise((resolve) => setTimeout(resolve, 240));
  assert.deepEqual(applied, []);
});

test("窗口失焦与关闭开关会恢复加速", async () => {
  const { listeners, windowListeners } = installDocument();
  const applied = [];

  GameSpeedCheat.getRate = () => 1;
  GameSpeedCheat.getSceneOption = () => undefined;
  GameSpeedCheat.setGameSpeed = (...args) => applied.push(args);

  setHoldSpeedBoostEnabled(true);
  initializeHoldSpeedBoost();

  listeners.get("keydown")({
    key: "Control",
    location: 1,
    target: { closest: () => null },
  });
  await new Promise((resolve) => setTimeout(resolve, 240));
  assert.equal(applied.length, 1);

  windowListeners.get("blur")();
  assert.equal(applied.length, 2);

  listeners.get("keydown")({
    key: "Control",
    location: 1,
    target: { closest: () => null },
  });
  await new Promise((resolve) => setTimeout(resolve, 240));
  assert.equal(applied.length, 3);

  setHoldSpeedBoostEnabled(false);
  assert.equal(applied.length, 4);
  assert.equal(windowListeners.has("blur"), false);
});

test("没有 document 时初始化 / 关闭都安全返回", () => {
  assert.doesNotThrow(() => initializeHoldSpeedBoost());
  assert.doesNotThrow(() => setHoldSpeedBoostEnabled(false));
  assert.doesNotThrow(() => initializeHoldSpeedBoost());
});

test("HoldSpeedBoost：边界按键与重复按下不会卡住加速", async () => {
  const { listeners } = installDocument();
  const applied = [];

  GameSpeedCheat.getRate = () => 1;
  GameSpeedCheat.getSceneOption = () => undefined;
  GameSpeedCheat.setGameSpeed = (...args) => applied.push(args);

  setHoldSpeedBoostEnabled(true);
  initializeHoldSpeedBoost();

  // 松开未按下的 Ctrl / 其他按键都安全返回
  listeners.get("keyup")({ key: "Shift" });
  listeners.get("keyup")({ key: "Control" });
  assert.deepEqual(applied, []);

  // closest 抛错时按“非输入框”处理
  listeners.get("keydown")({
    key: "Control",
    target: {
      closest() {
        throw new Error("boom");
      },
    },
  });
  // location 缺失也接受；重复按下不应创建第二个定时器
  listeners.get("keydown")({ key: "Control" });
  listeners.get("keydown")({ key: "Control" });

  await new Promise((resolve) => setTimeout(resolve, 240));
  assert.equal(applied.length, 1);

  // 已加速时再次按下不会覆盖 baseline
  listeners.get("keydown")({ key: "Control" });
  await new Promise((resolve) => setTimeout(resolve, 240));
  assert.equal(applied.length, 1);

  listeners.get("keyup")({ key: "Control" });
  assert.equal(applied.length, 2);
});
