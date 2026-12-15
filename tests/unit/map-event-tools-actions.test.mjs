import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { mapEventToolsMethods } from "../../cheat-engine/www/cheat/js/map-event/tools-actions.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { GeneralCheat } from "../../cheat-engine/www/cheat/js/CheatHelper.js";
import { ConfirmDialog } from "../../cheat-engine/www/cheat/js/DialogHelper.js";

const GLOBALS = [
  "$gameMap",
  "$gamePlayer",
  "$gameParty",
  "$gameSystem",
  "$gameSwitches",
  "$gameVariables",
  "$gameSelfSwitches",
  "$dataItems",
  "$dataCommonEvents",
  "$gameTemp",
];

function makeSelfSwitches() {
  const values = new Map();
  const writes = [];

  return {
    values,
    writes,
    value(target) {
      return values.get(target.join(":")) || false;
    },
    setValue(target, value) {
      writes.push([target, value]);
      values.set(target.join(":"), value);
    },
  };
}

function makePanel(overrides = {}) {
  return {
    ...mapEventToolsMethods,
    currentMapId: 4,
    mapEvents: [
      {
        id: 1,
        name: "Villager",
        x: 2,
        y: 3,
        pages: [
          {
            trigger: 0,
            priority: 1,
            moveType: 0,
            image: { characterName: "Actor1" },
            list: [{ code: 401, parameters: ["Hello"] }],
            conditions: {},
          },
        ],
      },
    ],
    markerRows: [],
    selfSwitchKeys: ["A", "B", "C", "D"],
    isCanvasVisible: false,
    needsRedraw: false,
    $nextTick(callback) {
      if (callback) callback();
    },
    focusMarker(id) {
      this.focusedMarker = id;
    },
    renderMap() {
      this.renderedMaps = (this.renderedMaps || 0) + 1;
    },
    eventTools: {
      show: false,
      selectedEventId: 0,
      selectionPinned: false,
      selfSwitches: { A: false, B: false, C: false, D: false },
      commonEventId: null,
      rows: [],
    },
    ...overrides,
  };
}

function installGame(selfSwitches = makeSelfSwitches()) {
  globalThis.$gamePlayer = { x: 0, y: 0, direction: () => 0 };
  globalThis.$gameParty = { members: () => [] };
  globalThis.$gameSystem = {};
  globalThis.$gameMap = {
    _events: {
      1: {
        _eventId: 1,
        _pageIndex: 0,
        page: () => ({
          trigger: 0,
          priority: 1,
          moveType: 0,
          image: { characterName: "Actor1" },
          list: [{ code: 401, parameters: ["Hello"] }],
          conditions: {},
        }),
      },
    },
  };
  globalThis.$gameSwitches = { value: () => false };
  globalThis.$gameVariables = { value: () => 0 };
  globalThis.$gameSelfSwitches = selfSwitches;
  globalThis.$dataItems = [null, { id: 1, name: "Potion" }];

  return selfSwitches;
}

function captureAlerts(t) {
  const alerts = [];

  t.after(() => {
    Alert.handler = null;
    Alert.pending = [];
  });
  Alert.setHandler((level, msg) => alerts.push({ level, msg }));

  return alerts;
}

beforeEach(() => {
  for (const name of GLOBALS) {
    delete globalThis[name];
  }
});

afterEach(() => {
  for (const name of GLOBALS) {
    delete globalThis[name];
  }
});

test("openMarkerEventEditor / copySelectedMarkerCoords：地图标记快捷操作", async (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();
  const original = GeneralCheat.openCheatModal;
  const calls = [];

  t.after(() => {
    GeneralCheat.openCheatModal = original;
  });
  GeneralCheat.openCheatModal = (...args) => calls.push(args);

  assert.equal(panel.openMarkerEventEditor(), false);
  assert.deepEqual(calls, []);

  panel.selectedMarker = { id: "event-3", eventId: 3, x: 7, y: 8 };
  assert.equal(panel.openMarkerEventEditor(), true);
  assert.deepEqual(calls, [
    ["event-analyzer-panel", { initialMapId: 4, initialEventId: 3 }],
  ]);

  assert.equal(await panel.copySelectedMarkerCoords(), false);
  assert.equal(alerts.at(-1).level, "warn");

  const copied = [];
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      clipboard: {
        async writeText(text) {
          copied.push(text);
        },
      },
    },
  });
  t.after(() => {
    delete globalThis.navigator;
  });

  assert.equal(await panel.copySelectedMarkerCoords(), true);
  assert.deepEqual(copied, ["7, 8"]);
  assert.equal(alerts.at(-1).level, "success");

  panel.selectedMarker = null;
  assert.equal(await panel.copySelectedMarkerCoords(), false);
});

