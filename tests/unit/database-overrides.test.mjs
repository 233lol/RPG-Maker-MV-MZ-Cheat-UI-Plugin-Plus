import test from "node:test";
import assert from "node:assert/strict";

import {
  createDatabaseOverrides,
  databaseEditableFields,
} from "../../cheat-engine/www/cheat/js/database/DatabaseOverrides.js";

const PARAMS = ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"];

function makeGame() {
  const skill = {
    id: 1,
    name: "Fire",
    description: "",
    mpCost: 0,
    tpCost: 0,
    successRate: 100,
    repeats: 1,
    speed: 0,
    tpGain: 0,
    scope: 1,
    hitType: 0,
    stypeId: 1,
    occasion: 0,
    animationId: 1,
    damage: {
      type: 0,
      elementId: 0,
      formula: "",
      variance: 0,
      critical: false,
    },
    effects: [],
    traits: [],
    message1: "",
    message2: "",
  };
  const classRecord = {
    id: 1,
    name: "Mage",
    params: Array.from({ length: 8 }, () => [0, 1, 2, 3, 4]),
    expParams: [30, 20, 0, 0],
    learnings: [],
    traits: [],
  };
  const game = {
    $dataSystem: {
      elements: ["", "Fire", "Ice"],
      skillTypes: ["", "Magic"],
      weaponTypes: ["", "Sword"],
      armorTypes: ["", "Light"],
      equipTypes: ["", "Weapon", "Shield"],
      switches: ["", "Story", "Event"],
      terms: {
        params: PARAMS.slice(),
        xparams: Array.from({ length: 10 }, (_, i) => `X${i}`),
        sparams: Array.from({ length: 10 }, (_, i) => `S${i}`),
      },
    },
    $dataItems: [null, { id: 1, name: "Potion" }],
    $dataWeapons: [null, { id: 1, name: "Sword" }],
    $dataArmors: [null, { id: 1, name: "Shield" }],
    $dataSkills: [null, skill],
    $dataStates: [null, { id: 1, name: "Poison" }],
    $dataCommonEvents: [null, { id: 1, name: "Intro" }],
    $dataAnimations: [null, { id: 1, name: "Fire" }],
    $dataEnemies: [
      null,
      {
        id: 1,
        name: "Slime",
        description: "",
        params: [100, 0, 10, 5, 0, 0, 3, 1],
        exp: 10,
        gold: 5,
        actions: [],
        traits: [],
        dropItems: [],
      },
    ],
    $dataClasses: [null, classRecord],
    $gameActors: { _data: [] },
    $gameTroop: { members: () => [] },
  };

  game.DataManager = {
    makeSaveContents() {
      return { gameParty: {} };
    },
    extractSaveContents() {},
    setupNewGame() {},
  };

  return game;
}

function makeOverrides() {
  const game = makeGame();
  return { game, overrides: createDatabaseOverrides(() => game) };
}

test("databaseEditableFields：数据库字段白名单", () => {
  assert.deepEqual(databaseEditableFields("enemy"), [
    "name",
    "description",
    "params",
    "exp",
    "gold",
    "actions",
    "traits",
    "dropItems",
  ]);
  assert.ok(databaseEditableFields("skill").includes("damage"));
  assert.ok(databaseEditableFields("class").includes("expParams"));
  assert.ok(databaseEditableFields("state").includes("removeAtBattleEnd"));
  assert.ok(databaseEditableFields("state").includes("message4"));
  assert.ok(databaseEditableFields("item").includes("consumable"));
  assert.ok(databaseEditableFields("item").includes("effects"));
  assert.ok(databaseEditableFields("weapon").includes("wtypeId"));
  assert.ok(databaseEditableFields("weapon").includes("params"));
  assert.ok(databaseEditableFields("armor").includes("atypeId"));
  assert.ok(databaseEditableFields("armor").includes("etypeId"));
});

