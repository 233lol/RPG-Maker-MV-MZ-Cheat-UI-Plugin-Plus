import test from "node:test";
import assert from "node:assert/strict";

import {
  readTraitRows,
  traitText,
} from "../../cheat-engine/www/cheat/js/profile/TraitSummary.js";
import { readActorProfile } from "../../cheat-engine/www/cheat/js/profile/ActorProfile.js";
import { readEnemyProfile } from "../../cheat-engine/www/cheat/js/profile/EnemyProfile.js";

function setGlobals(values) {
  const previous = new Map();

  for (const [key, value] of Object.entries(values)) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  }

  return () => {
    for (const [key, descriptor] of previous.entries()) {
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      } else {
        delete globalThis[key];
      }
    }
  };
}

function makeSystem() {
  return {
    terms: {
      params: ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"],
      xparams: ["Hit", "Evasion"],
      sparams: ["Guard", "Recovery"],
    },
    elements: ["", "Fire", "Ice"],
    skillTypes: ["", "Magic", "Special"],
    weaponTypes: ["", "Sword"],
    armorTypes: ["", "Light Armor"],
    equipTypes: ["", "Weapon", "Shield"],
    switches: ["", "Story"],
  };
}

test("readTraitRows / traitText：覆盖全部特性代码与分组", () => {
  const restore = setGlobals({
    $dataSystem: makeSystem(),
    $dataStates: [null, { name: "Poison" }],
    $dataSkills: [null, { name: "Fireball" }],
  });

  try {
    const traits = [
      { code: 11, dataId: 1, value: 1.5 },
      { code: 12, dataId: 0, value: 0.75 },
      { code: 13, dataId: 1, value: 0.5 },
      { code: 14, dataId: 1, value: 0 },
      { code: 21, dataId: 2, value: 1.25 },
      { code: 22, dataId: 0, value: 0.1 },
      { code: 23, dataId: 1, value: 0.9 },
      { code: 31, dataId: 2, value: 0 },
      { code: 32, dataId: 1, value: 0.3 },
      { code: 33, dataId: 0, value: 2 },
      { code: 34, dataId: 0, value: 3 },
      { code: 35, dataId: 1, value: 0 },
      { code: 41, dataId: 1, value: 0 },
      { code: 42, dataId: 1, value: 0 },
      { code: 43, dataId: 1, value: 0 },
      { code: 44, dataId: 1, value: 0 },
      { code: 51, dataId: 1, value: 0 },
      { code: 52, dataId: 1, value: 0 },
      { code: 53, dataId: 1, value: 0 },
      { code: 54, dataId: 2, value: 0 },
      { code: 55, dataId: 1, value: 0 },
      { code: 61, dataId: 0, value: 0.5 },
      { code: 62, dataId: 1, value: 0 },
      { code: 63, dataId: 2, value: 0 },
      { code: 64, dataId: 3, value: 0 },
      { code: 99, dataId: 1, value: 2 },
    ];

    const rows = readTraitRows(traits);

    assert.ok(rows.length >= 20);
    for (const row of rows) {
      assert.ok(row.label.length > 0);
      assert.ok(row.items.length > 0);
      assert.equal(row.items.length, row.itemIcons.length);
    }

    assert.match(traitText(11, 1, 1.5), /Fire/);
    assert.match(traitText(13, 1, 0.5), /Poison/);
    assert.match(traitText(43, 1, 0), /Fireball/);
    assert.match(traitText(99, 2, 3), /Trait 99/);
  } finally {
    restore();
  }
});

test("readTraitRows：合并重复项、过滤默认值并处理非法输入", () => {
  const restore = setGlobals({
    $dataSystem: makeSystem(),
    $dataStates: [null, { name: "Poison" }],
    $dataSkills: [null, { name: "Fireball" }],
  });

  try {
    const rows = readTraitRows([
      { code: 11, dataId: 1, value: 1.5 },
      { code: 11, dataId: 1, value: 2 },
      { code: 11, dataId: 2, value: 1 },
      { code: 22, dataId: 0, value: 0.1 },
      { code: 22, dataId: 0, value: 0.2 },
      { code: 22, dataId: 1, value: 0 },
      { code: 13, dataId: 1, value: 1 },
      { code: 43, dataId: 1, value: 0 },
      { code: 99, dataId: 1, value: 2 },
      null,
      { dataId: 1 },
      { code: "11", dataId: 1, value: 2 },
      { code: 12, dataId: 0, value: Number.NaN },
    ]);

    const elementRates = rows.find((row) => row.id === "elementRates");
    assert.equal(elementRates.items.length, 1);
    assert.match(elementRates.items[0], /×300%/);

    const xparams = rows.find((row) => row.id === "xparams");
    assert.match(xparams.items[0], /\+30%/);

    assert.equal(
      rows.some((row) => row.id === "stateRates"),
      false,
    );
    assert.ok(rows.some((row) => row.id === "skillsAdded"));
    assert.ok(rows.some((row) => row.id === "other"));

    assert.deepEqual(readTraitRows(null), []);
    assert.deepEqual(readTraitRows([]), []);
  } finally {
    restore();
  }
});

