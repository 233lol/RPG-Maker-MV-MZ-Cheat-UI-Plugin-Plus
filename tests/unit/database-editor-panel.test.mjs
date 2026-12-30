import test from "node:test";
import assert from "node:assert/strict";

import DatabaseEditorPanel from "../../cheat-engine/www/cheat/panels/DatabaseEditorPanel.js";
import CheatModal from "../../cheat-engine/www/cheat/CheatModal.js";
import { DatabaseOverrides } from "../../cheat-engine/www/cheat/js/database/DatabaseOverrides.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

function makeGame(overrides = {}) {
  return {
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
    $dataSkills: [
      null,
      {
        id: 1,
        name: "Fire",
        damage: { type: 1, elementId: 1 },
        effects: [],
        traits: [],
      },
    ],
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
    DataManager: {
      makeSaveContents() {
        return {};
      },
      extractSaveContents() {},
      setupNewGame() {},
    },
    ...overrides,
  };
}

function withGame(run) {
  const game = makeGame();
  const previousWindow = globalThis.window;
  const previousEvent = globalThis.CustomEvent;
  globalThis.window = game;
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, options) {
      this.type = type;
      this.detail = options && options.detail;
    }
  };
  DatabaseOverrides.resetAll(false);

  try {
    run(game);
  } finally {
    DatabaseOverrides.resetAll(false);
    globalThis.CustomEvent = previousEvent;
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
  }
}