test("openEventTools：打开对话框、刷新行并初始化选中事件", () => {
  installGame();
  const calls = [];
  const panel = makePanel({
    eventOptions: [
      { id: 1, name: "Villager", title: "1: Villager", x: 2, y: 3 },
    ],
    refreshEventRows() {
      calls.push("rows");
      return [];
    },
    initializeEventTools() {
      calls.push("init");
    },
  });

  panel.openEventTools();

  assert.equal(panel.eventTools.show, true);
  assert.deepEqual(calls, ["rows", "init"]);
});

test("refreshEventRows：没有 eventTools 时返回空数组", () => {
  const panel = makePanel({ eventTools: null });

  assert.deepEqual(panel.refreshEventRows(), []);
});

test("getSelectedInspectorRow / selectEventRow / syncEventToolsSelection：无效输入被忽略", () => {
  installGame();
  const panel = makePanel();

  panel.eventTools.rows = [{ id: 2, name: "Chest" }];
  panel.eventTools.selectedEventId = 2;
  assert.equal(panel.getSelectedInspectorRow().name, "Chest");

  panel.eventTools.selectedEventId = 99;
  assert.equal(panel.getSelectedInspectorRow(), null);

  panel.eventTools.rows = null;
  assert.equal(panel.getSelectedInspectorRow(), null);
  assert.equal(panel.selectEventRow(null), undefined);
  assert.equal(panel.selectEventRow({ id: -1 }), undefined);
  assert.equal(panel.syncEventToolsSelection(null), undefined);
  assert.equal(panel.syncEventToolsSelection({ eventId: 0 }), undefined);
});

test("selectEventRow / syncEventToolsSelection：选中事件后固定选择并定位地图", () => {
  const selfSwitches = installGame();
  selfSwitches.setValue([4, 2, "C"], true);
  const panel = makePanel();

  panel.eventTools.rows = [
    { id: 2, name: "Chest", x: 5, y: 6, kind: "treasure" },
  ];
  panel.markerRows = [{ id: "marker-2", eventId: 2 }];
  panel.selectEventRow({ id: 2 });

  assert.equal(panel.eventTools.selectedEventId, 2);
  assert.equal(panel.eventTools.selectionPinned, true);
  assert.equal(panel.eventTools.selfSwitches.C, true);
  assert.equal(panel.focusedMarker, "marker-2");

  panel.eventTools.selectionPinned = false;
  panel.syncEventToolsSelection({ eventId: 2 });
  assert.equal(panel.eventTools.selectedEventId, 2);
  assert.equal(panel.eventTools.selectionPinned, true);
});

test("focusSelectedEventOnMap：优先复用地图标记，没有标记时按静态坐标定位", () => {
  installGame();
  const panel = makePanel();

  panel.focusSelectedEventOnMap();
  assert.equal(panel.focusedMarker, undefined, "未选中事件时不做任何事");

  panel.eventTools.rows = [
    { id: 2, name: "Chest", x: 5.25, y: 6, kind: "treasure" },
  ];
  panel.eventTools.selectedEventId = 2;
  panel.markerRows = [{ id: "marker-2", eventId: 2 }];
  panel.isCanvasVisible = true;

  panel.focusSelectedEventOnMap();
  assert.equal(panel.focusedMarker, "marker-2");
  assert.equal(panel.renderedMaps, undefined, "有标记时不再重绘");

  panel.markerRows = [];
  panel.focusSelectedEventOnMap();

  assert.deepEqual(panel.selectedMarker, {
    id: "event-2",
    eventId: 2,
    name: "Chest",
    x: 5.25,
    y: 6,
    kind: "treasure",
  });
  assert.equal(panel.followPlayer, false);
  assert.deepEqual(panel.realisticCamera, { x: 5.75, y: 6.5 });
  assert.equal(panel.needsRedraw, true);
  assert.equal(panel.renderedMaps, 1);

  panel.isCanvasVisible = false;
  panel.needsRedraw = false;
  panel.focusSelectedEventOnMap();
  assert.equal(panel.renderedMaps, 1, "画布不可见时不渲染");
});

test("teleportToSelectedEvent：选中事件与传送函数都存在时才传送", () => {
  installGame();
  const teleports = [];
  const panel = makePanel({
    teleportPlayerTo(x, y) {
      teleports.push([x, y]);
    },
  });

  panel.teleportToSelectedEvent();
  assert.deepEqual(teleports, []);

  panel.eventTools.rows = [{ id: 3, tileX: 7, tileY: 8 }];
  panel.eventTools.selectedEventId = 3;
  panel.teleportToSelectedEvent();
  assert.deepEqual(teleports, [[7, 8]]);

  panel.teleportPlayerTo = null;
  panel.teleportToSelectedEvent();
  assert.deepEqual(teleports, [[7, 8]]);
});

