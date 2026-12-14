import test from "node:test";
import assert from "node:assert/strict";

import DatabaseTooltip from "../../cheat-engine/www/cheat/components/DatabaseTooltip.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

test("DatabaseTooltip：状态显示优先级 / 限制 / 特性数量", () => {
  const state = {
    name: "Poison",
    description: "Loses HP each turn.",
    priority: 50,
    restriction: 0,
    traits: [{ code: 11 }, { code: 12 }],
  };
  const panel = { kind: "state", record: state, label: "" };

  assert.equal(DatabaseTooltip.computed.name.call(panel), "Poison");
  assert.equal(
    DatabaseTooltip.computed.description.call(panel),
    "Loses HP each turn.",
  );
  assert.deepEqual(DatabaseTooltip.computed.rows.call(panel), [
    { label: t("tooltip.priority"), value: "50" },
    { label: t("tooltip.restriction"), value: "0" },
    { label: t("tooltip.traits"), value: "2" },
  ]);
});

test("DatabaseTooltip：敌人显示参数、奖励与行动 / 掉落数量", () => {
  const originalWindow = globalThis.window;
  globalThis.window = {
    $dataSystem: {
      terms: {
        params: ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"],
      },
    },
  };

  try {
    const enemy = {
      name: "Slime",
      description: "A weak monster.",
      params: [100, 20, 10, 5, 4, 3, 2, 1],
      exp: 12,
      gold: 30,
      actions: [{}, {}],
      dropItems: [{}],
      traits: [{}, {}, {}],
    };
    const panel = { kind: "enemy", record: enemy, label: "" };
    const rows = DatabaseTooltip.computed.rows.call(panel);
    const values = Object.fromEntries(
      rows.map((row) => [row.label, row.value]),
    );

    assert.equal(values.MHP, "100");
    assert.equal(values.LUK, "1");
    assert.equal(values[t("tooltip.exp")], "12");
    assert.equal(values[t("tooltip.gold")], "30");
    assert.equal(values[t("tooltip.actions")], "2");
    assert.equal(values[t("tooltip.drops")], "1");
    assert.equal(values[t("tooltip.traits")], "3");
  } finally {
    globalThis.window = originalWindow;
  }
});
