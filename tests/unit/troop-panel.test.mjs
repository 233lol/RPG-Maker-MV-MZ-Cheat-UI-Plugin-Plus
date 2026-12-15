import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import TroopPanel from "../../cheat-engine/www/cheat/panels/TroopPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { ConfirmDialog } from "../../cheat-engine/www/cheat/js/DialogHelper.js";

class Scene_Map {}
class Scene_Battle {}

function makeGame(overrides = {}) {
  const troop = { _enemies: [], members: () => [], makeUniqueNames() {} };

  return {
    Scene_Map,
    Scene_Battle,
    Game_Enemy: class {},
    SceneManager: { _scene: new Scene_Map(), push() {} },
    BattleManager: { _phase: "input", setup() {} },
    $gameMap: {
      mapId: () => 1,
      events: () => [],
      isEventRunning: () => false,
    },
    $gamePlayer: { isTransferring: () => false, makeEncounterCount() {} },
    $gameMessage: { isBusy: () => false },
    $gameTroop: troop,
    $dataTroops: [
      null,
      {
        id: 1,
        name: "Slimes",
        members: [
          { enemyId: 1, x: 100, y: 200, hidden: false },
          { enemyId: 1, x: 200, y: 200, hidden: true },
        ],
      },
    ],
    $dataEnemies: [null, { id: 1, name: "Slime" }, { id: 2, name: "Bat" }],
    ...overrides,
  };
}

function makePanel(extra = {}) {
  return {
    ...TroopPanel.methods,
    troops: [],
    enemyOptions: [],
    mapBattleEvents: [],
    search: "",
    customEnemyIds: [],
    reinforceEnemyId: null,
    inBattle: false,
    blockReason: "",
    canReinforceNow: false,
    timer: null,
    ...extra,
  };
}

function computed(name, panel) {
  return TroopPanel.computed[name].call(panel);
}

const originalConfirmShow = ConfirmDialog.show;

afterEach(() => {
  delete globalThis.window;
  Alert.handler = null;
  ConfirmDialog.show = originalConfirmShow;
});

test("TroopPanel：data / headers / filteredTroops", () => {
  const data = TroopPanel.data.call({});
  assert.deepEqual(data.troops, []);
  assert.deepEqual(data.enemyOptions, []);
  assert.deepEqual(data.mapBattleEvents, []);
  assert.equal(data.search, "");
  assert.deepEqual(data.customEnemyIds, []);
  assert.equal(data.reinforceEnemyId, null);
  assert.equal(data.inBattle, false);
  assert.equal(data.blockReason, "");
  assert.equal(data.canReinforceNow, false);
  assert.equal(data.timer, null);

  assert.deepEqual(
    computed("headers", {}).map((header) => header.key),
    ["name", "members", "actions"],
  );

  const troops = [
    {
      id: 1,
      name: "Slimes",
      members: [{ name: "Slime" }, { name: "Bat" }],
    },
    { id: 2, name: "Goblins", members: [{ name: "Goblin" }] },
  ];

  assert.deepEqual(
    computed("filteredTroops", { troops, search: "" }).map((row) => row.id),
    [1, 2],
  );
  assert.deepEqual(
    computed("filteredTroops", { troops, search: "bat" }).map((row) => row.id),
    [1],
  );
  assert.deepEqual(
    computed("filteredTroops", { troops, search: "2" }).map((row) => row.id),
    [2],
  );
});

