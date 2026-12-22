import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizePercent,
  percentOfMax,
} from "../../cheat-engine/www/cheat/js/battle/BattlePercent.js";

test("normalizePercent：夹取百分比并处理非法输入", () => {
  assert.equal(normalizePercent(50), 50);
  assert.equal(normalizePercent("12.34"), 12.3);
  assert.equal(normalizePercent(-10), 0);
  assert.equal(normalizePercent(999), 100);
  assert.equal(normalizePercent(""), null);
  assert.equal(normalizePercent(null), null);
  assert.equal(normalizePercent(undefined), null);
  assert.equal(normalizePercent("bad"), null);
});

test("percentOfMax：按最大值取百分比并夹取范围", () => {
  assert.equal(percentOfMax(200, 25), 50);
  assert.equal(percentOfMax(101, 50), 51);
  assert.equal(percentOfMax(100, 0), 0);
  assert.equal(percentOfMax(100, 150), 100);
  assert.equal(percentOfMax(100, -5), 0);
  assert.equal(percentOfMax(0, 50), 0);
  assert.equal(percentOfMax(-10, 50), 0);
  assert.equal(percentOfMax(100, "bad"), 0);
  assert.equal(percentOfMax("bad", 50), 0);
});
