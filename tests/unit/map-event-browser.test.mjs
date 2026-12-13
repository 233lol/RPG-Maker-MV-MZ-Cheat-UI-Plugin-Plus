import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import MapEventPanel from "../../cheat-engine/www/cheat/panels/MapEventPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { GeneralCheat } from "../../cheat-engine/www/cheat/js/CheatHelper.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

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
  const panel = {
    ...MapEventPanel.methods,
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
      {
        id: 2,
        name: "Chest",
        x: 5,
        y: 6,
        pages: [
          {
            trigger: 0,
            priority: 1,
            moveType: 0,
            image: { characterName: "" },
            list: [],
            conditions: {},
          },
        ],
      },
    ],
    eventTools: {
      show: true,
      selectedEventId: 0,
      selfSwitches: { A: false, B: false, C: false, D: false },
      commonEventId: null,
      search: "",
      kindFilter: "all",
      stateFilter: "all",
      sort: "id",
      rows: [],
    },
    selfSwitchKeys: ["A", "B", "C", "D"],
    markerRows: [],
    isCanvasVisible: false,
    $nextTick(callback) {
      if (callback) callback();
    },
    focusMarker(id) {
      this.focusedMarker = id;
    },
    ...overrides,
  };

  for (const [name, fn] of Object.entries(MapEventPanel.computed)) {
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  return panel;
}