test("list / read / isEdited / hasChanges", () => {
  const { overrides } = makeOverrides();

  assert.deepEqual(overrides.list("enemy"), [
    { id: 1, name: "Slime", edited: false },
  ]);
  assert.equal(overrides.read("enemy", 1).name, "Slime");
  assert.equal(overrides.isEdited("enemy", 1), false);
  assert.equal(overrides.hasChanges(), false);
  assert.deepEqual(overrides.list("troop"), []);

  overrides.apply("enemy", 1, { exp: 20 });

  assert.equal(overrides.isEdited("enemy", 1), true);
  assert.equal(overrides.hasChanges(), true);
  assert.equal(overrides.list("enemy")[0].edited, true);

  assert.throws(() => overrides.read("enemy", 0), /not available/);
  assert.throws(() => overrides.read("enemy", 99), /not available/);
  assert.throws(() => overrides.read("troop", 1), /not available/);
});

test("apply：敌人字段写入、基线记录与重置", () => {
  const { game, overrides } = makeOverrides();
  const enemy = game.$dataEnemies[1];

  overrides.apply("enemy", 1, {
    name: "Ooze",
    description: "New",
    exp: 50,
    gold: 25,
    params: [200, 10, 20, 30, 40, 50, 60, 70],
    actions: [
      {
        skillId: 1,
        rating: 5,
        conditionType: 2,
        conditionParam1: 0.2,
        conditionParam2: 0.8,
      },
    ],
    traits: [{ code: 11, dataId: 1, value: 1.5 }],
    dropItems: [{ kind: 1, dataId: 1, denominator: 2 }],
  });

  assert.equal(enemy.name, "Ooze");
  assert.equal(enemy.description, "New");
  assert.equal(enemy.exp, 50);
  assert.deepEqual(enemy.params.slice(0, 2), [200, 10]);
  assert.equal(enemy.actions[0].skillId, 1);
  assert.equal(enemy.traits[0].dataId, 1);
  assert.equal(enemy.dropItems[0].dataId, 1);

  assert.equal(overrides.reset("enemy", 1), true);
  assert.equal(enemy.name, "Slime");
  assert.equal(enemy.exp, 10);
  assert.deepEqual(enemy.actions, []);
  assert.equal(overrides.hasChanges(), false);
  assert.equal(overrides.reset("enemy", 1), false);
});

test("apply：技能与职业字段", () => {
  const { game, overrides } = makeOverrides();
  const skill = game.$dataSkills[1];
  const klass = game.$dataClasses[1];

  overrides.apply("skill", 1, {
    name: "Blaze",
    description: "Hot",
    mpCost: 10,
    tpCost: 2,
    successRate: 90,
    repeats: 2,
    speed: 1,
    tpGain: 3,
    scope: 3,
    hitType: 2,
    stypeId: 1,
    occasion: 1,
    animationId: -1,
    damage: {
      type: 3,
      elementId: 1,
      formula: "a.mat * 2",
      variance: 10,
      critical: true,
    },
    effects: [{ code: 11, dataId: 0, value1: 0.5, value2: 10 }],
    traits: [{ code: 43, dataId: 1, value: 0 }],
    message1: "%1 attacks!",
    message2: "",
  });

  assert.equal(skill.name, "Blaze");
  assert.equal(skill.damage.elementId, 1);
  assert.equal(skill.effects[0].value2, 10);
  assert.equal(skill.traits[0].dataId, 1);

  overrides.apply("class", 1, {
    name: "Wizard",
    params: Array.from({ length: 8 }, () => [9, 9, 9, 9, 9]),
    expParams: [40, 30, 1, 2],
    learnings: [{ level: 5, skillId: 1 }],
    traits: [{ code: 12, dataId: 0, value: 0.5 }],
  });

  assert.equal(klass.name, "Wizard");
  assert.equal(klass.params[0][4], 9);
  assert.equal(klass.learnings[0].level, 5);
});