function makePanel(kind = "enemy", overrides = {}) {
  const panel = {
    kind,
    search: "",
    state: null,
    detailTab: "overview",
    level: 1,
    error: "",
    status: "",
    confirmation: "",
    pending: null,
    profileOpen: false,
    profile: null,
    overridesOpen: false,
    overridesVersion: 0,
    jsonDialogOpen: false,
    jsonText: "",
    jsonError: "",
    narrowLayout: false,
    touchUi: false,
    __externalDirty: false,
    __unsubscribe: null,
    __touchUnsubscribe: null,
    __layoutObserver: null,
    ...DatabaseEditorPanel.methods,
    ...overrides,
  };

  for (const [name, fn] of Object.entries(DatabaseEditorPanel.computed)) {
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  return panel;
}

test("DatabaseEditorPanel：data 默认值与 kind 计算属性", () => {
  assert.deepEqual(DatabaseEditorPanel.data.call({}), {
    search: "",
    state: null,
    detailTab: "overview",
    level: 1,
    error: "",
    status: "",
    confirmation: "",
    pending: null,
    profileOpen: false,
    profile: null,
    overridesOpen: false,
    overridesVersion: 0,
    jsonDialogOpen: false,
    jsonText: "",
    jsonError: "",
    narrowLayout: false,
    layoutWidth: 0,
    hideIds: false,
    hideImages: false,
    touchUi: false,
    __unsubscribe: null,
    __touchUnsubscribe: null,
    __layoutObserver: null,
    __externalDirty: false,
  });

  for (const kind of [
    "enemy",
    "skill",
    "class",
    "state",
    "item",
    "weapon",
    "armor",
  ]) {
    const panel = makePanel(kind);

    assert.equal(panel.databaseKind, kind);
    assert.equal(typeof panel.title, "string");
    assert.equal(typeof panel.icon, "string");
    assert.equal(typeof panel.kindLabel, "string");
    assert.ok(panel.tabs.length >= (kind === "state" ? 2 : 3));
  }

  assert.equal(makePanel("unknown").databaseKind, "enemy");
});

test("DatabaseEditorPanel：初始化、选择、过滤与计算属性", () => {
  withGame((game) => {
    const panel = makePanel("enemy");

    panel.initializeVariables(false);
    assert.ok(panel.state);
    assert.equal(panel.state.selectedId, 1);
    assert.equal(panel.draft.name, "Slime");
    assert.equal(panel.paramNames[0], "MHP");
    assert.equal(panel.filteredRows.length, 1);

    panel.search = "slime";
    assert.equal(panel.filteredRows.length, 1);
    panel.search = "aa";
    assert.equal(panel.filteredRows.length, 0);
    panel.search = "";

    panel.choose({ id: 1 });
    assert.equal(panel.state.selectedId, 1);
    panel.choose(null);
    assert.equal(panel.state.selectedId, 1);

    assert.equal(panel.maxLevel, 99);
    assert.equal(panel.validLevel, 1);
    panel.level = 500;
    assert.equal(panel.validLevel, 99);
    assert.equal(panel.curveValue(0), 0);

    assert.equal(panel.scopeOptions.length, 15);
    assert.equal(panel.hitTypeOptions.length, 3);
    assert.equal(panel.damageTypeOptions.length, 7);
    assert.equal(panel.occasionOptions.length, 4);
    assert.equal(panel.stypeOptions[0].title, "Magic");
    assert.equal(panel.animationOptions[0].value, -1);
    assert.equal(panel.elementOptions[0].value, -1);
    assert.equal(panel.elementOptions[1].value, 0);
    assert.equal(panel.elementOptions[2].title, "Fire");

    assert.equal(panel.paramLabel(0), "MHP");
    assert.equal(panel.paramLabel(99), "Param 100");
    assert.equal(panel.expParamLabel(0).length > 0, true);
  });
});

test("DatabaseEditorPanel：道具 / 武器 / 防具类型选项与编辑", () => {
  withGame((game) => {
    const itemPanel = makePanel("item");
    itemPanel.initializeVariables(false);
    assert.equal(itemPanel.state.kind, "item");
    assert.equal(itemPanel.draft.name, "Potion");
    assert.equal(itemPanel.itemTypeOptions.length, 2);
    assert.equal(itemPanel.itemTypeOptions[0].value, 1);
    assert.equal(
      itemPanel.animationOptions.some((option) => option.value === 0),
      true,
    );

    itemPanel.draft.itypeId = 9;
    assert.equal(itemPanel.itemTypeOptions.at(-1).value, 9);
    itemPanel.draft.name = "Mega Potion";
    itemPanel.draft.price = 80;
    itemPanel.apply();
    assert.equal(game.$dataItems[1].name, "Mega Potion");
    assert.equal(game.$dataItems[1].price, 80);
    assert.equal(itemPanel.overrideEntries.length, 1);
    assert.equal(itemPanel.error, "");

    const weaponPanel = makePanel("weapon");
    weaponPanel.initializeVariables(false);
    assert.equal(weaponPanel.state.kind, "weapon");
    assert.equal(weaponPanel.weaponTypeOptions[0].value, 1);
    assert.equal(weaponPanel.equipTypeOptions.length, 2);
    weaponPanel.draft.params[2] = 7;
    weaponPanel.apply();
    assert.equal(game.$dataWeapons[1].params[2], 7);

    const armorPanel = makePanel("armor");
    armorPanel.initializeVariables(false);
    assert.equal(armorPanel.state.kind, "armor");
    assert.equal(armorPanel.armorTypeOptions[0].value, 1);
    armorPanel.draft.description = "Tough";
    armorPanel.apply();
    assert.equal(game.$dataArmors[1].description, "Tough");

    DatabaseOverrides.resetAll(false);
  });
});

test("DatabaseEditorPanel：应用 / 放弃 / 重置 / 确认流程", () => {
  withGame((game) => {
    const panel = makePanel("enemy");
    panel.initializeVariables(false);

    panel.draft.name = "Ooze";
    assert.equal(panel.hasDraftChanges, true);

    panel.apply();
    assert.equal(game.$dataEnemies[1].name, "Ooze");
    assert.equal(panel.hasDraftChanges, false);
    assert.ok(panel.status.length > 0);

    panel.draft.name = "Temp";
    panel.discard();
    assert.equal(panel.draft.name, "Ooze");

    panel.confirmReset();
    assert.equal(panel.pending.type, "reset");
    panel.proceed();
    assert.equal(game.$dataEnemies[1].name, "Slime");

    panel.reload();
    assert.equal(panel.confirmation, "");
  });
});

test("DatabaseEditorPanel：选择确认 / 重载确认 / 错误路径", () => {
  withGame((game) => {
    const panel = makePanel("enemy");
    panel.initializeVariables(false);

    game.$dataEnemies.push({
      id: 2,
      name: "Bat",
      params: [1, 2, 3, 4, 5, 6, 7, 8],
      exp: 1,
      gold: 1,
      actions: [],
      traits: [],
      dropItems: [],
    });

    panel.initializeVariables(true);
    assert.equal(panel.state.rows.length, 2);

    panel.draft.name = "Draft";
    panel.choose({ id: 2 });
    assert.equal(panel.pending.type, "select");
    panel.proceed();
    assert.equal(panel.state.selectedId, 2);

    panel.draft.name = "Draft2";
    panel.reload();
    assert.equal(panel.pending.type, "reload");
    panel.proceed();
    assert.equal(panel.state.selectedId, 2);

    panel.draft.exp = -1;
    panel.apply();
    assert.ok(panel.error.includes("invalid number"));

    panel.draft.exp = 1;
    panel.apply();
    assert.equal(panel.error, "");

    panel.proceed();
    assert.equal(panel.pending, null);
    assert.equal(panel.confirmation, "");
  });
});

test("DatabaseEditorPanel：职业曲线编辑", () => {
  withGame(() => {
    const panel = makePanel("class");
    panel.initializeVariables(false);

    assert.equal(panel.maxLevel, 4);
    panel.level = 3;
    assert.equal(panel.curveValue(0), 3);
    panel.setCurve(0, 99);
    assert.equal(panel.draft.params[0][3], 99);
    panel.setCurve(9, 1);
    panel.level = -1;
    panel.normalizeLevel();
    assert.equal(panel.level, 1);
    assert.equal(panel.curveValue(0), 1);

    panel.state.draft.params = null;
    assert.equal(panel.maxLevel, 99);
    assert.equal(panel.curveValue(0), 0);
    panel.setCurve(0, 1);
  });
});

test("DatabaseEditorPanel：敌人档案入口", () => {
  withGame(() => {
    const panel = makePanel("enemy");
    panel.initializeVariables(false);

    panel.openProfile();
    assert.equal(panel.profileOpen, true);
    assert.equal(panel.profile.id, 1);

    panel.state.selectedId = 99;
    panel.profileOpen = false;
    panel.openProfile();
    assert.equal(panel.profileOpen, false);

    panel.state = null;
    panel.openProfile();
    assert.equal(panel.profileOpen, false);
  });
});

test("DatabaseEditorPanel：初始化失败与外部数据变化", () => {
  const game = makeGame();
  Object.defineProperty(game, "$dataEnemies", {
    configurable: true,
    get() {
      throw new Error("database broken");
    },
  });
  const previousWindow = globalThis.window;
  globalThis.window = game;

  try {
    const panel = makePanel("enemy");
    panel.initializeVariables(false);
    assert.equal(panel.state, null);
    assert.ok(panel.error.includes("database broken"));

    panel.__externalDirty = true;
    panel.state = null;
    DatabaseEditorPanel.activated.call(panel);
    assert.equal(panel.__externalDirty, false);

    let unsubscribed = false;
    let touchUnsubscribed = false;
    panel.__unsubscribe = () => {
      unsubscribed = true;
    };
    panel.__touchUnsubscribe = () => {
      touchUnsubscribed = true;
    };
    DatabaseEditorPanel.beforeUnmount.call(panel);
    assert.equal(unsubscribed, true);
    assert.equal(touchUnsubscribed, true);
    assert.equal(panel.__unsubscribe, null);
    assert.equal(panel.__touchUnsubscribe, null);
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
  }
});

test("DatabaseEditorPanel.mounted：按面板自身宽度切换上下布局", () => {
  const original = globalThis.ResizeObserver;
  const observers = [];

  globalThis.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
      this.disconnected = false;
      observers.push(this);
    }

    observe() {}

    disconnect() {
      this.disconnected = true;
    }
  };

  try {
    const panel = makePanel("enemy");
    panel.$el = { clientWidth: 520 };
    DatabaseEditorPanel.mounted.call(panel);
    assert.equal(panel.narrowLayout, true);
    assert.equal(panel.layoutWidth, 520);
    assert.equal(panel.choiceColumns, 3);
    assert.equal(observers.length, 1);

    observers[0].callback([{ contentRect: { width: 960 } }]);
    assert.equal(panel.narrowLayout, false);
    assert.equal(panel.layoutWidth, 960);
    assert.equal(panel.choiceColumns, 1);

    observers[0].callback([{ contentRect: { width: 0 } }]);
    assert.equal(panel.narrowLayout, false);
    assert.equal(panel.layoutWidth, 0);
    assert.equal(panel.choiceColumns, 1);

    DatabaseEditorPanel.beforeUnmount.call(panel);
    assert.equal(observers[0].disconnected, true);
    assert.equal(panel.__layoutObserver, null);
  } finally {
    if (original === undefined) {
      delete globalThis.ResizeObserver;
    } else {
      globalThis.ResizeObserver = original;
    }
  }
});

