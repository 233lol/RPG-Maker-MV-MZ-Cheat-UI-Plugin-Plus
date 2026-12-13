import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  buildEventInspectorRows,
  filterEventInspectorRows,
  sortEventInspectorRows,
} from "../../cheat-engine/www/cheat/js/map-event/inspector.js";

function makeSelfSwitches(initial = {}) {
  const values = new Map(Object.entries(initial));

  return {
    value(target) {
      return values.get(target.join(":")) || false;
    },
    setValue(target, value) {
      values.set(target.join(":"), value);
    },
  };
}

function page(overrides = {}) {
  return {
    trigger: 0,
    priority: 1,
    moveType: 0,
    image: { characterName: "Actor1" },
    list: [{ code: 401, parameters: ["Hello"] }],
    conditions: {},
    ...overrides,
  };
}

function baseEvents() {
  return [
    null,
    {
      id: 1,
      name: "Villager",
      x: 3,
      y: 4,
      note: "greeting",
      pages: [page()],
    },
    {
      id: 2,
      name: "Treasure Chest",
      x: 8,
      y: 9,
      pages: [{ ...page(), image: { characterName: "" } }],
    },
    {
      id: 3,
      name: "Door",
      x: 1,
      y: 1,
      pages: [page({ trigger: 1, priority: 0, moveType: 2 })],
    },
  ];
}

function installGlobals(overrides = {}) {
  globalThis.$dataItems = [null, { id: 1, name: "Potion" }];
  globalThis.$gameParty = {
    members: () => [{ actorId: () => 1 }],
    hasItem: () => true,
  };
  globalThis.$gameSwitches = { value: () => true };
  globalThis.$gameVariables = { value: () => 3 };
  globalThis.$gameSelfSwitches = makeSelfSwitches({ "7:1:A": true });
  globalThis.$gamePlayer = { x: 0, y: 0 };

  for (const [name, value] of Object.entries(overrides)) {
    globalThis[name] = value;
  }
}

afterEach(() => {
  for (const name of [
    "$dataItems",
    "$gameParty",
    "$gameSwitches",
    "$gameVariables",
    "$gameSelfSwitches",
    "$gamePlayer",
    "$gameMap",
  ]) {
    delete globalThis[name];
  }
});

test("buildEventInspectorRows：活动页、坐标、距离与页面条件", () => {
  installGlobals();

  const dataEvent = baseEvents()[1];

  dataEvent.pages[0].conditions = {
    switch1Valid: true,
    switch1Id: 5,
    variableValid: true,
    variableId: 10,
    variableValue: 3,
    selfSwitchValid: true,
    selfSwitchCh: "A",
    itemValid: true,
    itemId: 1,
    actorValid: true,
    actorId: 1,
  };

  const rows = buildEventInspectorRows({
    events: [null, dataEvent],
    mapId: 7,
    gameMap: {
      _events: {
        1: {
          _eventId: 1,
          _pageIndex: 0,
          _realX: 3.5,
          _realY: 4,
          _characterName: "Actor1",
          event: () => dataEvent,
          page: () => dataEvent.pages[0],
        },
      },
    },
    gamePlayer: globalThis.$gamePlayer,
    gameSwitches: globalThis.$gameSwitches,
    gameVariables: globalThis.$gameVariables,
    gameSelfSwitches: globalThis.$gameSelfSwitches,
    gameParty: globalThis.$gameParty,
    dataItems: globalThis.$dataItems,
  });

  assert.equal(rows.length, 1);
  const row = rows[0];

  assert.equal(row.id, 1);
  assert.equal(row.name, "Villager");
  assert.equal(row.tileX, 3);
  assert.equal(row.tileY, 4);
  assert.equal(row.distance, 7.5);
  assert.equal(row.kind, "npc");
  assert.equal(row.active, true);
  assert.equal(row.erased, false);
  assert.equal(row.pageIndex, 1);
  assert.equal(row.pageCount, 1);
  assert.equal(row.commandCount, 1);
  assert.equal(row.preview, "Hello");
  assert.deepEqual(row.selfSwitches, {
    A: true,
    B: false,
    C: false,
    D: false,
  });
  assert.deepEqual(
    row.conditions.map((condition) => condition.kind),
    ["switch", "variable", "selfSwitch", "item", "actor"],
  );
  assert.ok(row.conditions.every((condition) => condition.met === true));
});

test("buildEventInspectorRows：擦除 / 未实例化事件与条件缺失时安全降级", () => {
  const rows = buildEventInspectorRows({
    events: baseEvents(),
    mapId: 7,
    gameMap: {
      _events: {
        1: {
          _eventId: 1,
          _pageIndex: -1,
          _erased: true,
          page: () => null,
        },
      },
    },
  });

  assert.equal(rows.length, 3);
  assert.equal(rows[0].erased, true);
  assert.equal(rows[0].active, false);
  assert.equal(rows[1].kind, "treasure");
  assert.equal(rows[2].active, false);
  assert.equal(rows[2].trigger, 1);
  assert.equal(rows[2].priority, 0);
  assert.equal(rows[2].moveType, 2);
  assert.ok(rows.every((row) => row.distance === null));
  assert.ok(rows.every((row) => row.conditions.length === 0));
});

test("filterEventInspectorRows / sortEventInspectorRows：搜索、类型、状态与排序", () => {
  const rows = [
    {
      id: 3,
      name: "Door",
      kind: "event",
      active: false,
      erased: false,
      tileX: 1,
      tileY: 1,
      characterName: "",
      note: "",
      distance: 5,
    },
    {
      id: 1,
      name: "Villager",
      kind: "npc",
      active: true,
      erased: false,
      tileX: 3,
      tileY: 4,
      characterName: "Actor1",
      note: "greeting",
      distance: 2,
    },
    {
      id: 2,
      name: "Treasure Chest",
      kind: "treasure",
      active: false,
      erased: true,
      tileX: 8,
      tileY: 9,
      characterName: "",
      note: "",
      distance: null,
    },
  ];

  assert.deepEqual(
    filterEventInspectorRows(rows, { kind: "npc" }).map((row) => row.id),
    [1],
  );
  assert.deepEqual(
    filterEventInspectorRows(rows, { state: "erased" }).map((row) => row.id),
    [2],
  );
  assert.deepEqual(
    filterEventInspectorRows(rows, { state: "inactive" }).map((row) => row.id),
    [3],
  );
  assert.deepEqual(
    filterEventInspectorRows(rows, { search: "3,4" }).map((row) => row.id),
    [1],
  );
  assert.deepEqual(
    filterEventInspectorRows(rows, { search: "greeting" }).map((row) => row.id),
    [1],
  );

  assert.deepEqual(
    sortEventInspectorRows(rows, "id").map((row) => row.id),
    [1, 2, 3],
  );
  assert.deepEqual(
    sortEventInspectorRows(rows, "distance").map((row) => row.id),
    [1, 3, 2],
  );
  assert.deepEqual(
    sortEventInspectorRows(rows, "name").map((row) => row.id),
    [3, 2, 1],
  );
});
