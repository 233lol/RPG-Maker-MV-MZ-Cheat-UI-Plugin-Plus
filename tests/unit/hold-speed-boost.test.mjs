import test from "node:test";
import assert from "node:assert/strict";

import {
  boostRate,
  initializeHoldSpeedBoost,
  isHoldSpeedBoostEnabled,
  setHoldSpeedBoostEnabled,
} from "../../cheat-engine/www/cheat/js/HoldSpeedBoost.js";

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

  // 没有 document 时初始化 / 关闭都安全返回
  assert.doesNotThrow(() => initializeHoldSpeedBoost());
  assert.doesNotThrow(() => setHoldSpeedBoostEnabled(false));
  assert.doesNotThrow(() => initializeHoldSpeedBoost());
});
