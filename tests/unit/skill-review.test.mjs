import test from "node:test";
import assert from "node:assert/strict";

import {
  readPageConditions,
  scanSkillCommonEvent,
  scanSkillEvent,
  scanSkillList,
  scanSkillTroop,
} from "../../cheat-engine/www/cheat/js/skill/SkillReview.js";

function makeGame() {
  return {
    $gameSwitches: {
      value: (id) => id === 1,
    },
    $gameVariables: {
      value: (id) => (id === 2 ? 7 : 0),
    },
    $gameSelfSwitches: {
      value: ([, , ch]) => ch === "A",
    },
  };
}

test("scanSkillList：学习 / 遗忘指令与名称匹配", () => {
  const rows = scanSkillList(
    [
      { code: 101, parameters: [] },
      { code: 318, parameters: [1, 0, 12] },
      { code: 318, parameters: [2, 1, 12] },
      { code: 318, parameters: [1, 0, 99] },
      { code: 108, parameters: ["Quest: learn Fireball"] },
      { code: 355, parameters: ["console.log('Fireball')"] },
      { code: 401, parameters: ["Fire"] },
    ],
    { id: 12, name: "Fireball" },
    { source: "map", mapId: 3, eventId: 4, eventName: "Chest", page: 2 },
    { switches: [null, "Quest done"], variables: [null, "Progress"] },
    makeGame(),
    { conditions: {} },
  );

  assert.deepEqual(
    rows.map((row) => row.kind),
    ["learn", "forget", "name", "name"],
  );
  assert.equal(rows[0].eventName, "Chest");
  assert.equal(rows[0].page, 2);
  assert.equal(rows[1].evidence.includes("forgets"), true);
  assert.equal(rows[2].evidence.includes("Fireball"), true);
});

test("readPageConditions：开关 / 变量 / 独立开关当前值", () => {
  const conditions = readPageConditions(
    {
      conditions: {
        switchValid: true,
        switchId: 1,
        variableValid: true,
        variableId: 2,
        selfSwitchValid: true,
        selfSwitchCh: "A",
      },
    },
    { switches: [null, "Door"], variables: [null, "Counter"] },
    makeGame(),
    { mapId: 5, eventId: 6 },
  );

  assert.deepEqual(conditions, [
    { type: "switch", id: 1, label: "Door", value: true },
    { type: "variable", id: 2, label: "Variable 2", value: 7 },
    {
      type: "selfSwitch",
      id: 0,
      ch: "A",
      label: "Self Switch A",
      value: true,
    },
  ]);

  assert.deepEqual(readPageConditions(null, null, null), []);
  assert.deepEqual(readPageConditions({ conditions: {} }, null, null, {}), []);
});

test("scanSkillEvent / scanSkillCommonEvent / scanSkillTroop", () => {
  const skill = { id: 5, name: "Heal" };
  const dataSystem = { switches: [null, "S"], variables: [null, "V"] };
  const game = makeGame();

  const event = {
    id: 2,
    name: "Healer",
    pages: [
      {
        conditions: { switchValid: true, switchId: 1 },
        list: [{ code: 318, parameters: [1, 0, 5] }],
      },
      { conditions: {}, list: [{ code: 108, parameters: ["Heal"] }] },
    ],
  };

  assert.equal(scanSkillEvent(event, skill, dataSystem, game, 4).length, 2);

  assert.equal(
    scanSkillCommonEvent(
      { id: 8, name: "Tutorial", list: [{ code: 318, parameters: [1, 0, 5] }] },
      skill,
      dataSystem,
      game,
    ).length,
    1,
  );

  assert.equal(
    scanSkillTroop(
      {
        id: 9,
        name: "Boss",
        pages: [{ list: [{ code: 355, parameters: ["Heal"] }] }],
      },
      skill,
      dataSystem,
      game,
    ).length,
    1,
  );

  assert.deepEqual(scanSkillCommonEvent(null, skill, dataSystem, game), []);
  assert.deepEqual(scanSkillTroop(null, skill, dataSystem, game), []);
  assert.deepEqual(scanSkillEvent(null, skill, dataSystem, game, 1), []);
  assert.deepEqual(
    scanSkillEvent({ id: 1, pages: null }, skill, dataSystem, game, 1),
    [],
  );
  assert.deepEqual(
    scanSkillEvent(
      { id: 1, pages: [{ list: null }] },
      skill,
      dataSystem,
      game,
      1,
    ),
    [],
  );
  assert.deepEqual(
    scanSkillTroop({ id: 1, pages: null }, skill, dataSystem, game),
    [],
  );
  assert.deepEqual(
    scanSkillCommonEvent({ id: 1, list: null }, skill, dataSystem, game),
    [],
  );
});

test("scanSkillList：名称过短 / 非文本指令不产生名称匹配", () => {
  const rows = scanSkillList(
    [
      { code: 101, parameters: ["A"] },
      { code: 108, parameters: ["A"] },
      { code: 401, parameters: ["Heal"] },
    ],
    { id: 1, name: "A" },
    { source: "common", eventId: 1 },
    null,
    null,
    null,
  );

  assert.deepEqual(rows, []);
});

test("SkillReview：缺少参数 / 数据异常时安全降级", () => {
  const game = {
    $gameSwitches: {
      value() {
        throw new Error("boom");
      },
    },
    $gameVariables: {
      value() {
        throw new Error("boom");
      },
    },
    $gameSelfSwitches: {
      value() {
        throw new Error("boom");
      },
    },
  };

  assert.deepEqual(
    readPageConditions(
      {
        conditions: {
          switchValid: true,
          switchId: 3,
          variableValid: true,
          variableId: 4,
          selfSwitchValid: true,
          selfSwitchCh: null,
        },
      },
      null,
      game,
      { mapId: 1, eventId: 1 },
    ),
    [
      { type: "switch", id: 3, label: "Switch 3", value: false },
      { type: "variable", id: 4, label: "Variable 4", value: 0 },
      {
        type: "selfSwitch",
        id: 0,
        ch: "A",
        label: "Self Switch A",
        value: false,
      },
    ],
  );

  assert.deepEqual(
    scanSkillList(
      [
        { code: 318 },
        { code: 318, parameters: null },
        { code: 355, parameters: [123] },
        { code: 355, parameters: null },
        { code: 408, parameters: [] },
      ],
      { id: 1, name: "X" },
      { source: "common", eventId: 1 },
      null,
      null,
      null,
    ),
    [],
  );

  assert.deepEqual(
    readPageConditions(
      { conditions: { selfSwitchValid: true } },
      null,
      game,
      {},
    ),
    [],
  );

  assert.deepEqual(
    readPageConditions(
      { conditions: { switchValid: true, switchId: 5 } },
      { switches: [] },
      { $gameSwitches: { value: () => true } },
    ),
    [{ type: "switch", id: 5, label: "Switch 5", value: true }],
  );
});
