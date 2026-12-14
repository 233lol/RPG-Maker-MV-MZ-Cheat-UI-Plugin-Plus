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

test("buildEventInspectorRows：运行时对象异常 / 缺少运行时都能安全降级", () => {
  const throwingPage = () => {
    throw new Error("page failed");
  };
  const rows = buildEventInspectorRows({
    events: [
      {
        id: 1,
        name: "",
        x: 2,
        y: 3,
        pages: [{ ...page(), image: { characterName: "" } }],
      },
      { id: 2, pages: [] },
      { id: 3, eventId: () => 0 },
      { id: 4, eventId: () => "4", pages: [] },
      null,
    ],
    mapId: 1,
    gameMap: {
      event() {
        throw new Error("event failed");
      },
      _events: {},
    },
    gamePlayer: {
      x: Number.NaN,
      _y: 4,
    },
  });

  assert.deepEqual(
    rows.map((row) => row.id),
    [1, 2, 4],
  );
  assert.equal(rows[0].name, "Event 1");
  assert.equal(rows[0].tileX, 2);
  assert.equal(rows[0].distance, null);
  assert.equal(rows[0].runtime, false);
  assert.deepEqual(rows[0].selfSwitches, {
    A: false,
    B: false,
    C: false,
    D: false,
  });

  // runtimeEventOf 走 gameMap.event() 且抛错时按静态事件处理；
  // 页面读取抛错时回退到第一页。
  const fallbackRows = buildEventInspectorRows({
    events: [{ id: 5, name: "Fallback", pages: [{ ...page(), trigger: 2 }] }],
    mapId: 1,
    gameMap: {
      event(id) {
        return id === 5 ? { _pageIndex: 0, page: throwingPage } : null;
      },
    },
  });

  assert.equal(fallbackRows.length, 1);
  assert.equal(fallbackRows[0].trigger, 2);
  assert.equal(fallbackRows[0].active, true);
});

test("buildEventInspectorRows：敌方事件与页面条件读取失败时标记为未知", () => {
  const throwing = () => {
    throw new Error("store failed");
  };

  const enemyData = {
    id: 9,
    name: "Slime",
    note: "<enemy:slime>",
    pages: [
      page({
        conditions: {
          switch1Valid: true,
          switch1Id: 1,
          switch2Valid: true,
          switch2Id: 2,
          variableValid: true,
          variableId: 3,
          variableValue: "NaN",
          selfSwitchValid: true,
          selfSwitchCh: "",
          itemValid: true,
          itemId: 1,
          actorValid: true,
          actorId: 1,
        },
      }),
    ],
  };

  const rows = buildEventInspectorRows({
    events: [enemyData],
    mapId: 2,
    gameMap: {
      _events: {
        9: {
          _eventId: 9,
          _pageIndex: 0,
          _realX: 1,
          _realY: 2,
          _characterName: "Enemy",
        },
      },
    },
    gameSwitches: { value: throwing },
    gameVariables: { value: throwing },
    gameSelfSwitches: { value: throwing },
    gameParty: {
      members: throwing,
      hasItem: throwing,
    },
    dataItems: [null, { id: 1, name: "Potion" }],
  });

  assert.equal(rows.length, 1);
  const row = rows[0];

  assert.equal(row.kind, "enemy");
  assert.equal(row.preview, "Hello");
  assert.equal(row.conditions.length, 6);
  assert.ok(row.conditions.every((condition) => condition.met === null));
  // selfSwitchCh 为空时使用 A；mapId 仍然是数字。
  assert.equal(
    row.conditions.find((condition) => condition.kind === "selfSwitch").key,
    "A",
  );
});

