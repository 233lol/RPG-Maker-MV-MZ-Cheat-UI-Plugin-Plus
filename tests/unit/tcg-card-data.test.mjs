import test from "node:test";
import assert from "node:assert/strict";

import { readTcgCard } from "../../cheat-engine/www/cheat/js/tcg/TcgCardData.js";

function makeGame(overrides = {}) {
  return {
    $dataSystem: {
      currencyUnit: "G",
      elements: ["", "Fire", "Ice"],
      skillTypes: ["", "Magic", "Special"],
      weaponTypes: ["", "Sword", "Axe"],
      armorTypes: ["", "Light Armor", "Accessory"],
      equipTypes: ["", "Weapon", "Shield", "Head", "Body", "Accessory"],
      terms: {
        params: ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"],
      },
    },
    $dataStates: [null, { name: "Poison" }, { name: "Stun" }],
    $dataCommonEvents: [null, { name: "Intro" }],
    $dataAnimations: [null, { name: "Fire" }],
    $dataItems: [
      null,
      {
        id: 1,
        name: "Potion",
        description: "Heals a little.",
        itypeId: 1,
        consumable: true,
        occasion: 0,
        scope: 7,
        hitType: 0,
        speed: 0,
        successRate: 100,
        repeats: 1,
        tpGain: 0,
        price: 100,
        animationId: 1,
        effects: [
          { code: 11, dataId: 0, value1: 0.5, value2: 10 },
          { code: 21, dataId: 1, value1: 0.3 },
        ],
        traits: [{ code: 11, dataId: 1, value: 1.5 }],
        meta: { rarity: "rare" },
      },
    ],
    $dataWeapons: [
      null,
      {
        id: 1,
        name: "Iron Sword",
        wtypeId: 1,
        etypeId: 1,
        price: 200,
        params: [0, 0, 15, 0, 0, 0, 0, 0],
        traits: [],
      },
    ],
    $dataArmors: [
      null,
      {
        id: 1,
        name: "Wood Shield",
        atypeId: 1,
        etypeId: 2,
        price: 100,
        params: [0, 0, 0, 5, 0, 0, 0, 0],
      },
      {
        id: 2,
        name: "Magic Ring",
        atypeId: 2,
        etypeId: 5,
        price: 300,
        params: [],
      },
    ],
    $dataSkills: [
      null,
      {
        id: 1,
        name: "Fireball",
        stypeId: 1,
        scope: 1,
        occasion: 0,
        mpCost: 10,
        tpCost: 5,
        tpGain: 2,
        successRate: 90,
        repeats: 2,
        speed: 1,
        requiredWtypeId1: 1,
        requiredWtypeId2: 0,
        hitType: 1,
        damage: {
          type: 2,
          elementId: 1,
          formula: "a.mat * 2",
          variance: 10,
          critical: true,
          hitType: 2,
        },
        effects: [
          { code: 11, dataId: 0, value1: 0.2, value2: 0 },
          { code: 43, dataId: 1, value1: 0 },
        ],
        traits: [{ code: 32, dataId: 2, value: 0.5 }],
      },
    ],
    $dataClasses: [
      null,
      {
        id: 1,
        name: "Mage",
        params: [
          [0, 1, 2, 3],
          [0, 4, 5, 6],
        ],
        expParams: [30, 20, 0, 0],
        learnings: [{ level: 1, skillId: 1 }],
        traits: [{ code: 11, dataId: 1, value: 0.5 }],
      },
    ],
    ...overrides,
  };
}

test("readTcgCard：道具卡的正反面数据", () => {
  const card = readTcgCard(makeGame(), "item", 1);

  assert.equal(card.kind, "item");
  assert.equal(card.id, 1);
  assert.equal(card.title, "Potion");
  assert.equal(card.category, "普通物品");
  assert.equal(card.eyebrow, "道具");
  assert.equal(card.accent, "vital");
  assert.equal(card.accentLabel, "恢复");
  assert.equal(card.rarity.key, "rare");
  assert.equal(card.rarity.foil, false);
  assert.match(card.serial, /0001/);
  assert.equal(card.description, "Heals a little.");
  assert.ok(card.stats.some((stat) => stat.value.includes("+50%")));
  assert.ok(card.stats.some((stat) => stat.value.includes("100 G")));
  assert.ok(card.badges.length >= 2);
  assert.ok(card.facts.some((fact) => fact.value === "是"));
  assert.ok(card.sections.some((section) => section.title === "说明"));
  assert.ok(card.sections.some((section) => section.title === "交易"));
});