test("TroopPanel：状态文案 / 可战斗判断", () => {
  assert.equal(computed("canStartBattle", { blockReason: "" }), true);
  assert.equal(computed("canStartBattle", { blockReason: "in-battle" }), false);

  assert.equal(
    computed("statusText", makePanel({ inBattle: true, blockReason: "" })),
    "正在战斗中：可以召唤增援",
  );
  assert.equal(
    computed(
      "statusText",
      makePanel({ inBattle: false, blockReason: "message" }),
    ),
    "对话框 / 选项正在显示，请先关闭",
  );
  assert.equal(
    computed("statusText", makePanel({ inBattle: false, blockReason: "" })),
    "当前地图可以发起战斗",
  );

  assert.equal(
    computed("statusType", { inBattle: true, blockReason: "" }),
    "info",
  );
  assert.equal(
    computed("statusType", { inBattle: false, blockReason: "message" }),
    "warning",
  );
  assert.equal(
    computed("statusType", { inBattle: false, blockReason: "" }),
    "success",
  );

  const reasonLabels = {
    "in-battle": "已经在战斗中",
    "not-map": "当前不在可发起战斗的地图场景",
    "event-running": "有地图事件正在运行，请先等它结束",
    message: "对话框 / 选项正在显示，请先关闭",
    transferring: "地图正在传送中",
    "no-game": "游戏尚未加载完成",
  };

  for (const [reason, expected] of Object.entries(reasonLabels)) {
    assert.equal(TroopPanel.methods.reasonLabel.call({}, reason), expected);
  }
  assert.equal(
    TroopPanel.methods.reasonLabel.call({}, "unknown"),
    "操作失败，详情见控制台",
  );
});

test("TroopPanel：成员摘要与敌群名称", () => {
  const panel = makePanel({
    troops: [
      { id: 1, name: "Slimes" },
      { id: 2, name: "Goblins" },
    ],
  });

  assert.equal(
    TroopPanel.methods.memberSummary.call(panel, { members: [] }),
    "（空敌群）",
  );
  assert.equal(
    TroopPanel.methods.memberSummary.call(panel, {
      members: [
        { name: "Slime", hidden: false },
        { name: "Bat", hidden: true },
      ],
    }),
    `Slime, Bat (隐藏)`,
  );

  assert.equal(TroopPanel.methods.troopLabel.call(panel, 2), "Goblins");
  assert.equal(TroopPanel.methods.troopLabel.call(panel, 9), "#9");
});