test("apply：道具 / 武器 / 防具数据库字段与重置", () => {
  const { game, overrides } = makeOverrides();
  let refreshedActors = 0;
  let refreshedEnemies = 0;

  game.$gameActors = {
    _data: [
      {
        refresh() {
          refreshedActors++;
        },
      },
    ],
  };
  game.$gameTroop = {
    members: () => [
      {
        enemyId: () => 1,
        refresh() {
          refreshedEnemies++;
        },
      },
    ],
  };

  const item = game.$dataItems[1];
  overrides.apply("item", 1, {
    name: "Hi-Potion",
    description: "Restores a lot",
    iconIndex: 3,
    price: 50,
    consumable: false,
    itypeId: 2,
    scope: 7,
    occasion: 1,
    speed: 1,
    successRate: 95,
    repeats: 2,
    tpGain: 5,
    hitType: 1,
    animationId: -1,
    damage: {
      type: 3,
      elementId: 1,
      formula: "a.hp + 100",
      variance: 5,
      critical: true,
    },
    effects: [{ code: 11, dataId: 0, value1: 0.5, value2: 10 }],
    traits: [{ code: 11, dataId: 1, value: 0.5 }],
  });

  assert.equal(item.name, "Hi-Potion");
  assert.equal(item.price, 50);
  assert.equal(item.consumable, false);
  assert.equal(item.damage.elementId, 1);
  assert.equal(item.effects[0].value2, 10);
  assert.equal(item.traits[0].dataId, 1);
  assert.equal(refreshedActors, 1);
  assert.equal(refreshedEnemies, 1);

  overrides.apply("weapon", 1, {
    name: "Magic Sword",
    description: "Shiny",
    iconIndex: 97,
    price: 500,
    wtypeId: 1,
    etypeId: 1,
    params: [0, 0, 10, 0, 5, 0, 0, 0],
    traits: [{ code: 43, dataId: 1, value: 0 }],
    animationId: 1,
  });

  assert.equal(game.$dataWeapons[1].wtypeId, 1);
  assert.equal(game.$dataWeapons[1].params[2], 10);
  assert.equal(game.$dataWeapons[1].traits[0].dataId, 1);
  assert.equal(refreshedActors, 2);

  overrides.apply("armor", 1, {
    name: "Magic Shield",
    description: "Sturdy",
    iconIndex: 98,
    price: 400,
    atypeId: 1,
    etypeId: 2,
    params: [0, 0, 0, 8, 0, 4, 0, 0],
    traits: [],
  });

  assert.equal(game.$dataArmors[1].atypeId, 1);
  assert.equal(game.$dataArmors[1].etypeId, 2);
  assert.equal(game.$dataArmors[1].params[3], 8);

  assert.equal(overrides.reset("item", 1), true);
  assert.equal(item.name, "Potion");
  assert.equal(overrides.reset("weapon", 1), true);
  assert.equal(game.$dataWeapons[1].name, "Sword");
  assert.equal(overrides.reset("armor", 1), true);
  assert.equal(game.$dataArmors[1].name, "Shield");
  assert.equal(overrides.hasChanges(), false);
});

test("apply：道具 / 武器 / 防具校验", () => {
  const { overrides } = makeOverrides();
  const cases = [
    ["item", { price: -1 }, /invalid number or range/],
    ["item", { consumable: "yes" }, /must be true or false/],
    ["item", { itypeId: 0 }, /invalid number or range/],
    ["item", { params: [1, 2, 3, 4, 5, 6, 7, 8] }, /cannot be edited/],
    ["weapon", { wtypeId: 99 }, /system entry/],
    ["weapon", { etypeId: 99 }, /system entry/],
    ["weapon", { params: [1, 2] }, /eight parameters/],
    ["armor", { atypeId: 99 }, /system entry/],
  ];

  for (const [kind, patch, pattern] of cases) {
    assert.throws(() => overrides.apply(kind, 1, patch), pattern);
  }
});

test("apply：空补丁只返回记录副本", () => {
  const { game, overrides } = makeOverrides();
  const copy = overrides.apply("enemy", 1, {});

  assert.equal(copy.name, "Slime");
  assert.notEqual(copy, game.$dataEnemies[1]);
  assert.equal(overrides.hasChanges(), false);
});