test("DatabaseEditorPanel：窄布局多列网格按宽度分列并分行虚拟滚动", () => {
  withGame(() => {
    const panel = makePanel("enemy");
    const rows = Array.from({ length: 8 }, (_, index) => ({
      id: index + 1,
      name: `E${index + 1}`,
    }));

    panel.rowsOverride = rows;
    Object.defineProperty(panel, "rows", {
      configurable: true,
      get: () => rows,
    });
    Object.defineProperty(panel, "search", {
      configurable: true,
      writable: true,
      value: "",
    });

    // 宽布局固定单列，行高 48，不写死列表高度。
    assert.equal(panel.choiceColumns, 1);
    assert.equal(panel.choiceRowChunks.length, 8);
    assert.equal(panel.choiceRowChunks[0].rows.length, 1);
    assert.equal(panel.choiceRowHeight, 48);
    assert.deepEqual(panel.choiceListStyle, {
      "--database-editor-columns": "1",
    });

    // 520px 窄布局：3 列，8 条数据分成 3 行。
    panel.narrowLayout = true;
    panel.layoutWidth = 520;
    panel.touchUi = true;
    assert.equal(panel.choiceRowHeight, 48);
    assert.equal(panel.choiceListStyle.height, "144px");
    panel.touchUi = false;
    assert.equal(panel.choiceColumns, 3);
    assert.equal(panel.choiceRowChunks.length, 3);
    assert.equal(panel.choiceRowChunks[0].rows.length, 3);
    assert.equal(panel.choiceRowChunks[2].rows.length, 2);
    assert.equal(panel.choiceRowChunks[1].key, "row-4");
    assert.equal(panel.choiceRowHeight, 36);
    assert.deepEqual(panel.choiceListStyle, {
      "--database-editor-columns": "3",
      height: "108px",
    });

    // 超过 4 行时列表高度封顶，剩余条目在内部滚动。
    panel.layoutWidth = 300; // 2 列
    assert.equal(panel.choiceColumns, 2);
    assert.equal(panel.choiceListStyle.height, "144px");

    // 列数上限 4，极窄时退化为 1 列。
    panel.layoutWidth = 780;
    assert.equal(panel.choiceColumns, 4);
    panel.layoutWidth = 120;
    assert.equal(panel.choiceColumns, 1);
    panel.layoutWidth = 0;
    assert.equal(panel.choiceColumns, 1);

    // 筛选后仍然按行分块。
    panel.layoutWidth = 520;
    panel.search = "E7";
    assert.equal(panel.choiceRowChunks.length, 1);
    assert.equal(panel.choiceRowChunks[0].rows.length, 1);
    panel.search = "missing";
    assert.equal(panel.choiceRowChunks.length, 0);
    assert.equal(panel.choiceListStyle.height, "36px");
  });
});

