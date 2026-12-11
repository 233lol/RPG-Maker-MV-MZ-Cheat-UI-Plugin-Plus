import test from "node:test";
import assert from "node:assert/strict";

import MessageLogPanel from "../../cheat-engine/www/cheat/panels/MessageLogPanel.js";
import { MESSAGE_LOG_DEFAULTS } from "../../cheat-engine/www/cheat/js/message/MessageLogPreferences.js";
import { resetMessageLogViewState } from "../../cheat-engine/www/cheat/js/message/MessageLogScroll.js";

function makeHistory(rows = []) {
  return {
    rows: rows.slice(),
    queries: [],
    versionValue: 0,
    version() {
      return this.versionValue;
    },
    list(query = "") {
      this.queries.push(query);
      return this.rows;
    },
    clear() {
      this.cleared = true;
      this.rows = [];
      this.versionValue += 1;
    },
    exportText() {
      return this.exported || "";
    },
    configure(next) {
      this.configured = next;
    },
  };
}

function makePanel(history, overrides = {}) {
  globalThis.window = {
    __CHEAT_MESSAGE_HISTORY__: history,
    __CHEAT_STANDALONE__: false,
  };

  const element = {
    scrollTop: 0,
    clientHeight: 100,
    scrollHeight: 300,
  };

  const panel = {
    ...MessageLogPanel.methods,

    search: "",
    rows: [],
    error: "",
    confirmClear: false,
    preferences: { ...MESSAGE_LOG_DEFAULTS },
    followLatest: true,
    retentionMin: 100,
    retentionMax: 5000,

    $refs: { history: element },
    $nextTick(callback) {
      if (callback) callback();
    },

    ...overrides,
  };

  Object.defineProperty(panel, "sizeModes", {
    configurable: true,
    get: () => MessageLogPanel.computed.sizeModes.call(panel),
  });

  return { panel, element };
}

test("MessageLogPanel：刷新、搜索与行文本", () => {
  resetMessageLogViewState();

  const rows = [
    {
      id: 1,
      text: "Hello",
      speaker: "Bob",
      speakerDisplay: "",
      textStyle: "",
      type: "message",
      mapId: 3,
      mapName: "Town",
      timestamp: "2020-01-01T00:00:00.000Z",
    },
  ];
  const history = makeHistory(rows);
  const { panel } = makePanel(history);

  assert.equal(panel.sizeModes.length, 2);

  panel.refresh();
  assert.equal(panel.rows.length, 1);
  assert.equal(panel._newestId, 1);

  panel.search = "bob";
  panel.refresh();
  assert.equal(history.queries.includes("bob"), true);

  const line = panel.formatLine(rows[0]);
  assert.equal(line.includes("Town"), true);
  assert.equal(line.includes("#3"), true);

  assert.equal(panel.textStyle("").fontSize, "16px");

  const display = MessageLogPanel.computed.displayRows.call(panel);
  assert.equal(display.length, 1);
  assert.equal(display[0].lineText, line);
  assert.equal(display[0].style.fontSize, "16px");
});

test("MessageLogPanel：历史版本不变时轮询不重复取列表", () => {
  const history = makeHistory([]);
  const { panel } = makePanel(history);

  panel.refresh();
  const count = history.queries.length;

  panel.refresh();
  assert.equal(history.queries.length, count, "相同版本直接跳过");

  history.versionValue += 1;
  panel.refresh();
  assert.equal(history.queries.length, count + 1, "版本变化后重新取列表");

  panel.search = "bob";
  panel.refresh();
  assert.equal(history.queries.length, count + 2, "搜索词变化也要重新取列表");
});

test("MessageLogPanel：保存 / 重置显示设置并同步运行时", () => {
  const history = makeHistory();
  const { panel } = makePanel(history);

  panel.onSizeModeChange("custom");
  assert.equal(panel.preferences.sizeMode, "custom");
  panel.onPersistChange(true);
  assert.equal(panel.preferences.persist, true);
  panel.onClearOnLoadChange(false);
  assert.equal(panel.preferences.clearOnLoad, false);

  panel.savePreferences();
  assert.equal(history.configured.persist, true);
  assert.equal(panel.preferences.retention, 1000);

  panel.preferences = {
    ...panel.preferences,
    persist: true,
    retention: 250,
    fontSize: 22,
  };
  panel.savePreferences();
  assert.equal(history.configured.persist, true);
  assert.equal(history.configured.retention, 250);

  panel.resetDisplay();
  assert.equal(panel.preferences.fontSize, MESSAGE_LOG_DEFAULTS.fontSize);
});

test("MessageLogPanel：清空、导出与错误提示", () => {
  const history = makeHistory();
  const { panel } = makePanel(history);

  panel.confirmClear = true;
  panel.clearLog();
  assert.equal(history.cleared, true);
  assert.equal(panel.confirmClear, false);

  panel.exportLog();
  assert.equal(panel.error, "没有可导出的对话");

  history.exported = "line";
  panel.exportLog();
  assert.equal(panel.error, "导出失败，请检查控制台日志");
});

test("MessageLogPanel：滚动位置记录与恢复", () => {
  resetMessageLogViewState();
  const history = makeHistory();
  const { panel, element } = makePanel(history);

  element.scrollTop = 200;
  panel.onHistoryScroll();
  assert.equal(panel._lastScrollTop, 200);
  assert.equal(panel.followLatest, true);

  element.scrollTop = 120;
  panel.onHistoryScroll();
  assert.equal(panel._lastScrollTop, 120);
  assert.equal(panel.followLatest, false);

  panel.persistScrollPosition();
  assert.equal(panel._applyingScroll, undefined);

  panel._applyingScroll = true;
  element.scrollTop = 10;
  panel.onHistoryScroll();
  assert.equal(panel._lastScrollTop, 120);
});

test("MessageLogPanel：轮询定时器可启停", () => {
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  const timers = [];
  let callback;

  globalThis.setInterval = (fn) => {
    callback = fn;
    timers.push(fn);
    return timers.length;
  };
  globalThis.clearInterval = () => {};

  try {
    const history = makeHistory();
    const { panel } = makePanel(history);

    panel.startPolling();
    assert.equal(timers.length, 1);
    callback();
    assert.equal(history.queries.length > 0, true);

    panel.stopPolling();
    assert.equal(panel._timer, null);
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});
