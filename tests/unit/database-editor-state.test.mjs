import test from "node:test";
import assert from "node:assert/strict";

import {
  applyDatabaseDraft,
  buildDatabasePatch,
  createDatabaseEditorState,
  discardDatabaseDraft,
  getCachedDatabaseReferences,
  hasDatabaseDraftChanges,
  invalidateDatabaseReferenceCache,
  readDatabaseReferences,
  resetDatabaseRecord,
  selectDatabaseRecord,
} from "../../cheat-engine/www/cheat/js/database/DatabaseEditorState.js";
import { DatabaseOverrides } from "../../cheat-engine/www/cheat/js/database/DatabaseOverrides.js";

function makeGame(overrides = {}) {
  const game = {
    $dataSystem: {
      elements: ["", "Fire", "Ice"],
      skillTypes: ["", "Magic"],
      weaponTypes: ["", "Sword"],
      armorTypes: ["", "Light"],
      equipTypes: ["", "Weapon", "Shield"],
      switches: ["", "Story"],
      terms: {
        params: ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"],
        xparams: Array.from({ length: 10 }, (_, i) => `X${i}`),
        sparams: Array.from({ length: 10 }, (_, i) => `S${i}`),
      },
    },
    $dataItems: [null, { id: 1, name: "Potion" }],
    $dataWeapons: [null, { id: 1, name: "Sword" }],
    $dataArmors: [null, { id: 1, name: "Shield" }],
    $dataSkills: [null, { id: 1, name: "Fire" }],
    $dataStates: [null, { id: 1, name: "Poison" }],
    $dataCommonEvents: [null, { id: 1, name: "Intro" }],
    $dataTroops: [null, { id: 1, name: "Slimes" }],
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
      {
        id: 2,
        name: "Bat",
        params: [50, 0, 5, 2, 0, 0, 1, 0],
        exp: 5,
        gold: 1,
        actions: [],
        traits: [],
        dropItems: [],
      },
    ],
    $dataClasses: [
      null,
      {
        id: 1,
        name: "Mage",
        params: Array.from({ length: 8 }, () => [0, 1, 2, 3, 4]),
        expParams: [30, 20, 0, 0],
        learnings: [],
        traits: [],
      },
    ],
    ...overrides,
  };

  return game;
}

function withGame(run) {
  const game = makeGame();
  const previousWindow = globalThis.window;
  globalThis.window = game;
  DatabaseOverrides.resetAll(false);

  try {
    run(game);
  } finally {
    DatabaseOverrides.resetAll(false);
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
  }
}

test("readDatabaseReferences：表引用 / 系统引用 / 术语表", () => {
  const game = makeGame();
  const refs = readDatabaseReferences(game);

  assert.deepEqual(refs.skills, [{ id: 1, name: "Fire" }]);
  assert.deepEqual(refs.states, [{ id: 1, name: "Poison" }]);
  assert.deepEqual(refs.items, [{ id: 1, name: "Potion" }]);
  assert.deepEqual(refs.elements.slice(0, 2), [
    { id: 1, name: "Fire" },
    { id: 2, name: "Ice" },
  ]);
  assert.deepEqual(refs.switches, [{ id: 1, name: "Story" }]);
  assert.equal(refs.params[0].name, "MHP");
  assert.equal(refs.xparams[0].name, "X0");
  assert.equal(refs.animations.length, 1);

  const empty = readDatabaseReferences(null);
  assert.deepEqual(empty.skills, []);
  assert.deepEqual(empty.elements, []);
  assert.equal(empty.params[0].name, "MHP");

  const fallback = readDatabaseReferences({ $dataSystem: {} });
  assert.equal(fallback.xparams[0].name, "Hit");
  assert.equal(fallback.sparams[0].name, "Target Rate");
});

test("getCachedDatabaseReferences：同局共享，失效后重新读取", () => {
  withGame((game) => {
    const first = getCachedDatabaseReferences(game);

    assert.equal(getCachedDatabaseReferences(game), first);
    assert.equal(first.items.length, 1);

    game.$dataItems.push({ id: 2, name: "Ether" });
    invalidateDatabaseReferenceCache();

    const second = getCachedDatabaseReferences(game);
    assert.notEqual(second, first);
    assert.deepEqual(second.items, [
      { id: 1, name: "Potion" },
      { id: 2, name: "Ether" },
    ]);
    assert.deepEqual(
      getCachedDatabaseReferences(null),
      readDatabaseReferences(null),
    );
  });
});

test("hasDatabaseDraftChanges：支持数组与原值恢复比较", () => {
  withGame((game) => {
    const state = createDatabaseEditorState(
      "class",
      readDatabaseReferences(game),
    );
    selectDatabaseRecord(state, 1);
    const originalCurve = state.draft.params[0].slice();

    state.draft.params[0][2] = 999;
    assert.equal(hasDatabaseDraftChanges(state), true);

    state.draft.params[0] = originalCurve;
    assert.equal(hasDatabaseDraftChanges(state), false);

    state.draft.extra = undefined;
    assert.equal(hasDatabaseDraftChanges(state), false);
  });
});