test("readTraitRows：特性图标类型", () => {
  const restore = setGlobals({
    $dataSystem: makeSystem(),
    $dataStates: [null, { name: "Poison" }],
    $dataSkills: [null, { name: "Fireball" }],
  });

  try {
    const rows = readTraitRows([
      { code: 13, dataId: 1, value: 0.5 },
      { code: 43, dataId: 1, value: 0 },
      { code: 33, dataId: 0, value: 2 },
      { code: 51, dataId: 1, value: 0 },
      { code: 64, dataId: 6, value: 0 },
      { code: 63, dataId: 1, value: 0 },
      { code: 62, dataId: 0, value: 0 },
      { code: 11, dataId: 1, value: 2 },
    ]);

    const icons = rows.flatMap((row) => row.itemIcons);

    assert.ok(icons.some((icon) => icon.kind === "state"));
    assert.ok(icons.some((icon) => icon.kind === "skill"));
    assert.ok(icons.some((icon) => icon.icon === "mdi-repeat"));
    assert.ok(icons.some((icon) => icon.icon === "mdi-sword-cross"));
    assert.ok(icons.some((icon) => icon.icon === "mdi-account-group"));
    assert.ok(icons.some((icon) => icon.icon === "mdi-skull"));
    assert.ok(icons.some((icon) => icon.icon === "mdi-star"));
    assert.ok(icons.some((icon) => icon.dot));
  } finally {
    restore();
  }
});

class FakeGameActor {}

function makeActor() {
  const actor = new FakeGameActor();

  actor._actorId = 1;
  actor._name = "Hero";
  actor._nickname = "H";
  actor._profile = "Bio";
  actor._classId = 1;
  actor.level = 12;
  actor.hp = 50;
  actor.mhp = 100;
  actor.mp = 20;
  actor.mmp = 40;
  actor.tp = 10;
  actor._paramPlus = [0, 0];
  actor.name = () => "Hero";
  actor.nickname = () => "H";
  actor.profile = () => "Bio";
  actor.currentExp = () => 123;
  actor.isMaxLevel = () => false;
  actor.currentLevelExp = () => 100;
  actor.nextLevelExp = () => 200;
  actor.maxTp = () => 50;
  actor.param = (index) => [100, 20, 30, 40, 50, 60, 70, 80][index];
  actor.paramBase = (index) => [80, 10][index];
  actor.currentClass = () => ({ params: [[0, 1, 2, 3]] });
  actor.allTraits = () => [{ code: 11, dataId: 1, value: 1.5 }];
  actor.equipSlots = () => [1, 2];
  actor.equips = () => [
    { id: 2, name: "Sword", wtypeId: 1 },
    { id: 3, name: "Shield", atypeId: 1 },
  ];
  actor.skills = () => [{ id: 1, name: "Fireball" }];
  actor.states = () => [{ id: 1, name: "Poison" }];
  actor.faceName = () => "Actor1";
  actor.faceIndex = () => 3;
  actor.characterName = () => "Actor1";
  actor.characterIndex = () => 0;
  actor.battlerName = () => "Hero";

  return actor;
}