test("buildEventInspectorRows：道具 / 队员条件的兜底分支", () => {
  const conditions = {
    itemValid: true,
    itemId: 1,
    actorValid: true,
    actorId: 3,
  };
  const events = [
    { id: 1, pages: [page({ conditions })] },
    { id: 2, pages: [page({ conditions })] },
    { id: 3, pages: [page({ conditions })] },
  ];

  // numItems 分支：没有 hasItem 时按数量判断。
  const byCount = buildEventInspectorRows({
    events: [events[0]],
    mapId: 1,
    gameParty: { numItems: () => 2 },
    dataItems: [null, { id: 1, name: "Potion" }],
  });
  assert.equal(byCount[0].conditions[0].met, true);

  // 缺少道具数据 / 队伍时返回 null（未知）。
  const missing = buildEventInspectorRows({
    events: [events[1]],
    mapId: 1,
    gameParty: { members: () => null },
    dataItems: [],
  });
  assert.equal(missing[0].conditions[0].met, null);
  assert.equal(missing[0].conditions[1].met, null);

  // members 不是数组时同样视为未知。
  const notArray = buildEventInspectorRows({
    events: [events[2]],
    mapId: 1,
    gameParty: { members: () => "nope" },
    dataItems: [null, { id: 1, name: "Potion" }],
  });
  assert.equal(notArray[0].conditions[1].met, null);
});

test("filterEventInspectorRows：active 状态排除未激活事件", () => {
  const rows = [
    {
      id: 1,
      kind: "npc",
      active: true,
      erased: false,
      name: "A",
      tileX: 0,
      tileY: 0,
      characterName: "",
      note: "",
    },
    {
      id: 2,
      kind: "npc",
      active: false,
      erased: false,
      name: "B",
      tileX: 0,
      tileY: 0,
      characterName: "",
      note: "",
    },
    {
      id: 3,
      kind: "npc",
      active: false,
      erased: true,
      name: "C",
      tileX: 0,
      tileY: 0,
      characterName: "",
      note: "",
    },
  ];

  assert.deepEqual(
    filterEventInspectorRows(rows, { state: "active" }).map((row) => row.id),
    [1],
  );
  assert.deepEqual(
    filterEventInspectorRows(rows, { state: "inactive" }).map((row) => row.id),
    [2],
  );
});

test("sortEventInspectorRows：距离相同时按 id，缺失距离排在最后", () => {
  const rows = [
    { id: 5, name: "E", distance: null },
    { id: 3, name: "C", distance: null },
    { id: 2, name: "B", distance: 4 },
    { id: 1, name: "A", distance: 4 },
  ];

  assert.deepEqual(
    sortEventInspectorRows(rows, "distance").map((row) => row.id),
    [1, 2, 3, 5],
  );
});

test("buildEventInspectorRows：缺少开关 / 变量 / 独立开关存储时条件未知", () => {
  const rows = buildEventInspectorRows({
    events: [
      {
        id: 1,
        pages: [
          page({
            conditions: {
              switch1Valid: true,
              switch1Id: 1,
              variableValid: true,
              variableId: 2,
              variableValue: 0,
              selfSwitchValid: true,
            },
          }),
        ],
      },
    ],
    mapId: 1,
  });

  assert.equal(rows.length, 1);
  assert.deepEqual(
    rows[0].conditions.map((condition) => condition.met),
    [null, null, null],
  );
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

test("buildEventInspectorRows：预计页与穿透状态", () => {
  installGlobals();

  const dataEvent = baseEvents()[1];
  dataEvent.pages.push(page({ trigger: 2 }));

  const rows = buildEventInspectorRows({
    events: [null, dataEvent],
    mapId: 7,
    gameMap: {
      _events: {
        1: {
          _eventId: 1,
          _pageIndex: 0,
          _through: true,
          _realX: 3,
          _realY: 4,
          findProperPageIndex: () => 1,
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

  assert.equal(rows[0].pageIndex, 1);
  assert.equal(rows[0].predictedPageIndex, 2);
  assert.equal(rows[0].through, true);
});

test("buildEventInspectorRows：预计页计算失败时回落到活动页", () => {
  installGlobals();

  const dataEvent = baseEvents()[1];
  const rows = buildEventInspectorRows({
    events: [null, dataEvent],
    mapId: 7,
    gameMap: {
      _events: {
        1: {
          _eventId: 1,
          _pageIndex: 0,
          findProperPageIndex: () => {
            throw new Error("broken");
          },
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

  assert.equal(rows[0].predictedPageIndex, rows[0].pageIndex);
  assert.equal(rows[0].through, false);
});