test("createDatabaseEditorState：冻结行与引用", () => {
  withGame((game) => {
    const state = createDatabaseEditorState(
      "enemy",
      readDatabaseReferences(game),
    );

    assert.equal(state.kind, "enemy");
    assert.equal(state.rows.length, 2);
    assert.equal(Object.isFrozen(state.rows), true);
    assert.equal(Object.isFrozen(state.references), true);
    assert.equal(state.selectedId, null);
    assert.equal(state.draft, null);
    assert.equal(state.edited, false);
  });
});

test("数据库状态：道具 / 武器 / 防具草稿规范化与应用", () => {
  withGame((game) => {
    const refs = readDatabaseReferences(game);

    for (const kind of ["item", "weapon", "armor"]) {
      const state = createDatabaseEditorState(kind, refs);
      selectDatabaseRecord(state, 1);
      assert.equal(state.draft.id, 1);
      assert.equal(state.draft.name.length > 0, true);
      assert.equal(hasDatabaseDraftChanges(state), false);
    }

    const itemState = createDatabaseEditorState("item", refs);
    selectDatabaseRecord(itemState, 1);
    assert.equal(itemState.draft.description, "");
    assert.equal(itemState.draft.consumable, true);
    assert.deepEqual(itemState.draft.effects, []);
    assert.deepEqual(itemState.draft.traits, []);
    assert.deepEqual(itemState.draft.damage, {
      type: 0,
      elementId: 0,
      formula: "",
      variance: 0,
      critical: false,
    });
    assert.equal(itemState.draft.itypeId, 0);
    itemState.draft.name = "Elixir";
    itemState.draft.price = 300;
    itemState.draft.consumable = false;
    const itemPatch = applyDatabaseDraft(itemState);
    assert.deepEqual(itemPatch, {
      name: "Elixir",
      price: 300,
      consumable: false,
    });
    assert.equal(game.$dataItems[1].price, 300);

    const weaponState = createDatabaseEditorState("weapon", refs);
    selectDatabaseRecord(weaponState, 1);
    assert.deepEqual(weaponState.draft.params, [0, 0, 0, 0, 0, 0, 0, 0]);
    assert.equal(weaponState.draft.description, "");
    assert.equal(weaponState.draft.wtypeId, 0);
    weaponState.draft.params[2] = 5;
    applyDatabaseDraft(weaponState);
    assert.equal(game.$dataWeapons[1].params[2], 5);

    const armorState = createDatabaseEditorState("armor", refs);
    selectDatabaseRecord(armorState, 1);
    assert.equal(armorState.draft.atypeId, 0);
    armorState.draft.description = "Heavy";
    applyDatabaseDraft(armorState);
    assert.equal(game.$dataArmors[1].description, "Heavy");
  });
});

test("selectDatabaseRecord：选中、无效 ID 与缺失记录", () => {
  withGame((game) => {
    const state = createDatabaseEditorState(
      "enemy",
      readDatabaseReferences(game),
    );

    selectDatabaseRecord(state, 1);
    assert.equal(state.selectedId, 1);
    assert.equal(state.draft.name, "Slime");
    assert.notEqual(state.draft, game.$dataEnemies[1]);
    assert.equal(hasDatabaseDraftChanges(state), false);

    assert.throws(
      () => selectDatabaseRecord(state, 0),
      /请选择有效的数据库记录|Select a valid/,
    );
    assert.throws(
      () => selectDatabaseRecord(state, 99),
      /请选择有效的数据库记录|Select a valid/,
    );

    delete game.$dataEnemies[1];
    assert.throws(() => selectDatabaseRecord(state, 1), /not available/);
  });
});

test("buildDatabasePatch：只包含变化字段", () => {
  const original = { name: "A", exp: 1, params: [1, 2], actions: [] };
  const draft = { name: "B", exp: 1, params: [1, 2], actions: [] };

  assert.deepEqual(buildDatabasePatch("enemy", draft, original), {
    name: "B",
  });
  assert.deepEqual(buildDatabasePatch("enemy", original, original), {});
  assert.deepEqual(
    buildDatabasePatch("enemy", { ...draft, actions: [] }, original),
    { name: "B" },
  );

  const changedActions = {
    ...draft,
    actions: [{ skillId: 1, rating: 5 }],
  };
  assert.deepEqual(buildDatabasePatch("enemy", changedActions, original), {
    name: "B",
    actions: [{ skillId: 1, rating: 5 }],
  });
});

