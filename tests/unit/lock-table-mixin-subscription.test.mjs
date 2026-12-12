import test from "node:test";
import assert from "node:assert/strict";

const handlers = new Map();
const values = new Map();

globalThis.window = {
  addEventListener(type, handler) {
    handlers.set(type, handler);
  },
  removeEventListener(type) {
    handlers.delete(type);
  },
  dispatchEvent() {},
};
globalThis.localStorage = {
  getItem(key) {
    return values.has(key) ? values.get(key) : null;
  },
  setItem(key, value) {
    values.set(key, String(value));
  },
  removeItem(key) {
    values.delete(key);
  },
};

const { lockTableMixin } =
  await import("../../cheat-engine/www/cheat/js/LockTableMixin.js");

test("lockTableMixin.created：收藏与锁定广播分别刷新对应状态", () => {
  const calls = [];
  const panel = {
    ...lockTableMixin.methods,
    readPersistedLocks() {
      calls.push("read");
    },
    initializeVariables() {
      calls.push("init");
    },
    syncFavoriteFlags() {
      calls.push("syncFavorites");
    },
    applyPersistedLocks() {
      calls.push("applyLocks");
    },
  };

  lockTableMixin.created.call(panel);
  assert.deepEqual(calls, ["read", "init"]);

  const handle = handlers.get("cheat:settings-changed");
  assert.equal(typeof handle, "function");

  handle({ detail: { kind: "favorites", source: "other-window" } });
  handle({ detail: { kind: "unrelated", source: "other-window" } });
  handle({ detail: { kind: "locks", source: "other-window" } });
  handle({ detail: { kind: "", source: "other-window" } });
  assert.doesNotThrow(() => handle(null));

  assert.deepEqual(calls, [
    "read",
    "init",
    "syncFavorites",
    "read",
    "applyLocks",
  ]);

  assert.equal(typeof panel.__unsubscribeLockSettings, "function");
  panel.__unsubscribeLockSettings();
  panel.__unsubscribeLockSettings = null;
});