test("copySelectedEventCoords：复制坐标成功 / 失败都会提示", async (t) => {
  installGame();
  const alerts = captureAlerts(t);
  const panel = makePanel();

  await panel.copySelectedEventCoords();
  assert.deepEqual(alerts, []);

  panel.eventTools.rows = [{ id: 3, tileX: 7, tileY: 8 }];
  panel.eventTools.selectedEventId = 3;

  const copied = [];
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      clipboard: {
        async writeText(text) {
          copied.push(text);
        },
      },
    },
  });
  t.after(() => {
    delete globalThis.navigator;
  });

  await panel.copySelectedEventCoords();
  assert.deepEqual(copied, ["7, 8"]);
  assert.equal(alerts.at(-1).level, "success");

  globalThis.navigator.clipboard.writeText = async () => {
    throw new Error("denied");
  };
  await panel.copySelectedEventCoords();
  assert.equal(alerts.at(-1).level, "warn");
});

test("openSelectedEventInAnalyzer：关闭事件工具并带上地图 / 事件 ID", (t) => {
  installGame();
  const panel = makePanel();
  const original = GeneralCheat.openCheatModal;
  const calls = [];

  t.after(() => {
    GeneralCheat.openCheatModal = original;
  });
  GeneralCheat.openCheatModal = (panelId, props) =>
    calls.push([panelId, props]);

  panel.openSelectedEventInAnalyzer();
  assert.deepEqual(calls, []);

  panel.eventTools.show = true;
  panel.eventTools.rows = [{ id: 3 }];
  panel.eventTools.selectedEventId = 3;
  panel.openSelectedEventInAnalyzer();

  assert.equal(panel.eventTools.show, false);
  assert.deepEqual(calls, [
    ["event-analyzer-panel", { initialMapId: 4, initialEventId: 3 }],
  ]);
});

test("refreshEventPage：刷新事件与地图，异常时返回 false", () => {
  installGame();
  const panel = makePanel();
  let refreshed = 0;
  let mapRefreshed = 0;

  globalThis.$gameMap.requestRefresh = () => {
    mapRefreshed++;
  };
  globalThis.$gameMap._events[1].refresh = () => {
    refreshed++;
  };
  panel.eventTools.selectedEventId = 1;

  assert.equal(panel.refreshEventPage(), true);
  assert.equal(refreshed, 1);
  assert.equal(mapRefreshed, 1);
  assert.equal(panel.needsRedraw, true);

  globalThis.$gameMap._events[1].refresh = () => {
    throw new Error("refresh failed");
  };
  assert.equal(panel.refreshEventPage(), false);

  // 未选中事件 / 地图不存在时仍然返回 true（没有可刷新内容）。
  panel.eventTools.selectedEventId = 0;
  assert.equal(panel.refreshEventPage(), true);

  delete globalThis.$gameMap;
  panel.eventTools.selectedEventId = 1;
  assert.equal(panel.refreshEventPage(), true);
});

test("setAllSelfSwitches：未就绪 / 未选中 / 写入失败都返回 false", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();

  assert.equal(panel.setAllSelfSwitches(true), false);
  assert.equal(alerts.at(-1).level, "warn");

  const selfSwitches = installGame();
  panel.eventTools.selectedEventId = 0;
  assert.equal(panel.setAllSelfSwitches("off"), false, "未选中事件时不写入");
  assert.deepEqual(selfSwitches.writes, []);

  panel.eventTools.selectedEventId = 1;
  selfSwitches.setValue = () => {
    throw new Error("write failed");
  };
  assert.equal(panel.setAllSelfSwitches(true), false);
  assert.equal(alerts.at(-1).level, "error");
  assert.deepEqual(panel.eventTools.selfSwitches, {
    A: false,
    B: false,
    C: false,
    D: false,
  });
});

test("initializeEventTools：没有事件时清空，否则恢复固定选中或回退第一个", () => {
  const panel = makePanel({ eventOptions: [] });

  panel.eventTools.selectedEventId = 5;
  panel.eventTools.selfSwitches = { A: true, B: true, C: true, D: true };
  panel.initializeEventTools();
  assert.equal(panel.eventTools.selectedEventId, 0);
  assert.deepEqual(panel.eventTools.selfSwitches, {
    A: false,
    B: false,
    C: false,
    D: false,
  });

  const options = [
    { id: 1, name: "A" },
    { id: 2, name: "B" },
  ];
  const pinned = makePanel({ eventOptions: options });
  pinned.eventTools.selectionPinned = true;
  pinned.eventTools.selectedEventId = 2;
  pinned.initializeEventTools();
  assert.equal(pinned.eventTools.selectedEventId, 2);
  assert.equal(pinned.eventTools.selectionPinned, false);

  const missing = makePanel({ eventOptions: options });
  missing.eventTools.selectionPinned = true;
  missing.eventTools.selectedEventId = 99;
  missing.initializeEventTools();
  assert.equal(missing.eventTools.selectedEventId, 1);

  const fallback = makePanel({ eventOptions: options });
  fallback.getDefaultEventId = () => 2;
  fallback.initializeEventTools();
  assert.equal(fallback.eventTools.selectedEventId, 2);
});

