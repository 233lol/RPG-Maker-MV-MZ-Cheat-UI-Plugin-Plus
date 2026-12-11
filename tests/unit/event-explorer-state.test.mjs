import test from "node:test";
import assert from "node:assert/strict";

import {
  battleConditionLines,
  extractReferences,
  facingEventId,
  filterReferenceRows,
  readNearbyEvents,
  readReferenceValue,
  sameNearbyEvents,
  writeReferenceValue,
} from "../../cheat-engine/www/cheat/js/event-analyzer/EventExplorerState.js";

test("readNearbyEvents：按曼哈顿距离排序并带页码", () => {
  const game = {
    $gameMap: {
      mapId: () => 1,
      event: (id) => ({ x: id, y: 0, _pageIndex: id - 1 }),
    },
    $gamePlayer: { x: 0, y: 0 },
    $dataMap: {
      events: [
        null,
        { id: 1, name: "A", x: 1, y: 0 },
        { id: 3, name: "C", x: 3, y: 0 },
      ],
    },
  };

  const rows = readNearbyEvents(game);

  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, "A");
  assert.equal(rows[0].distance, 1);
  assert.equal(rows[0].page, 1);
  assert.equal(rows[1].name, "C");
  assert.equal(readNearbyEvents(null).length, 0);
});

test("facingEventId：前方事件与异常回退", () => {
  const game = {
    $gameMap: {
      eventsXy: () => [{ _eventId: 4 }],
      roundXWithDirection: () => 2,
      roundYWithDirection: () => 3,
    },
    $gamePlayer: { x: 1, y: 1, direction: () => 2 },
  };

  assert.equal(facingEventId(game), 4);
  assert.equal(facingEventId({}), 0);

  game.$gameMap.eventsXy = () => [];
  assert.equal(facingEventId(game), 0);
});

test("battleConditionLines：战斗事件条件", () => {
  const lines = battleConditionLines(
    {
      turnEnding: true,
      turnValid: true,
      turnA: 1,
      turnB: 2,
      enemyValid: true,
      enemyIndex: 0,
      enemyHp: 50,
      actorValid: true,
      actorId: 3,
      actorHp: 25,
      switchValid: true,
      switchId: 7,
    },
    { switches: { 7: "Boss" } },
  );

  assert.equal(lines.length, 5);
  assert.equal(lines[0], "At the end of a turn");
  assert.equal(lines[4].includes("Boss"), true);
  assert.deepEqual(battleConditionLines(null, null), []);
});

test("extractReferences：页面条件与指令引用去重", () => {
  const list = [
    { code: 111, parameters: [0, 1, 0] },
    { code: 111, parameters: [1, 2, 0, 1, 3] },
    { code: 111, parameters: [2, "A", 0] },
    { code: 121, parameters: [4, 5, 0] },
    { code: 122, parameters: [6, 6, 0, 1, 8] },
    { code: 123, parameters: ["B", 0] },
    { code: 101, parameters: [] },
  ];
  const conditions = {
    switch1Valid: true,
    switch1Id: 1,
    switch2Valid: true,
    switch2Id: 9,
    variableValid: true,
    variableId: 2,
    selfSwitchValid: true,
    selfSwitchCh: "C",
  };
  const rows = extractReferences(
    list,
    conditions,
    { mapId: 1, eventId: 2 },
    {
      switches: { 1: "Door", 4: "Lever", 5: "Gate" },
      variables: { 2: "Steps", 3: "Temp", 6: "Count", 8: "Other" },
    },
  );

  assert.equal(rows.length, 11);
  assert.equal(
    rows.find((row) => row.type === "switch" && row.id === 1).label,
    "Door",
  );
  assert.equal(
    rows.find((row) => row.type === "variable" && row.id === 2).label,
    "Steps",
  );
  assert.equal(rows.filter((row) => row.type === "selfSwitch").length, 3);
  assert.equal(rows[0].mapId, 1);
  assert.equal(rows[0].eventId, 2);
});

test("readReferenceValue / writeReferenceValue：开关、变量与独立开关", () => {
  const game = {
    $gameSwitches: {
      value: () => true,
      setValue: (id, value) => {
        game.switchValue = [id, value];
      },
    },
    $gameVariables: {
      value: () => 42,
      setValue: (id, value) => {
        game.variableValue = [id, value];
      },
    },
    $gameSelfSwitches: {
      value: () => false,
      setValue: (key, value) => {
        game.selfSwitchValue = [key, value];
      },
    },
  };

  assert.equal(
    readReferenceValue({ type: "switch", id: 1, value: false }, game),
    true,
  );
  assert.equal(
    readReferenceValue({ type: "variable", id: 1, value: 0 }, game),
    42,
  );
  assert.equal(
    readReferenceValue(
      { type: "selfSwitch", id: "A", mapId: 1, eventId: 2, value: false },
      game,
    ),
    false,
  );

  assert.equal(
    writeReferenceValue({ type: "switch", id: 1 }, false, game),
    true,
  );
  assert.deepEqual(game.switchValue, [1, false]);
  assert.equal(writeReferenceValue({ type: "variable", id: 2 }, 7, game), true);
  assert.deepEqual(game.variableValue, [2, 7]);
  assert.equal(
    writeReferenceValue(
      { type: "selfSwitch", id: "A", ch: "A", mapId: 1, eventId: 2 },
      true,
      game,
    ),
    true,
  );
  assert.deepEqual(game.selfSwitchValue, [[1, 2, "A"], true]);
  assert.equal(writeReferenceValue({ type: "unknown" }, 1, game), false);

  const broken = {
    $gameSwitches: {
      value() {
        throw new Error("boom");
      },
    },
  };
  assert.equal(readReferenceValue({ type: "switch", id: 1 }, broken), false);
  assert.equal(readReferenceValue({ type: "variable", id: 1 }, broken), 0);
  assert.equal(
    writeReferenceValue({ type: "switch", id: 1 }, true, broken),
    false,
  );
});

test("filterReferenceRows：按名称 / ID / 来源搜索", () => {
  const rows = [
    { label: "Door", id: 1, type: "switch", source: "Page condition" },
    { label: "Steps", id: 2, type: "variable", source: "Control Variables" },
  ];

  assert.deepEqual(filterReferenceRows(rows, ""), rows);
  assert.deepEqual(filterReferenceRows(rows, "door"), [rows[0]]);
  assert.deepEqual(filterReferenceRows(rows, "control 2"), [rows[1]]);
  assert.deepEqual(filterReferenceRows(rows, "missing"), []);
});

test("引用读取：未知类型 / 无效 ID", () => {
  const game = {};
  assert.equal(readReferenceValue({ type: "unknown", value: 42 }, game), 42);

  const rows = extractReferences(
    [{ code: 121, parameters: [0, 0, 0] }],
    {},
    {},
    {},
  );
  assert.deepEqual(rows, []);
});

test("sameNearbyEvents：内容一致时返回 true，字段变化时返回 false", () => {
  const rows = [
    { id: 1, mapId: 1, name: "A", x: 1, y: 2, distance: 3, page: 1 },
  ];

  assert.equal(
    sameNearbyEvents(
      rows,
      rows.map((row) => ({ ...row })),
    ),
    true,
  );
  assert.equal(sameNearbyEvents(rows, []), false);
  assert.equal(sameNearbyEvents(rows, [{ ...rows[0], x: 9 }]), false);
  assert.equal(sameNearbyEvents(rows, [{ ...rows[0], page: 0 }]), false);
  assert.equal(sameNearbyEvents(null, rows), false);
  assert.equal(sameNearbyEvents(rows, [null]), false);
});
