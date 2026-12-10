import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

globalThis.Utils = {
  isNwjs: () => false,
  RPGMAKER_NAME: "MZ",
};

const { Alert } =
  await import("../../cheat-engine/www/cheat/js/AlertHelper.js");
const MapWindowPopout =
  await import("../../cheat-engine/www/cheat/js/MapWindowPopout.js");

function captureAlerts() {
  const messages = [];
  Alert.setHandler((level, msg, err) => messages.push({ level, msg, err }));
  return messages;
}

function reset() {
  MapWindowPopout.close();
  delete globalThis.nw;
  delete globalThis.window;
  Alert.handler = null;
  Alert.pending = [];
}

beforeEach(reset);
afterEach(reset);

test("isMapWindowSupported / open：非 NW.js 环境提示不支持", () => {
  const alerts = captureAlerts();

  assert.equal(MapWindowPopout.isMapWindowSupported(), false);
  assert.equal(MapWindowPopout.open(), false);
  assert.equal(alerts.at(-1).level, "warn");
});

test("open：打开独立地图窗口，再次调用只聚焦", () => {
  const alerts = captureAlerts();
  const calls = [];

  const win = {
    closed: false,
    focus() {
      calls.push("focus");
    },
    close() {
      calls.push("close");
      this.closed = true;
    },
  };

  globalThis.window = {
    location: { href: "http://localhost/www/index.html?x=1#frag" },
    open(url, name, features) {
      calls.push(["open", url, name, features]);
      return win;
    },
  };
  globalThis.nw = { Window: { open() {} } };

  assert.equal(MapWindowPopout.isMapWindowSupported(), true);
  assert.equal(MapWindowPopout.open(), true);
  assert.equal(MapWindowPopout.isMapWindowOpen(), true);

  const opened = calls.find((item) => item[0] === "open");
  assert.match(opened[1], /\/www\/cheat\/map\.html$/);
  assert.equal(opened[2], "cheat-map-window");
  assert.match(opened[3], /width=780/);

  assert.equal(MapWindowPopout.open(), true);
  assert.equal(calls.filter((item) => item[0] === "open").length, 1);
  assert.equal(calls.at(-1), "focus");

  assert.equal(MapWindowPopout.close(), true);
  assert.equal(MapWindowPopout.isMapWindowOpen(), false);
  assert.equal(alerts.length, 0);
});

test("open：window.open 抛错时提示并清空引用", () => {
  const alerts = captureAlerts();

  globalThis.window = {
    location: { href: "http://localhost/index.html" },
    open() {
      throw new Error("boom");
    },
  };
  globalThis.nw = { Window: { open() {} } };

  assert.equal(MapWindowPopout.open(), false);
  assert.equal(MapWindowPopout.isMapWindowOpen(), false);
  assert.equal(alerts.at(-1).level, "error");
});

test("closeForGameShutdown：关闭地图窗口且不影响作弊主窗口", () => {
  const calls = [];
  const win = {
    closed: false,
    close() {
      calls.push("close");
      this.closed = true;
    },
    focus() {},
  };

  globalThis.window = {
    location: { href: "http://localhost/www/index.html" },
    open() {
      return win;
    },
    addEventListener() {},
  };
  globalThis.nw = { Window: { open() {} } };

  assert.equal(MapWindowPopout.open(), true);
  assert.equal(MapWindowPopout.closeForGameShutdown(), true);
  assert.deepEqual(calls, ["close"]);
  assert.equal(MapWindowPopout.isMapWindowOpen(), false);
});
