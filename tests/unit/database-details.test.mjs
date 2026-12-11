import test from "node:test";
import assert from "node:assert/strict";

import {
  databaseParamNames,
  databaseSParamNames,
  databaseXParamNames,
  formatEffect,
  formatPercent,
  formatSigned,
  formatTrait,
  splitDetailText,
} from "../../cheat-engine/www/cheat/js/database/DatabaseDetails.js";

function makeGame(overrides = {}) {
  return {
    $dataSystem: {
      terms: {
        params: ["HP", "MP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"],
        xparams: ["Hit", "Evasion"],
        sparams: ["Guard", "Recovery"],
      },
      elements: ["", "Fire", "Ice"],
      skillTypes: ["", "Magic"],
      weaponTypes: ["", "Sword"],
      armorTypes: ["", "Light Armor"],
      equipTypes: ["", "Weapon", "Shield"],
    },
    $dataStates: [null, { name: "Poison" }],
    $dataSkills: [null, { name: "Fireball" }],
    $dataCommonEvents: [null, { name: "Intro" }],
    ...overrides,
  };
}

test("databaseParamNames / xparam / sparam：读取游戏术语并回退默认值", () => {
  const game = makeGame();

  assert.deepEqual(databaseParamNames(game).slice(0, 2), ["HP", "MP"]);
  assert.deepEqual(databaseXParamNames(game), ["Hit", "Evasion"]);
  assert.deepEqual(databaseSParamNames(game), ["Guard", "Recovery"]);

  const fallback = makeGame({ $dataSystem: {} });

  assert.equal(databaseParamNames(fallback)[0], "Max HP");
  assert.equal(databaseXParamNames(fallback)[0], "Hit");
  assert.equal(databaseSParamNames(fallback)[0], "Target Rate");
  assert.equal(databaseParamNames(null)[0], "Max HP");
});

test("formatPercent / formatSigned：正数带加号，负数保留负号", () => {
  assert.equal(formatPercent(0.5), "+50%");
  assert.equal(formatPercent(-0.25), "-25%");
  assert.equal(formatPercent(0), "0%");
  assert.equal(formatSigned(3.456), "+3.46");
  assert.equal(formatSigned(-2), "-2");
  assert.equal(formatSigned(0), "0");
});

test("formatTrait：覆盖 11-64 的全部特性类型", () => {
  const game = makeGame();
  const cases = [
    [11, 1, 1.5],
    [12, 0, 0.75],
    [13, 1, 0.5],
    [14, 1, 0],
    [21, 2, 1.25],
    [22, 0, 0.1],
    [23, 1, 0.9],
    [31, 2, 0],
    [32, 1, 0.3],
    [33, 0, 2],
    [34, 0, 3],
    [35, 1, 0],
    [41, 1, 0],
    [42, 1, 0],
    [43, 1, 0],
    [44, 1, 0],
    [51, 1, 0],
    [52, 1, 0],
    [53, 1, 0],
    [54, 2, 0],
    [55, 1, 0],
    [61, 0, 0.5],
    [62, 1, 0],
    [63, 2, 0],
    [64, 3, 0],
    [99, 1, 0],
  ];

  for (const [code, dataId, value] of cases) {
    const text = formatTrait(game, { code, dataId, value });

    assert.ok(text.includes(":"), `trait ${code} should have a label`);
    assert.ok(text.length > 3, `trait ${code} should not be empty`);
  }

  assert.match(formatTrait(game, { code: 11, dataId: 1, value: 1.5 }), /Fire/);
  assert.match(formatTrait(game, { code: 12, dataId: 0, value: 0.5 }), /HP/);
  assert.match(
    formatTrait(game, { code: 13, dataId: 1, value: 0.5 }),
    /Poison/,
  );
  assert.match(
    formatTrait(game, { code: 43, dataId: 1, value: 0 }),
    /Fireball/,
  );
  assert.match(formatTrait(game, { code: 62, dataId: 0, value: 0 }), /自动/);
  assert.match(formatTrait(game, { code: 63, dataId: 1, value: 0 }), /Boss/);
  assert.match(formatTrait(game, { code: 64, dataId: 4, value: 0 }), /金钱/);
  assert.match(formatTrait(game, { code: 55, dataId: 2, value: 0 }), /连续/);
  assert.match(formatTrait(game, { code: 99, dataId: 1, value: 0 }), /99/);
});

test("formatTrait：缺失数据与非法索引使用编号兜底", () => {
  const game = makeGame({
    $dataSystem: {},
    $dataStates: [],
    $dataSkills: [],
  });

  assert.match(formatTrait(game, { code: 11, dataId: 9, value: 1 }), /#9/);
  assert.match(formatTrait(game, { code: 13, dataId: 9, value: 1 }), /#9/);
  assert.match(formatTrait(game, { code: 43, dataId: 9, value: 0 }), /#9/);
  assert.match(formatTrait(game, { code: 62, dataId: 9, value: 0 }), /#9/);
  assert.match(formatTrait(game, { code: 55, dataId: 9, value: 0 }), /#9/);
  assert.match(formatTrait(null, { code: 12, dataId: 0, value: 1 }), /Max HP/);
});

test("formatEffect：恢复、状态、技能、公共事件与参数效果", () => {
  const game = makeGame();

  assert.match(
    formatEffect(game, { code: 11, dataId: 0, value1: 0.5, value2: 10 }),
    /\+50% \+ 10/,
  );
  assert.match(
    formatEffect(game, { code: 12, dataId: 0, value1: 0.25, value2: 0 }),
    /\+25%/,
  );
  assert.match(
    formatEffect(game, { code: 21, dataId: 1, value1: 0.3 }),
    /Poison \+30%/,
  );
  assert.match(
    formatEffect(game, { code: 22, dataId: 0, value1: 1 }),
    /普通攻击状态/,
  );
  assert.match(
    formatEffect(game, { code: 43, dataId: 1, value1: 0 }),
    /Fireball/,
  );
  assert.match(formatEffect(game, { code: 44, dataId: 1, value1: 0 }), /Intro/);
  assert.match(formatEffect(game, { code: 31, dataId: 2, value1: 1 }), /ATK/);
  assert.match(formatEffect(game, { code: 34, dataId: 0, value1: 0 }), /0/);
  assert.match(formatEffect(game, { code: 41, dataId: 0, value1: 3 }), /3/);
  assert.match(formatEffect(game, { code: 99, dataId: 0, value1: 0 }), /99/);
});

test("splitDetailText：等号、冒号和纯文本", () => {
  assert.deepEqual(splitDetailText("Attack = +10"), {
    label: "Attack",
    value: "+10",
  });
  assert.deepEqual(splitDetailText("Recover HP: +50%"), {
    label: "Recover HP",
    value: "+50%",
  });
  assert.deepEqual(splitDetailText("plain text"), {
    label: "",
    value: "plain text",
  });
  assert.deepEqual(splitDetailText(""), { label: "", value: "" });
  assert.deepEqual(splitDetailText("a = b: c"), {
    label: "a",
    value: "b: c",
  });
});