test("apply：基础字段与数组形状校验", () => {
  const { overrides } = makeOverrides();

  const cases = [
    [{ name: 1 }, /text is too long or invalid/],
    [{ name: "x".repeat(8193) }, /text is too long or invalid/],
    [{ exp: -1 }, /invalid number or range/],
    [{ exp: 1.5 }, /invalid number or range/],
    [{ exp: "x" }, /invalid number or range/],
    [{ exp: "" }, /enter a number/],
    [{ params: [1, 2] }, /eight parameters/],
    [{ params: Array(8).fill(-1) }, /invalid number or range/],
    [{ actions: "x" }, /invalid list shape/],
    [{ actions: [null] }, /invalid row/],
    [{ traits: "x" }, /invalid list shape/],
    [{ dropItems: new Array(17).fill({}) }, /invalid list shape/],
    [{ unknown: 1 }, /cannot be edited/],
    [{ damage: [] }, /cannot be edited/],
  ];

  for (const [patch, pattern] of cases) {
    assert.throws(() => overrides.apply("enemy", 1, patch), pattern);
  }

  assert.throws(
    () => overrides.apply("skill", 1, { expParams: [1, 2] }),
    /cannot be edited/,
  );
});

test("apply：职业参数曲线必须保留等级数量", () => {
  const { overrides } = makeOverrides();

  assert.throws(
    () =>
      overrides.apply("class", 1, {
        params: Array.from({ length: 8 }, () => [0, 1]),
      }),
    /keep all existing levels/,
  );
  assert.throws(
    () => overrides.apply("class", 1, { params: [[0, 1]] }),
    /keep all existing levels/,
  );
  assert.throws(
    () => overrides.apply("class", 1, { expParams: [1, 2, 3] }),
    /Four EXP parameters/,
  );
});

test("apply：伤害字段校验", () => {
  const { overrides } = makeOverrides();

  const cases = [
    [{ type: 7 }, /invalid number or range/],
    [{ elementId: 99 }, /system entry/],
    [{ variance: 101 }, /invalid number or range/],
    [{ formula: 1 }, /formula or critical/],
    [{ critical: "yes" }, /formula or critical/],
  ];

  for (const [damage, pattern] of cases) {
    assert.throws(
      () =>
        overrides.apply("skill", 1, {
          damage: {
            type: 1,
            elementId: 0,
            formula: "",
            variance: 0,
            critical: false,
            ...damage,
          },
        }),
      pattern,
    );
  }
});

test("apply：行动条件与引用校验", () => {
  const { overrides } = makeOverrides();

  const valid = [
    {
      skillId: 1,
      rating: 5,
      conditionType: 0,
      conditionParam1: 1,
      conditionParam2: 2,
    },
    {
      skillId: 1,
      rating: 5,
      conditionType: 1,
      conditionParam1: 2,
      conditionParam2: 0,
    },
    {
      skillId: 1,
      rating: 5,
      conditionType: 3,
      conditionParam1: 0.1,
      conditionParam2: 0.9,
    },
    {
      skillId: 1,
      rating: 5,
      conditionType: 4,
      conditionParam1: 1,
      conditionParam2: 0,
    },
    {
      skillId: 1,
      rating: 5,
      conditionType: 5,
      conditionParam1: 3,
      conditionParam2: 0,
    },
    {
      skillId: 1,
      rating: 5,
      conditionType: 6,
      conditionParam1: 1,
      conditionParam2: 0,
    },
  ];

  for (const row of valid) {
    assert.doesNotThrow(() => overrides.apply("enemy", 1, { actions: [row] }));
    overrides.reset("enemy", 1);
  }

  const cases = [
    [{ skillId: 99, rating: 5, conditionType: 0 }, /referenced entry/],
    [{ skillId: 1, rating: 0, conditionType: 0 }, /invalid number or range/],
    [{ skillId: 1, rating: 5, conditionType: 7 }, /invalid number or range/],
    [
      {
        skillId: 1,
        rating: 5,
        conditionType: 2,
        conditionParam1: 0.9,
        conditionParam2: 0.1,
      },
      /lower bound exceeds upper bound/,
    ],
    [
      {
        skillId: 1,
        rating: 5,
        conditionType: 2,
        conditionParam1: -1,
        conditionParam2: 0,
      },
      /invalid number or range/,
    ],
    [
      {
        skillId: 1,
        rating: 5,
        conditionType: 4,
        conditionParam1: 99,
        conditionParam2: 0,
      },
      /referenced entry/,
    ],
    [
      {
        skillId: 1,
        rating: 5,
        conditionType: 5,
        conditionParam1: 0,
        conditionParam2: 0,
      },
      /invalid number or range/,
    ],
    [
      {
        skillId: 1,
        rating: 5,
        conditionType: 6,
        conditionParam1: 99,
        conditionParam2: 0,
      },
      /system entry/,
    ],
    [
      {
        skillId: 1,
        rating: 5,
        conditionType: 0,
        conditionParam1: 1.5,
        conditionParam2: 0,
      },
      /invalid number or range/,
    ],
  ];

  for (const [row, pattern] of cases) {
    assert.throws(
      () => overrides.apply("enemy", 1, { actions: [row] }),
      pattern,
    );
  }
});