test("getDefaultEventId：优先运行中的解释器，其次面前事件，异常时回退 0", () => {
  installGame();
  const panel = makePanel();

  assert.equal(panel.getDefaultEventId(), 0);

  globalThis.$gameMap._interpreter = { eventId: () => 3 };
  assert.equal(panel.getDefaultEventId(), 3);

  globalThis.$gameMap._interpreter = {
    eventId() {
      throw new Error("interpreter failed");
    },
  };
  globalThis.$gamePlayer = { x: 1, y: 1, direction: () => 6 };
  globalThis.$gameMap.eventIdXy = (x, y) => (x === 2 && y === 1 ? 9 : 0);
  assert.equal(panel.getDefaultEventId(), 9);

  globalThis.$gameMap = null;
  assert.equal(panel.getDefaultEventId(), 0);
});

test("getFacingEventId：按朝向计算面前格子，异常时回退 0", () => {
  const panel = makePanel();
  assert.equal(panel.getFacingEventId(), 0);

  const map = {
    eventIdXy(x, y) {
      return x === 2 && y === 1 ? 7 : 0;
    },
  };
  globalThis.$gameMap = map;

  for (const [direction, x, y] of [
    [6, 2, 1],
    [4, 0, 1],
    [2, 1, 2],
    [8, 1, 0],
  ]) {
    globalThis.$gamePlayer = { x: 1, y: 1, direction: () => direction };
    assert.equal(panel.getFacingEventId(), direction === 6 ? 7 : 0);

    // 验证方向位移确实用到了 x / y（用 _direction / _x 兜底字段）。
    let seen = null;
    map.eventIdXy = (nextX, nextY) => {
      seen = [nextX, nextY];
      return 0;
    };
    globalThis.$gamePlayer = { _x: 1, _y: 1, _direction: direction };
    panel.getFacingEventId();
    assert.deepEqual(seen, [x, y]);
    Object.assign(map, { eventIdXy: () => 0 });
  }

  globalThis.$gamePlayer = { x: 1, y: 1, direction: () => 6 };
  globalThis.$gameMap = {
    eventIdXy() {
      throw new Error("map failed");
    },
  };
  assert.equal(panel.getFacingEventId(), 0);
});

test("onEventSelectionChange / loadSelfSwitches：无效选择清空独立开关", () => {
  const selfSwitches = installGame();
  selfSwitches.setValue([4, 2, "B"], true);
  const panel = makePanel();

  panel.onEventSelectionChange("2");
  assert.equal(panel.eventTools.selectedEventId, 2);
  assert.equal(panel.eventTools.selfSwitches.B, true);

  panel.onEventSelectionChange("bad");
  assert.equal(panel.eventTools.selectedEventId, 0);
  assert.deepEqual(panel.eventTools.selfSwitches, {
    A: false,
    B: false,
    C: false,
    D: false,
  });

  panel.loadSelfSwitches(0);
  panel.currentMapId = 0;
  panel.loadSelfSwitches(1);
  assert.deepEqual(panel.eventTools.selfSwitches, {
    A: false,
    B: false,
    C: false,
    D: false,
  });
});

test("onSelfSwitchChange：未就绪 / 写入失败回滚，成功时刷新", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();

  assert.equal(panel.onSelfSwitchChange("A", true), false);
  assert.equal(alerts.at(-1).level, "warn");

  const selfSwitches = installGame();
  panel.eventTools.selectedEventId = 1;
  panel.refreshEventPage = () => true;
  panel.refreshEventRows = () => [];

  assert.equal(panel.onSelfSwitchChange("A", true), true);
  assert.deepEqual(selfSwitches.writes, [[[4, 1, "A"], true]]);
  assert.equal(panel.eventTools.selfSwitches.A, true);

  selfSwitches.setValue = () => {
    throw new Error("write failed");
  };
  assert.equal(panel.onSelfSwitchChange("B", true), false);
  assert.equal(alerts.at(-1).level, "error");
});

test("getGameEvent：无效 ID / 无地图 / event() 与 _events 两条路径", () => {
  const panel = makePanel();

  assert.equal(panel.getGameEvent(0), null);
  assert.equal(panel.getGameEvent("bad"), null);
  assert.equal(panel.getGameEvent(1), null);

  const event = { id: 1 };
  globalThis.$gameMap = { event: (id) => (id === 1 ? event : null) };
  assert.equal(panel.getGameEvent(1), event);
  assert.equal(panel.getGameEvent(2), null);

  globalThis.$gameMap = { _events: { 3: event } };
  assert.equal(panel.getGameEvent(3), event);
  assert.equal(panel.getGameEvent(4), null);

  globalThis.$gameMap = {
    get event() {
      throw new Error("map failed");
    },
  };
  assert.equal(panel.getGameEvent(1), null);
});

