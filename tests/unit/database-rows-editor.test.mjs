import test from "node:test";
import assert from "node:assert/strict";

import DatabaseRowsEditor from "../../cheat-engine/www/cheat/components/DatabaseRowsEditor.js";

function makeReferences() {
  const rows = (names) => names.map((name, index) => ({ id: index + 1, name }));

  return {
    skills: rows(["Fire"]),
    states: rows(["Poison"]),
    commonEvents: rows(["Intro"]),
    items: rows(["Potion"]),
    weapons: rows(["Sword"]),
    armors: rows(["Shield"]),
    elements: rows(["Fire"]),
    skillTypes: rows(["Magic"]),
    weaponTypes: rows(["Sword"]),
    armorTypes: rows(["Light"]),
    equipTypes: rows(["Weapon"]),
    switches: rows(["Story"]),
    xparams: [{ id: 0, name: "Hit" }],
    sparams: [{ id: 0, name: "Guard" }],
    params: [{ id: 0, name: "MHP" }],
    animations: rows(["Fire"]),
  };
}

function makePanel(overrides = {}) {
  return {
    rows: [],
    refs: makeReferences(),
    ...DatabaseRowsEditor.methods,
    $emit(name, value) {
      this.emitted = [name, value];
    },
    sync: DatabaseRowsEditor.methods.sync,
    ...overrides,
  };
}

test("DatabaseRowsEditor：data / computed / watch", () => {
  assert.deepEqual(DatabaseRowsEditor.data.call({}), { rows: [] });

  const panel = makePanel();
  const skillOptions = DatabaseRowsEditor.computed.skillOptions.call(panel);
  assert.deepEqual(skillOptions, [{ title: "Fire", value: 1 }]);

  assert.ok(DatabaseRowsEditor.computed.conditionItems.call(panel).length > 0);
  assert.ok(DatabaseRowsEditor.computed.effectCodeItems.call(panel).length > 0);
  assert.ok(DatabaseRowsEditor.computed.traitCodeItems.call(panel).length > 0);
  assert.ok(DatabaseRowsEditor.computed.dropKindItems.call(panel).length > 0);

  DatabaseRowsEditor.watch.modelValue.handler.call(panel, null);
  assert.deepEqual(panel.rows, []);

  DatabaseRowsEditor.watch.modelValue.handler.call(panel, [
    { code: 11, dataId: 1, value: 1 },
  ]);
  assert.equal(panel.rows.length, 1);
  assert.notEqual(panel.rows[0], null);
});

test("DatabaseRowsEditor：addRow 各类型默认值", () => {
  for (const [type, expected] of [
    ["actions", { skillId: 1, rating: 5, conditionType: 0 }],
    ["effects", { code: 11, dataId: 0, value1: 1, value2: 0 }],
    ["traits", { code: 11, dataId: 1, value: 1 }],
    ["learnings", { level: 1, skillId: 1 }],
    ["dropItems", { kind: 1, dataId: 1, denominator: 1 }],
  ]) {
    const panel = makePanel({ type });
    DatabaseRowsEditor.methods.addRow.call(panel);

    assert.equal(panel.rows.length, 1);
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(panel.rows[0][key], value);
    }
    assert.equal(panel.emitted[0], "update:modelValue");
    assert.equal(panel.emitted[1].length, 1);
  }

  const empty = makePanel({ type: "unknown", refs: {} });
  DatabaseRowsEditor.methods.addRow.call(empty);
  assert.deepEqual(empty.rows, []);
});