test("apply：特性引用与参数范围校验", () => {
  const { overrides } = makeOverrides();

  const valid = [
    { code: 11, dataId: 1, value: 1.5 },
    { code: 12, dataId: 0, value: 0.5 },
    { code: 13, dataId: 1, value: 0.5 },
    { code: 14, dataId: 1, value: 0 },
    { code: 21, dataId: 1, value: 1 },
    { code: 22, dataId: 0, value: 0.1 },
    { code: 23, dataId: 0, value: 0.1 },
    { code: 31, dataId: 1, value: 0 },
    { code: 32, dataId: 1, value: 0.5 },
    { code: 41, dataId: 1, value: 0 },
    { code: 42, dataId: 1, value: 0 },
    { code: 43, dataId: 1, value: 0 },
    { code: 44, dataId: 1, value: 0 },
    { code: 51, dataId: 1, value: 0 },
    { code: 52, dataId: 1, value: 0 },
    { code: 53, dataId: 1, value: 0 },
    { code: 54, dataId: 1, value: 0 },
    { code: 55, dataId: 1, value: 0 },
    { code: 62, dataId: 1, value: 0 },
    { code: 63, dataId: 1, value: 0 },
    { code: 64, dataId: 1, value: 0 },
    { code: 99, dataId: 999, value: 0 },
  ];

  for (const row of valid) {
    assert.doesNotThrow(() => overrides.apply("enemy", 1, { traits: [row] }));
    overrides.reset("enemy", 1);
  }

  const cases = [
    [{ code: 11, dataId: 99, value: 1 }, /system entry/],
    [{ code: 12, dataId: 8, value: 1 }, /invalid number or range/],
    [{ code: 22, dataId: 10, value: 1 }, /invalid number or range/],
    [{ code: 23, dataId: 10, value: 1 }, /invalid number or range/],
    [{ code: 43, dataId: 99, value: 0 }, /referenced entry/],
    [{ code: 55, dataId: 3, value: 0 }, /invalid number or range/],
    [{ code: 62, dataId: 4, value: 0 }, /invalid number or range/],
    [{ code: 63, dataId: 4, value: 0 }, /invalid number or range/],
    [{ code: 64, dataId: 6, value: 0 }, /invalid number or range/],
  ];

  for (const [row, pattern] of cases) {
    assert.throws(
      () => overrides.apply("enemy", 1, { traits: [row] }),
      pattern,
    );
  }
});

