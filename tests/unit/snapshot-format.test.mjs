import test from "node:test";
import assert from "node:assert/strict";

import {
  displayValue,
  formatSeconds,
  formatSnapshotTime,
  goldText,
  onOffText,
  vehicleText,
  weatherText,
  yesNoText,
} from "../../cheat-engine/www/cheat/js/snapshot/format.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

test("displayValue：覆盖原始值、字符串与对象", () => {
  assert.equal(displayValue(undefined), "—");
  assert.equal(displayValue(null), "null");
  assert.equal(displayValue("text"), "text");
  assert.equal(displayValue(42), "42");
  assert.equal(displayValue(true), "true");
  assert.equal(displayValue(10n), "10");
  assert.equal(displayValue({ a: [1, 2] }), '{"a":[1,2]}');
  assert.equal(displayValue([1, "x"]), '[1,"x"]');

  const circular = {};
  circular.self = circular;
  assert.equal(displayValue(circular), "[object Object]");
});

test("formatSeconds：null / 非法值显示破折号", () => {
  assert.equal(formatSeconds(null), "—");
  assert.equal(formatSeconds(Number.NaN), "—");
  assert.equal(formatSeconds(Number.POSITIVE_INFINITY), "—");
});

test("formatSeconds：秒、分钟与小时格式", () => {
  assert.equal(formatSeconds(0), "0:00");
  assert.equal(formatSeconds(-5), "0:00");
  assert.equal(formatSeconds(59.9), "0:59");
  assert.equal(formatSeconds(60), "1:00");
  assert.equal(formatSeconds(125), "2:05");
  assert.equal(formatSeconds(3599), "59:59");
  assert.equal(formatSeconds(3600), "1:00:00");
  assert.equal(formatSeconds(3661), "1:01:01");
  assert.equal(formatSeconds(90061), "25:01:01");
});

test("weatherText / vehicleText：已知值翻译，未知值回显", () => {
  assert.equal(weatherText(0), t("snapshot.weather_none"));
  assert.equal(weatherText(1), t("snapshot.weather_rain"));
  assert.equal(weatherText(2), t("snapshot.weather_storm"));
  assert.equal(weatherText(3), t("snapshot.weather_snow"));
  assert.equal(weatherText(4), "4");
  assert.equal(weatherText(-1), "-1");

  assert.equal(vehicleText(""), t("snapshot.vehicleWalk"));
  assert.equal(vehicleText("boat"), t("snapshot.vehicleBoat"));
  assert.equal(vehicleText("ship"), t("snapshot.vehicleShip"));
  assert.equal(vehicleText("airship"), t("snapshot.vehicleAirship"));
  assert.equal(vehicleText("submarine"), "submarine");
});

test("onOffText / yesNoText / goldText：真假文案与货币单位", () => {
  assert.equal(onOffText(true), t("snapshot.valueOn"));
  assert.equal(onOffText(false), t("snapshot.valueOff"));
  assert.equal(onOffText(0), t("snapshot.valueOff"));
  assert.equal(yesNoText(1), t("snapshot.valueYes"));
  assert.equal(yesNoText(""), t("snapshot.valueNo"));

  assert.equal(goldText({ gold: 120, currencyUnit: "G" }), "120 G");
  assert.equal(goldText({ gold: 0, currencyUnit: "金币" }), "0 金币");
  assert.equal(goldText({ gold: 42, currencyUnit: "" }), "42");
  assert.equal(goldText({ gold: 42 }), "42");
});

test("formatSnapshotTime：合法与非法时间戳都返回字符串", () => {
  const formatted = formatSnapshotTime(Date.UTC(2020, 0, 1));

  assert.equal(typeof formatted, "string");
  assert.ok(formatted.length > 0);

  assert.equal(typeof formatSnapshotTime(Number.NaN), "string");
});