test("CheatModal：数据库编辑器导航与动态面板映射", () => {
  assert.equal(
    CheatModal.computed.activePanelComponent.call({
      modelValue: "enemy-database-panel",
    }),
    "DatabaseEditorPanel",
  );
  assert.deepEqual(
    CheatModal.computed.activePanelProps.call({
      modelValue: "class-database-panel",
    }),
    { kind: "class" },
  );
  assert.equal(
    CheatModal.computed.activePanelComponent.call({
      modelValue: "general-panel",
    }),
    "GeneralPanel",
  );
  assert.deepEqual(
    CheatModal.computed.activePanelProps.call({ modelValue: "general-panel" }),
    {},
  );

  const nav = CheatModal.computed.navTreeItems.call({
    navTreeItems: [],
  });
  assert.ok(Array.isArray(nav));

  const database = nav.find((item) => item.id === "database");
  assert.ok(Array.isArray(database?.children));
  assert.ok(
    database.children.some((item) => item.component === "enemy-database-panel"),
  );
  assert.ok(
    database.children.some((item) => item.component === "skill-database-panel"),
  );
  assert.ok(
    database.children.some((item) => item.component === "class-database-panel"),
  );
});

test("DatabaseEditorPanel：覆盖项总览 / 单项重置 / 全部重置", () => {
  withGame((game) => {
    const panel = makePanel("enemy");
    panel.initializeVariables();

    DatabaseOverrides.apply("enemy", 1, { exp: 50 });
    assert.equal(panel.overrideEntries.length, 1);
    panel.openOverrides();
    assert.equal(panel.overridesOpen, true);

    panel.confirmResetOverride(panel.overrideEntries[0]);
    assert.equal(panel.confirmation.length > 0, true);
    panel.proceed();
    assert.equal(DatabaseOverrides.isEdited("enemy", 1), false);
    assert.equal(panel.overrideEntries.length, 0);

    DatabaseOverrides.apply("enemy", 1, { exp: 60 });
    DatabaseOverrides.apply("skill", 1, { description: "x" });
    panel.overridesVersion += 1;
    assert.equal(panel.overrideEntries.length, 2);
    assert.equal(
      panel.kindLabelFor("state"),
      t("databaseEditor.kindLabel.state"),
    );
    assert.equal(typeof panel.kindLabelFor("skill"), "string");

    panel.confirmResetAllOverrides();
    panel.proceed();
    assert.equal(DatabaseOverrides.hasChanges(), false);
    assert.equal(panel.overridesOpen, false);
    assert.equal(panel.status, t("databaseEditor.allOverridesReset"));
    assert.equal(game.$dataEnemies[1].exp, 10);
  });
});