test("apply：效果引用与掉落 / 学习校验", () => {
  const { overrides } = makeOverrides();

  const effects = [
    { code: 11, dataId: 0, value1: 0.5, value2: 10 },
    { code: 21, dataId: 0, value1: 1, value2: 0 },
    { code: 21, dataId: 1, value1: 1, value2: 0 },
    { code: 22, dataId: 1, value1: 1, value2: 0 },
    { code: 31, dataId: 1, value1: 1, value2: 0 },
    { code: 43, dataId: 1, value1: 0, value2: 0 },
    { code: 44, dataId: 1, value1: 0, value2: 0 },
    { code: 99, dataId: 99, value1: 0, value2: 0 },
  ];

  for (const row of effects) {
    assert.doesNotThrow(() => overrides.apply("skill", 1, { effects: [row] }));
    overrides.reset("skill", 1);
  }

  const effectCases = [
    [{ code: 22, dataId: 0 }, /invalid number or range/],
    [{ code: 43, dataId: 99 }, /referenced entry/],
    [{ code: 44, dataId: 99 }, /referenced entry/],
    [{ code: 31, dataId: 8 }, /invalid number or range/],
  ];

  for (const [row, pattern] of effectCases) {
    assert.throws(
      () =>
        overrides.apply("skill", 1, {
          effects: [{ value1: 0, value2: 0, ...row }],
        }),
      pattern,
    );
  }

  const drops = [
    { kind: 0, dataId: 99, denominator: 1 },
    { kind: 1, dataId: 1, denominator: 1 },
    { kind: 2, dataId: 1, denominator: 2 },
    { kind: 3, dataId: 1, denominator: 3 },
  ];

  for (const row of drops) {
    assert.doesNotThrow(() =>
      overrides.apply("enemy", 1, { dropItems: [row] }),
    );
    overrides.reset("enemy", 1);
  }

  const dropCases = [
    [{ kind: 4 }, /invalid number or range/],
    [{ kind: 1, dataId: 99 }, /referenced entry/],
    [{ kind: 1, dataId: 1, denominator: 0 }, /invalid number or range/],
  ];

  for (const [row, pattern] of dropCases) {
    assert.throws(
      () => overrides.apply("enemy", 1, { dropItems: [row] }),
      pattern,
    );
  }

  assert.throws(
    () =>
      overrides.apply("class", 1, { learnings: [{ level: 0, skillId: 1 }] }),
    /invalid number or range/,
  );
  assert.throws(
    () =>
      overrides.apply("class", 1, { learnings: [{ level: 1, skillId: 99 }] }),
    /referenced entry/,
  );
});

test("apply：不安全键、过深结构与过大的补丁", () => {
  const { overrides } = makeOverrides();

  assert.throws(
    () => overrides.apply("enemy", 1, JSON.parse('{"__proto__":{"x":1}}')),
    /Unsafe edit key/,
  );

  let deep = { value: 1 };

  for (let index = 0; index < 20; index++) {
    deep = { nested: deep };
  }

  assert.throws(
    () => overrides.apply("enemy", 1, { description: deep }),
    /too deeply nested|text is too long/,
  );

  assert.throws(
    () => overrides.apply("enemy", 1, { name: "x".repeat(2000001) }),
    /too large/,
  );
});

