import test from "node:test";
import assert from "node:assert/strict";

import { valuesEqual } from "../../cheat-engine/www/cheat/js/DeepEqual.js";

test("valuesEqual：原始值 / 数组 / 普通对象按内容比较", () => {
  assert.equal(valuesEqual(1, 1), true);
  assert.equal(valuesEqual("a", "a"), true);
  assert.equal(valuesEqual(1, "1"), false);
  assert.equal(valuesEqual([1, [2, 3]], [1, [2, 3]]), true);
  assert.equal(valuesEqual([1, 2], [1, 2, 3]), false);
  assert.equal(valuesEqual({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 2 } }), true);
  assert.equal(valuesEqual({ a: 1 }, { a: 2 }), false);
  assert.equal(valuesEqual({ a: 1 }, { b: 1 }), false);
});

test("valuesEqual：Date / Map / Set", () => {
  assert.equal(valuesEqual(new Date(1000), new Date(1000)), true);
  assert.equal(valuesEqual(new Date(1000), new Date(2000)), false);
  assert.equal(
    valuesEqual(
      new Map([
        ["a", 1],
        ["b", { c: 2 }],
      ]),
      new Map([
        ["a", 1],
        ["b", { c: 2 }],
      ]),
    ),
    true,
  );
  assert.equal(valuesEqual(new Map([["a", 1]]), new Map([["a", 2]])), false);
  assert.equal(valuesEqual(new Set([1, 2]), new Set([1, 2])), true);
  assert.equal(valuesEqual(new Set([1, 2]), new Set([2, 3])), false);
});

test("valuesEqual：ignoreUndefinedKeys 只比较实际存在字段", () => {
  assert.equal(
    valuesEqual(
      { a: 1, b: undefined },
      { a: 1 },
      { ignoreUndefinedKeys: true },
    ),
    true,
  );
  assert.equal(valuesEqual({ a: 1, b: undefined }, { a: 1 }), false);
});