test("DatabaseEditorPanel：草稿 JSON 导出 / 编辑校验 / 载入", async () => {
  let panel;

  withGame(() => {
    panel = makePanel("enemy");
    panel.initializeVariables({});

    panel.openDraftJson();
    assert.equal(panel.jsonDialogOpen, true);
    assert.match(panel.jsonText, /"name": "Slime"/);

    // 非对象 / 非法 JSON / 未知字段
    panel.jsonText = "[]";
    panel.applyDraftJson();
    assert.ok(panel.jsonError);

    panel.jsonText = "{bad";
    panel.applyDraftJson();
    assert.ok(panel.jsonError);

    panel.jsonText = JSON.stringify({ name: "New Slime", unknown: 1 });
    panel.applyDraftJson();
    assert.ok(panel.jsonError);
    assert.equal(panel.jsonDialogOpen, true);

    // 合法修改只写入草稿
    panel.jsonText = JSON.stringify({ name: "New Slime", exp: 99 });
    panel.applyDraftJson();
    assert.equal(panel.jsonError, "");
    assert.equal(panel.jsonDialogOpen, false);
    assert.equal(panel.state.draft.name, "New Slime");
    assert.equal(panel.state.draft.exp, 99);
    assert.equal(panel.hasDraftChanges, true);
    assert.equal(panel.status, t("databaseEditor.draftJsonLoaded"));

    panel.apply();
    assert.equal(panel.state.original.name, "New Slime");
    assert.ok(panel.overridesVersion >= 1);
  });

  // 复制在没有剪贴板环境时给出错误提示，有剪贴板时写入状态
  await panel.copyDraftJson();
  assert.ok(panel.jsonError);

  const originalDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      setAttribute() {},
      style: {},
      select() {},
    }),
    body: { appendChild() {}, removeChild() {} },
    execCommand: () => true,
  };

  try {
    await panel.copyDraftJson();
    assert.equal(panel.jsonError, "");
    assert.equal(panel.status, t("databaseEditor.jsonCopied"));
  } finally {
    if (originalDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = originalDocument;
    }
  }

  panel.closeDraftJson();
  assert.equal(panel.jsonText.length > 0, true);
  panel.openDraftJson.call({ draft: null });
});

test("DatabaseEditorPanel：状态数据库字段与提示文本页签", () => {
  withGame((game) => {
    game.$dataStates = [
      null,
      {
        id: 1,
        name: "Poison",
        iconIndex: 3,
        restriction: 0,
        priority: 50,
        removeAtBattleEnd: true,
        removeByDamage: false,
        removeByWalking: true,
        stepsToRemove: 10,
        maxTurns: 5,
        motion: 1,
        overlay: 2,
        removeByRestriction: false,
        message1: "a",
        message2: "b",
        message3: "c",
        message4: "d",
      },
    ];
    const panel = makePanel("state");
    panel.initializeVariables();

    assert.equal(panel.databaseKind, "state");
    assert.equal(panel.state.selectedId, 1);
    assert.equal(panel.state.draft.name, "Poison");
    assert.deepEqual(
      panel.tabs.map((tab) => tab.value),
      ["overview", "messages"],
    );
    assert.equal(panel.stateMessageFields.length, 4);
    assert.match(panel.stateMessageFields[0].label, /./);

    panel.state.draft.name = "Poisoned";
    panel.apply();
    assert.equal(game.$dataStates[1].name, "Poisoned");
    assert.equal(panel.state.edited, true);
  });
});