test("runSelectedEvent：就绪 / 页面 / 解释器 / 运行中 / 异常都要区分提示", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();

  assert.equal(panel.runSelectedEvent(), false);
  assert.equal(alerts.at(-1).level, "warn");

  installGame();
  panel.eventTools.selectedEventId = 1;

  // 没有页面。
  globalThis.$gameMap._events[1] = { page: () => null };
  assert.equal(panel.runSelectedEvent(), false);
  assert.equal(alerts.at(-1).level, "warn");

  // 没有解释器。
  globalThis.$gameMap._events[1] = {
    page: () => ({ list: [{ code: 0 }] }),
  };
  assert.equal(panel.runSelectedEvent(), false);
  assert.equal(alerts.at(-1).level, "error");

  // 解释器正在运行。
  globalThis.$gameMap._interpreter = {
    setup() {},
    isRunning: () => true,
  };
  assert.equal(panel.runSelectedEvent(), false);
  assert.equal(alerts.at(-1).level, "warn");

  // setup 抛错。
  globalThis.$gameMap._interpreter = {
    setup() {
      throw new Error("setup failed");
    },
  };
  assert.equal(panel.runSelectedEvent(), false);
  assert.equal(alerts.at(-1).level, "error");

  // 成功。
  const setups = [];
  globalThis.$gameMap._interpreter = {
    setup(list, eventId) {
      setups.push([list, eventId]);
    },
  };
  assert.equal(panel.runSelectedEvent(), true);
  assert.deepEqual(setups, [[[{ code: 0 }], 1]]);
  assert.equal(alerts.at(-1).level, "success");
});

test("confirmTriggerSelectedEvent：未选中时不弹窗，确认后执行事件", (t) => {
  installGame();
  const panel = makePanel();
  const originalShow = ConfirmDialog.show;
  const originalClose = ConfirmDialog.close;
  const dialogs = [];

  t.after(() => {
    ConfirmDialog.show = originalShow;
    ConfirmDialog.close = originalClose;
  });
  ConfirmDialog.show = (option) => dialogs.push(option);
  ConfirmDialog.close = () => dialogs.push("closed");

  panel.confirmTriggerSelectedEvent();
  assert.deepEqual(dialogs, []);

  const ran = [];
  panel.runSelectedEvent = () => {
    ran.push("run");
    return true;
  };
  panel.eventTools.selectedEventId = 1;
  panel.confirmTriggerSelectedEvent();

  assert.equal(dialogs.length, 1);
  assert.equal(dialogs[0].width, 480);
  assert.equal(dialogs[0].actions.length, 2);

  dialogs[0].actions[1].action();
  assert.deepEqual(ran, ["run"]);
  dialogs[0].actions[0].action();
  assert.deepEqual(dialogs, [dialogs[0], "closed", "closed"]);
});

test("confirmRunCommonEvent：公共事件不存在时提示，存在时确认后执行", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();
  const originalShow = ConfirmDialog.show;
  const originalClose = ConfirmDialog.close;
  const dialogs = [];

  t.after(() => {
    ConfirmDialog.show = originalShow;
    ConfirmDialog.close = originalClose;
  });
  ConfirmDialog.show = (option) => dialogs.push(option);
  ConfirmDialog.close = () => {};

  panel.eventTools.commonEventId = 1;
  panel.confirmRunCommonEvent();
  assert.equal(alerts.at(-1).level, "warn");

  globalThis.$dataCommonEvents = [null, { id: 1, name: "Boss" }];
  panel.confirmRunCommonEvent();
  assert.equal(dialogs.length, 1);
  assert.match(String(dialogs[0].message), /Boss/);

  const ran = [];
  panel.runCommonEvent = () => ran.push("run");
  dialogs[0].actions[1].action();
  assert.deepEqual(ran, ["run"]);
});

test("runCommonEvent：未就绪 / 事件无效 / 无 $gameTemp / 异常 / 成功", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();

  assert.equal(panel.runCommonEvent(), false);
  assert.equal(alerts.at(-1).level, "warn");

  installGame();
  panel.eventTools.commonEventId = 1;
  assert.equal(panel.runCommonEvent(), false);
  assert.equal(alerts.at(-1).level, "warn");

  globalThis.$dataCommonEvents = [null, { id: 1, name: "Boss" }];
  assert.equal(panel.runCommonEvent(), false);
  assert.equal(alerts.at(-1).level, "error");

  globalThis.$gameTemp = {
    reserveCommonEvent() {
      throw new Error("reserve failed");
    },
  };
  assert.equal(panel.runCommonEvent(), false);
  assert.equal(alerts.at(-1).level, "error");

  const reserved = [];
  globalThis.$gameTemp = {
    reserveCommonEvent(id) {
      reserved.push(id);
    },
  };
  assert.equal(panel.runCommonEvent(), true);
  assert.deepEqual(reserved, [1]);
  assert.equal(alerts.at(-1).level, "success");
});