test("readActorProfile：完整角色快照", () => {
  const actor = makeActor();
  const restore = setGlobals({
    Game_Actor: FakeGameActor,
    $gameActors: { _data: [null, actor] },
    $dataActors: [
      null,
      {
        id: 1,
        name: "Hero Data",
        nickname: "Data",
        profile: "Data Bio",
        classId: 1,
        faceName: "Actor1",
        characterName: "Actor1",
        battlerName: "Hero",
      },
    ],
    $dataClasses: [null, { id: 1, name: "Mage", traits: [] }],
    $dataSystem: makeSystem(),
    $dataStates: [null, { name: "Poison" }],
    $dataSkills: [null, { id: 1, name: "Fireball" }],
  });

  try {
    // Game_Actor 在模块加载后重新赋值，确保 instanceof 使用当前构造器
    const profile = readActorProfile(1);

    assert.equal(profile.id, 1);
    assert.equal(profile.name, "Hero");
    assert.equal(profile.nickname, "H");
    assert.equal(profile.profile, "Bio");
    assert.equal(profile.level, 12);
    assert.equal(profile.classId, 1);
    assert.equal(profile.className, "Mage");
    assert.equal(profile.godMode, false);
    assert.deepEqual(
      [
        profile.hp,
        profile.mhp,
        profile.mp,
        profile.mmp,
        profile.tp,
        profile.maxTp,
      ],
      [50, 100, 20, 40, 10, 50],
    );
    assert.equal(profile.exp.available, true);
    assert.equal(profile.exp.required, 100);
    assert.equal(profile.exp.intoLevel, 23);
    assert.equal(profile.exp.percent, 23);
    assert.equal(profile.attributes.length, 8);
    assert.equal(profile.attributes[0].name, "MHP");
    assert.equal(profile.attributes[0].value, 100);
    assert.deepEqual(profile.art, {
      portrait: true,
      character: true,
      battler: true,
    });
    assert.equal(profile.traits[0].id, "elementRates");
    assert.equal(profile.equipment.length, 2);
    assert.equal(profile.equipment[0].slot, "Weapon");
    assert.equal(profile.equipment[0].name, "Sword");
    assert.equal(profile.equipment[0].kind, "weapon");
    assert.equal(profile.equipment[1].slot, "Shield");
    assert.deepEqual(profile.skills, [{ id: 1, name: "Fireball" }]);
    assert.deepEqual(profile.states, [{ id: 1, name: "Poison" }]);
  } finally {
    restore();
  }
});

test("readActorProfile：满级、nextRequiredExp 与异常方法回退", () => {
  const actor = makeActor();
  const restore = setGlobals({
    Game_Actor: FakeGameActor,
    $gameActors: { _data: [null, actor] },
    $dataActors: [
      null,
      { id: 1, name: "Hero", traits: [{ code: 11, dataId: 1, value: 2 }] },
    ],
    $dataClasses: [
      null,
      { id: 1, name: "Mage", traits: [{ code: 22, dataId: 0, value: 0.1 }] },
    ],
    $dataSystem: makeSystem(),
    $dataStates: [null, { name: "Poison" }],
  });

  try {
    actor.isMaxLevel = () => true;
    let profile = readActorProfile(1);
    assert.equal(profile.exp.maxed, true);
    assert.equal(profile.exp.available, false);
    assert.equal(profile.exp.percent, 0);

    actor.isMaxLevel = () => false;
    actor.currentLevelExp = () => {
      throw new Error("boom");
    };
    actor.nextLevelExp = () => 0;
    actor.nextRequiredExp = () => 50;
    profile = readActorProfile(1);
    assert.equal(profile.exp.available, true);
    assert.equal(profile.exp.required, 50);
    assert.equal(profile.exp.levelStart, 0);

    actor.isMaxLevel = () => {
      throw new Error("boom");
    };
    actor.currentLevelExp = () => -1;
    actor.nextLevelExp = () => {
      throw new Error("boom");
    };
    actor.nextRequiredExp = () => {
      throw new Error("boom");
    };
    profile = readActorProfile(1);
    assert.equal(profile.exp.available, false);
    assert.equal(profile.exp.maxed, false);

    actor.allTraits = () => {
      throw new Error("traits");
    };
    actor.equipSlots = () => {
      throw new Error("slots");
    };
    actor.equips = () => {
      throw new Error("equips");
    };
    actor.skills = () => {
      throw new Error("skills");
    };
    actor.states = () => {
      throw new Error("states");
    };
    profile = readActorProfile(1);
    assert.deepEqual(profile.equipment, []);
    assert.deepEqual(profile.skills, []);
    assert.deepEqual(profile.states, []);
    assert.ok(profile.traits.length > 0);
  } finally {
    restore();
  }
});

