import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import SnapshotPanel from "../../cheat-engine/www/cheat/panels/SnapshotPanel.js";
import {
  buildSnapshot,
  formatSnapshotTime,
  readSnapshots,
  writeSnapshots,
} from "../../cheat-engine/www/cheat/js/snapshot/SnapshotService.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { ConfirmDialog } from "../../cheat-engine/www/cheat/js/DialogHelper.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

const GLOBALS = [
  "$gameParty",
  "$gameMap",
  "$dataMapInfos",
  "$dataMap",
  "$gameSystem",
  "$dataSystem",
  "$gameVariables",
  "$gameSwitches",
  "$gameActors",
  "$dataActors",
  "$gameSelfSwitches",
  "$gamePlayer",
  "$gameScreen",
  "$gameTimer",
  "$gameTroop",
  "$gameMyPlugin",
  "$dataEnemies",
  "$dataItems",
  "$dataWeapons",
  "$dataArmors",
  "$dataClasses",
  "$dataSkills",
  "$dataStates",
  "$dataSystem",
];

const originalWindow = globalThis.window;
const originalLocalStorage = globalThis.localStorage;

let storageValues;

function installGame() {
  globalThis.$gameParty = {
    _actors: [],
    _steps: 12,
    _gold: 300,
    inBattle: () => false,
    numItems: () => 0,
  };
  globalThis.$gameMap = {
    mapId: () => 1,
    events: () => [],
    _vehicles: [],
  };
  globalThis.$dataMapInfos = [null, { name: "Town" }];
  globalThis.$dataMap = { events: [] };
  globalThis.$gameSystem = { _frames: 600 };
  globalThis.$dataSystem = { variables: [], switches: [], currencyUnit: "G" };
  globalThis.$gameVariables = { value: () => 0 };
  globalThis.$gameSwitches = { value: () => false };
  globalThis.$gameActors = { actor: () => null };
  globalThis.$dataActors = [];
  globalThis.$dataItems = [];
  globalThis.$dataWeapons = [];
  globalThis.$dataArmors = [];
  globalThis.$dataClasses = [];
  globalThis.$dataSkills = [];
  globalThis.$dataStates = [];
  globalThis.$dataEnemies = [];
  globalThis.$gameSelfSwitches = { _data: {} };
  globalThis.$gamePlayer = { x: 1, y: 2, _direction: 2, _vehicleType: "" };
  globalThis.$gameScreen = { _pictures: [] };
  globalThis.$gameTimer = { _working: false, _frames: 0 };
  globalThis.$gameTroop = { _inBattle: false, members: () => [] };
  globalThis.$gameMyPlugin = {};
}