test("apply / discard / reset：草稿生命周期", () => {
  withGame((game) => {
    const state = createDatabaseEditorState(
      "enemy",
      readDatabaseReferences(game),
    );

    selectDatabaseRecord(state, 1);
    state.draft.name = "Ooze";
    state.draft.exp = 30;
    assert.equal(hasDatabaseDraftChanges(state), true);

    const patch = applyDatabaseDraft(state);
    assert.deepEqual(patch, { name: "Ooze", exp: 30 });
    assert.equal(game.$dataEnemies[1].name, "Ooze");
    assert.equal(state.draft.name, "Ooze");
    assert.equal(state.edited, true);
    assert.equal(state.status.length > 0, true);
    assert.equal(hasDatabaseDraftChanges(state), false);

    state.draft.name = "Temp";
    discardDatabaseDraft(state);
    assert.equal(state.draft.name, "Ooze");
    assert.equal(hasDatabaseDraftChanges(state), false);

    resetDatabaseRecord(state);
    assert.equal(game.$dataEnemies[1].name, "Slime");
    assert.equal(state.draft.name, "Slime");
    assert.equal(state.edited, false);
    assert.equal(state.status.length > 0, true);
  });
});

test("applyDatabaseDraft：未选择 / 校验失败时保留状态", () => {
  withGame((game) => {
    const state = createDatabaseEditorState(
      "enemy",
      readDatabaseReferences(game),
    );

    assert.throws(
      () => applyDatabaseDraft(state),
      /请先选择一条记录|Select a record/,
    );
    assert.throws(
      () => resetDatabaseRecord(state),
      /请先选择一条记录|Select a record/,
    );
    discardDatabaseDraft(state);
    assert.equal(state.draft, null);

    selectDatabaseRecord(state, 1);
    state.draft.exp = -1;

    assert.throws(() => applyDatabaseDraft(state), /invalid number/);
    assert.equal(state.draft.exp, -1);
    assert.equal(state.edited, false);
  });
});

test("applyDatabaseDraft：技能与职业", () => {
  withGame((game) => {
    const skillState = createDatabaseEditorState(
      "skill",
      readDatabaseReferences(game),
    );
    selectDatabaseRecord(skillState, 1);
    skillState.draft.mpCost = 12;
    applyDatabaseDraft(skillState);
    assert.equal(game.$dataSkills[1].mpCost, 12);
    assert.equal(skillState.rows[0].edited, true);

    const classState = createDatabaseEditorState(
      "class",
      readDatabaseReferences(game),
    );
    selectDatabaseRecord(classState, 1);
    classState.draft.name = "Wizard";
    applyDatabaseDraft(classState);
    assert.equal(game.$dataClasses[1].name, "Wizard");
    assert.equal(classState.rows[0].edited, true);
  });
});

test("rows 列表在 apply / reset 后刷新 edited 标记", () => {
  withGame((game) => {
    const state = createDatabaseEditorState(
      "enemy",
      readDatabaseReferences(game),
    );

    selectDatabaseRecord(state, 1);
    state.draft.exp = 20;
    applyDatabaseDraft(state);
    assert.equal(state.rows.find((row) => row.id === 1).edited, true);

    resetDatabaseRecord(state);
    assert.equal(state.rows.find((row) => row.id === 1).edited, false);
  });
});

test("normalizeDatabaseRecord：补齐插件 / 预览数据的常用行字段", () => {
  withGame((game) => {
    game.$dataEnemies.push({
      id: 3,
      name: "Sparse",
      actions: [{ skillId: 1, rating: 5 }],
      traits: [{ code: 11 }],
      dropItems: [{ kind: 1 }],
    });

    const state = createDatabaseEditorState(
      "enemy",
      readDatabaseReferences(game),
    );
    selectDatabaseRecord(state, 3);

    assert.deepEqual(state.draft.actions[0], {
      skillId: 1,
      rating: 5,
      conditionType: 0,
      conditionParam1: 0,
      conditionParam2: 0,
    });
    assert.deepEqual(state.draft.traits[0], {
      code: 11,
      dataId: 0,
      value: 0,
    });
    assert.deepEqual(state.draft.dropItems[0], {
      kind: 1,
      dataId: 0,
      denominator: 1,
    });
    assert.deepEqual(state.draft.params, []);
    assert.equal(hasDatabaseDraftChanges(state), false);

    state.draft.name = "Sparse 2";
    applyDatabaseDraft(state);
    assert.equal(game.$dataEnemies[3].name, "Sparse 2");
  });
});

test("normalizeDatabaseRecord：技能伤害与职业空数组", () => {
  withGame((game) => {
    game.$dataSkills[1] = { id: 1, name: "Sparse Skill" };
    game.$dataClasses[1] = { id: 1, name: "Sparse Class" };

    const skillState = createDatabaseEditorState(
      "skill",
      readDatabaseReferences(game),
    );
    selectDatabaseRecord(skillState, 1);
    assert.deepEqual(skillState.draft.damage, {
      type: 0,
      elementId: 0,
      formula: "",
      variance: 0,
      critical: false,
    });
    assert.deepEqual(skillState.draft.effects, []);
    assert.deepEqual(skillState.draft.traits, []);

    const classState = createDatabaseEditorState(
      "class",
      readDatabaseReferences(game),
    );
    selectDatabaseRecord(classState, 1);
    assert.deepEqual(classState.draft.params, []);
    assert.deepEqual(classState.draft.expParams, []);
    assert.deepEqual(classState.draft.learnings, []);
    assert.deepEqual(classState.draft.traits, []);
  });
});
