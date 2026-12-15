import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import WatcherPanel from "../../cheat-engine/www/cheat/panels/WatcherPanel.js";
import { GeneralCheat } from "../../cheat-engine/www/cheat/js/CheatHelper.js";
import { WatchService } from "../../cheat-engine/www/cheat/js/WatchService.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

function makePanel(overrides = {}) {
  const panel = {
    ...WatcherPanel.methods,
    ...WatcherPanel.data.call({}),
    search: "",
    pagination: { page: 1, itemsPerPage: 20 },
    resolvedItemsPerPage: 20,
    totalCount: 0,
    pageCount: 1,
    $nextTick(callback) {
      if (typeof callback === "function") {
        callback();
      }
    },
    ...overrides,
  };

  for (const key of [
    "headers",
    "typeOptions",
    "actorFieldOptions",
    "systemFieldOptions",
    "isSwitchOrVariable",
    "addCandidate",
    "addCandidateName",
    "filteredTableItems",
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
    $dataActors: [null, { name: "Harold" }],
    $gameActors: {
      actor: (id) =>
        id === 1
          ? {
              name: () => "Harold",
              hp: 10,
              mp: 5,
              tp: 1,
              level: 3,
              mhp: 20,
              mmp: 10,
              currentExp: () => 7,
              param: () => 1,
            }
          : null,
    },
    $dataItems: [null, { name: "Potion" }],
    $dataWeapons: [null, { name: "Sword" }],
    $dataArmors: [null, { name: "Shield" }],
    $gameParty: {
      numItems: () => 2,
      _gold: 100,
      _steps: 10,
      members: () => [1],
    },
    $gameSystem: { playtime: () => 60, _saveCount: 1 },
    $gameMap: { mapId: () => 1, displayName: () => "Map" },
    $gamePlayer: { x: 1, y: 2 },
    Graphics: { frameCount: 3600 },
    Utils: { RPGMAKER_NAME: "MV" },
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
    [
      "switch",
      "variable",
      "item",
      "weapon",
      "armor",
      "actor",
      "global",
      "system",
    ],
  );
  assert.deepEqual(
    panel.headers.map((header) => header.key),
    ["name", "type", "value", "order", "actions"],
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
    assert.equal(panel.timer.active, true);
    panel.startTimer();
    panel.stopTimer();
    assert.deepEqual(cleared, [7]);
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});

test("WatcherPanel：扩展类型 / 候选名称 / 非法输入", () => {
  installGame();
  const panel = makePanel();

  panel.typeToAdd = "actor";
  panel.actorIdToAdd = "1";
  panel.actorFieldToAdd = "hp";
  assert.equal(panel.addCandidate, true);
  assert.equal(panel.addCandidateName, "Harold · HP");
  panel.addWatch();

  panel.typeToAdd = "item";
  panel.itemIdToAdd = "1";
  assert.equal(panel.addCandidateName, "Potion");
  panel.addWatch();

  panel.typeToAdd = "global";
  panel.globalPathToAdd = "$gameParty._gold";
  assert.equal(panel.addCandidateName, "$gameParty._gold");
  panel.addWatch();

  panel.typeToAdd = "system";
  panel.systemFieldToAdd = "gold";
  assert.equal(panel.addCandidateName, "金钱");
  panel.addWatch();

  panel.typeToAdd = "switch";
  panel.idToAdd = "1";
  assert.equal(panel.addCandidateName, "Door");
  panel.addWatch();

  assert.deepEqual(
    WatchService.getEntries().map((entry) => entry.type),
    ["actor", "item", "global", "system", "switch"],
  );

  panel.typeToAdd = "actor";
  panel.actorIdToAdd = "0";
  assert.equal(panel.addCandidate, false);
  panel.typeToAdd = "item";
  panel.itemIdToAdd = "0";
  assert.equal(panel.addCandidate, false);
  panel.typeToAdd = "global";
  panel.globalPathToAdd = "a.__proto__";
  assert.equal(panel.addCandidate, false);
  panel.typeToAdd = "system";
  panel.systemFieldToAdd = "bad";
  assert.equal(panel.addCandidate, false);

  panel.addWatch();
  assert.equal(WatchService.getEntries().length, 5);

  panel.clearAll();
  assert.equal(WatchService.getEntries().length, 0);
});

test("WatcherPanel：别名 / 排序 / 来源 / 聚焦 / 编辑状态", () => {
  installGame();
  WatchService.toggle("switch", 1);
  WatchService.toggle("variable", 2);

  const panel = makePanel();
  panel.refresh();
  assert.equal(panel.rows.length, 2);

  const row = panel.rows[0];
  panel.startAliasEdit(row);
  panel.aliasDraft = "门";
  panel.commitAlias(row);
  assert.equal(WatchService.getEntries()[0].alias, "门");
  assert.equal(panel.rows[0].name, "门");

  panel.beginEdit(row);
  assert.equal(panel.editingKey, row.key);
  panel.endEdit(row);
  assert.equal(panel.editingKey, "");

  panel.focusRow(row.key);
  assert.equal(panel.highlightKey, row.key);
  panel.clearHighlight();
  assert.equal(panel.highlightKey, "");

  assert.equal(panel.isFirst(row), true);
  assert.equal(panel.isLast(row), false);
  assert.equal(panel.isComplex({}), true);
  assert.equal(panel.isComplex(1), false);

  panel.markChanged([row.key, row.key]);
  assert.deepEqual(panel.changedKeys, [row.key]);
  panel.clearChanged();
  assert.deepEqual(panel.changedKeys, []);

  panel.onOverlayChange("opacity", 0.5);
  assert.equal(panel.overlay.opacity, 0.5);
  panel.resetOverlayPosition();
  assert.equal(panel.overlay.x, null);

  const calls = [];
  const originalOpen = GeneralCheat.openCheatModal;
  GeneralCheat.openCheatModal = (component, props) => {
    calls.push([component, props]);
  };

  try {
    panel.openSource(row);
    assert.deepEqual(calls[0], [
      "switch-setting-panel",
      { initialSwitchId: 1 },
    ]);
  } finally {
    GeneralCheat.openCheatModal = originalOpen;
  }

  panel.moveWatch(panel.rows[1], -1);
  assert.deepEqual(
    WatchService.getEntries().map((entry) => `${entry.type}:${entry.id}`),
    ["variable:2", "switch:1"],
  );

  panel.removeWatch(panel.rows[1]);
  assert.deepEqual(
    WatchService.getEntries().map((entry) => `${entry.type}:${entry.id}`),
    ["variable:2"],
  );

  panel.clearAliasEdit();
  assert.equal(panel.aliasEditingKey, "");
  assert.equal(panel.aliasDraft, "");
});

test("WatcherPanel：筛选 / 互斥状态 / 刷新合并变化标记", () => {
  const { variables } = installGame();
  WatchService.toggle("switch", 1);
  WatchService.toggle("variable", 2);

  const panel = makePanel();
  panel.refresh();
  assert.equal(panel.filteredTableItems.length, 2);

  panel.search = "Door";
  assert.equal(panel.filteredTableItems.length, 1);
  panel.search = "";
  assert.equal(panel.filteredTableItems.length, 2);

  const oldRows = panel.rows;
  variables.set(2, 99);
  panel.refresh();
  assert.equal(panel.rows[1].valueText, "99");
  assert.equal(panel.rows[0], oldRows[0]);
  assert.ok(panel.changedKeys.includes("variable:2"));

  panel.typeToAdd = "switch";
  assert.equal(panel.isSwitchOrVariable, true);
  panel.typeToAdd = "variable";
  assert.equal(panel.isSwitchOrVariable, true);
  panel.typeToAdd = "item";
  assert.equal(panel.isSwitchOrVariable, false);
  assert.equal(panel.isItemType(), true);
  panel.clearChanged();
});

test("WatcherPanel：边界分支 / 重复添加 / 别名编辑中刷新", () => {
  installGame();
  WatchService.toggle("switch", 1);
  const panel = makePanel();
  panel.refresh();

  const row = panel.rows[0];
  assert.equal(panel.typeLabel("switch"), t("watch.typeSwitch"));
  assert.equal(panel.typeLabel("actor"), t("watch.typeActor"));

  // 重复添加不会产生第二条
  panel.typeToAdd = "switch";
  panel.idToAdd = "1";
  panel.addWatch();
  assert.equal(WatchService.getEntries().length, 1);

  assert.doesNotThrow(() => panel.markChanged([]));
  assert.doesNotThrow(() => panel.focusRow(""));
  assert.doesNotThrow(() => panel.openSource(null));
  assert.doesNotThrow(() => panel.removeWatch({}));

  // 别名输入过程中轮询刷新不能把行上的名称改回默认值
  panel.aliasEditingKey = row.key;
  panel.aliasDraft = "临时";
  panel.refresh();
  assert.equal(panel.rows[0].alias, row.alias);
  panel.aliasEditingKey = "";
  panel.clearAliasEdit();
  panel.clearChanged();
});

test("WatcherPanel：生命周期 / 选项 / 失败分支", () => {
  installGame();
  let refreshed = 0;
  let started = 0;
  let stopped = 0;
  let cleared = 0;
  const focused = [];
  const panel = makePanel({
    focusKey: "switch:1",
    refresh() {
      refreshed += 1;
    },
    focusRow(key) {
      focused.push(key);
    },
    startTimer() {
      started += 1;
    },
    stopTimer() {
      stopped += 1;
    },
    clearHighlight() {
      cleared += 1;
    },
  });

  try {
    WatcherPanel.created.call(panel);
    assert.equal(refreshed, 1);
    assert.deepEqual(focused, ["switch:1"]);
    assert.equal(typeof panel.unsubscribeOverlay, "function");
    assert.equal(typeof panel.unsubscribeWatchList, "function");

    WatcherPanel.mounted.call(panel);
    assert.equal(started, 1);
    assert.deepEqual(focused, ["switch:1", "switch:1"]);

    WatcherPanel.activated.call(panel);
    assert.equal(refreshed, 2);
    assert.equal(started, 2);
    assert.deepEqual(focused, ["switch:1", "switch:1"]);

    WatcherPanel.deactivated.call(panel);
    assert.equal(stopped, 1);
    assert.equal(cleared, 1);

    WatcherPanel.watch.focusKey.call(panel, "switch:2");
    assert.equal(focused[focused.length - 1], "switch:2");

    WatcherPanel.beforeUnmount.call(panel);
    assert.equal(stopped, 2);
    assert.equal(panel.unsubscribeOverlay, null);
    assert.equal(panel.unsubscribeWatchList, null);
  } finally {
    WatchService.clear();
  }

  const optionsPanel = makePanel();
  assert.equal(optionsPanel.actorFieldOptions.length, 13);
  assert.equal(optionsPanel.systemFieldOptions.length, 9);

  const originalWindow = globalThis.window;
  globalThis.window = undefined;
  optionsPanel.typeToAdd = "switch";
  optionsPanel.idToAdd = "1";
  assert.equal(optionsPanel.addCandidateName, "");
  globalThis.window = originalWindow;

  const originalBuild = optionsPanel.buildAddEntry;
  optionsPanel.buildAddEntry = () => ({ type: "weird" });
  assert.equal(optionsPanel.addCandidateName, "");
  optionsPanel.buildAddEntry = originalBuild;
  optionsPanel.typeToAdd = "weird";
  assert.equal(optionsPanel.buildAddEntry(), null);

  // 满额 / 写入失败：只提示，不抛错
  WatchService.entries = Array.from({ length: 100 }, (_, index) => ({
    type: "switch",
    id: index + 1,
  }));
  optionsPanel.typeToAdd = "switch";
  optionsPanel.idToAdd = "101";
  assert.doesNotThrow(() => optionsPanel.addWatch());
  WatchService.clear();

  const originalAdd = WatchService.add;
  WatchService.add = () => false;
  optionsPanel.typeToAdd = "switch";
  optionsPanel.idToAdd = "3";
  assert.doesNotThrow(() => optionsPanel.addWatch());
  WatchService.add = originalAdd;

  // 值写回抛错时保持显示值；缺失行的移除 / 别名提交都安全返回
  const game = globalThis.window;
  const originalSetValue = game.$gameSwitches.setValue;
  game.$gameSwitches.setValue = () => {
    throw new Error("boom");
  };
  assert.doesNotThrow(() =>
    optionsPanel.onValueChange({ type: "switch", id: 1 }, true),
  );
  game.$gameSwitches.setValue = originalSetValue;

  assert.doesNotThrow(() => optionsPanel.removeWatch(null));
  assert.doesNotThrow(() => optionsPanel.commitAlias({ key: "missing" }));

  const originalSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (callback) => {
    callback();
    return 1;
  };

  try {
    optionsPanel.focusRow("switch:1");
    assert.equal(optionsPanel.highlightKey, "");
  } finally {
    globalThis.setTimeout = originalSetTimeout;
  }
});
