import test from "node:test";
import assert from "node:assert/strict";

import {
  LOCK_FILTER_ALL,
  LOCK_FILTER_LOCKED,
  LOCK_FILTER_UNLOCKED,
  getLockFilterOptions,
  matchesLockFilter,
} from "../../cheat-engine/www/cheat/js/LockFilter.js";

test("matchesLockFilter：全部放行，已锁定 / 未锁定按状态过滤", () => {
  assert.equal(matchesLockFilter(LOCK_FILTER_ALL, true), true);
  assert.equal(matchesLockFilter(LOCK_FILTER_ALL, false), true);

  assert.equal(matchesLockFilter(LOCK_FILTER_LOCKED, true), true);
  assert.equal(matchesLockFilter(LOCK_FILTER_LOCKED, 1), true);
  assert.equal(matchesLockFilter(LOCK_FILTER_LOCKED, false), false);
  assert.equal(matchesLockFilter(LOCK_FILTER_LOCKED, undefined), false);

  assert.equal(matchesLockFilter(LOCK_FILTER_UNLOCKED, false), true);
  assert.equal(matchesLockFilter(LOCK_FILTER_UNLOCKED, undefined), true);
  assert.equal(matchesLockFilter(LOCK_FILTER_UNLOCKED, true), false);
});

test("matchesLockFilter：旧配置 / 非法值按全部处理", () => {
  for (const filter of [undefined, null, "", "bad", 0]) {
    assert.equal(matchesLockFilter(filter, true), true);
    assert.equal(matchesLockFilter(filter, false), true);
  }
});

test("getLockFilterOptions：三个固定选项且每次返回新数组", () => {
  const first = getLockFilterOptions();
  const second = getLockFilterOptions();

  assert.deepEqual(
    first.map((option) => option.value),
    [LOCK_FILTER_ALL, LOCK_FILTER_LOCKED, LOCK_FILTER_UNLOCKED],
  );
  assert.notEqual(first, second);
  assert.ok(first.every((option) => typeof option.title === "string"));
});