test("readTcgCard：关键物品没有效果时使用关键物品徽章", () => {
  const game = makeGame();
  game.$dataItems[1] = {
    id: 1,
    name: "Key",
    itypeId: 2,
    effects: [],
    traits: [],
    description: "",
  };

  const card = readTcgCard(game, "item", 1);

  assert.equal(card.accent, "quest");
  assert.ok(card.badges.some((badge) => badge.label.includes("关键物品")));
  assert.equal(card.sections[0].title, "用途");
  assert.equal(card.sections[0].text, undefined);
});

test("readTcgCard：武器与防具（含饰品）的分类、属性与价格", () => {
  const game = makeGame();
  const weapon = readTcgCard(game, "weapon", 1);
  const armor = readTcgCard(game, "armor", 1);
  const accessory = readTcgCard(game, "armor", 2);

  assert.equal(weapon.category, "Sword");
  assert.equal(weapon.accent, "might");
  assert.ok(weapon.stats.some((stat) => stat.value === "+15"));
  assert.ok(weapon.facts.some((fact) => fact.value === "Weapon"));
  assert.ok(weapon.sections.some((section) => section.title === "参数"));

  assert.equal(armor.category, "Light Armor");
  assert.equal(armor.accent, "guard");
  assert.ok(armor.stats.some((stat) => stat.value === "+5"));

  assert.equal(accessory.category, "饰品");
  assert.equal(accessory.accent, "accessory");
  assert.ok(accessory.badges.some((badge) => badge.label.includes("饰品")));
});

test("readTcgCard：技能卡的消耗、伤害、需求与效果", () => {
  const card = readTcgCard(makeGame(), "skill", 1);

  assert.equal(card.category, "Magic");
  assert.equal(card.accent, "arcane");
  assert.ok(card.stats.some((stat) => stat.label === "MP"));
  assert.ok(card.stats.some((stat) => stat.label === "TP"));
  assert.ok(card.stats.some((stat) => stat.label === "元素"));
  assert.ok(card.facts.some((fact) => fact.value === "单个敌人"));
  assert.ok(card.facts.some((fact) => fact.value === "物理"));
  assert.ok(card.sections.some((section) => section.title === "技能"));
  assert.ok(card.sections.some((section) => section.title === "伤害"));
  assert.ok(card.sections.some((section) => section.title === "效果"));
  assert.ok(card.sections.some((section) => section.title === "特性"));
});

test("readTcgCard：无伤害、第二技能类型与非伤害技能", () => {
  const game = makeGame();
  game.$dataSkills[1] = {
    id: 1,
    name: "Cure",
    stypeId: 2,
    scope: 0,
    occasion: 2,
    mpCost: 0,
    tpCost: 0,
    tpGain: 0,
    successRate: 100,
    repeats: 1,
    speed: 0,
    damage: { type: 0, elementId: 0 },
  };

  const card = readTcgCard(game, "skill", 1);

  assert.equal(card.accent, "relic");
  assert.ok(!card.sections.some((section) => section.title === "伤害"));
  assert.ok(card.facts.some((fact) => fact.value === "仅菜单"));
});

test("readTcgCard：职业卡的成长、经验与可学技能", () => {
  const card = readTcgCard(makeGame(), "class", 1);

  assert.equal(card.category, "职业");
  assert.equal(card.accent, "legacy");
  assert.ok(card.stats.some((stat) => stat.value === "3"));
  assert.ok(card.facts.some((fact) => fact.value === "30"));
  assert.ok(card.sections.some((section) => section.title.includes("成长")));
  assert.ok(card.sections.some((section) => section.title === "经验曲线"));
  assert.ok(card.sections.some((section) => section.title === "可学技能"));
});