function makePanel(overrides = {}) {
  const panel = {
    ...SnapshotPanel.methods,
    ...SnapshotPanel.data.call({}),
    ...overrides,
  };

  for (const [name, fn] of Object.entries(SnapshotPanel.computed)) {
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  return panel;
}

function snapshot(name, overrides = {}) {
  const base = buildSnapshot(name);

  return {
    ...base,
    id: `snap-${name}`,
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

beforeEach(() => {
  storageValues = new Map();
  globalThis.window = {};
  globalThis.localStorage = {
    getItem: (key) => (storageValues.has(key) ? storageValues.get(key) : null),
    setItem: (key, value) => storageValues.set(key, String(value)),
    removeItem: (key) => storageValues.delete(key),
  };
  installGame();
});

afterEach(() => {
  for (const name of GLOBALS) {
    delete globalThis[name];
  }

  globalThis.window = originalWindow;
  globalThis.localStorage = originalLocalStorage;
});

test("SnapshotPanel：模板内容不被裸 <template> 包裹", () => {
  const source = readFileSync(
    new URL("../../cheat-engine/src/panels/SnapshotPanel.vue", import.meta.url),
    "utf8",
  );
  const nestedBareTemplates = source
    .split(/\r?\n/)
    .slice(1)
    .filter((line) => /^\s*<template>\s*$/.test(line));

  assert.deepEqual(
    nestedBareTemplates,
    [],
    "裸 <template> 会被编译成不可见的原生 template 元素",
  );
});

test("SnapshotPanel：created / activated 刷新快照列表与当前游戏", async () => {
  const panel = makePanel();

  SnapshotPanel.created.call(panel);

  assert.equal(panel.available, true);
  assert.deepEqual(panel.snapshots, []);
  assert.equal(panel.baseId, "");
  assert.equal(panel.targetId, "current");
  assert.equal(
    panel.currentSnapshot,
    null,
    "没有历史快照时不应同步抓取当前游戏",
  );
  assert.equal(panel.diff, null);
  assert.equal(panel.readFailed, false);

  delete globalThis.$gameParty;
  panel.available = false;
  panel.currentSnapshot = null;
  SnapshotPanel.activated.call(panel);
  assert.equal(panel.available, false);
  assert.equal(panel.currentSnapshot, null);

  installGame();
  const extra = snapshot("extra");
  writeSnapshots([extra]);
  SnapshotPanel.activated.call(panel);
  assert.equal(panel.available, true);
  assert.equal(panel.currentSnapshot, null, "对比当前游戏应推迟到首帧之后");

  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.ok(panel.currentSnapshot);
  assert.ok(panel.diff);
  assert.deepEqual(
    panel.snapshots.map((item) => item.id),
    [extra.id],
  );
});

test("SnapshotPanel：首帧后延迟对比，切走时取消待执行任务", async () => {
  const extra = snapshot("extra");

  writeSnapshots([extra]);

  let built = 0;
  const panel = makePanel({
    refreshCurrent() {
      built += 1;
      this.currentSnapshot = snapshot("current");
    },
  });

  SnapshotPanel.created.call(panel);
  assert.equal(built, 0, "首帧前不抓取当前游戏");
  assert.equal(panel.currentSnapshot, null);

  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.equal(built, 1);
  assert.ok(panel.diff);

  let cancelledBuilds = 0;
  const deferred = makePanel({
    refreshCurrent() {
      cancelledBuilds += 1;
      this.currentSnapshot = snapshot("current");
    },
  });

  SnapshotPanel.created.call(deferred);
  SnapshotPanel.deactivated.call(deferred);

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(cancelledBuilds, 0, "切走后不应继续构建快照");
});

test("SnapshotPanel：浏览器 rAF 路径延后对比并支持取消帧回调", async () => {
  const extra = snapshot("extra");

  writeSnapshots([extra]);

  let rafCallback = null;
  let cancelledFrame = 0;
  const originalWindow = globalThis.window;

  globalThis.window = {
    requestAnimationFrame(callback) {
      rafCallback = callback;
      return 11;
    },
    cancelAnimationFrame(id) {
      cancelledFrame = id;
    },
    setTimeout(callback) {
      return globalThis.setTimeout(callback, 0);
    },
  };

  let built = 0;
  const panel = makePanel({
    refreshCurrent() {
      built += 1;
      this.currentSnapshot = snapshot("current");
    },
  });

  try {
    SnapshotPanel.created.call(panel);
    assert.equal(built, 0);
    assert.equal(typeof rafCallback, "function");

    SnapshotPanel.deactivated.call(panel);
    assert.equal(cancelledFrame, 11);
    assert.equal(panel.__snapshotCompareFrame, 0);

    SnapshotPanel.created.call(panel);
    rafCallback();
    assert.equal(built, 0, "rAF 回调只安排下一轮任务");

    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(built, 1);
    assert.ok(panel.currentSnapshot);
    assert.ok(panel.diff);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("SnapshotPanel：refresh 选择最新快照、修复失效目标并报告读取失败", () => {
  const older = snapshot("older", { createdAt: 100 });
  const newer = snapshot("newer", { createdAt: 200 });

  writeSnapshots([older, newer]);

  const panel = makePanel();
  panel.refresh();

  assert.deepEqual(
    panel.snapshots.map((item) => item.id),
    [newer.id, older.id],
  );
  assert.equal(panel.baseId, newer.id);
  assert.equal(panel.diff.total, 0);

  panel.targetId = "missing";
  panel.refresh();
  assert.equal(panel.targetId, "current");

  delete globalThis.$gameParty;
  panel.targetId = "current";
  panel.refresh();
  assert.equal(panel.available, false);
  assert.equal(panel.targetId, older.id, "不可用时不与当前游戏比较");
  assert.equal(panel.currentSnapshot, null);

  for (const key of storageValues.keys()) {
    if (key.endsWith(":data")) {
      storageValues.set(key, "{broken");
    }
  }

  panel.refresh();
  assert.equal(panel.readFailed, true);
  assert.deepEqual(panel.snapshots, []);
});

test("SnapshotPanel：选项、标签、总览与行使用 diff 数据", () => {
  const older = snapshot("older", { createdAt: 100 });
  const newer = snapshot("newer", { createdAt: 200 });
  const panel = makePanel({
    available: true,
    snapshots: [newer, older],
    baseId: newer.id,
    targetId: "current",
    currentSnapshot: snapshot("current"),
    tab: "variables",
  });

  assert.deepEqual(
    panel.baseOptions.map((item) => item.value),
    [newer.id, older.id],
  );
  assert.equal(
    panel.targetOptions.some((item) => item.value === "current"),
    true,
  );
  assert.equal(
    panel.targetOptions.some((item) => item.value === newer.id),
    false,
    "目标列表排除基准快照",
  );

  panel.diff = {
    variables: [
      { key: "1", label: "Gold", before: "1", after: "2", kind: "changed" },
    ],
    switches: [],
    events: [],
    actors: [],
    enemies: [],
    party: [],
    location: [],
    screen: [],
    plugins: [],
    items: [],
    omitted: { variables: 3 },
    notes: ["note"],
    breakdown: { added: 1, removed: 2, changed: 1 },
    total: 4,
  };

  assert.equal(panel.tabItems.find((item) => item.key === "home").count, 4);
  assert.equal(
    panel.tabItems.find((item) => item.key === "variables").count,
    4,
  );
  assert.deepEqual(panel.diffNotes, ["note"]);
  assert.equal(panel.omittedCount, 3);
  assert.match(panel.breakdownText, /1|2/);
  assert.deepEqual(panel.rows, panel.diff.variables);
  assert.equal(panel.canSwap, false);

  panel.tab = "home";
  assert.deepEqual(panel.rows, []);
  assert.equal(panel.omittedCount, 0);
  assert.equal(
    panel.summaryChips.some((item) => item.key === "home"),
    false,
  );
  assert.equal(
    panel.homeGroups.some((item) => item.key === "variables"),
    true,
  );
  assert.equal(panel.headers[0].key, "kind");

  panel.targetId = older.id;
  assert.equal(panel.canSwap, true);
});

test("SnapshotPanel：选择、对比、交换与按组预览", () => {
  const older = snapshot("older", { createdAt: 100 });
  const newer = snapshot("newer", { createdAt: 200 });
  const panel = makePanel({
    available: true,
    snapshots: [newer, older],
    baseId: newer.id,
    targetId: "current",
  });

  assert.equal(panel.diff, null);
  panel.compare();
  assert.ok(panel.diff);

  panel.targetId = newer.id;
  panel.selectBase(newer.id);
  assert.equal(panel.targetId, "current");
  assert.ok(panel.diff);

  panel.selectBase("missing");
  assert.equal(panel.diff, null, "基准不存在时清空对比");

  panel.baseId = newer.id;
  panel.targetId = older.id;
  panel.swapCompare();
  assert.equal(panel.baseId, older.id);
  assert.equal(panel.targetId, newer.id);

  panel.targetId = "current";
  panel.swapCompare();
  assert.equal(panel.baseId, older.id, "不可交换时保持原样");

  panel.compareWithCurrent(newer);
  assert.equal(panel.baseId, newer.id);
  assert.equal(panel.targetId, "current");

  panel.diff = {
    variables: Array.from({ length: 5 }, (_, index) => ({
      key: String(index),
      label: `var${index}`,
      before: "0",
      after: "1",
      kind: "changed",
    })),
  };
  assert.equal(panel.previewRows("variables").length, 3);
  assert.deepEqual(panel.previewRows("home"), []);

  panel.openGroup("actors");
  assert.equal(panel.tab, "actors");

  assert.equal(panel.formatTime(0), formatSnapshotTime(0));
  assert.equal(panel.playtimeText(-5), "0:00");
  assert.equal(panel.playtimeText("bad"), "0:00");
  assert.equal(panel.playtimeText(59), "0:59");
  assert.equal(panel.playtimeText(60), "1:00");
  assert.equal(panel.playtimeText(3599), "59:59");
  assert.equal(panel.playtimeText(3600), "1:00:00");
  assert.equal(panel.playtimeText(3661), "1:01:01");

  assert.equal(panel.kindColor("added"), "success");
  assert.equal(panel.kindColor("removed"), "error");
  assert.equal(panel.kindColor("changed"), "primary");
  assert.equal(panel.kindLabel("added"), t("snapshot.kind_added"));
});

test("SnapshotPanel：差异表格使用统一分页并按标签页重置页码", () => {
  const panel = makePanel({
    tab: "variables",
    diff: {
      variables: Array.from({ length: 60 }, (_, index) => ({
        key: String(index),
        label: `var${index}`,
        before: "0",
        after: "1",
        kind: "changed",
      })),
    },
  });

  assert.deepEqual(panel.pagination, { page: 1, itemsPerPage: 25 });
  assert.deepEqual(panel.itemsPerPageOptions, [10, 25, 50, 100]);
  assert.equal(panel.pageCount, 3);
  assert.equal(panel.pagedRows.length, 25);
  assert.equal(panel.pagedRows[0].key, "0");

  panel.jumpToPage(3);
  assert.equal(panel.pagination.page, 3);
  assert.equal(panel.pagedRows.length, 10);
  assert.equal(panel.pagedRows[0].key, "50");
  panel.jumpToPage(99);
  assert.equal(panel.pagination.page, 3);
  panel.jumpToPage(0);
  assert.equal(panel.pagination.page, 1);

  panel.setItemsPerPage(10);
  assert.equal(panel.pagination.itemsPerPage, 10);
  assert.equal(panel.pagination.page, 1);
  assert.equal(panel.pageCount, 6);
  assert.equal(panel.pagedRows.length, 10);
  panel.setItemsPerPage("bad");
  assert.equal(panel.pagination.itemsPerPage, 25);

  panel.pagination.page = 3;
  SnapshotPanel.watch.tab.call(panel, "actors");
  assert.equal(panel.pagination.page, 1);

  panel.pagination.page = 3;
  SnapshotPanel.watch.pageCount.call(panel, 2);
  assert.equal(panel.pagination.page, 2);
});

test("SnapshotPanel：没有基准时 compare 不读取当前游戏", () => {
  let built = 0;
  const panel = makePanel({
    snapshots: [],
    baseId: "",
    currentSnapshot: null,
    refreshCurrent() {
      built++;
    },
  });

  panel.compare();
  assert.equal(panel.diff, null);
  assert.equal(built, 0);
});

test("SnapshotPanel：compare 在目标为当前游戏时按需刷新", () => {
  const older = snapshot("older", { createdAt: 100 });
  const panel = makePanel({
    available: true,
    snapshots: [older],
    baseId: older.id,
    targetId: "current",
    currentSnapshot: null,
  });

  panel.compare();

  assert.ok(panel.currentSnapshot);
  assert.ok(panel.diff);
});

test("SnapshotPanel：编辑名称与说明并关闭对话框", () => {
  const target = snapshot("older", { description: "old" });
  writeSnapshots([target]);

  const panel = makePanel();
  panel.refresh();

  panel.renameSnapshot(panel.snapshots[0]);
  assert.equal(panel.editingId, target.id);
  assert.equal(panel.editName, "older");
  assert.equal(panel.editDescription, "old");
  assert.equal(panel.renameOpen, true);

  panel.editName = "  renamed  ";
  panel.editDescription = " new description ";
  panel.readFailed = true;
  panel.saveSnapshotSummary();

  assert.equal(panel.renameOpen, false);
  assert.equal(panel.readFailed, false);
  assert.equal(panel.snapshots[0].name, "renamed");
  assert.equal(panel.snapshots[0].description, "new description");
  assert.equal(readSnapshots()[0].name, "renamed");

  panel.renameOpen = true;
  panel.editingId = "missing";
  panel.saveSnapshotSummary();
  assert.equal(panel.renameOpen, false, "快照不存在时也关闭对话框");
});

test("SnapshotPanel：拍摄快照通过面板对话框创建并处理取消与异常", () => {
  const originalHandler = Alert.handler;
  const alerts = [];
  Alert.handler = (level, msg) => alerts.push({ level, msg });

  try {
    const panel = makePanel({ available: false });
    panel.takeSnapshot();
    assert.equal(panel.renameOpen, false);
    assert.deepEqual(panel.snapshots, []);

    panel.available = true;
    panel.takeSnapshot();
    assert.equal(panel.renameOpen, true);
    assert.equal(panel.editingId, "");
    assert.ok(panel.editName.startsWith(t("snapshot.defaultName")));
    assert.equal(panel.editDescription, "");
    assert.equal(panel.dialogTitle, t("snapshot.take"));
    assert.deepEqual(panel.snapshots, []);

    panel.editName = "  Custom Name  ";
    panel.editDescription = "  before shop  ";
    panel.readFailed = true;
    panel.saveSnapshotSummary();
    assert.equal(panel.renameOpen, false);
    assert.equal(panel.readFailed, false);
    assert.equal(panel.editingId, "");
    assert.equal(panel.snapshots.length, 1);
    assert.equal(panel.snapshots[0].name, "Custom Name");
    assert.equal(panel.snapshots[0].description, "before shop");
    assert.equal(panel.baseId, panel.snapshots[0].id);
    assert.ok(panel.currentSnapshot);
    assert.ok(panel.diff);
    assert.equal(readSnapshots().length, 1);
    assert.equal(alerts.at(-1)?.level, "success");
    assert.match(alerts.at(-1)?.msg || "", /Custom Name/);

    panel.renameSnapshot(panel.snapshots[0]);
    assert.equal(panel.dialogTitle, t("snapshot.rename"));
    panel.renameOpen = false;

    panel.takeSnapshot();
    panel.editName = "   ";
    panel.saveSnapshotSummary();
    assert.equal(panel.snapshots.length, 2);
    assert.ok(panel.snapshots[0].name.startsWith(t("snapshot.defaultName")));
    assert.equal(panel.snapshots[0].description, "");

    const originalValue = globalThis.$gameVariables.value;
    const originalVariables = globalThis.$dataSystem.variables;
    globalThis.$dataSystem.variables = ["", "Bad"];
    globalThis.$gameVariables.value = () => {
      throw new Error("boom");
    };

    try {
      panel.takeSnapshot();
      panel.editName = "broken";
      panel.saveSnapshotSummary();
      assert.equal(panel.snapshots.length, 2);
      assert.equal(panel.renameOpen, true);
      assert.equal(alerts.at(-1)?.level, "error");
      assert.equal(alerts.at(-1)?.msg, t("common.unexpectedError"));
    } finally {
      globalThis.$dataSystem.variables = originalVariables;
      globalThis.$gameVariables.value = originalValue;
    }

    panel.available = false;
    panel.renameOpen = true;
    panel.saveSnapshotSummary();
    assert.equal(panel.renameOpen, false);
    assert.equal(panel.snapshots.length, 2);

    panel.available = true;
    panel.takeSnapshot();
    panel.renameOpen = false;
    assert.equal(panel.snapshots.length, 2, "取消时不保存");
  } finally {
    Alert.handler = originalHandler;
  }
});

test("SnapshotPanel：删除快照走确认对话框并在基准被删时切换", () => {
  const older = snapshot("older", { createdAt: 100 });
  const newer = snapshot("newer", { createdAt: 200 });
  writeSnapshots([older, newer]);

  const dialogs = [];
  let closed = 0;
  const originalShow = ConfirmDialog.show;
  const originalClose = ConfirmDialog.close;
  ConfirmDialog.show = (options) => dialogs.push(options);
  ConfirmDialog.close = () => {
    closed++;
  };

  try {
    const panel = makePanel();
    panel.refresh();
    assert.equal(panel.baseId, newer.id);

    panel.removeSnapshot(panel.snapshots.find((item) => item.id === newer.id));
    assert.equal(dialogs.length, 1);
    assert.match(dialogs[0].message, /newer/);

    dialogs[0].actions[1].action();

    assert.equal(closed, 1);
    assert.deepEqual(
      panel.snapshots.map((item) => item.id),
      [older.id],
    );
    assert.equal(panel.baseId, older.id);
    assert.equal(readSnapshots().length, 1);

    panel.removeSnapshot(older);
    dialogs[1].actions[1].action();
    assert.deepEqual(panel.snapshots, []);
    assert.equal(panel.baseId, "");
    assert.equal(panel.readFailed, false);
  } finally {
    ConfirmDialog.show = originalShow;
    ConfirmDialog.close = originalClose;
  }
});