test("reloadEventTools：刷新行并保留当前固定的选中事件", () => {
  installGame();
  const panel = makePanel();
  const calls = [];

  panel.updateMapEvents = () => calls.push("events");
  panel.refreshEventRows = () => calls.push("rows");
  panel.initializeEventTools = () => calls.push("init");

  panel.eventTools.selectedEventId = 2;
  panel.reloadEventTools();
  assert.deepEqual(calls, ["events", "rows", "init"]);
  assert.equal(panel.eventTools.selectionPinned, true);

  calls.length = 0;
  panel.eventTools.selectedEventId = 0;
  panel.reloadEventTools();
  assert.deepEqual(calls, ["events", "rows", "init"]);
  assert.equal(
    panel.eventTools.selectionPinned,
    true,
    "未选中时不改动固定标记",
  );
});

test("事件擦除 / 恢复：只改运行时状态并刷新行", () => {
  const event = {
    _x: 2,
    _y: 3,
    _erased: false,
    erase() {
      this._erased = true;
    },
    refresh() {
      this.refreshed = (this.refreshed || 0) + 1;
    },
  };

  globalThis.$gameMap = { event: () => event };
  globalThis.$gamePlayer = {};
  globalThis.$gameParty = {};
  globalThis.$gameSystem = {};

  const panel = makePanel();
  panel.eventTools.selectedEventId = 1;
  panel.eventTools.rows = [{ id: 1, erased: false }];

  assert.equal(panel.setSelectedEventErased(true), true);
  assert.equal(event._erased, true);

  assert.equal(panel.setSelectedEventErased(false), true);
  assert.equal(event._erased, false);
  assert.equal(event.refreshed, 1);
});

test("移动事件：定位到目标格子并结束移动模式", () => {
  const calls = [];
  const event = {
    locate(x, y) {
      calls.push(["locate", x, y]);
    },
    refresh() {
      calls.push(["refresh"]);
    },
  };

  globalThis.$gameMap = { event: () => event, mapId: () => 4 };
  globalThis.$gamePlayer = {};
  globalThis.$gameParty = {};
  globalThis.$gameSystem = {};
  globalThis.$gameSwitches = {};
  globalThis.$gameVariables = {};
  globalThis.$gameSelfSwitches = {};
  globalThis.$dataItems = [];
  globalThis.$dataCommonEvents = [];

  const panel = makePanel({ pendingMoveEventId: 1 });

  assert.equal(panel.moveSelectedEventTo(7, 8), true);
  assert.deepEqual(calls, [["locate", 7, 8], ["refresh"]]);
  assert.equal(panel.pendingMoveEventId, 0);
});

test("移动到事件旁边：选择第一个可通行格子", () => {
  const event = { _x: 5, _y: 5 };
  const teleports = [];

  globalThis.$gameMap = {
    event: () => event,
    isValid: () => true,
    isPassable: (x, y) => !(x === 6 && y === 5),
  };
  globalThis.$gamePlayer = {};
  globalThis.$gameParty = {};
  globalThis.$gameSystem = {};

  const panel = makePanel({
    teleportPlayerTo(x, y) {
      teleports.push([x, y]);
    },
  });
  panel.eventTools.selectedEventId = 1;

  assert.equal(panel.movePlayerNearSelectedEvent(), true);
  assert.deepEqual(teleports, [[4, 5]]);
});

test("setSelectedEventErased / confirmEraseSelectedEvent：擦除、恢复与异常路径", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();

  assert.equal(panel.setSelectedEventErased(true), false);
  assert.equal(alerts.at(-1).level, "warn");

  installGame();
  panel.eventTools.rows = [{ id: 1, erased: false }];
  panel.eventTools.selectedEventId = 0;
  assert.equal(panel.setSelectedEventErased(true), false);
  assert.equal(alerts.at(-1).level, "warn");

  const event = {};
  globalThis.$gameMap = { event: () => event };
  panel.eventTools.selectedEventId = 1;

  assert.equal(panel.setSelectedEventErased(true), true);
  assert.equal(event._erased, true);
  assert.equal(panel.setSelectedEventErased(false), true);
  assert.equal(event._erased, false);

  let refreshed = 0;
  event.refresh = () => {
    refreshed += 1;
  };
  assert.equal(panel.setSelectedEventErased(false), true);
  assert.equal(refreshed, 1);

  event.erase = () => {
    throw new Error("erase failed");
  };
  assert.equal(panel.setSelectedEventErased(true), false);
  assert.equal(alerts.at(-1).level, "error");

  const dialogs = [];
  const originalShow = ConfirmDialog.show;
  const originalClose = ConfirmDialog.close;
  t.after(() => {
    ConfirmDialog.show = originalShow;
    ConfirmDialog.close = originalClose;
  });
  ConfirmDialog.show = (option) => dialogs.push(option);
  ConfirmDialog.close = () => dialogs.push("closed");
  const calls = [];
  panel.setSelectedEventErased = (value) => {
    calls.push(value);
    return true;
  };
  panel.getSelectedInspectorRow = () => null;
  panel.confirmEraseSelectedEvent();
  assert.deepEqual(dialogs, []);

  panel.getSelectedInspectorRow = () => ({ id: 1, erased: false });
  panel.confirmEraseSelectedEvent();
  assert.equal(dialogs.length, 1);
  assert.match(String(dialogs[0].message), /1/);
  dialogs[0].actions[1].action();
  assert.deepEqual(calls, [true]);
  assert.equal(dialogs.at(-1), "closed");

  dialogs.length = 0;
  calls.length = 0;
  panel.getSelectedInspectorRow = () => ({ id: 1, erased: true });
  panel.confirmEraseSelectedEvent();
  dialogs[0].actions[1].action();
  assert.deepEqual(calls, [false]);
});