test("readTcgCard：可学技能过多时显示剩余数量", () => {
  const game = makeGame();
  const learnings = [];

  for (let index = 0; index < 50; index++) {
    learnings.push({ level: index + 1, skillId: 1 });
  }

  game.$dataClasses[1].learnings = learnings;
  const card = readTcgCard(game, "class", 1);
  const section = card.sections.find((entry) => entry.title === "可学技能");

  assert.ok(section.rows.some((row) => row.value.includes("+2")));
});

test("readTcgCard：稀有度的数字、holo、foil 与 note 标签", () => {
  const game = makeGame();

  game.$dataItems[1].meta = { rarity: "5" };
  assert.equal(readTcgCard(game, "item", 1).rarity.key, "legendary");
  assert.equal(readTcgCard(game, "item", 1).rarity.foil, true);

  game.$dataItems[1].meta = { rarity: "common", holo: "yes" };
  assert.equal(readTcgCard(game, "item", 1).rarity.foil, true);

  game.$dataItems[1].meta = { rarity: "uncommon", foil: 1 };
  assert.equal(readTcgCard(game, "item", 1).rarity.foil, true);

  game.$dataItems[1].meta = { rarity: "mythic" };
  assert.equal(readTcgCard(game, "item", 1).rarity, null);

  game.$dataItems[1].meta = {};
  game.$dataItems[1].description = "";
  game.$dataItems[1].note = "<rarity:epic> <description:From note>";
  const card = readTcgCard(game, "item", 1);
  assert.equal(card.rarity.key, "epic");
  assert.equal(card.rarity.foil, true);
  assert.equal(card.description, "From note");

  game.$dataItems[1].meta = { Rarity: 3 };
  assert.equal(readTcgCard(game, "item", 1).rarity.key, "rare");

  game.$dataItems[1].meta = { rarity: 0 };
  assert.equal(readTcgCard(game, "item", 1).rarity, null);
});

test("readTcgCard：空记录、错误类型与异常记录", () => {
  const game = makeGame();

  assert.equal(readTcgCard(null, "item", 1), null);
  assert.equal(readTcgCard(game, "enemy", 1), null);
  assert.equal(readTcgCard(game, "item", 999), null);
  assert.equal(readTcgCard(game, "item", 0), null);

  game.$dataItems[2] = "not a record";
  assert.equal(readTcgCard(game, "item", 2), null);

  const broken = {
    id: 3,
    name: "Broken",
    get meta() {
      throw new Error("broken meta");
    },
  };
  game.$dataItems[3] = broken;

  const originalError = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args);
  try {
    const card = readTcgCard(game, "item", 3);
    assert.equal(card.title, "Broken");
    assert.equal(card.rarity, null);
    assert.equal(card.sections[0].text.length > 0, true);
    assert.equal(logged.length, 1);
  } finally {
    console.error = originalError;
  }
});

test("readTcgCard：描述缺失、无效果技能和空职业参数", () => {
  const game = makeGame();

  game.$dataItems[1] = {
    id: 1,
    name: "Plain",
    itypeId: 1,
    effects: [],
    traits: [],
  };
  const plain = readTcgCard(game, "item", 1);
  assert.equal(plain.description, "");
  assert.equal(plain.rarity, null);

  game.$dataSkills[1] = {
    id: 1,
    name: "Wait",
    stypeId: 0,
    scope: 0,
    occasion: 0,
    damage: null,
  };
  const wait = readTcgCard(game, "skill", 1);
  assert.ok(wait);
  assert.equal(
    wait.sections.some((section) => section.title === "伤害"),
    false,
  );

  game.$dataClasses[1] = {
    id: 1,
    name: "Blank",
    params: [],
    expParams: [10],
    learnings: [],
    traits: [],
  };
  const blank = readTcgCard(game, "class", 1);
  assert.equal(
    blank.sections.some((section) => section.title === "成长"),
    false,
  );
  assert.equal(
    blank.sections.some((section) => section.title === "经验曲线"),
    false,
  );
});

