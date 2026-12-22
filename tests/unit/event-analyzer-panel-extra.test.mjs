import test from "node:test";
import assert from "node:assert/strict";

import EventAnalyzerPanel, {
  countNodes,
} from "../../cheat-engine/www/cheat/panels/EventAnalyzerPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { ConfirmDialog } from "../../cheat-engine/www/cheat/js/DialogHelper.js";

function makeGame() {
  return {
    $dataCommonEvents: [
      null,
      {
        id: 1,
        name: "Intro",
        trigger: 1,
        switchId: 2,
        list: [
          { code: 101, indent: 0, parameters: [] },
          { code: 401, indent: 0, parameters: ["Hello"] },
          { code: 0, indent: 0 },
        ],
      },
    ],
    $dataTroops: [
      null,
      {
        id: 1,
        name: "Slimes",
        pages: [
          {
            conditions: { turnValid: true, turnA: 1, turnB: 0 },
            list: [{ code: 121, indent: 0, parameters: [1, 1, 0] }],
          },
        ],
      },
    ],
    $dataMapInfos: [null, { id: 1, name: "Town" }],
    $dataMap: {
      width: 10,
      height: 10,
      events: [
        null,
        {
          id: 1,
          name: "Chest",
          pages: [
            {
              trigger: 0,
              conditions: { switch1Valid: true, switch1Id: 1 },
              list: [{ code: 121, indent: 0, parameters: [1, 1, 0] }],
            },
          ],
        },
      ],
    },
    $gameMap: { mapId: () => 1 },
    $dataSystem: { switches: { 1: "Door", 2: "Quest" }, variables: {} },
    $gameSwitches: { value: () => false, setValue() {} },
    $gameVariables: { value: () => 0, setValue() {} },
    $gameSelfSwitches: { value: () => false, setValue() {} },
    $gamePlayer: { x: 0, y: 0 },
  };
}

