import test, { after } from "node:test";
import assert from "node:assert/strict";

const originalSetInterval = globalThis.setInterval;
const originalClearInterval = globalThis.clearInterval;
const originalWarn = console.warn;
const intervals = new Map();
let nextTimerId = 1;

globalThis.setInterval = (fn, ms) => {
  const id = nextTimerId++;
  intervals.set(id, { fn, ms });
  return id;
};
globalThis.clearInterval = (id) => {
  intervals.delete(id);
};
globalThis.window = {};

const { SpeedCheat } =
  await import("../../cheat-engine/www/cheat/js/cheat/speed.js");
const { GameSpeedCheat } =
  await import("../../cheat-engine/www/cheat/js/cheat/game-speed.js");

const warnings = [];
console.warn = (...args) => warnings.push(args);

let speedAttempts = 0;
SpeedCheat.__readSettings = () => {
  speedAttempts += 1;

  if (speedAttempts === 1) {
    throw new Error("speed read failed");
  }
};
GameSpeedCheat.__readSettings = () => {
  throw new Error("game speed read failed");
};

await import("../../cheat-engine/www/cheat/js/cheat/init.js");

after(() => {
  globalThis.setInterval = originalSetInterval;
  globalThis.clearInterval = originalClearInterval;
  console.warn = originalWarn;
  delete globalThis.window;
  SpeedCheat.__readSettings = undefined;
  GameSpeedCheat.__readSettings = undefined;
});

test("cheat/init：两个 500ms 重试定时器在成功 / 达到上限后停止", () => {
  assert.equal(intervals.size, 2);

  for (const timer of intervals.values()) {
    assert.equal(timer.ms, 500);
  }

  const timers = [...intervals.entries()];
  const speedTimer = timers[0];
  const gameSpeedTimer = timers[1];

  // 第一次失败保留重试定时器，第二次成功后清除
  speedTimer[1].fn();
  assert.equal(intervals.has(speedTimer[0]), true);
  assert.equal(warnings.length, 1);
  assert.equal(speedAttempts, 1);

  speedTimer[1].fn();
  assert.equal(intervals.has(speedTimer[0]), false);
  assert.equal(speedAttempts, 2);

  // 一直失败时在第 100 次后停止
  for (let attempt = 1; attempt <= 100; attempt += 1) {
    assert.equal(intervals.has(gameSpeedTimer[0]), true);
    gameSpeedTimer[1].fn();

    if (attempt < 100) {
      assert.equal(intervals.has(gameSpeedTimer[0]), true);
    }
  }

  assert.equal(intervals.size, 0);
  assert.equal(warnings.length, 101);
});
