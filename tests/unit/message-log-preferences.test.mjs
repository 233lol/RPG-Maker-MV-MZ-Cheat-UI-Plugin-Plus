import test from "node:test";
import assert from "node:assert/strict";

import {
  MESSAGE_LOG_DEFAULTS,
  MESSAGE_LOG_RETENTION_MAX,
  MESSAGE_LOG_RETENTION_MIN,
  messageLogStyle,
  normalizeMessageLogPreferences,
  readMessageLogPreferences,
  resetMessageLogPreferences,
  writeMessageLogPreferences,
} from "../../cheat-engine/www/cheat/js/message/MessageLogPreferences.js";

function createStore(initial = {}) {
  const data = { ...initial };

  return {
    data,
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = value;
    },
  };
}

test("normalizeMessageLogPreferences：默认值与边界收敛", () => {
  assert.deepEqual(normalizeMessageLogPreferences(null), MESSAGE_LOG_DEFAULTS);

  const normalized = normalizeMessageLogPreferences({
    fontMode: "plugin",
    sizeMode: "custom",
    fontSize: 999,
    persist: "yes",
    retention: 99999,
    clearOnLoad: false,
  });

  assert.equal(normalized.fontMode, "plugin");
  assert.equal(normalized.sizeMode, "custom");
  assert.equal(normalized.fontSize, 40);
  assert.equal(normalized.persist, false);
  assert.equal(normalized.retention, MESSAGE_LOG_RETENTION_MAX);
  assert.equal(normalized.clearOnLoad, false);

  const low = normalizeMessageLogPreferences({
    fontSize: -1,
    retention: 1,
    clearOnLoad: undefined,
  });

  assert.equal(low.fontSize, 12);
  assert.equal(low.retention, MESSAGE_LOG_RETENTION_MIN);
  assert.equal(low.clearOnLoad, true);
});

test("read / write / reset：读写 JSON 并合并补丁", () => {
  const store = createStore();

  assert.deepEqual(readMessageLogPreferences(store), MESSAGE_LOG_DEFAULTS);

  const written = writeMessageLogPreferences(
    { persist: true, retention: 250 },
    store,
  );

  assert.equal(written.persist, true);
  assert.equal(written.retention, 250);
  assert.equal(
    JSON.parse(store.getItem("messageLog.preferences")).persist,
    true,
  );

  const merged = writeMessageLogPreferences({ fontSize: 22 }, store);
  assert.equal(merged.persist, true);
  assert.equal(merged.fontSize, 22);

  assert.deepEqual(resetMessageLogPreferences(store), MESSAGE_LOG_DEFAULTS);
});

test("read：损坏的 JSON 回退默认值", () => {
  const store = createStore({ "messageLog.preferences": "{not json" });

  assert.deepEqual(readMessageLogPreferences(store), MESSAGE_LOG_DEFAULTS);
});

test("messageLogStyle：字号与字体来源", () => {
  const serialized = JSON.stringify({
    fontFace: "GameFont",
    fontSize: 30,
    fontBold: true,
    textColor: "#fff",
    outlineColor: "#000",
    outlineWidth: 4,
  });

  const game = messageLogStyle(serialized, {
    fontMode: "game",
    sizeMode: "default",
  });

  assert.equal(game.fontSize, "16px");
  assert.equal(game.fontFamily, "GameFont");
  assert.equal(game.fontWeight, "700");
  assert.equal(game.color, "#fff");
  assert.ok(game.textShadow);

  const plugin = messageLogStyle(serialized, {
    fontMode: "plugin",
    sizeMode: "custom",
    fontSize: 20,
  });

  assert.equal(plugin.fontSize, "20px");
  assert.equal(plugin.fontFamily, '"Roboto", sans-serif');
});