test("readActorProfile：静态数据库角色与无效 ID", () => {
  const restore = setGlobals({
    Game_Actor: FakeGameActor,
    $gameActors: { _data: [] },
    $dataActors: [
      null,
      {
        id: 1,
        name: "Static",
        nickname: "S",
        profile: "P",
        classId: 1,
        faceName: "Face",
        characterName: "",
        battlerName: "",
        traits: [{ code: 11, dataId: 1, value: 2 }],
      },
    ],
    $dataClasses: [
      null,
      { id: 1, name: "Mage", traits: [{ code: 22, dataId: 0, value: 0.1 }] },
    ],
    $dataSystem: makeSystem(),
  });

  try {
    const profile = readActorProfile(1);

    assert.equal(profile.name, "Static");
    assert.equal(profile.level, 1);
    assert.equal(profile.hp, 0);
    assert.equal(profile.godMode, false);
    assert.deepEqual(profile.art, {
      portrait: true,
      character: false,
      battler: false,
    });
    assert.equal(profile.traits.length, 2);
    assert.deepEqual(profile.equipment, []);
    assert.deepEqual(profile.skills, []);
    assert.deepEqual(profile.states, []);

    assert.equal(readActorProfile(0), null);
    assert.equal(readActorProfile(-1), null);
    assert.equal(readActorProfile(1.5), null);
    assert.equal(readActorProfile(99), null);
  } finally {
    restore();
  }
});

test("readEnemyProfile：奖励、属性、行动、掉落与特性", () => {
  const restore = setGlobals({
    $dataEnemies: [
      null,
      {
        id: 1,
        name: "Slime",
        description: "A slime.",
        exp: 10,
        gold: 5,
        params: [100, 0, 20, 10, 0, 0, 8, 3],
        battlerName: "Slime",
        dropItems: [
          { kind: 1, dataId: 1, denominator: 1 },
          { kind: 2, dataId: 1, denominator: 20 },
          { kind: 3, dataId: 1, denominator: 0 },
          { kind: 9, dataId: 1, denominator: 2 },
          { kind: 1, dataId: 99, denominator: 2 },
        ],
        actions: [
          { skillId: 1, rating: 5, conditionType: 0 },
          { skillId: 1, rating: 4, conditionType: 1, conditionParam1: 2 },
          {
            skillId: 1,
            rating: 3,
            conditionType: 2,
            conditionParam1: 0.2,
            conditionParam2: 0.8,
          },
          {
            skillId: 1,
            rating: 3,
            conditionType: 3,
            conditionParam1: 0.1,
            conditionParam2: 0.5,
          },
          {
            skillId: 1,
            rating: 2,
            conditionType: 4,
            conditionParam1: 1,
          },
          {
            skillId: 1,
            rating: 2,
            conditionType: 5,
            conditionParam1: 10,
          },
          {
            skillId: 1,
            rating: 1,
            conditionType: 6,
            conditionParam1: 1,
          },
          { skillId: 0, rating: 1 },
          { skillId: 2, rating: 1, conditionType: 99 },
        ],
        traits: [{ code: 11, dataId: 1, value: 0.5 }],
      },
    ],
    $dataSkills: [
      null,
      {
        id: 1,
        name: "Attack",
        mpCost: 10,
        tpCost: 5,
        successRate: 90,
        repeats: 2,
        damage: { type: 1, elementId: 1, formula: "a.atk * 2 - b.def" },
      },
      { id: 2, name: "Special" },
    ],
    $dataItems: [null, { id: 1, name: "Potion" }],
    $dataWeapons: [null, { id: 1, name: "Sword" }],
    $dataArmors: [null, { id: 1, name: "Shield" }],
    $dataStates: [null, { name: "Poison" }],
    $dataSystem: makeSystem(),
  });

  try {
    const profile = readEnemyProfile(1);

    assert.equal(profile.name, "Slime");
    assert.equal(profile.description, "A slime.");
    assert.equal(profile.exp, 10);
    assert.equal(profile.gold, 5);
    assert.equal(profile.art.battler, true);
    assert.equal(profile.attributes.length, 8);
    assert.equal(profile.actions.length, 8);
    assert.match(profile.actions[0].condition, /随时/);
    assert.match(profile.actions[1].condition, /2/);
    assert.match(profile.actions[2].condition, /20%/);
    assert.match(profile.actions[3].condition, /MP/);
    assert.match(profile.actions[4].condition, /Poison/);
    assert.match(profile.actions[5].condition, /10/);
    assert.match(profile.actions[6].condition, /Story/);
    assert.equal(profile.actions[7].name, "Special");
    assert.equal(profile.actions[0].mpCost, 10);
    assert.equal(profile.actions[0].tpCost, 5);
    assert.equal(profile.actions[0].successRate, 90);
    assert.equal(profile.actions[0].repeats, 2);
    assert.equal(profile.actions[0].damageType, 1);
    assert.equal(profile.actions[0].formula, "a.atk * 2 - b.def");
    assert.equal(profile.actions[0].elementName, "Fire");
    assert.equal(profile.actions[7].mpCost, 0);
    assert.equal(profile.actions[7].repeats, 1);

    assert.equal(profile.drops.length, 4);
    assert.equal(profile.drops[0].chanceText, "必定");
    assert.match(profile.drops[1].chanceText, /5%/);
    assert.match(profile.drops[2].chanceText, /几率未知/);
    assert.equal(profile.drops[3].name, "Item #99");
    assert.equal(profile.traits[0].id, "elementRates");
  } finally {
    restore();
  }
});