function installGame(selfSwitches = makeSelfSwitches()) {
  globalThis.$gamePlayer = { x: 0, y: 0 };
  globalThis.$gameParty = {
    members: () => [{ actorId: () => 1 }],
    hasItem: () => false,
  };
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
      2: {
        _eventId: 2,
        _pageIndex: 0,
        page: () => ({
          trigger: 0,
          priority: 1,
          moveType: 0,
          image: { characterName: "" },
          list: [],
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

afterEach(() => {
  for (const name of [
    "$gamePlayer",
    "$gameParty",
    "$gameSystem",
    "$gameMap",
    "$gameSwitches",
    "$gameVariables",
    "$gameSelfSwitches",
    "$dataItems",
  ]) {
    delete globalThis[name];
  }

  Alert.handler = null;
  Alert.pending = [];
});

test("MapEventPanel.refreshEventRows / filteredEventRows：构建并筛选事件", () => {
  installGame();
  const panel = makePanel();

  const rows = panel.refreshEventRows();

  assert.equal(rows.length, 2);
  assert.equal(panel.eventTools.rows.length, 2);
  assert.deepEqual(
    panel.filteredEventRows.map((row) => row.id),
    [1, 2],
  );

  panel.eventTools.search = "chest";
  assert.deepEqual(
    panel.filteredEventRows.map((row) => row.id),
    [2],
  );

  panel.eventTools.search = "";
  panel.eventTools.kindFilter = "npc";
  assert.deepEqual(
    panel.filteredEventRows.map((row) => row.id),
    [1],
  );
});

test("MapEventPanel.selectEventRow / syncEventToolsSelection：选中并同步地图标记", () => {
  const selfSwitches = installGame();
  selfSwitches.setValue([4, 2, "B"], true);
  const panel = makePanel();
  panel.refreshEventRows();

  panel.selectEventRow({ id: 2 });
  assert.equal(panel.eventTools.selectedEventId, 2);
  assert.equal(panel.eventTools.selfSwitches.B, true);

  panel.syncEventToolsSelection({ eventId: 1 });
  assert.equal(panel.eventTools.selectedEventId, 1);
});

test("MapEventPanel.setAllSelfSwitches：批量写入并刷新事件页", () => {
  const selfSwitches = installGame();
  const alerts = [];
  Alert.setHandler((level, msg) => alerts.push({ level, msg }));

  const panel = makePanel();
  panel.eventTools.selectedEventId = 1;
  let refreshed = 0;
  panel.refreshEventPage = () => {
    refreshed++;
    return true;
  };

  assert.equal(panel.setAllSelfSwitches(true), true);
  assert.deepEqual(
    selfSwitches.writes.map(([target, value]) => [target, value]),
    [
      [[4, 1, "A"], true],
      [[4, 1, "B"], true],
      [[4, 1, "C"], true],
      [[4, 1, "D"], true],
    ],
  );
  assert.deepEqual(panel.eventTools.selfSwitches, {
    A: true,
    B: true,
    C: true,
    D: true,
  });
  assert.equal(refreshed, 1);
  assert.equal(alerts.at(-1).level, "success");

  panel.eventTools.selectedEventId = 0;
  assert.equal(panel.setAllSelfSwitches(false), false, "未选择事件时不再写入");
});

test("MapEventPanel：事件类型 / 状态 / 页面 / 距离等标签", () => {
  const panel = makePanel();

  assert.equal(panel.eventKindIcon("enemy"), "mdi-sword-cross");
  assert.equal(panel.eventKindIcon("treasure"), "mdi-treasure-chest");
  assert.equal(panel.eventKindIcon("npc"), "mdi-account");
  assert.equal(panel.eventKindIcon("actor"), "mdi-account");
  assert.equal(panel.eventKindIcon("saved"), "mdi-bookmark");
  assert.equal(panel.eventKindIcon("event"), "mdi-map-marker");
  assert.ok(panel.eventKindLabel("npc"));

  const erased = { erased: true, active: false };
  const active = { erased: false, active: true };
  const inactive = { erased: false, active: false };

  assert.equal(panel.eventStateColor(erased), "error");
  assert.equal(panel.eventStateColor(active), "success");
  assert.equal(panel.eventStateColor(inactive), "grey");
  assert.equal(panel.eventStateLabel(erased), panel.eventStateLabel(erased));
  assert.notEqual(
    panel.eventStateLabel(active),
    panel.eventStateLabel(inactive),
  );

  assert.ok(panel.eventPageLabel(inactive).length > 0);
  assert.notEqual(
    panel.eventPageLabel({ active: true, pageIndex: 2, pageCount: 3 }),
    panel.eventPageLabel(inactive),
  );

  assert.notEqual(
    panel.eventDistanceLabel({ distance: null }),
    panel.eventDistanceLabel({ distance: 3 }),
  );

  const triggers = new Set();
  for (const trigger of [0, 1, 2, 3, 4]) {
    triggers.add(panel.eventTriggerLabel(trigger));
  }
  assert.equal(triggers.size, 5);
  assert.equal(panel.eventTriggerLabel(9), panel.eventTriggerLabel(9));
  assert.ok(panel.eventTriggerLabel(9).length > 0);

  const priorities = new Set(
    [0, 1, 2].map((value) => panel.eventPriorityLabel(value)),
  );
  assert.equal(priorities.size, 3);
  assert.ok(panel.eventPriorityLabel(9).length > 0);

  const moveTypes = new Set(
    [0, 1, 2, 3].map((value) => panel.eventMoveTypeLabel(value)),
  );
  assert.equal(moveTypes.size, 4);
  assert.ok(panel.eventMoveTypeLabel(9).length > 0);

  assert.equal(panel.eventBoolLabel(null), panel.eventBoolLabel(null));
  assert.notEqual(panel.eventBoolLabel(true), panel.eventBoolLabel(false));
});

test("MapEventPanel：页面条件文案与颜色 / 图标", () => {
  const panel = makePanel();
  const variable = {
    kind: "variable",
    id: 3,
    value: null,
    expected: 5,
    met: null,
  };

  assert.ok(panel.conditionVariableText(variable).includes("3"));
  assert.ok(
    panel.conditionVariableText({ ...variable, value: 7 }).includes("7"),
  );

  assert.equal(panel.conditionColor({ met: true }), "success");
  assert.equal(panel.conditionColor({ met: false }), "error");
  assert.equal(panel.conditionColor({ met: null }), "grey");
  assert.equal(panel.conditionIcon({ met: true }), "mdi-check-circle");
  assert.equal(panel.conditionIcon({ met: false }), "mdi-close-circle");
  assert.equal(panel.conditionIcon({ met: null }), "mdi-help-circle");

  const met = panel.conditionStatusLabel({ met: true });
  const unmet = panel.conditionStatusLabel({ met: false });
  const unknown = panel.conditionStatusLabel({ met: null });
  assert.equal(new Set([met, unmet, unknown]).size, 3);
});

test("MapEventPanel：选中标记标题、角色关联与角色选择器", () => {
  installGame();
  globalThis.$dataActors = [
    null,
    { id: 1, name: "Harold" },
    { id: 2, name: "Theresa" },
    { id: 3, name: "" },
  ];

  const panel = makePanel();

  assert.equal(panel.selectedMarkerTitle, "");

  panel.selectedMarker = { name: "Chest", x: 1, y: 2 };
  assert.equal(panel.selectedMarkerTitle, "Chest");

  panel.selectedMarker = { name: "", x: 1, y: 2 };
  assert.ok(panel.selectedMarkerTitle.length > 0);

  panel.selectedMarker = null;
  assert.equal(panel.selectedMarkerActorId, 0);

  panel.selectedMarker = { actorId: "2" };
  assert.equal(panel.selectedMarkerActorId, 2);

  panel.selectedMarker = { actorId: -1 };
  assert.equal(panel.selectedMarkerActorId, 0);

  panel.selectedMarker = null;
  assert.equal(panel.markerCanPickActor, false);

  panel.selectedMarker = { kind: "npc" };
  assert.equal(panel.markerCanPickActor, true);

  panel.selectedMarker = { kind: "treasure" };
  assert.equal(panel.markerCanPickActor, false);

  // 信息卡片：类型文案与格子坐标。
  panel.selectedMarker = { kind: "npc", x: 2.7, y: 3.2 };
  assert.ok(panel.selectedMarkerKindLabel.length > 0);
  assert.equal(panel.selectedMarkerCoords, "2, 3");

  panel.selectedMarker = { kind: "enemy", x: 0, y: 0 };
  assert.notEqual(panel.selectedMarkerKindLabel, t("mapEvent.markerKind.npc"));

  panel.selectedMarker = null;
  assert.equal(panel.selectedMarkerKindLabel, "");
  assert.equal(panel.selectedMarkerCoords, "");

  assert.deepEqual(
    panel.actorPickerRows.map((row) => [row.id, row.name, row.inParty]),
    [
      [1, "Harold", true],
      [2, "Theresa", false],
      [3, "#3", false],
    ],
  );

  panel.actorPickerSearch = "har 1";
  assert.deepEqual(
    panel.actorPickerRows.map((row) => row.id),
    [1],
  );

  panel.actorPickerSearch = "theresa";
  assert.deepEqual(
    panel.actorPickerRows.map((row) => row.id),
    [2],
  );

  // 队伍读取失败时 inParty 全部为 false。
  globalThis.$gameParty = {
    members() {
      throw new Error("party failed");
    },
  };
  panel.actorPickerSearch = "";
  assert.ok(panel.actorPickerRows.every((row) => row.inParty === false));

  delete globalThis.$dataActors;
});

test("MapEventPanel：打开角色编辑器与角色选择器", (t) => {
  installGame();
  globalThis.$dataActors = [null, { id: 1, name: "Harold" }];
  const panel = makePanel();
  const original = GeneralCheat.openCheatModal;
  const calls = [];

  t.after(() => {
    GeneralCheat.openCheatModal = original;
    delete globalThis.$dataActors;
  });
  GeneralCheat.openCheatModal = (panelId, props) =>
    calls.push([panelId, props]);

  panel.selectedMarker = { actorId: 1 };
  panel.openSelectedActor();
  assert.deepEqual(calls, [["actor-setting-panel", { initialActorId: 1 }]]);

  panel.openActorById(0);
  panel.openActorById(99);
  assert.equal(calls.length, 1, "无效 / 不存在的角色不打开对话框");

  panel.actorPickerOpen = false;
  panel.actorPickerSearch = "x";
  panel.openActorPicker();
  assert.equal(panel.actorPickerOpen, true);
  assert.equal(panel.actorPickerSearch, "");

  panel.openActorFromPicker(1);
  assert.equal(panel.actorPickerOpen, false);
  assert.deepEqual(calls.at(-1), [
    "actor-setting-panel",
    { initialActorId: 1 },
  ]);
});

test("MapEventPanel：事件选项 / 公共事件选项 / 下拉项", () => {
  globalThis.$dataCommonEvents = [
    null,
    { id: 1, name: "Intro" },
    { id: 2, name: "" },
  ];
  const panel = makePanel();

  assert.deepEqual(
    panel.eventOptions.map((option) => option.id),
    [1, 2],
  );
  assert.equal(panel.selectedEventOption, null);

  panel.eventTools.selectedEventId = 1;
  assert.equal(panel.selectedEventOption.name, "Villager");

  assert.deepEqual(panel.commonEventOptions, [
    { id: 1, name: "Intro", title: "1: Intro" },
  ]);

  assert.deepEqual(
    panel.eventKindOptions.map((option) => option.value),
    ["all", "npc", "enemy", "treasure", "event"],
  );
  assert.deepEqual(
    panel.eventStateOptions.map((option) => option.value),
    ["all", "active", "inactive", "erased"],
  );
  assert.deepEqual(
    panel.eventSortOptions.map((option) => option.value),
    ["id", "distance", "name"],
  );

  delete globalThis.$dataCommonEvents;
});

test("MapEventPanel：事件浏览器 watcher 保存筛选并刷新", () => {
  installGame();
  const saved = [];
  const panel = makePanel({
    saveSetting(key, value) {
      saved.push([key, value]);
    },
  });

  MapEventPanel.watch["eventTools.kindFilter"].call(panel, "bogus");
  MapEventPanel.watch["eventTools.stateFilter"].call(panel, "bogus");
  MapEventPanel.watch["eventTools.sort"].call(panel, "bogus");
  assert.deepEqual(saved, [
    ["mapEventPanel_browserKind", "all"],
    ["mapEventPanel_browserState", "all"],
    ["mapEventPanel_browserSort", "id"],
  ]);

  panel.eventTools.show = false;
  MapEventPanel.watch["eventTools.show"].call(panel, false);
  assert.equal(panel.eventTools.rows.length, 0);

  let refreshed = 0;
  let initialized = 0;
  panel.refreshEventRows = () => {
    refreshed++;
    panel.eventTools.rows = [{ id: 1 }];
  };
  panel.initializeEventTools = () => initialized++;
  panel.eventTools.selectedEventId = 1;
  MapEventPanel.watch["eventTools.show"].call(panel, true);
  assert.equal(refreshed, 1);
  assert.equal(initialized, 0, "已选中且存在的行不需要重新初始化");

  panel.eventTools.selectedEventId = 2;
  MapEventPanel.watch["eventTools.show"].call(panel, true);
  assert.equal(initialized, 1);
});