test("TroopPanel：定时器与生命周期", () => {
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  const timers = new Map();
  let nextId = 1;
  let refreshed = 0;

  globalThis.setInterval = (callback, delay) => {
    const id = nextId++;
    timers.set(id, { callback, delay });
    return id;
  };
  globalThis.clearInterval = (id) => timers.delete(id);

  try {
    const panel = makePanel({
      refresh() {
        refreshed += 1;
      },
    });

    TroopPanel.methods.startTimer.call(panel);
    TroopPanel.methods.startTimer.call(panel);
    assert.equal(timers.size, 1);
    assert.equal([...timers.values()][0].delay, 1000);

    [...timers.values()][0].callback();
    assert.equal(refreshed, 1);

    TroopPanel.methods.stopTimer.call(panel);
    TroopPanel.methods.stopTimer.call(panel);
    assert.equal(timers.size, 0);

    const calls = [];
    const hooks = makePanel({
      refresh() {
        calls.push("refresh");
      },
      startTimer() {
        calls.push("start");
      },
      stopTimer() {
        calls.push("stop");
      },
    });

    TroopPanel.created.call(hooks);
    TroopPanel.mounted.call(hooks);
    TroopPanel.activated.call(hooks);
    TroopPanel.deactivated.call(hooks);
    TroopPanel.beforeUnmount.call(hooks);
    assert.deepEqual(calls, [
      "refresh",
      "start",
      "refresh",
      "start",
      "stop",
      "stop",
    ]);
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});

test("TroopPanel.refresh：没有游戏时清空并标记 no-game", () => {
  const panel = makePanel({
    troops: [{ id: 1 }],
    enemyOptions: [{ id: 1 }],
    mapBattleEvents: [{ eventId: 1 }],
    inBattle: true,
    canReinforceNow: true,
  });

  TroopPanel.methods.refresh.call(panel);

  assert.deepEqual(panel.troops, []);
  assert.deepEqual(panel.enemyOptions, []);
  assert.deepEqual(panel.mapBattleEvents, []);
  assert.equal(panel.inBattle, false);
  assert.equal(panel.blockReason, "no-game");
  assert.equal(panel.canReinforceNow, false);
});

test("TroopPanel.refresh：读取敌群 / 敌人选项 / 地图战斗事件", () => {
  const live = {
    _eventId: 3,
    _pageIndex: 0,
    page: () => ({ list: [{ code: 301, parameters: [1, true, false] }] }),
  };
  globalThis.window = makeGame({
    $gameMap: {
      mapId: () => 1,
      events: () => [live],
      isEventRunning: () => false,
    },
    $dataMap: {
      events: {
        3: { id: 3, name: "Boss", pages: [{ list: [] }] },
      },
    },
  });

  const panel = makePanel({ reinforceEnemyId: 99 });
  TroopPanel.methods.refresh.call(panel);

  assert.deepEqual(
    panel.troops.map((troop) => troop.name),
    ["Slimes"],
  );
  assert.deepEqual(
    panel.enemyOptions.map((option) => option.name),
    ["Slime", "Bat"],
  );
  assert.deepEqual(panel.mapBattleEvents, [
    { eventId: 3, name: "Boss", troopId: 1, pageIndex: 0 },
  ]);
  assert.equal(panel.inBattle, false);
  assert.equal(panel.blockReason, "");
  assert.equal(panel.reinforceEnemyId, null);
});

test("TroopPanel.refresh：静态表与未变化的地图事件复用旧引用", () => {
  let pageIndex = 0;
  const live = {
    _eventId: 3,
    get _pageIndex() {
      return pageIndex;
    },
    page: () => ({ list: [{ code: 301, parameters: [1, true, false] }] }),
  };
  const game = makeGame({
    $gameMap: {
      mapId: () => 1,
      events: () => [live],
      isEventRunning: () => false,
    },
    $dataMap: {
      events: {
        3: { id: 3, name: "Boss", pages: [{ list: [] }] },
      },
    },
  });
  globalThis.window = game;
  const panel = makePanel();

  TroopPanel.methods.refresh.call(panel);
  const troops = panel.troops;
  const enemyOptions = panel.enemyOptions;
  const mapEvents = panel.mapBattleEvents;

  TroopPanel.methods.refresh.call(panel);
  assert.equal(panel.troops, troops);
  assert.equal(panel.enemyOptions, enemyOptions);
  assert.equal(panel.mapBattleEvents, mapEvents);
  assert.equal(TroopPanel.methods.troopLabel.call(panel, 1), "Slimes");

  pageIndex = 1;
  TroopPanel.methods.refresh.call(panel);
  assert.notEqual(panel.mapBattleEvents, mapEvents);

  game.$dataEnemies = [null, { id: 1, name: "New Slime" }];
  TroopPanel.methods.refresh.call(panel);
  assert.notEqual(panel.troops, troops);
  assert.notEqual(panel.enemyOptions, enemyOptions);

  globalThis.window = undefined;
  TroopPanel.methods.refresh.call(panel);
  assert.equal(panel.blockReason, "no-game");

  globalThis.window = makeGame({
    $gameMap: {
      mapId() {
        throw new Error("mapId failed");
      },
      events() {
        throw new Error("events failed");
      },
      isEventRunning: () => false,
    },
  });
  assert.doesNotThrow(() => TroopPanel.methods.refresh.call(panel));
  assert.equal(
    TroopPanel.methods.mapBattleEventsSignature
      .call(panel, {
        $gameMap: null,
        $dataMap: null,
      })
      .includes("static"),
    true,
  );
});

test("TroopPanel：客户端分页、排序与表头比较器", () => {
  const troops = [
    { id: 1, name: "Zombies", members: [] },
    { id: 2, name: "Alpines", members: [] },
  ];
  const panel = makePanel({
    troops,
    filteredTroops: troops,
    pagination: { page: 1, itemsPerPage: 1 },
    sortBy: [],
  });
  for (const [name, fn] of Object.entries(TroopPanel.computed)) {
    if (Object.prototype.hasOwnProperty.call(panel, name)) continue;
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  assert.equal(TroopPanel.computed.pageCount.call(panel), 2);
  assert.deepEqual(
    TroopPanel.computed.pagedTroops.call(panel).map((row) => row.name),
    ["Zombies"],
  );

  panel.sortBy = [{ key: "name", order: "asc" }];
  assert.deepEqual(
    TroopPanel.computed.sortedTroops.call(panel).map((row) => row.name),
    ["Alpines", "Zombies"],
  );
  assert.equal(
    TroopPanel.computed.sortComparators.call(panel).name("A", "B") < 0,
    true,
  );

  panel.onSortChange("bad");
  assert.deepEqual(panel.sortBy, []);
  panel.onSortChange([{ key: "name", order: "desc" }]);
  assert.deepEqual(panel.sortBy, [{ key: "name", order: "desc" }]);
  panel.jumpToPage(2);
  assert.equal(panel.pagination.page, 2);

  panel.pagination.page = 5;
  TroopPanel.watch.pageCount.call(panel, 2);
  assert.equal(panel.pagination.page, 2);
  TroopPanel.watch.search.call(panel);
  assert.equal(panel.pagination.page, 1);
  TroopPanel.watch.sortBy.call(panel);
  assert.equal(panel.pagination.page, 1);

  assert.equal(panel.filteredTroops.length, 2);
  assert.equal(Array.isArray(panel.sortedTroops), true);
});

test("TroopPanel：确认弹窗 / 战斗被阻止", () => {
  const calls = [];
  Alert.handler = (type, text) => calls.push([type, text]);

  const panel = makePanel({ canStartBattle: false, blockReason: "message" });
  const troop = { id: 1, name: "Slimes", members: [] };

  TroopPanel.methods.confirmStartTroop.call(panel, troop);
  TroopPanel.methods.confirmStartCustom.call(panel);
  TroopPanel.methods.confirmRunMapEvent.call(panel, { name: "Boss" });

  assert.equal(calls.length, 3);
  assert.equal(
    calls[0][1],
    TroopPanel.methods.reasonLabel.call(panel, "message"),
  );
});

test("TroopPanel：确认启动敌群 / 自定义战斗 / 地图事件", () => {
  const shown = [];
  ConfirmDialog.show = (options) => shown.push(options);

  const panel = makePanel({
    canStartBattle: true,
    blockReason: "",
    enemyOptions: [
      { id: 1, name: "Slime" },
      { id: 2, name: "Bat" },
    ],
    customEnemyIds: [1, 9],
    troops: [{ id: 1, name: "Slimes" }],
  });

  const started = [];
  panel.doStartTroop = (troop) => started.push(["troop", troop.id]);
  panel.doStartCustom = () => started.push(["custom"]);
  panel.doRunMapEvent = (row) => started.push(["event", row.eventId]);

  TroopPanel.methods.confirmStartTroop.call(panel, {
    id: 1,
    name: "Slimes",
    members: [],
  });
  assert.match(shown[0].message, /Slimes/);
  shown[0].actions[1].action();
  assert.deepEqual(started[0], ["troop", 1]);

  TroopPanel.methods.confirmStartCustom.call(panel);
  assert.match(shown[1].message, /Slime/);
  assert.match(shown[1].message, /#9/);
  shown[1].actions[1].action();
  assert.deepEqual(started[1], ["custom"]);

  TroopPanel.methods.confirmRunMapEvent.call(panel, {
    eventId: 3,
    name: "Boss",
    troopId: 1,
  });
  assert.match(shown[2].message, /Boss/);
  assert.match(shown[2].message, /Slimes/);
  shown[2].actions[1].action();
  assert.deepEqual(started[2], ["event", 3]);

  // 没有选择敌人时直接返回，不弹确认框
  panel.customEnemyIds = [];
  TroopPanel.methods.confirmStartCustom.call(panel);
  assert.equal(shown.length, 3);
});

test("TroopPanel：执行失败时提示原因", () => {
  const calls = [];
  Alert.handler = (type, text) => calls.push([type, text]);

  const panel = makePanel({ refresh() {} });

  TroopPanel.methods.doStartTroop.call(panel, { id: 1, name: "Slimes" });
  TroopPanel.methods.doStartCustom.call(panel);
  TroopPanel.methods.doRunMapEvent.call(panel, {
    eventId: 1,
    name: "Boss",
    troopId: 1,
  });
  TroopPanel.methods.doReinforce.call(panel);

  assert.equal(calls.length, 3, "没有 id 的增援不应提示");

  panel.reinforceEnemyId = 1;
  TroopPanel.methods.doReinforce.call(panel);
  assert.equal(calls.length, 4);
  assert.ok(calls.every(([type]) => type === "warn"));
});
