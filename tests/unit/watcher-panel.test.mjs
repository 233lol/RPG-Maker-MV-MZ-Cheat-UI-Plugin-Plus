import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import WatcherPanel from "../../cheat-engine/www/cheat/panels/WatcherPanel.js";
import { WatchService } from "../../cheat-engine/www/cheat/js/WatchService.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

function makePanel(overrides = {}) {
  const panel = {
    ...WatcherPanel.methods,
    ...WatcherPanel.data.call({}),
    ...overrides,
  };

  for (const key of [
    "headers",
    "typeOptions",
    "addCandidate",
    "addCandidateName",
  ]) {
    Object.defineProperty(panel, key, {
      get() {
        return WatcherPanel.computed[key].call(panel);
      },
    });
  }

  return panel;
}

function installGame() {
  const switches = new Map([[1, true]]);
  const variables = new Map([[2, 5]]);

  globalThis.window = {
    $dataSystem: {
      switches: [null, "Door"],
      variables: [null, "Unused", "Counter"],
    },
    $gameSwitches: {
      value: (id) => !!switches.get(id),
      setValue: (id, value) => switches.set(id, value),
    },
    $gameVariables: {
      value: (id) => variables.get(id) ?? 0,
      setValue: (id, value) => variables.set(id, value),
    },
  };

  return { switches, variables };
}

beforeEach(() => {
  WatchService.clear();
});

afterEach(() => {
  WatchService.clear();
  delete globalThis.window;
});

test("WatcherPanel：刷新开关 / 变量监视行", () => {
  installGame();
  WatchService.toggle("switch", 1);
  WatchService.toggle("variable", 2);

  const panel = makePanel();
  panel.refresh();

  assert.equal(panel.rows.length, 2);
  assert.deepEqual(
    panel.rows.map((row) => [row.name, row.type, row.value]),
    [
      ["Door", "switch", true],
      ["Counter", "variable", 5],
    ],
  );

  assert.equal(panel.typeLabel("switch"), t("watch.typeSwitch"));
  assert.equal(panel.typeLabel("variable"), t("watch.typeVariable"));
});

test("WatcherPanel：添加 / 移除 / 清空监视项", () => {
  installGame();
  const panel = makePanel({ typeToAdd: "switch", idToAdd: "1" });

  assert.equal(panel.addCandidate, true);
  assert.equal(panel.addCandidateName, "Door");

  panel.addWatch();
  assert.deepEqual(WatchService.getEntries(), [{ type: "switch", id: 1 }]);
  assert.equal(panel.idToAdd, "");

  panel.addWatch();
  assert.deepEqual(WatchService.getEntries(), [{ type: "switch", id: 1 }]);

  panel.refresh();
  panel.removeWatch(panel.rows[0]);
  assert.deepEqual(WatchService.getEntries(), []);

  panel.typeToAdd = "variable";
  panel.idToAdd = "2";
  panel.addWatch();
  panel.refresh();
  assert.equal(panel.rows[0].name, "Counter");

  panel.clearAll();
  assert.deepEqual(WatchService.getEntries(), []);
  assert.deepEqual(panel.rows, []);
});

test("WatcherPanel：修改监视值写回游戏", () => {
  const { switches, variables } = installGame();
  WatchService.toggle("switch", 1);
  WatchService.toggle("variable", 2);

  const panel = makePanel();
  panel.refresh();

  panel.onValueChange(panel.rows[0], false);
  assert.equal(switches.get(1), false);

  panel.onValueChange(panel.rows[1], "9");
  assert.equal(variables.get(2), 9);

  panel.onValueChange(panel.rows[1], "text");
  assert.equal(variables.get(2), "text");
});

test("WatcherPanel：没有游戏数据时显示空列表并安全返回", () => {
  WatchService.toggle("switch", 1);
  const panel = makePanel();
  panel.refresh();
  assert.deepEqual(panel.rows, []);

  assert.doesNotThrow(() => panel.addWatch());
  assert.doesNotThrow(() =>
    panel.onValueChange({ type: "switch", id: 1 }, true),
  );
  assert.doesNotThrow(() => panel.clearAll());
});

test("WatcherPanel：候选 / 计算属性 / 定时器", () => {
  installGame();
  const panel = makePanel();
  const cleared = [];

  assert.equal(panel.addCandidate, false);
  panel.idToAdd = "0";
  assert.equal(panel.addCandidate, false);
  panel.idToAdd = "abc";
  assert.equal(panel.addCandidate, false);

  assert.deepEqual(
    panel.typeOptions.map((option) => option.value),
    ["switch", "variable"],
  );
  assert.deepEqual(
    panel.headers.map((header) => header.key),
    ["name", "type", "value", "remove"],
  );

  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;

  globalThis.setInterval = (fn, ms) => {
    assert.equal(ms, 500);
    return 7;
  };
  globalThis.clearInterval = (id) => cleared.push(id);

  try {
    panel.startTimer();
    assert.equal(panel.timer, 7);
    panel.startTimer();
    panel.stopTimer();
    assert.deepEqual(cleared, [7]);
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});