test("移动事件：开始 / 取消 / 无效坐标 / 无 locate / 异常", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();
  installGame();

  assert.equal(panel.beginMoveSelectedEvent(), false);
  assert.equal(alerts.at(-1).level, "warn");

  panel.eventTools.selectedEventId = 1;
  assert.equal(panel.beginMoveSelectedEvent(), true);
  assert.equal(panel.pendingMoveEventId, 1);
  assert.equal(alerts.at(-1).level, "info");

  panel.cancelMoveSelectedEvent();
  assert.equal(panel.pendingMoveEventId, 0);

  panel.pendingMoveEventId = 1;
  assert.equal(panel.moveSelectedEventTo(-1, 2), false);
  assert.equal(panel.moveSelectedEventTo("bad", 2), false);
  assert.equal(panel.moveSelectedEventTo(1.5, 2), false);

  panel.pendingMoveEventId = 99;
  assert.equal(panel.moveSelectedEventTo(2, 3), false);
  assert.equal(panel.pendingMoveEventId, 0);

  const event = {};
  globalThis.$gameMap = { event: () => event };
  panel.pendingMoveEventId = 1;
  assert.equal(panel.moveSelectedEventTo(3, 4), true);
  assert.equal(event._x, 3);
  assert.equal(event._y, 4);
  assert.equal(event._realX, 3);
  assert.equal(event._realY, 4);

  event.locate = () => {
    throw new Error("move failed");
  };
  panel.pendingMoveEventId = 1;
  assert.equal(panel.moveSelectedEventTo(5, 6), false);
  assert.equal(panel.pendingMoveEventId, 0);
  assert.equal(alerts.at(-1).level, "error");
});

test("movePlayerNearSelectedEvent：未就绪 / 无事件 / 不可通行 / 异常回退", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();

  assert.equal(panel.movePlayerNearSelectedEvent(), false);
  assert.equal(alerts.at(-1).level, "warn");

  installGame();
  panel.eventTools.selectedEventId = 99;
  const teleports = [];
  panel.teleportPlayerTo = (x, y) => teleports.push([x, y]);
  assert.equal(panel.movePlayerNearSelectedEvent(), false);
  assert.equal(alerts.at(-1).level, "warn");

  panel.eventTools.selectedEventId = 1;
  globalThis.$gameMap = {
    _events: { 1: { _x: 5, _y: 5 } },
  };
  globalThis.$gameMap.isValid = () => false;
  assert.equal(panel.movePlayerNearSelectedEvent(), false);
  assert.equal(alerts.at(-1).level, "warn");

  globalThis.$gameMap.isValid = () => true;
  globalThis.$gameMap.isPassable = () => false;
  assert.equal(panel.movePlayerNearSelectedEvent(), false);

  globalThis.$gameMap.isPassable = (x, y) => x === 5 && y === 4;
  assert.equal(panel.movePlayerNearSelectedEvent(), true);
  assert.deepEqual(teleports.at(-1), [5, 4]);

  globalThis.$gameMap.isPassable = () => {
    throw new Error("passability failed");
  };
  assert.equal(panel.movePlayerNearSelectedEvent(), true);
  assert.deepEqual(teleports.at(-1), [6, 5]);

  panel.eventTools.selectedEventId = 99;
  assert.equal(panel.movePlayerNearSelectedEvent(), false);
});