test("readTcgCard：空名称、隐藏物品、更多事实与异常效果 / 特性", () => {
  const game = makeGame();

  game.$dataItems[1] = {
    id: 1,
    name: null,
    description: null,
    itypeId: 9,
    consumable: false,
    occasion: 1,
    scope: 0,
    hitType: 2,
    speed: 5,
    successRate: 50,
    repeats: 2,
    tpGain: 3,
    price: 0,
    animationId: 99,
    effects: [
      { code: 41, dataId: 0, value1: 1 },
      {
        get code() {
          throw new Error("effect broken");
        },
      },
    ],
    traits: [
      { code: 14, dataId: 1, value: 0 },
      { code: 32, dataId: 1, value: 0.5 },
      { code: 44, dataId: 1, value: 0 },
      { code: 53, dataId: 1, value: 0 },
      { code: 63, dataId: 1, value: 0 },
      { code: 99, dataId: 1, value: 2 },
      {
        get code() {
          throw new Error("trait broken");
        },
      },
    ],
  };

  const card = readTcgCard(game, "item", 1);

  assert.equal(card.title, "#1");
  assert.equal(card.description, "");
  assert.equal(card.category, "道具");
  assert.ok(card.badges.some((badge) => badge.label.includes("Poison")));
  assert.ok(card.badges.some((badge) => badge.tone === "negative"));
  assert.ok(card.badges.some((badge) => badge.tone === "positive"));
  assert.ok(card.facts.some((fact) => fact.label === "速度"));
  assert.ok(card.facts.some((fact) => fact.value === "50%"));
  assert.ok(card.facts.some((fact) => fact.label === "重复次数"));
  assert.equal(
    card.sections.some((section) => section.title === "交易"),
    false,
  );

  game.$dataItems[2] = {
    id: 2,
    name: "TP Item",
    itypeId: 1,
    consumable: true,
    occasion: 0,
    scope: 0,
    hitType: 0,
    speed: 0,
    successRate: 100,
    repeats: 1,
    tpGain: 3,
    price: 100,
    animationId: 1,
    effects: [],
    traits: [],
  };
  const tpCard = readTcgCard(game, "item", 2);
  assert.ok(tpCard.facts.some((fact) => fact.label === "TP 获得"));
  assert.ok(tpCard.facts.some((fact) => fact.label === "售价"));
  assert.ok(tpCard.facts.some((fact) => fact.value === "Fire"));
});

test("readTcgCard：物理伤害、参数数组、需求武器与空成长曲线", () => {
  const game = makeGame();

  game.$dataWeapons[1].params = [0, [1, 2], 5, 0, 0, 0, 0, 0];
  const weapon = readTcgCard(game, "weapon", 1);
  assert.ok(weapon.stats.some((stat) => stat.value === "+5"));

  game.$dataSkills[1].damage.type = 1;
  game.$dataSkills[1].requiredWtypeId2 = 2;
  const skill = readTcgCard(game, "skill", 1);
  assert.equal(skill.accent, "might");
  assert.ok(
    skill.sections
      .find((section) => section.title === "技能")
      .rows.some((row) => row.value.includes("/")),
  );

  game.$dataClasses[1].params = [null, [], [0], [0, 0, 5]];
  const klass = readTcgCard(game, "class", 1);
  assert.ok(klass.sections.some((section) => section.title.includes("成长")));
});

test("readTcgCard：记录名称 getter 抛错时使用兜底卡", () => {
  const game = makeGame();
  game.$dataItems[1] = {
    id: 1,
    get name() {
      throw new Error("name broken");
    },
  };

  const originalError = console.error;
  console.error = () => {};
  try {
    const card = readTcgCard(game, "item", 1);
    assert.equal(card.title, "#1");
    assert.equal(card.sections[0].text.length > 0, true);
  } finally {
    console.error = originalError;
  }
});