test("readEnemyProfile：profile 描述、空描述与无效 ID", () => {
  const restore = setGlobals({
    $dataEnemies: [
      null,
      { id: 1, name: "Ghost", profile: "Spooky", params: [] },
      { id: 2, name: "Blank" },
    ],
    $dataSystem: makeSystem(),
  });

  try {
    assert.equal(readEnemyProfile(1).description, "Spooky");
    assert.equal(readEnemyProfile(2).description, "");
    assert.equal(readEnemyProfile(1).actions.length, 0);
    assert.equal(readEnemyProfile(1).drops.length, 0);
    assert.equal(readEnemyProfile(1).traits.length, 0);
    assert.equal(readEnemyProfile(0), null);
    assert.equal(readEnemyProfile(-1), null);
    assert.equal(readEnemyProfile(1.5), null);
    assert.equal(readEnemyProfile(99), null);
  } finally {
    restore();
  }
});

test("readTraitRows：系统表 / 数据表读取异常时使用兜底名称", () => {
  const restore = setGlobals({
    $dataSystem: makeSystem(),
    $dataStates: [null, { name: "Poison" }],
  });

  try {
    Object.defineProperty(globalThis, "$dataStates", {
      configurable: true,
      get() {
        throw new Error("states broken");
      },
    });
    const stateRows = readTraitRows([{ code: 13, dataId: 1, value: 0.5 }]);
    assert.match(stateRows[0].items[0], /State 1/);

    Object.defineProperty(globalThis, "$dataSystem", {
      configurable: true,
      get() {
        throw new Error("system broken");
      },
    });
    const fallbackRows = readTraitRows([
      { code: 11, dataId: 1, value: 2 },
      { code: 12, dataId: 0, value: 0.5 },
    ]);
    assert.match(fallbackRows[0].items[0], /Element 1/);
    assert.match(fallbackRows[1].items[0], /MHP/);
  } finally {
    restore();
  }
});

test("readActorProfile：原始字段 / 下划线字段 / 异常 getter", () => {
  const restore = setGlobals({
    Game_Actor: FakeGameActor,
    $gameActors: { _data: [] },
    $dataActors: [null, { id: 1, name: "Data Name", classId: 1 }],
    $dataClasses: [null, { id: 1, name: "Mage", traits: [] }],
    $dataSystem: makeSystem(),
  });

  try {
    const actor = Object.create(FakeGameActor.prototype);
    actor._actorId = 1;
    actor.name = "Raw Name";
    actor._nickname = "Nick";
    actor.profile = "Raw Bio";
    actor._classId = 1;
    actor.level = 3;
    actor.hp = 10;
    actor.mhp = 20;
    actor.mp = 5;
    actor.mmp = 10;
    actor.tp = 1;

    globalThis.$gameActors._data[1] = actor;
    let profile = readActorProfile(1);
    assert.equal(profile.name, "Raw Name");
    assert.equal(profile.nickname, "Nick");
    assert.equal(profile.profile, "Raw Bio");
    assert.equal(profile.maxTp, 100);
    assert.deepEqual(profile.attributes, []);
    assert.deepEqual(profile.equipment, []);

    const onlyPrivate = Object.create(FakeGameActor.prototype);
    onlyPrivate._actorId = 1;
    onlyPrivate._name = "Private";
    onlyPrivate._nickname = "P";
    onlyPrivate._profile = "P Bio";
    onlyPrivate._classId = 1;
    onlyPrivate.level = 2;
    globalThis.$gameActors._data[1] = onlyPrivate;
    profile = readActorProfile(1);
    assert.equal(profile.name, "Private");
    assert.equal(profile.nickname, "P");
    assert.equal(profile.profile, "P Bio");

    const broken = Object.create(FakeGameActor.prototype);
    broken._actorId = 1;
    broken._classId = 1;
    broken.level = 4;
    broken.hp = 1;
    broken.mhp = 2;
    Object.defineProperty(broken, "name", {
      get() {
        throw new Error("name broken");
      },
    });
    Object.defineProperty(broken, "_paramPlus", {
      get() {
        throw new Error("param plus broken");
      },
    });
    Object.defineProperty(broken, "currentClass", {
      get() {
        throw new Error("class broken");
      },
    });
    broken.param = () => {
      throw new Error("param broken");
    };
    broken.paramBase = () => {
      throw new Error("base broken");
    };
    broken.maxTp = () => {
      throw new Error("tp broken");
    };
    broken.allTraits = () => [];
    broken.equipSlots = () => [1, 5];
    broken.equips = () => [
      { itypeId: 1 },
      { wtypeId: 0, atypeId: 0, itypeId: 0 },
    ];
    broken.skills = () => [{ id: 0 }, { id: 2, name: "Skill" }];
    broken.states = () => [{ id: 0 }, { id: 3, name: "State" }];

    globalThis.$gameActors._data[1] = broken;
    profile = readActorProfile(1);
    assert.equal(profile.name, "Data Name");
    assert.equal(profile.maxTp, 100);
    assert.deepEqual(profile.attributes, []);
    assert.equal(profile.equipment.length, 2);
    assert.equal(profile.equipment[0].kind, "item");
    assert.equal(profile.equipment[1].kind, "");
    assert.deepEqual(profile.skills, [{ id: 2, name: "Skill" }]);
    assert.deepEqual(profile.states, [{ id: 3, name: "State" }]);
  } finally {
    restore();
  }
});