test("页选择与数据查找：同步、边界、上一页 / 下一页", () => {
  const panel = makePanel({
    mapEvents: [
      {
        id: 1,
        name: "Villager",
        pages: [{ id: "p1" }, { id: "p2" }, { id: "p3" }],
      },
    ],
  });
  panel.eventTools.selectedEventId = 1;
  panel.eventTools.rows = [{ id: 1, pageIndex: 2 }];

  panel.syncSelectedPageIndex();
  assert.equal(panel.eventTools.pageIndex, 1);

  panel.eventTools.rows = [{ id: 1, pageIndex: 0 }];
  panel.syncSelectedPageIndex();
  assert.equal(panel.eventTools.pageIndex, 0);

  assert.equal(panel.getSelectedDataEvent().name, "Villager");
  panel.eventTools.selectedEventId = 0;
  assert.equal(panel.getSelectedDataEvent(), null);
  panel.eventTools.selectedEventId = 1.5;
  assert.equal(panel.getSelectedDataEvent(), null);
  panel.eventTools.selectedEventId = 1;

  assert.equal(panel.getSelectedDataPages().length, 3);
  panel.mapEvents = [{ id: 1, pages: "not-array" }];
  assert.deepEqual(panel.getSelectedDataPages(), []);
  panel.mapEvents = null;
  assert.equal(panel.getSelectedDataEvent(), null);

  panel.mapEvents = [
    { id: 1, pages: [{ id: "p1" }, { id: "p2" }, { id: "p3" }] },
  ];
  panel.eventTools.pageIndex = 5;
  assert.equal(panel.getSelectedPageIndex(), 2);

  panel.eventTools.pageIndex = -1;
  panel.eventTools.rows = [{ id: 1, pageIndex: 3 }];
  assert.equal(panel.getSelectedPageIndex(), 2);

  panel.eventTools.pageIndex = "bad";
  assert.equal(panel.getSelectedPageIndex(), 2);

  panel.eventTools.rows = [{ id: 1, pageIndex: 0 }];
  assert.equal(panel.setSelectedPageIndex(1.5), false);
  assert.equal(panel.setSelectedPageIndex(-5), true);
  assert.equal(panel.eventTools.pageIndex, 0);
  assert.equal(panel.setSelectedPageIndex(99), true);
  assert.equal(panel.eventTools.pageIndex, 2);
  assert.equal(panel.previousSelectedPage(), true);
  assert.equal(panel.eventTools.pageIndex, 1);
  assert.equal(panel.nextSelectedPage(), true);
  assert.equal(panel.eventTools.pageIndex, 2);

  panel.mapEvents = [];
  assert.equal(panel.setSelectedPageIndex(1), false);
  assert.equal(panel.eventTools.pageIndex, 0);
  assert.equal(panel.getSelectedPageIndex(), 0);
});

test("forceSelectedEventPage / toggleSelectedEventThrough：成功、回退与异常", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel({
    mapEvents: [
      {
        id: 1,
        pages: [{ id: "p1" }, { id: "p2" }],
      },
    ],
  });

  assert.equal(panel.forceSelectedEventPage(), false);
  assert.equal(panel.toggleSelectedEventThrough(), false);

  installGame();
  panel.eventTools.selectedEventId = 1;
  panel.eventTools.rows = [];
  panel.refreshEventRows = () => [];
  panel.loadSelfSwitches = () => {};

  // 事件运行时没有 setupPage 时走 refresh
  const event = { refresh() {} };
  globalThis.$gameMap = { event: () => event };
  panel.eventTools.pageIndex = 1;
  assert.equal(panel.forceSelectedEventPage(), true);
  assert.equal(event._pageIndex, 1);

  let setupCalls = 0;
  event.setupPage = () => {
    setupCalls += 1;
  };
  event.refresh = () => {
    throw new Error("refresh should not run");
  };
  assert.equal(panel.forceSelectedEventPage(), true);
  assert.equal(setupCalls, 1);

  event.setupPage = () => {
    throw new Error("setup failed");
  };
  assert.equal(panel.forceSelectedEventPage(), false);
  assert.equal(alerts.at(-1).level, "error");

  panel.eventTools.selectedEventId = 0;
  assert.equal(panel.forceSelectedEventPage(), false);
  assert.equal(alerts.at(-1).level, "warn");

  const throughEvent = {
    _through: false,
    isThrough() {
      return this._through;
    },
    setThrough(value) {
      this._through = value;
    },
  };
  globalThis.$gameMap = { event: () => throughEvent };
  panel.eventTools.selectedEventId = 1;
  assert.equal(panel.toggleSelectedEventThrough(), true);
  assert.equal(throughEvent._through, true);
  assert.equal(panel.toggleSelectedEventThrough(), true);
  assert.equal(throughEvent._through, false);

  delete throughEvent.isThrough;
  delete throughEvent.setThrough;
  assert.equal(panel.toggleSelectedEventThrough(), true);
  assert.equal(throughEvent._through, true);
  assert.equal(panel.toggleSelectedEventThrough(), true);
  assert.equal(throughEvent._through, false);

  throughEvent.setThrough = () => {
    throw new Error("through failed");
  };
  assert.equal(panel.toggleSelectedEventThrough(), false);
  assert.equal(alerts.at(-1).level, "error");

  globalThis.$gameMap = { event: () => null };
  assert.equal(panel.toggleSelectedEventThrough(), false);
  assert.equal(alerts.at(-1).level, "warn");
});

test("refreshEventRows：构建行并缓存事件索引", () => {
  installGame();
  const panel = makePanel();
  const rows = panel.refreshEventRows();

  assert.ok(Array.isArray(rows));
  assert.ok(rows.length >= 0);
  assert.equal(panel.eventTools.rows, rows);
  assert.equal(panel.__eventRowsById instanceof Map, true);
});
