import test from "node:test";
import assert from "node:assert/strict";

import {
  formatBreakdownDelta,
  readActorParamBreakdowns,
  readEquipmentParamBonus,
  readParamBreakdown,
} from "../../cheat-engine/www/cheat/js/actor/StatBreakdown.js";

function makeActor(overrides = {}) {
  return {
    level: 5,
    _paramPlus: [10, 0, 4, -2],
    equips: () => [{ params: [20, 5, 3, 0] }, { params: [0, 10, 2, 1] }, null],
    paramBase: (id) => [100, 50, 20, 10][id] ?? 0,
    param: (id) => [168, 78, 35, 10][id] ?? 0,
    paramRate: () => 1.2,
    paramBuffRate: (id) => (id === 0 ? 1.5 : 1),
    ...overrides,
  };
}

test("readParamBreakdown：拆分基础 / 加点 / 装备 / 特性 / 状态与取整", () => {
  const actor = makeActor();
  const hp = readParamBreakdown(actor, 0, "MHP");

  assert.equal(hp.name, "MHP");
  assert.equal(hp.base, 100);
  assert.equal(hp.paramPlus, 10);
  assert.equal(hp.equipment, 20);
  assert.equal(hp.paramRate, 1.2);
  assert.equal(hp.buffRate, 1.5);
  assert.equal(hp.total, 168);

  // 各拆解项和取整差异相加必须等于最终值
  assert.equal(
    Math.round(
      (hp.base +
        hp.paramPlus +
        hp.equipment +
        hp.traits +
        hp.states +
        hp.rounding) *
        10,
    ) / 10,
    168,
  );
  assert.ok(hp.states !== 0);
  assert.ok(hp.traits !== 0);

  const atk = readParamBreakdown(actor, 2, "ATK");
  assert.equal(atk.equipment, 5);
  assert.equal(atk.paramPlus, 4);
  assert.equal(atk.buffRate, 1);
});

test("readParamBreakdown：缺少方法 / 异常时安全回退", () => {
  const fallback = readParamBreakdown(
    {
      level: 3,
      currentClass: () => ({ params: [[1, 10, 30, 40]] }),
      equips: () => {
        throw new Error("broken");
      },
      paramBase() {
        throw new Error("no base");
      },
      paramRate: () => Number.NaN,
      paramBuffRate: () => {
        throw new Error("no buff");
      },
    },
    0,
    "MHP",
  );

  assert.equal(fallback.base, 40);
  assert.equal(fallback.equipment, 0);
  assert.equal(fallback.paramRate, 1);
  assert.equal(fallback.buffRate, 1);
  assert.equal(fallback.total, 40);

  const empty = readParamBreakdown(null, 0);
  assert.equal(empty.total, 0);
  assert.equal(empty.name, "MHP");
});

test("readActorParamBreakdowns：按参考名与 _paramPlus 长度遍历", () => {
  const actor = makeActor();
  const rows = readActorParamBreakdowns(actor, ["HP", "MP", "ATK", "DEF"]);

  assert.equal(rows.length, 8);
  assert.equal(rows[0].name, "HP");
  assert.equal(rows[2].name, "ATK");
  assert.equal(rows[7].name, "LUK");

  assert.deepEqual(readActorParamBreakdowns(null), []);

  const short = readActorParamBreakdowns(
    {
      _paramPlus: [0, 0, 0, 0, 0, 0, 0, 0, 9],
      paramBase: () => 1,
      param: (id) => (id === 8 ? 9 : 1),
    },
    ["A"],
  );
  assert.equal(short.length, 9);
  assert.equal(short[8].total, 9);
});

test("readEquipmentParamBonus / formatBreakdownDelta", () => {
  assert.deepEqual(
    readEquipmentParamBonus({ params: [0, 10, -5, 0] }, [
      "MHP",
      "MMP",
      "ATK",
      "DEF",
    ]),
    [
      { id: 1, name: "MMP", value: 10 },
      { id: 2, name: "ATK", value: -5 },
    ],
  );
  assert.deepEqual(readEquipmentParamBonus(null), []);
  assert.deepEqual(readEquipmentParamBonus({ params: "bad" }), []);

  assert.equal(formatBreakdownDelta(0), "0");
  assert.equal(formatBreakdownDelta(0.02), "0");
  assert.equal(formatBreakdownDelta(12.34), "+12.3");
  assert.equal(formatBreakdownDelta(-3.5), "-3.5");
  assert.equal(formatBreakdownDelta("bad"), "0");
});
