import test from "node:test";
import assert from "node:assert/strict";

import { getRelativeTimeText } from "../../cheat-engine/www/cheat/js/message/RelativeTime.js";

const NOW = Date.parse("2026-12-14T12:00:00Z");

function at(offsetMs) {
  return NOW - offsetMs;
}

test("getRelativeTimeText：刚刚 / 秒 / 分 / 小时 / 天", () => {
  assert.equal(
    getRelativeTimeText(at(0), NOW).key,
    "messageLog.relativeJustNow",
  );
  assert.deepEqual(getRelativeTimeText(at(30_000), NOW), {
    key: "messageLog.relativeSeconds",
    params: { count: 30 },
  });
  assert.deepEqual(getRelativeTimeText(at(5 * 60_000), NOW), {
    key: "messageLog.relativeMinutes",
    params: { count: 5 },
  });
  assert.deepEqual(getRelativeTimeText(at(3 * 3_600_000), NOW), {
    key: "messageLog.relativeHours",
    params: { count: 3 },
  });
  assert.deepEqual(getRelativeTimeText(at(2 * 86_400_000), NOW), {
    key: "messageLog.relativeDays",
    params: { count: 2 },
  });
});

test("getRelativeTimeText：超过一周 / 无效时间返回 null", () => {
  assert.equal(getRelativeTimeText(at(8 * 86_400_000), NOW), null);
  assert.equal(getRelativeTimeText(undefined, NOW), null);
  assert.equal(getRelativeTimeText("not a date", NOW), null);
  assert.equal(getRelativeTimeText(at(1), NaN), null);
});

test("getRelativeTimeText：字符串时间与未来时间", () => {
  assert.equal(
    getRelativeTimeText("2026-12-14T11:59:55Z", NOW).key,
    "messageLog.relativeJustNow",
  );
  assert.equal(
    getRelativeTimeText(at(-60_000), NOW).key,
    "messageLog.relativeJustNow",
  );
});
