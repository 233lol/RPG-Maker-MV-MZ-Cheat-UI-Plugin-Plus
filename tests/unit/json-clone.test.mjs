import test from "node:test";
import assert from "node:assert/strict";

import {
  cloneJson,
  cloneJsonSafe,
  cloneValueDeep,
  cloneValueForJson,
} from "../../cheat-engine/www/cheat/js/JsonClone.js";

test("cloneJson：深拷贝 JSON 数据并原样返回 undefined", () => {
  assert.equal(cloneJson(undefined), undefined);

  const source = { a: 1, nested: { list: [1, 2, 3] } };
  const copy = cloneJson(source);

  assert.deepEqual(copy, source);
  assert.notEqual(copy, source);
  assert.notEqual(copy.nested, source.nested);
  assert.notEqual(copy.nested.list, source.nested.list);

  copy.nested.list[0] = 99;
  assert.equal(source.nested.list[0], 1);
});

test("cloneJson：JSON 不支持的内容按序列化行为处理，循环引用抛错", () => {
  assert.deepEqual(cloneJson({ a: 1, fn: () => 2, undef: undefined }), {
    a: 1,
  });
  assert.equal(cloneJson(NaN), null);
  assert.equal(cloneJson(new Date(0)), "1970-01-01T00:00:00.000Z");

  const circular = {};
  circular.self = circular;
  assert.throws(() => cloneJson(circular), TypeError);
});

test("cloneJsonSafe：失败时返回原值，成功时返回拷贝", () => {
  const source = { a: 1 };
  const copy = cloneJsonSafe(source);

  assert.deepEqual(copy, source);
  assert.notEqual(copy, source);

  const circular = {};
  circular.self = circular;
  assert.equal(cloneJsonSafe(circular), circular);
  assert.equal(cloneJsonSafe(undefined), undefined);
});

test("cloneValueDeep：保留原始值，优先使用 structuredClone", () => {
  for (const value of [null, undefined, 1, "x", true, 10n]) {
    assert.equal(cloneValueDeep(value), value);
  }

  const date = new Date(1000);
  const map = new Map([["a", { b: 1 }]]);
  const set = new Set([1, 2]);
  const source = { date, map, set, undef: undefined };

  const copy = cloneValueDeep(source);

  assert.notEqual(copy, source);
  assert.notEqual(copy.date, date);
  assert.equal(copy.date.getTime(), 1000);
  assert.notEqual(copy.map, map);
  assert.equal(copy.map.get("a").b, 1);
  assert.notEqual(copy.set, set);
  assert.equal("undef" in copy, true);
});

test("cloneValueDeep：structuredClone 不可用或失败时回退 JSON", () => {
  const originalStructuredClone = globalThis.structuredClone;

  try {
    delete globalThis.structuredClone;
    const source = { nested: { value: 1 } };
    const copy = cloneValueDeep(source);

    assert.deepEqual(copy, source);
    assert.notEqual(copy.nested, source.nested);

    // JSON 处理不了 Date 时会降级为字符串，但仍返回独立对象。
    assert.equal(cloneValueDeep(new Date(0)), "1970-01-01T00:00:00.000Z");
  } finally {
    if (originalStructuredClone === undefined) {
      delete globalThis.structuredClone;
    } else {
      globalThis.structuredClone = originalStructuredClone;
    }
  }

  globalThis.structuredClone = () => {
    throw new Error("not cloneable");
  };

  try {
    const withFunction = { a: 1, fn: () => 2 };
    assert.deepEqual(cloneValueDeep(withFunction), { a: 1 });
  } finally {
    globalThis.structuredClone = originalStructuredClone;
  }
});

test("cloneValueDeep：structuredClone 与 JSON 都失败时返回原值", () => {
  const originalStructuredClone = globalThis.structuredClone;
  const circular = {};
  circular.self = circular;

  try {
    delete globalThis.structuredClone;
    assert.equal(cloneValueDeep(circular), circular);
  } finally {
    if (originalStructuredClone === undefined) {
      delete globalThis.structuredClone;
    } else {
      globalThis.structuredClone = originalStructuredClone;
    }
  }
});

test("cloneValueForJson：保留特殊类型，失败时最终转为字符串", () => {
  assert.equal(cloneValueForJson(1), 1);
  assert.equal(cloneValueForJson(null), null);
  assert.equal(cloneValueForJson(10n), 10n);

  const source = { date: new Date(500) };
  const copy = cloneValueForJson(source);

  assert.notEqual(copy, source);
  assert.equal(copy.date.getTime(), 500);

  const originalStructuredClone = globalThis.structuredClone;

  try {
    delete globalThis.structuredClone;
    const circular = {};
    circular.self = circular;

    assert.equal(cloneValueForJson(circular), "[object Object]");
    assert.deepEqual(cloneValueForJson({ a: 1 }), { a: 1 });
    assert.equal(cloneValueForJson({ a: 1, b: 2n }), "[object Object]");
  } finally {
    if (originalStructuredClone === undefined) {
      delete globalThis.structuredClone;
    } else {
      globalThis.structuredClone = originalStructuredClone;
    }
  }

  globalThis.structuredClone = () => {
    throw new Error("not cloneable");
  };

  try {
    assert.deepEqual(cloneValueForJson({ a: 1, fn: () => 2 }), { a: 1 });
  } finally {
    globalThis.structuredClone = originalStructuredClone;
  }
});
