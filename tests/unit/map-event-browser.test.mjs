import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import MapEventPanel from "../../cheat-engine/www/cheat/panels/MapEventPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";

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