test("DatabaseRowsEditor：removeRow / moveRow / sync", () => {
  const panel = makePanel({
    rows: [{ id: 1 }, { id: 2 }, { id: 3 }],
  });

  DatabaseRowsEditor.methods.moveRow.call(panel, 1, -1);
  assert.deepEqual(
    panel.rows.map((row) => row.id),
    [2, 1, 3],
  );
  assert.equal(panel.emitted[0], "update:modelValue");

  DatabaseRowsEditor.methods.moveRow.call(panel, 0, -1);
  DatabaseRowsEditor.methods.moveRow.call(panel, 2, 1);
  assert.deepEqual(
    panel.rows.map((row) => row.id),
    [2, 1, 3],
  );

  DatabaseRowsEditor.methods.removeRow.call(panel, 1);
  assert.deepEqual(
    panel.rows.map((row) => row.id),
    [2, 3],
  );
});

test("DatabaseRowsEditor：按行类型选择参数引用", () => {
  const panel = makePanel();

  assert.equal(
    DatabaseRowsEditor.methods.traitParamOptions.call(panel, { code: 11 })[0]
      .title,
    "Fire",
  );
  assert.deepEqual(
    DatabaseRowsEditor.methods.traitParamOptions.call(panel, { code: 99 }),
    [],
  );
  assert.equal(
    DatabaseRowsEditor.methods.effectParamOptions.call(panel, { code: 22 })[0]
      .title,
    "Poison",
  );
  assert.deepEqual(
    DatabaseRowsEditor.methods.effectParamOptions.call(panel, { code: 11 }),
    [],
  );
  assert.equal(
    DatabaseRowsEditor.methods.actionParamOptions.call(panel, {
      conditionType: 4,
    })[0].title,
    "Poison",
  );
  assert.deepEqual(
    DatabaseRowsEditor.methods.actionParamOptions.call(panel, {
      conditionType: 1,
    }),
    [],
  );
  assert.equal(
    DatabaseRowsEditor.methods.dropOptions.call(panel, { kind: 1 })[0].title,
    "Potion",
  );
  assert.deepEqual(
    DatabaseRowsEditor.methods.dropOptions.call(panel, { kind: 0 }),
    [],
  );
});

test("DatabaseRowsEditor：切换类型时重置引用值", () => {
  const panel = makePanel();

  const trait = { code: 11, dataId: 99, value: 1 };
  DatabaseRowsEditor.methods.onTraitCodeChange.call(panel, trait, 13);
  assert.equal(trait.code, 13);
  assert.equal(trait.dataId, 1);
  assert.equal(panel.emitted[0], "update:modelValue");

  const traitNumeric = { code: 11, dataId: 9, value: 1 };
  DatabaseRowsEditor.methods.onTraitCodeChange.call(panel, traitNumeric, 99);
  assert.equal(traitNumeric.dataId, 9);

  const effect = { code: 11, dataId: 9, value1: 0, value2: 0 };
  DatabaseRowsEditor.methods.onEffectCodeChange.call(panel, effect, 43);
  assert.equal(effect.code, 43);
  assert.equal(effect.dataId, 1);

  const numericEffect = { code: 11, dataId: 9, value1: 0, value2: 0 };
  DatabaseRowsEditor.methods.onEffectCodeChange.call(panel, numericEffect, 11);
  assert.equal(numericEffect.dataId, 0);

  const action = { conditionType: 0, conditionParam1: 9, conditionParam2: 9 };
  DatabaseRowsEditor.methods.onConditionTypeChange.call(panel, action, 4);
  assert.equal(action.conditionType, 4);
  assert.equal(action.conditionParam1, 1);
  assert.equal(action.conditionParam2, 0);

  DatabaseRowsEditor.methods.onConditionTypeChange.call(panel, action, 1);
  assert.equal(action.conditionParam1, 0);

  const drop = { kind: 1, dataId: 9, denominator: 1 };
  DatabaseRowsEditor.methods.onDropKindChange.call(panel, drop, 2);
  assert.equal(drop.kind, 2);
  assert.equal(drop.dataId, 1);

  const emptyDrop = { kind: 1, dataId: 9, denominator: 1 };
  DatabaseRowsEditor.methods.onDropKindChange.call(panel, emptyDrop, 0);
  assert.equal(emptyDrop.dataId, 0);
});