function makePanel(overrides = {}) {
  const panel = {
    ...EventAnalyzerPanel.methods,

    entryMode: "browse",
    rootType: "map",
    selectedMapId: 1,
    selectedEventId: 0,
    selectedPageIndex: 0,
    eventSearch: "",
    nearbySearch: "",
    referenceSearch: "",
    availableMaps: [],
    browseRows: [],
    nearbyEvents: [],
    facingEvent: null,
    loadingMaps: false,
    hasSelection: false,
    selectedTitle: "",
    selectedSubtitle: "",
    selectedRecord: null,
    selectedKind: "map",
    pageOptions: [],
    detailTab: "overview",
    treeRows: [],
    referenceRows: [],
    conditionLines: [],
    commandCount: 0,
    triggerLabel: "",
    error: "",
    db: null,
    tracer: null,
    timer: null,

    $nextTick(callback) {
      if (callback) callback();
    },

    ...overrides,
  };

  for (const [name, fn] of Object.entries(EventAnalyzerPanel.computed)) {
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  return panel;
}

test("EventAnalyzerPanel：reload + 地图浏览 + 检查器", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = makeGame();

  try {
    const panel = makePanel();
    panel.reload();

    assert.equal(panel.error, "");
    assert.equal(panel.availableMaps.length, 1);
    assert.equal(panel.selectedMapId, 1);

    await panel.refreshBrowse();
    assert.equal(panel.browseRows.length, 1);
    assert.equal(panel.loadingMaps, false);

    panel.selectBrowse(panel.browseRows[0]);
    await panel.buildInspector();

    assert.equal(panel.hasSelection, true);
    assert.equal(panel.selectedTitle, "Chest");
    assert.equal(panel.pageOptions.length, 1);
    assert.equal(panel.commandCount > 0, true);
    assert.equal(panel.conditionLines.length, 1);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：公共事件 / 敌群浏览与检查器", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = makeGame();

  try {
    const panel = makePanel();
    panel.reload();
    await panel.refreshBrowse();

    panel.rootType = "common";
    await panel.refreshBrowse();
    assert.equal(panel.browseRows[0].name, "Intro");

    panel.selectedEventId = 1;
    panel.buildCommonInspector();
    assert.equal(panel.hasSelection, true);
    assert.equal(panel.selectedKind, "common");
    assert.equal(
      panel.triggerLabel.includes("自动") || panel.triggerLabel.length > 0,
      true,
    );

    panel.rootType = "battle";
    await panel.refreshBrowse();
    assert.equal(panel.browseRows[0].name, "Slimes");

    panel.selectedEventId = 1;
    panel.buildBattleInspector();
    assert.equal(panel.selectedKind, "battle");
    assert.equal(panel.conditionLines.length, 1);

    panel.selectedEventId = 99;
    panel.buildCommonInspector();
    assert.equal(panel.hasSelection, false);

    panel.buildBattleInspector();
    assert.equal(panel.hasSelection, false);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：缺失选择 / 缺失游戏数据", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = makeGame();

  try {
    const panel = makePanel();
    panel.reload();

    panel.selectedEventId = 0;
    await panel.buildInspector();
    assert.equal(panel.hasSelection, false);

    panel.selectedEventId = 99;
    await panel.buildInspector();
    assert.equal(panel.hasSelection, false);

    panel.db = null;
    await panel.buildInspector();
    assert.equal(panel.hasSelection, false);

    panel.entryMode = "facing";
    const before = panel.browseRows.length;
    await panel.refreshBrowse();
    assert.equal(panel.browseRows.length, before);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：reload 在没有游戏窗口时给出提示", () => {
  const originalWindow = globalThis.window;
  globalThis.window = undefined;

  try {
    const panel = makePanel();
    panel.reload();
    assert.ok(panel.error);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：模式切换与生命周期", () => {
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
    const panel = makePanel({
      facingEvent: { mapId: 1, id: 3 },
      selectEvent(mapId, eventId) {
        this.selectedMapId = mapId;
        this.selectedEventId = eventId;
      },
    });

    panel.setEntryMode("facing");
    assert.equal(panel.selectedEventId, 3);

    panel.entryMode = "nearby";
    panel.refreshContext();
    assert.equal(panel.facingEvent, null);

    panel.timer = 1;
    EventAnalyzerPanel.deactivated.call(panel);
    assert.equal(panel.timer, null);

    EventAnalyzerPanel.activated.call(panel);
    assert.equal(panel.timer.active, true);
    callback();
    EventAnalyzerPanel.beforeUnmount.call(panel);
    assert.equal(panel.timer, null);
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});

test("EventAnalyzerPanel：引用写入成功", () => {
  const originalWindow = globalThis.window;
  const game = makeGame();
  let written = null;
  game.$gameSwitches.setValue = (id, value) => {
    written = [id, value];
  };
  globalThis.window = game;

  try {
    const panel = makePanel();
    const row = { type: "switch", id: 1, value: false };
    panel.onReferenceChange(row, true);
    assert.deepEqual(written, [1, true]);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：data 默认值", () => {
  const data = EventAnalyzerPanel.data.call({});
  assert.equal(data.entryMode, "facing");
  assert.equal(data.rootType, "map");
  assert.equal(data.hasSelection, false);
  assert.equal(data.db, null);
});

test("EventAnalyzerPanel：reload 会用新数据重建当前选中的事件", () => {
  const originalWindow = globalThis.window;
  globalThis.window = makeGame();

  try {
    const panel = makePanel({
      hasSelection: true,
      selectedEventId: 1,
      selectedMapId: 1,
    });
    let built = 0;
    panel.buildInspector = () => {
      built++;
    };

    panel.reload();
    assert.equal(built, 1);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：reload 保留已有地图选择 / refreshContext 无数据", () => {
  const originalWindow = globalThis.window;
  globalThis.window = makeGame();

  try {
    const panel = makePanel({ selectedMapId: 7 });
    panel.reload();
    assert.equal(panel.selectedMapId, 7);

    globalThis.window = undefined;
    panel.refreshContext();
    assert.equal(panel.facingEvent, null);

    globalThis.window = { $gameMap: null };
    panel.refreshContext();
    assert.equal(panel.nearbyEvents.length, 0);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：模式 / 类型 / 地图切换", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = makeGame();

  try {
    const panel = makePanel({
      entryMode: "browse",
      facingEvent: { mapId: 1, id: 1 },
    });

    let refreshes = 0;
    panel.refreshBrowse = async () => {
      refreshes++;
    };
    panel.selectEvent = (mapId, eventId) => {
      panel.selectedMapId = mapId;
      panel.selectedEventId = eventId;
    };

    panel.setEntryMode("facing");
    assert.equal(panel.selectedEventId, 1);

    panel.setEntryMode("browse");
    assert.equal(refreshes, 1);

    await panel.onRootTypeChange();
    await panel.onMapChange();
    assert.equal(refreshes, 3);

    panel.facingEvent = null;
    panel.inspectFacing();
    assert.equal(panel.selectedEventId, 0);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：buildInspector 公共 / 敌群 / 异常分支", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = makeGame();

  try {
    const panel = makePanel();
    panel.reload();

    panel.entryMode = "browse";
    panel.rootType = "common";
    panel.selectedEventId = 1;
    await panel.buildInspector();
    assert.equal(panel.selectedKind, "common");

    panel.rootType = "battle";
    panel.selectedEventId = 1;
    await panel.buildInspector();
    assert.equal(panel.selectedKind, "battle");

    panel.rootType = "map";
    panel.selectedEventId = 1;
    panel.db.loadMap = async () => {
      throw new Error("load failed");
    };
    await panel.buildInspector();
    assert.ok(panel.error);

    panel.db.loadMap = async () => {
      throw "string error";
    };
    await panel.buildInspector();
    assert.equal(panel.error, "string error");
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：refreshBrowse 捕获异常", async () => {
  const panel = makePanel({
    entryMode: "browse",
    rootType: "map",
    db: {
      loadMap: async () => {
        throw new Error("boom");
      },
      getMapEvents: () => [],
    },
  });

  await panel.refreshBrowse();
  assert.ok(panel.error);
  assert.equal(panel.loadingMaps, false);
});

test("EventAnalyzerPanel：created / inspectFacing / 无游戏写入", () => {
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  const originalWindow = globalThis.window;
  let timerCallback = null;

  globalThis.setInterval = (fn) => {
    timerCallback = fn;
    return 7;
  };
  globalThis.clearInterval = () => {};
  globalThis.window = undefined;

  try {
    const panel = makePanel({
      reload() {
        this.reloaded = true;
      },
      refreshContext() {
        this.refreshed = true;
      },
    });

    EventAnalyzerPanel.created.call(panel);
    assert.equal(panel.reloaded, true);
    assert.equal(panel.timer.active, true);
    timerCallback();
    assert.equal(panel.refreshed, true);

    panel.onReferenceChange({ type: "switch", id: 1 }, true);

    EventAnalyzerPanel.deactivated.call(panel);
    assert.equal(panel.timer, null);

    panel.facingEvent = { mapId: 1, id: 3 };
    panel.selectEvent = (mapId, eventId) => {
      panel.selectedMapId = mapId;
      panel.selectedEventId = eventId;
    };
    panel.inspectFacing();
    assert.equal(panel.selectedEventId, 3);
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：独立窗口 opener 与异常", () => {
  const originalWindow = globalThis.window;
  const game = makeGame();

  try {
    globalThis.window = {
      __CHEAT_STANDALONE__: true,
      opener: game,
    };

    const panel = makePanel();
    panel.reload();
    assert.equal(panel.availableMaps.length, 1);

    globalThis.window = {};
    Object.defineProperty(globalThis.window, "opener", {
      get() {
        throw new Error("blocked");
      },
    });
    globalThis.window.__CHEAT_STANDALONE__ = true;

    const second = makePanel();
    assert.doesNotThrow(() => second.reload());
  } finally {
    globalThis.window = originalWindow;
  }
});

test("countNodes：跳过空节点", () => {
  assert.equal(countNodes([null, { kind: "command" }, undefined]), 1);
});

test("EventAnalyzerPanel：selectedMapId 为 0 时采用当前地图", () => {
  const originalWindow = globalThis.window;
  globalThis.window = makeGame();

  try {
    const panel = makePanel({ selectedMapId: 0 });
    panel.reload();
    assert.equal(panel.selectedMapId, 1);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：refreshContext 成功路径", () => {
  const originalWindow = globalThis.window;
  const originalPlayer = globalThis.$gamePlayer;
  const originalParty = globalThis.$gameParty;
  const originalMap = globalThis.$gameMap;
  const originalSystem = globalThis.$gameSystem;
  const game = makeGame();
  game.$gameMap = {
    mapId: () => 1,
    event: () => null,
    eventsXy: () => [],
    roundXWithDirection: () => 0,
    roundYWithDirection: () => 0,
  };
  game.$gamePlayer = { x: 0, y: 0, direction: () => 2 };
  game.$gameParty = {};
  game.$gameSystem = {};
  game.$dataMap.events = [null, { id: 1, name: "A", x: 1, y: 0 }];

  globalThis.window = game;
  globalThis.$gamePlayer = game.$gamePlayer;
  globalThis.$gameParty = game.$gameParty;
  globalThis.$gameMap = game.$gameMap;
  globalThis.$gameSystem = game.$gameSystem;

  try {
    const panel = makePanel({ entryMode: "nearby" });
    panel.refreshContext();
    assert.equal(panel.nearbyEvents.length, 1);
    assert.equal(panel.facingEvent, null);

    // 内容不变时保留原数组引用，避免每秒重渲染列表
    const firstRows = panel.nearbyEvents;
    panel.refreshContext();
    assert.equal(panel.nearbyEvents, firstRows);
  } finally {
    globalThis.window = originalWindow;
    globalThis.$gamePlayer = originalPlayer;
    globalThis.$gameParty = originalParty;
    globalThis.$gameMap = originalMap;
    globalThis.$gameSystem = originalSystem;
  }
});

test("runWholePage / runFromNode / sourceListForRow：节点级执行入口", () => {
  const panel = makePanel({
    selectedCommandList: [{ code: 1 }, { code: 2 }],
    pendingRunRow: null,
    confirmRun: false,
    db: {
      getCommonEvent: () => ({ list: [{ code: 3 }, { code: 4 }] }),
    },
  });

  panel.runWholePage();
  assert.equal(panel.confirmRun, true);
  assert.equal(panel.pendingRunRow, null);

  const row = { eventKey: "common:5", commandIndex: 1 };
  panel.runFromNode(row);
  assert.equal(panel.confirmRun, true);
  assert.equal(panel.pendingRunRow, row);

  assert.deepEqual(panel.sourceListForRow(row), [{ code: 3 }, { code: 4 }]);
  assert.deepEqual(panel.sourceListForRow(null), [{ code: 1 }, { code: 2 }]);

  panel.db = { getCommonEvent: () => null };
  assert.deepEqual(panel.sourceListForRow(row), []);
  panel.db = null;
  assert.deepEqual(panel.sourceListForRow(row), [{ code: 1 }, { code: 2 }]);

  panel.runFromNode({ commandIndex: null });
  assert.equal(panel.pendingRunRow, row);
});

test("runCommands：从节点开始执行并截取指令列表", () => {
  const setups = [];
  const originalWindow = globalThis.window;
  const originalHandler = Alert.handler;
  const messages = [];

  globalThis.window = {
    $gameMap: {
      mapId: () => 1,
      _interpreter: {
        isRunning: () => false,
        setup(list, eventId) {
          setups.push({ list, eventId });
        },
      },
    },
  };
  Alert.handler = (level, message) => messages.push([level, message]);

  try {
    const panel = makePanel({
      selectedKind: "common",
      selectedMapId: 1,
      selectedEventId: 2,
      selectedCommandList: [{ code: 1 }, { code: 2 }],
      confirmRun: true,
      pendingRunRow: null,
      db: {
        getCommonEvent: () => ({ list: [{ code: 3 }, { code: 4 }] }),
      },
    });

    panel.runFromNode({ eventKey: "common:1", commandIndex: 1 });
    panel.runCommands();

    assert.deepEqual(setups[0].list, [{ code: 4 }]);
    assert.equal(panel.confirmRun, false);
    assert.equal(panel.pendingRunRow, null);
    assert.equal(messages.length, 1);

    // 整页执行
    panel.pendingRunRow = null;
    panel.runWholePage();
    panel.runCommands();
    assert.deepEqual(setups[1].list, [{ code: 1 }, { code: 2 }]);

    // 其他地图 / 战斗 / 忙碌返回不同提示
    panel.selectedKind = "map";
    panel.selectedMapId = 2;
    panel.runWholePage();
    panel.runCommands();
    assert.equal(messages.at(-1)[0], "warn");

    panel.selectedKind = "battle";
    panel.selectedMapId = 1;
    panel.runWholePage();
    panel.runCommands();
    assert.equal(messages.at(-1)[0], "warn");

    panel.selectedKind = "common";
    globalThis.window.$gameMap._interpreter.isRunning = () => true;
    panel.runWholePage();
    panel.runCommands();
    assert.equal(messages.at(-1)[0], "warn");
  } finally {
    globalThis.window = originalWindow;
    Alert.handler = originalHandler;
  }
});

test("preloadAllMaps：预载地图并支持停止", async () => {
  const loaded = [];
  let stopAfter = 1;
  const panel = makePanel({
    entryMode: "facing",
    preload: { running: false, stop: false, done: 0, total: 0 },
    db: {
      getAllMapInfos: () => [
        { id: 1, name: "A" },
        { id: 2, name: "B" },
      ],
      loadMap: async (id) => {
        loaded.push(id);
        stopAfter -= 1;

        if (stopAfter === 0) {
          panel.preload.stop = true;
        }

        return true;
      },
    },
  });

  await panel.preloadAllMaps();
  assert.deepEqual(loaded, [1]);
  assert.equal(panel.preload.running, false);
  assert.equal(panel.preload.done, 1);

  const noDb = makePanel({
    preload: { running: false, stop: false, done: 0, total: 0 },
    db: null,
  });
  await noDb.preloadAllMaps();
  assert.equal(noDb.preload.done, 0);

  let refreshed = 0;
  const errorPanel = makePanel({
    entryMode: "browse",
    rootType: "map",
    preload: { running: false, stop: false, done: 0, total: 0 },
    refreshBrowse: async () => {
      refreshed += 1;
    },
    db: {
      getAllMapInfos: () => [{ id: 1 }],
      loadMap: async () => {
        throw new Error("read failed");
      },
    },
  });
  await errorPanel.preloadAllMaps();
  assert.equal(errorPanel.error, "read failed");
  assert.equal(errorPanel.preload.running, false);
  assert.equal(refreshed, 1);
});

test("confirmTriggerCommonEvent / triggerCommonEvent：确认后通过游戏队列执行公共事件", () => {
  const originalWindow = globalThis.window;
  const originalShow = ConfirmDialog.show;
  const originalHandler = Alert.handler;
  const messages = [];
  const reserved = [];
  let dialog = null;

  try {
    globalThis.window = {
      $gameTemp: {
        reserveCommonEvent(id) {
          reserved.push(id);
        },
      },
    };
    ConfirmDialog.show = (options) => {
      dialog = options;
    };
    Alert.handler = (level, message) => messages.push([level, message]);

    const panel = makePanel({
      selectedEventId: 7,
      db: {
        getCommonEvent: (id) =>
          id === 7 ? { id: 7, name: "Heal Party" } : null,
      },
    });

    assert.equal(panel.confirmTriggerCommonEvent(), true);
    assert.ok(dialog);
    assert.match(dialog.message, /Heal Party/);

    // 执行确认按钮的动作
    const confirmAction = dialog.actions.find(
      (item) => item.icon === "mdi-play",
    );
    confirmAction.action();
    assert.deepEqual(reserved, [7]);
    assert.equal(messages.at(-1)[0], "success");

    assert.equal(panel.triggerCommonEvent(), true);
    assert.deepEqual(reserved, [7, 7]);

    // 缺少事件 / 缺少 $gameTemp
    panel.selectedEventId = 99;
    assert.equal(panel.confirmTriggerCommonEvent(), false);
    panel.selectedEventId = 7;
    delete globalThis.window.$gameTemp;
    assert.equal(panel.triggerCommonEvent(), false);
    assert.equal(messages.at(-1)[0], "error");

    globalThis.window.$gameTemp = {
      reserveCommonEvent() {
        throw new Error("boom");
      },
    };
    assert.equal(panel.triggerCommonEvent(), false);
    assert.equal(messages.at(-1)[0], "error");
  } finally {
    ConfirmDialog.show = originalShow;
    Alert.handler = originalHandler;
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
});
