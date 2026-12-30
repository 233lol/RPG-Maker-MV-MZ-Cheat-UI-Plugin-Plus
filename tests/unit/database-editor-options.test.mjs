import test from "node:test";
import assert from "node:assert/strict";

import {
  actionConditionParamOptions,
  animationOptions,
  armorTypeOptions,
  conditionOptions,
  damageTypeOptions,
  dropDataOptions,
  dropKindOptions,
  effectCodeOptions,
  effectDataOptions,
  equipTypeOptions,
  hitTypeOptions,
  itemTypeOptions,
  occasionOptions,
  scopeOptions,
  skillTypeOptions,
  traitCodeOptions,
  traitDataOptions,
  weaponTypeOptions,
} from "../../cheat-engine/www/cheat/js/database/DatabaseEditorOptions.js";

function makeReferences() {
  const rows = (names) => names.map((name, index) => ({ id: index + 1, name }));

  return {
    skills: rows(["Fire", "Ice"]),
    states: rows(["Poison"]),
    commonEvents: rows(["Intro"]),
    troops: rows(["Slimes"]),
    items: rows(["Potion"]),
    weapons: rows(["Sword"]),
    armors: rows(["Shield"]),
    elements: rows(["Fire", "Ice"]),
    skillTypes: rows(["Magic"]),
    weaponTypes: rows(["Sword"]),
    armorTypes: rows(["Light"]),
    equipTypes: rows(["Weapon", "Shield"]),
    switches: rows(["Story"]),
    xparams: Array.from({ length: 10 }, (_, i) => ({
      id: i,
      name: `X${i}`,
    })),
    sparams: Array.from({ length: 10 }, (_, i) => ({
      id: i,
      name: `S${i}`,
    })),
    params: Array.from({ length: 8 }, (_, i) => ({ id: i, name: `P${i}` })),
    animations: rows(["Fire"]),
  };
}

test("固定选项：范围 / 命中 / 伤害 / 场合 / 条件 / 掉落", () => {
  assert.equal(scopeOptions().length, 15);
  assert.equal(scopeOptions()[0].value, 0);
  assert.equal(scopeOptions()[14].value, 14);
  assert.equal(hitTypeOptions().length, 3);
  assert.equal(damageTypeOptions().length, 7);
  assert.equal(damageTypeOptions()[0].value, 0);
  assert.equal(occasionOptions().length, 4);
  assert.equal(conditionOptions().length, 7);
  assert.equal(dropKindOptions().length, 4);
  assert.deepEqual(
    itemTypeOptions().map((option) => option.value),
    [1, 2],
  );
  assert.equal(itemTypeOptions()[0].title.length > 0, true);
});

test("引用选项：技能类型 / 动画 / 特性 / 效果代码", () => {
  const refs = makeReferences();

  assert.deepEqual(skillTypeOptions(refs), [{ title: "Magic", value: 1 }]);
  assert.equal(animationOptions(refs)[0].value, -1);
  assert.equal(animationOptions(refs)[1].title, "Fire");
  assert.ok(traitCodeOptions().length >= 20);
  assert.ok(effectCodeOptions().length >= 12);
  assert.deepEqual(weaponTypeOptions(refs), [{ title: "Sword", value: 1 }]);
  assert.deepEqual(armorTypeOptions(refs), [{ title: "Light", value: 1 }]);
  assert.deepEqual(equipTypeOptions(refs), [
    { title: "Weapon", value: 1 },
    { title: "Shield", value: 2 },
  ]);
  assert.deepEqual(weaponTypeOptions({}), []);
});

test("traitDataOptions：按特性代码切换引用表", () => {
  const refs = makeReferences();
  const cases = [
    [11, "Fire"],
    [31, "Fire"],
    [12, "P0"],
    [21, "P1"],
    [22, "X0"],
    [23, "S0"],
    [13, "Poison"],
    [14, "Poison"],
    [32, "Poison"],
    [41, "Magic"],
    [42, "Magic"],
    [43, "Fire"],
    [44, "Ice"],
    [51, "Sword"],
    [52, "Light"],
    [53, "Weapon"],
    [54, "Shield"],
  ];

  for (const [code, title] of cases) {
    const options = traitDataOptions(code, refs);
    assert.ok(options, `code ${code} should have options`);
    assert.ok(options.some((option) => option.title === title));
  }

  assert.equal(traitDataOptions(55, refs).length, 3);
  assert.equal(traitDataOptions(62, refs).length, 4);
  assert.equal(traitDataOptions(63, refs).length, 4);
  assert.equal(traitDataOptions(64, refs).length, 6);
  assert.equal(traitDataOptions(99, refs), null);
});

test("effectDataOptions：状态 / 技能 / 公共事件 / 参数", () => {
  const refs = makeReferences();

  assert.equal(effectDataOptions(21, refs)[0].value, 0);
  assert.equal(effectDataOptions(21, refs)[0].title.length > 0, true);
  assert.equal(effectDataOptions(22, refs)[0].title, "Poison");
  assert.equal(effectDataOptions(43, refs)[0].title, "Fire");
  assert.equal(effectDataOptions(44, refs)[0].title, "Intro");
  assert.equal(effectDataOptions(31, refs)[0].title, "P0");
  assert.equal(effectDataOptions(11, refs), null);
});

test("行动条件 / 掉落类型引用", () => {
  const refs = makeReferences();

  assert.equal(actionConditionParamOptions(4, refs)[0].title, "Poison");
  assert.equal(actionConditionParamOptions(6, refs)[0].title, "Story");
  assert.equal(actionConditionParamOptions(1, refs), null);
  assert.equal(dropDataOptions(1, refs)[0].title, "Potion");
  assert.equal(dropDataOptions(2, refs)[0].title, "Sword");
  assert.equal(dropDataOptions(3, refs)[0].title, "Shield");
  assert.equal(dropDataOptions(0, refs), null);
});