test("readActorProfile：系统表读取异常与数据表异常", () => {
  const actor = makeActor();
  const restore = setGlobals({
    Game_Actor: FakeGameActor,
    $gameActors: { _data: [null, actor] },
    $dataActors: [null, { id: 1, name: "Hero", classId: 1 }],
    $dataClasses: [null, { id: 1, name: "Mage", traits: [] }],
    $dataSystem: makeSystem(),
  });

  try {
    Object.defineProperty(globalThis, "$dataSystem", {
      configurable: true,
      get() {
        throw new Error("system broken");
      },
    });
    let profile = readActorProfile(1);
    assert.equal(profile.attributes[0].name, "MHP");

    delete globalThis.$dataSystem;
    globalThis.$dataSystem = {};
    Object.defineProperty(globalThis.$dataSystem, "equipTypes", {
      configurable: true,
      get() {
        throw new Error("equip broken");
      },
    });
    profile = readActorProfile(1);
    assert.equal(profile.equipment[0].slot, "Weapon");

    const restoreData = setGlobals({
      $dataActors: undefined,
      $dataClasses: undefined,
    });
    Object.defineProperty(globalThis, "$dataActors", {
      configurable: true,
      get() {
        throw new Error("actors broken");
      },
    });
    try {
      profile = readActorProfile(1);
      assert.deepEqual(profile.art, {
        portrait: true,
        character: true,
        battler: true,
      });
    } finally {
      restoreData();
    }
  } finally {
    restore();
  }
});

test("readEnemyProfile：百分比夹取与系统表读取异常", () => {
  const restore = setGlobals({
    $dataEnemies: [
      null,
      {
        id: 1,
        name: "Slime",
        params: [1, 2, 3, 4, 5, 6, 7, 8],
        dropItems: [],
        actions: [
          {
            skillId: 1,
            conditionType: 2,
            conditionParam1: -0.5,
            conditionParam2: 1.5,
          },
          {
            skillId: 1,
            conditionType: 4,
            conditionParam1: 1,
          },
          {
            skillId: 1,
            conditionType: 6,
            conditionParam1: 1,
          },
        ],
        traits: [],
      },
    ],
    $dataSkills: [null, { id: 1, name: "Attack" }],
    $dataStates: [null, { name: "Poison" }],
    $dataSystem: makeSystem(),
  });

  try {
    let profile = readEnemyProfile(1);
    assert.match(profile.actions[0].condition, /0% - 100%/);
    assert.match(profile.actions[1].condition, /Poison/);
    assert.match(profile.actions[2].condition, /Story/);

    Object.defineProperty(globalThis, "$dataSystem", {
      configurable: true,
      get() {
        throw new Error("system broken");
      },
    });

    profile = readEnemyProfile(1);
    assert.equal(profile.attributes[0].name, "MHP");
    assert.match(profile.actions[1].condition, /Poison/);
    assert.match(profile.actions[2].condition, /Switch 1/);
  } finally {
    restore();
  }
});
