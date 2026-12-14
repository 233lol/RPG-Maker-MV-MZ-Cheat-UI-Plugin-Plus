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

test("DatabaseTooltip：按 id 读取状态 / 敌人，缺失时降级", () => {
  const originalWindow = globalThis.window;
  globalThis.$dataStates = [
    null,
    {
      name: "Poison",
      description: "Loses HP",
      priority: 50,
      restriction: 0,
      traits: [{}],
    },
  ];
  globalThis.$dataEnemies = [
    null,
    {
      name: "Slime",
      params: [5, 6],
      exp: 0,
      gold: 0,
      actions: null,
      dropItems: [],
      traits: [],
    },
  ];
  globalThis.window = {
    $dataSystem: { terms: { params: ["MHP"] } },
  };

  const makePanel = (overrides = {}) => {
    const panel = { kind: "state", recordId: 0, label: "", ...overrides };
    Object.defineProperty(panel, "record", {
      configurable: true,
      get() {
        return DatabaseTooltip.computed.record.call(this);
      },
    });
    return panel;
  };

  try {
    const statePanel = makePanel({ recordId: 1, label: "fallback" });
    assert.equal(
      DatabaseTooltip.computed.record.call(statePanel).name,
      "Poison",
    );
    assert.equal(DatabaseTooltip.computed.name.call(statePanel), "Poison");
    assert.equal(
      DatabaseTooltip.computed.description.call(statePanel),
      "Loses HP",
    );

    const enemyPanel = makePanel({ kind: "enemy", recordId: 1 });
    assert.equal(
      DatabaseTooltip.computed.record.call(enemyPanel).name,
      "Slime",
    );

    const rows = DatabaseTooltip.computed.rows.call(enemyPanel);
    assert.deepEqual(
      rows.slice(0, 2).map((row) => [row.label, row.value]),
      [
        ["MHP", "5"],
        ["#2", "6"],
      ],
    );
    assert.equal(
      rows.some(
        (row) => row.label === t("tooltip.actions") && row.value === "0",
      ),
      true,
    );
    assert.equal(
      rows.some((row) => row.label === t("tooltip.drops") && row.value === "0"),
      true,
    );

    const missing = makePanel({ kind: "enemy", recordId: 9, label: "Label" });
    assert.equal(DatabaseTooltip.computed.record.call(missing), null);
    assert.equal(DatabaseTooltip.computed.name.call(missing), "Label");
    assert.equal(DatabaseTooltip.computed.description.call(missing), "");
    assert.deepEqual(DatabaseTooltip.computed.rows.call(missing), []);

    const noRecord = { kind: "state", recordId: 1, record: null, label: "" };
    assert.deepEqual(DatabaseTooltip.computed.rows.call(noRecord), []);

    const unknownKind = makePanel({ kind: "other", recordId: 1 });
    assert.equal(
      DatabaseTooltip.computed.record.call(unknownKind).name,
      "Poison",
    );

    globalThis.$dataStates = {
      get 1() {
        throw new Error("data unavailable");
      },
    };
    assert.equal(DatabaseTooltip.computed.record.call(statePanel), null);
  } finally {
    delete globalThis.$dataStates;
    delete globalThis.$dataEnemies;
    globalThis.window = originalWindow;
  }
});

test("DatabaseTooltip：敌人没有参数数组时也显示奖励", () => {
  const originalWindow = globalThis.window;
  globalThis.$dataEnemies = [
    null,
    {
      name: "Ghost",
      params: null,
      exp: 5,
      gold: 7,
      actions: [],
      dropItems: [],
      traits: [],
    },
  ];
  globalThis.window = undefined;

  try {
    const panel = {
      kind: "enemy",
      recordId: 1,
      label: "",
      record: globalThis.$dataEnemies[1],
    };
    const rows = DatabaseTooltip.computed.rows.call(panel);

    assert.equal(rows[0].label, t("tooltip.exp"));
    assert.equal(rows[0].value, "5");
    assert.equal(rows[1].value, "7");
  } finally {
    delete globalThis.$dataEnemies;
    globalThis.window = originalWindow;
  }
});

test("DatabaseTooltip：空白字段与非数字参数使用兜底值", () => {
  const state = {
    name: "",
    priority: 0,
    restriction: 0,
    traits: null,
  };
  const statePanel = { kind: "state", record: state, label: "Fallback" };
  assert.equal(DatabaseTooltip.computed.name.call(statePanel), "Fallback");
  const stateRows = DatabaseTooltip.computed.rows.call(statePanel);
  assert.deepEqual(
    stateRows.map((row) => row.value),
    ["0", "0", "0"],
  );

  const nameless = { kind: "state", record: { name: "" }, label: "" };
  assert.equal(DatabaseTooltip.computed.name.call(nameless), "");
  assert.equal(
    DatabaseTooltip.computed.description.call({
      kind: "state",
      record: { description: null },
      label: "",
    }),
    "",
  );

  const enemy = {
    kind: "enemy",
    record: {
      name: "Odd",
      description: "",
      params: [null, "bad"],
      exp: "x",
      gold: null,
      actions: "x",
      dropItems: "x",
      traits: null,
    },
    label: "",
  };
  const rows = DatabaseTooltip.computed.rows.call(enemy);
  assert.deepEqual(
    rows.slice(0, 2).map((row) => row.value),
    ["0", "0"],
  );
  assert.equal(
    rows.some((row) => row.value === "0" && row.label === t("tooltip.actions")),
    true,
  );
  assert.equal(
    rows.some((row) => row.value === "0" && row.label === t("tooltip.drops")),
    true,
  );
  assert.equal(
    rows.some((row) => row.value === "0" && row.label === t("tooltip.traits")),
    true,
  );

  const originalStates = globalThis.$dataStates;
  const originalEnemies = globalThis.$dataEnemies;
  delete globalThis.$dataStates;
  delete globalThis.$dataEnemies;
  try {
    assert.equal(
      DatabaseTooltip.computed.record.call({ kind: "state", recordId: 1 }),
      null,
    );
    assert.equal(
      DatabaseTooltip.computed.record.call({ kind: "enemy", recordId: 1 }),
      null,
    );
  } finally {
    globalThis.$dataStates = originalStates;
    globalThis.$dataEnemies = originalEnemies;
  }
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