test("exportSave / importSave / resetAll", () => {
  const { overrides } = makeOverrides();

  overrides.apply("enemy", 1, { exp: 77 });
  overrides.apply("skill", 1, { mpCost: 12 });

  const payload = overrides.exportSave();
  assert.equal(payload.version, 1);
  assert.equal(payload.entries.length, 2);

  overrides.resetAll(false);
  assert.equal(overrides.hasChanges(), false);

  overrides.importSave(payload);
  assert.equal(overrides.hasChanges(), true);
  assert.equal(overrides.read("enemy", 1).exp, 77);
  assert.equal(overrides.read("skill", 1).mpCost, 12);

  overrides.importSave(null);
  overrides.importSave({ version: 2, entries: [] });
  overrides.importSave({ version: 1, entries: "x" });
  overrides.importSave({ version: 1, entries: new Array(10001).fill({}) });

  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);
  try {
    overrides.importSave({
      version: 1,
      entries: [{ kind: "enemy", id: 1, patch: { unknown: 1 } }],
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(warnings.length, 1);
});

test("refresh：职业角色与当前敌群成员", () => {
  const { game, overrides } = makeOverrides();
  let actorRefreshes = 0;
  let enemyRefreshes = 0;

  game.$gameActors._data = [
    null,
    { _classId: 1, refresh: () => actorRefreshes++ },
    { _classId: 2, refresh: () => actorRefreshes++ },
  ];
  game.$gameTroop = {
    members: () => [
      { enemyId: () => 1, refresh: () => enemyRefreshes++ },
      { enemyId: () => 2, refresh: () => enemyRefreshes++ },
    ],
  };

  overrides.apply("class", 1, { name: "Wizard" });
  overrides.apply("enemy", 1, { exp: 99 });

  assert.equal(actorRefreshes, 1);
  assert.equal(enemyRefreshes, 1);

  game.$gameActors._data = [
    null,
    {
      _classId: 1,
      refresh() {
        throw new Error("refresh failed");
      },
    },
  ];
  game.$gameTroop = {
    members() {
      throw new Error("troop failed");
    },
  };

  assert.doesNotThrow(() => overrides.apply("class", 1, { name: "Wizard2" }));
  assert.doesNotThrow(() => overrides.apply("enemy", 1, { exp: 100 }));
});

test("reset：记录已消失时清理覆盖", () => {
  const { game, overrides } = makeOverrides();

  overrides.apply("enemy", 1, { exp: 20 });
  delete game.$dataEnemies[1];

  assert.equal(overrides.reset("enemy", 1), false);
  assert.equal(overrides.hasChanges(), false);
});

test("install：保存 / 读档 / 新游戏钩子", () => {
  const { game, overrides } = makeOverrides();
  const events = [];
  const originalExtract = game.DataManager.extractSaveContents;
  const originalSetup = game.DataManager.setupNewGame;

  game.DataManager.extractSaveContents = function () {
    events.push(["extract", game.$dataEnemies[1].exp]);
  };
  game.DataManager.setupNewGame = function () {
    events.push(["setup", game.$dataEnemies[1].exp]);
  };

  assert.equal(overrides.install(), true);
  assert.equal(overrides.install(), true);

  overrides.apply("enemy", 1, { exp: 77 });
  const contents = game.DataManager.makeSaveContents();
  assert.equal(contents.cheatDatabaseOverrides.entries.length, 1);

  overrides.apply("enemy", 1, { exp: 88 });
  game.DataManager.extractSaveContents({
    cheatDatabaseOverrides: {
      version: 1,
      entries: [{ kind: "enemy", id: 1, patch: { exp: 123 } }],
    },
  });
  assert.deepEqual(events[0], ["extract", 123]);
  assert.equal(game.$dataEnemies[1].exp, 123);

  overrides.apply("enemy", 1, { exp: 200 });
  game.DataManager.setupNewGame();
  assert.deepEqual(events[1], ["setup", 10]);
  assert.equal(game.$dataEnemies[1].exp, 10);
  assert.equal(overrides.hasChanges(), false);

  // 原始方法还原，避免影响其它测试
  game.DataManager.extractSaveContents = originalExtract;
  game.DataManager.setupNewGame = originalSetup;
});

test("install：保留自动快照重置钩子的只装一次标记", () => {
  const { game, overrides } = makeOverrides();

  game.DataManager.extractSaveContents = function () {
    return "extract";
  };
  game.DataManager.setupNewGame = function () {
    return "setup";
  };
  game.DataManager.extractSaveContents.__cheatAutoSnapshotReset = true;
  game.DataManager.setupNewGame.__cheatAutoSnapshotReset = true;

  assert.equal(overrides.install(), true);
  assert.equal(
    game.DataManager.extractSaveContents.__cheatAutoSnapshotReset,
    true,
  );
  assert.equal(game.DataManager.setupNewGame.__cheatAutoSnapshotReset, true);
});

test("install：读档 / 新游戏失败时回滚", () => {
  const { game, overrides } = makeOverrides();

  game.DataManager.extractSaveContents = function () {
    throw new Error("extract failed");
  };
  game.DataManager.setupNewGame = function () {
    throw new Error("setup failed");
  };
  overrides.install();

  overrides.apply("enemy", 1, { exp: 55 });
  assert.throws(
    () =>
      game.DataManager.extractSaveContents({
        cheatDatabaseOverrides: {
          version: 1,
          entries: [{ kind: "enemy", id: 1, patch: { exp: 99 } }],
        },
      }),
    /extract failed/,
  );
  assert.equal(game.$dataEnemies[1].exp, 55);

  assert.throws(() => game.DataManager.setupNewGame(), /setup failed/);
  assert.equal(game.$dataEnemies[1].exp, 55);
});

test("install：DataManager 缺失或方法不完整", () => {
  const { game, overrides } = makeOverrides();

  game.DataManager = null;
  assert.equal(overrides.install(), false);

  game.DataManager = { makeSaveContents() {} };
  assert.equal(overrides.install(), false);
});

test("createDatabaseOverrides：同一游戏窗口共享改动与安装状态", () => {
  const game = makeGame();
  const first = createDatabaseOverrides(() => game);
  const second = createDatabaseOverrides(() => game);

  first.apply("enemy", 1, { exp: 42 });
  assert.equal(second.read("enemy", 1).exp, 42);
  assert.equal(second.hasChanges(), true);
  assert.equal(second.list("enemy")[0].edited, true);

  assert.equal(second.install(), true);
  assert.equal(first.install(), true);
  second.resetAll(false);
  assert.equal(first.hasChanges(), false);
});

test("install：独立窗口不把闭包装到游戏窗口的 DataManager 上", () => {
  const game = makeGame();
  const previousWindow = globalThis.window;

  globalThis.window = { __CHEAT_STANDALONE__: true };

  try {
    const overrides = createDatabaseOverrides(() => game);
    assert.equal(overrides.install(), false);
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
  }
});

test("state：状态字段校验、布尔字段与重置", () => {
  const { game, overrides } = makeOverrides();
  game.$dataStates[1] = {
    id: 1,
    name: "Poison",
    iconIndex: 3,
    restriction: 0,
    priority: 50,
    removeAtBattleEnd: false,
    removeByDamage: false,
    removeByWalking: false,
    stepsToRemove: 0,
    maxTurns: 0,
    motion: 0,
    overlay: 0,
    removeByRestriction: false,
    message1: "",
    message2: "",
    message3: "",
    message4: "",
  };

  overrides.apply("state", 1, {
    name: "Toxic",
    iconIndex: 4,
    restriction: 2,
    priority: 80,
    removeAtBattleEnd: true,
    removeByWalking: true,
    stepsToRemove: 12,
    maxTurns: 5,
    motion: 1,
    overlay: 2,
    removeByRestriction: true,
    message1: "a",
    message4: "d",
  });
  const state = game.$dataStates[1];
  assert.equal(state.name, "Toxic");
  assert.equal(state.removeAtBattleEnd, true);
  assert.equal(state.overlay, 2);

  assert.throws(() => overrides.apply("state", 1, { priority: 200 }));
  assert.throws(() => overrides.apply("state", 1, { restriction: -1 }));
  assert.throws(() => overrides.apply("state", 1, { removeByDamage: "yes" }));
  assert.throws(() => overrides.apply("state", 1, { iconIndex: -1 }));

  assert.equal(overrides.reset("state", 1), true);
  assert.equal(game.$dataStates[1].name, "Poison");
  assert.equal(game.$dataStates[1].removeAtBattleEnd, false);
  assert.equal(overrides.hasChanges(), false);
});

test("listOverrides：列出已修改记录、字段数量与名称回退", () => {
  const { overrides } = makeOverrides();
  assert.deepEqual(overrides.listOverrides(), []);

  overrides.apply("enemy", 1, { exp: 20, name: "Ooze" });
  overrides.apply("skill", 1, { mpCost: 10 });
  const entries = overrides.listOverrides();
  assert.equal(entries.length, 2);
  assert.deepEqual(
    entries.map((entry) => [
      entry.kind,
      entry.id,
      entry.name,
      entry.fieldCount,
    ]),
    [
      ["enemy", 1, "Ooze", 2],
      ["skill", 1, "Fire", 1],
    ],
  );
});
