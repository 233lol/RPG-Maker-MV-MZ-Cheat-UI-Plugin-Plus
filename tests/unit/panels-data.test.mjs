import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import { createItemDatabasePanel } from "../../cheat-engine/www/cheat/panels/ItemDatabasePanel.js";
import ItemSettingPanel from "../../cheat-engine/www/cheat/panels/ItemSettingPanel.js";
import WeaponSettingPanel from "../../cheat-engine/www/cheat/panels/WeaponSettingPanel.js";
import ArmorSettingPanel from "../../cheat-engine/www/cheat/panels/ArmorSettingPanel.js";
import SwitchSettingPanel from "../../cheat-engine/www/cheat/panels/SwitchSettingPanel.js";
import VariableSettingPanel from "../../cheat-engine/www/cheat/panels/VariableSettingPanel.js";
import StatsSettingPanel from "../../cheat-engine/www/cheat/panels/StatsSettingPanel.js";
import SkillSettingPanel from "../../cheat-engine/www/cheat/panels/SkillSettingPanel.js";
import HealthSettingPanel from "../../cheat-engine/www/cheat/panels/HealthSettingPanel.js";
import {
  GeneralCheat,
  BattleCheat,
} from "../../cheat-engine/www/cheat/js/CheatHelper.js";
import { ConfirmDialog } from "../../cheat-engine/www/cheat/js/DialogHelper.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { tablePanelMixin } from "../../cheat-engine/www/cheat/js/TablePanelMixin.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

globalThis.Game_Actor = class Game_Actor {};

function makePanel(definition, overrides = {}) {
  return {
    ...definition.methods,
    ...overrides,
  };
}

afterEach(() => {
  for (const name of [
    "$dataSystem",
    "$gameSwitches",
    "$gameVariables",
    "$gameParty",
    "$gamePlayer",
    "$gameTroop",
    "$gameMap",
    "$gameSystem",
    "$dataClasses",
    "$dataItems",
    "$dataWeapons",
    "$dataArmors",
    "$dataStates",
    "$dataActors",
    "$dataSkills",
    "$gameActors",
  ]) {
    delete globalThis[name];
  }

  Alert.handler = null;
  Alert.pending = [];
});

/* --------------------------------------------------------------- ItemDatabasePanel */

test("createItemDatabasePanel：工厂组件初始化数据并转换表格行", () => {
  const source = [
    { name: "Potion", description: "Heals 50 HP" },
    { name: "Ether", description: "Restores MP" },
  ];

  const Panel = createItemDatabasePanel({
    name: "ItemSettingPanel",
    stateKey: "item",
    getItems: () => source,
    descTitleKey: "items.desc",
  });

  const panel = makePanel(Panel, { items: [], stateKey: "" });
  const data = Panel.data.call(panel);

  assert.equal(Panel.name, "ItemSettingPanel");
  assert.equal(data.stateKey, "item");
  assert.equal(data.items.length, 0);
  const headers = Panel.computed.headers.call({});
  assert.equal(headers[0].key, "name");
  assert.equal(headers[1].key, "desc");
  assert.equal(typeof headers[0].title, "string");

  Panel.created.call(panel);
  assert.equal(panel.items, source);
  assert.deepEqual(panel.convertToTableData(source[0]), {
    name: "Potion",
    desc: "Heals 50 HP",
    price: 0,
    effects: "",
    params: "",
  });

  // 数据源为空 / undefined 时退回空数组
  const EmptyPanel = createItemDatabasePanel({
    name: "Empty",
    stateKey: "empty",
    getItems: () => undefined,
    descTitleKey: "items.desc",
  });
  const emptyPanel = makePanel(EmptyPanel, { items: [{}] });
  EmptyPanel.created.call(emptyPanel);
  assert.deepEqual(emptyPanel.items, []);
});

test("createItemDatabasePanel：价格 / 效果 / 参数摘要", () => {
  globalThis.$dataStates = [null, { name: "Poison" }];

  const Panel = createItemDatabasePanel({
    name: "ItemSettingPanel",
    stateKey: "item",
    getItems: () => [],
    descTitleKey: "items.desc",
  });
  const panel = makePanel(Panel, { items: [], stateKey: "" });

  const row = panel.convertToTableData({
    name: "Potion",
    description: "Test",
    price: 120,
    effects: [
      { code: 11, value1: 50 },
      { code: 21, dataId: 1 },
      { code: 31, value1: -2 },
      { code: 99 },
      { code: 22, dataId: 9 },
    ],
    params: [0, 10, 0, 5, 0, 0, 0, -1],
  });

  assert.equal(row.price, 120);
  assert.equal(row.effects, "HP +50 · State + Poison · Buff -2");
  assert.equal(row.params, "MMP +10 · DEF +5 · LUK -1");

  assert.deepEqual(
    panel.convertToTableData({ name: "Empty", effects: null, params: "bad" }),
    { name: "Empty", desc: undefined, price: 0, effects: "", params: "" },
  );

  const extraParams = [0, 0, 0, 0, 0, 0, 0, 0, 2];
  assert.equal(
    panel.convertToTableData({
      effects: [{ code: 22, dataId: 9 }],
      params: extraParams,
    }).effects,
    "State - #9",
  );
  assert.equal(
    panel.convertToTableData({ params: extraParams }).params,
    "P8 +2",
  );

  delete globalThis.$dataStates;
  assert.equal(
    panel.convertToTableData({ effects: [{ code: 21, dataId: 3 }] }).effects,
    "State + #3",
  );
  assert.equal(
    panel.convertToTableData({ effects: [{ code: 41 }] }).effects,
    "Special",
  );

  delete globalThis.$dataStates;
});

test("createItemDatabasePanel：render 把状态与表格属性转发给 ItemTableTab", () => {
  const items = [{ name: "Potion", description: "Heals 50 HP" }];
  const headers = [
    { title: "Name", key: "name" },
    { title: "Description", key: "desc" },
  ];
  const convertToTableData = (item) => ({
    name: item.name,
    desc: item.description,
  });

  const Panel = createItemDatabasePanel({
    name: "ItemSettingPanel",
    stateKey: "item",
    getItems: () => items,
    descTitleKey: "items.desc",
    titleKey: "items.title",
    icon: "mdi-bag-personal-outline",
  });

  const panel = {
    stateKey: "item",
    panelTitle: "Items",
    panelIcon: "mdi-bag-personal-outline",
    items,
    headers,
    convertToTableData,
    initialItemId: 5,
  };

  assert.equal(typeof Panel.data, "function");
  assert.equal(Panel.data.call({}).panelIcon, "mdi-bag-personal-outline");

  const vnode = Panel.render.call(panel);
  assert.equal(vnode.props.class, "panel-root ma-0 pa-0");
  assert.equal(vnode.props.flat, true);

  const table = vnode.children.default();
  assert.equal(table.type.name, "ItemTableTab");
  assert.deepEqual(table.props, {
    ref: "itemTable",
    stateKey: "item",
    panelTitle: "Items",
    panelIcon: "mdi-bag-personal-outline",
    items,
    headers,
    asTableData: convertToTableData,
    searchableAttrs: ["name", "desc"],
    initialItemId: 5,
  });
});

test("createItemDatabasePanel：activated / deactivated 转发给物品表格", () => {
  const Panel = createItemDatabasePanel({
    name: "ItemSettingPanel",
    stateKey: "item",
    getItems: () => [],
    descTitleKey: "items.desc",
  });

  const calls = [];
  const panel = makePanel(Panel, {
    $refs: {
      itemTable: {
        startLockSync() {
          calls.push("start");
        },
        stopLockSync() {
          calls.push("stop");
        },
        resumeGameDataRefresh() {
          calls.push("resume");
        },
        pauseGameDataRefresh() {
          calls.push("pause");
        },
      },
    },
  });

  Panel.activated.call(panel);
  Panel.deactivated.call(panel);

  assert.deepEqual(calls, ["start", "resume", "stop", "pause"]);

  // 子组件尚未挂载时不应抛错
  const emptyPanel = makePanel(Panel, { $refs: {} });
  assert.doesNotThrow(() => Panel.activated.call(emptyPanel));
  assert.doesNotThrow(() => Panel.deactivated.call(emptyPanel));
});

test("物品 / 武器 / 防具面板：各自读取对应的数据库", () => {
  globalThis.$dataItems = [{ name: "Potion", description: "Heals 50 HP" }];
  globalThis.$dataWeapons = [{ name: "Sword", description: "Sharp" }];
  globalThis.$dataArmors = [{ name: "Shield", description: "Tough" }];

  const cases = [
    [ItemSettingPanel, "item", "Potion", "Heals 50 HP"],
    [WeaponSettingPanel, "weapon", "Sword", "Sharp"],
    [ArmorSettingPanel, "armor", "Shield", "Tough"],
  ];

  for (const [Panel, stateKey, name, description] of cases) {
    const panel = makePanel(Panel, { items: [], stateKey: "" });
    const data = Panel.data.call(panel);

    assert.equal(Panel.name.endsWith("SettingPanel"), true);
    assert.equal(data.stateKey, stateKey);

    Panel.created.call(panel);

    assert.equal(panel.items.length, 1);
    assert.equal(panel.items[0].name, name);
    assert.deepEqual(panel.convertToTableData(panel.items[0]), {
      name,
      desc: description,
      price: 0,
      effects: "",
      params: "",
    });
  }
});

/* --------------------------------------------------------------- SwitchSettingPanel */

function makeSwitchPanel(overrides = {}) {
  return makePanel(SwitchSettingPanel, {
    search: "",
    excludeNameless: true,
    tableItems: [],
    filteredTableItems: [],
    ...overrides,
  });
}

test("SwitchSettingPanel：名字表 / 读写 / 归一化", () => {
  const panel = makeSwitchPanel();

  globalThis.$dataSystem = { switches: ["", "A", "B"] };
  assert.deepEqual(panel.getNames(), ["", "A", "B"]);

  globalThis.$dataSystem = { switches: "bad" };
  assert.deepEqual(panel.getNames(), []);

  const writes = [];
  globalThis.$gameSwitches = {
    value: (id) => id === 1,
    setValue: (id, value) => writes.push([id, value]),
  };

  assert.equal(panel.readValue(1), true);
  panel.writeValue(2, false);
  assert.deepEqual(writes, [[2, false]]);
  assert.equal(panel.normalizeValue("truthy"), true);
  assert.equal(panel.normalizeValue(0), false);
});

test("SwitchSettingPanel.filteredTableItems / allSwitchOn：搜索、隐藏无名项与全开判断", () => {
  const panel = makeSwitchPanel({
    tableItems: [
      { id: 0, name: "", value: false },
      { id: 1, name: "", value: true },
      { id: 2, name: "Door", value: true },
      { id: 3, name: "Door B", value: false },
    ],
  });

  assert.deepEqual(
    SwitchSettingPanel.computed.filteredTableItems.call(panel).map((i) => i.id),
    [2, 3],
  );

  panel.search = "Door";
  assert.deepEqual(
    SwitchSettingPanel.computed.filteredTableItems.call(panel).map((i) => i.id),
    [2, 3],
  );

  panel.excludeNameless = false;
  panel.search = "";
  assert.deepEqual(
    SwitchSettingPanel.computed.filteredTableItems.call(panel).map((i) => i.id),
    [1, 2, 3],
    "0 号占位始终不显示",
  );

  panel.filteredTableItems = [{ id: 2, value: true }];
  panel.allSwitchOn = true;
  assert.equal(SwitchSettingPanel.computed.allSwitchOn.call(panel), true);
  assert.equal(
    SwitchSettingPanel.computed.allSwitchIcon.call(panel),
    "mdi-toggle-switch-off",
  );

  panel.filteredTableItems = [
    { id: 2, value: true },
    { id: 3, value: false },
  ];
  panel.allSwitchOn = false;
  assert.equal(SwitchSettingPanel.computed.allSwitchOn.call(panel), false);
  assert.equal(
    SwitchSettingPanel.computed.allSwitchIcon.call(panel),
    "mdi-toggle-switch",
  );

  panel.filteredTableItems = [];
  assert.equal(SwitchSettingPanel.computed.allSwitchOn.call(panel), true);
});

test("SwitchSettingPanel.filteredTableItems：按锁定状态过滤", () => {
  const panel = makeSwitchPanel({
    lockFilter: "locked",
    excludeNameless: false,
    tableItems: [
      { id: 0, name: "", value: false, lockEnabled: true },
      { id: 1, name: "A", value: false, lockEnabled: true },
      { id: 2, name: "B", value: false, lockEnabled: false },
      { id: 3, name: "C", value: false, lockEnabled: 1 },
    ],
  });

  const ids = () =>
    SwitchSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id);

  assert.deepEqual(ids(), [1, 3], "已锁定：0 号占位仍然不显示");

  panel.lockFilter = "unlocked";
  assert.deepEqual(ids(), [2]);

  panel.lockFilter = "all";
  assert.deepEqual(ids(), [1, 2, 3]);

  // 旧配置 / 手工改坏的值按全部处理
  panel.lockFilter = "bad";
  assert.deepEqual(ids(), [1, 2, 3]);
});

test("SwitchSettingPanel.onItemChange：数据就绪时写回游戏并刷新显示", () => {
  const writes = [];
  let refreshed = 0;

  globalThis.$gameSwitches = {
    value: () => false,
    setValue: (id, value) => writes.push([id, value]),
  };

  const panel = makeSwitchPanel({
    afterValueChange() {
      refreshed++;
    },
  });

  panel.onItemChange({ id: 2, value: true });

  assert.deepEqual(writes, [[2, true]]);
  assert.equal(refreshed, 1);

  delete globalThis.$gameSwitches;
  panel.onItemChange({ id: 3, value: true });
  assert.equal(writes.length, 1, "数据未就绪时不写回");
});

test("SwitchSettingPanel.toggleAllSwitches：确认后批量写入并同步锁定值", async () => {
  const actions = [];
  const originalShow = ConfirmDialog.show;
  const originalClose = ConfirmDialog.close;

  ConfirmDialog.show = (options) => actions.push(options);
  ConfirmDialog.close = () => {};

  const values = new Map();
  globalThis.$gameSwitches = {
    value: (id) => values.get(id) ?? false,
    setValue: (id, value) => values.set(id, value),
  };

  const panel = makeSwitchPanel({
    filteredTableItems: [
      { id: 1, value: false, lockEnabled: true },
      { id: 2, value: false, lockEnabled: false },
    ],
    allSwitchOn: false,
    allSwitchIcon: "mdi-toggle-switch",
    writePersistedLocks() {
      this.writes = (this.writes || 0) + 1;
    },
    initializeVariables() {
      this.initialized = (this.initialized || 0) + 1;
    },
  });

  try {
    panel.toggleAllSwitches();

    assert.equal(actions.length, 1);
    assert.ok(actions[0].message.includes("\n"));
    assert.equal(actions[0].width, 450);

    await actions[0].actions[1].action();

    assert.equal(values.get(1), true);
    assert.equal(values.get(2), true);
    assert.equal(panel.filteredTableItems[0].value, true);
    assert.equal(panel.filteredTableItems[0].lockValue, true);
    assert.equal(panel.writes, 1);
    assert.equal(panel.initialized, 1);

    // 全部已开启时，确认框按钮改为关闭
    panel.allSwitchOn = true;
    panel.toggleAllSwitches();
    assert.equal(actions.length, 2);
    await actions[1].actions[1].action();
    assert.equal(values.get(1), false);
  } finally {
    ConfirmDialog.show = originalShow;
    ConfirmDialog.close = originalClose;
  }
});

/* ------------------------------------------------------------- VariableSettingPanel */

function makeVariablePanel(overrides = {}) {
  return makePanel(VariableSettingPanel, {
    search: "",
    excludeNameless: true,
    tableItems: [],
    jsonDialog: { show: false, id: 0, name: "", text: "", error: "" },
    ...overrides,
  });
}

test("VariableSettingPanel：名字表 / 读写 / 复杂值判断与预览", () => {
  const panel = makeVariablePanel();

  globalThis.$dataSystem = { variables: ["", "Gold", "Party"] };
  assert.deepEqual(panel.getNames(), ["", "Gold", "Party"]);

  globalThis.$dataSystem = { variables: null };
  assert.deepEqual(panel.getNames(), []);

  const writes = [];
  globalThis.$gameVariables = {
    value: (id) => `v${id}`,
    setValue: (id, value) => writes.push([id, value]),
  };

  assert.equal(panel.readValue(2), "v2");
  panel.writeValue(2, "x");
  assert.deepEqual(writes, [[2, "x"]]);

  assert.equal(panel.isComplexValue(null), false);
  assert.equal(panel.isComplexValue("x"), false);
  assert.equal(panel.isComplexValue([]), true);
  assert.equal(panel.isComplexValue({}), true);

  const object = { a: 1 };
  assert.equal(panel.markValueForDisplay(object), object);
  assert.equal(panel.markValueForDisplay(1), 1);

  assert.equal(panel.formatValuePreview({ a: 1 }), '{"a":1}');
  assert.equal(panel.formatValuePreview("x".repeat(100)).length, 80);
  assert.equal(panel.formatValuePreview("x".repeat(100)).endsWith("..."), true);
  assert.equal(panel.formatValuePreview(undefined), "undefined");

  const circular = {};
  circular.self = circular;
  assert.equal(panel.formatValuePreview(circular), "[object Object]");

  assert.equal(panel.formatValueForSearch({ A: 1 }), '{"a":1}');
  assert.equal(panel.formatValueForSearch("AbC"), "abc");
  assert.equal(panel.formatValueForSearch(circular), "[object object]");
});

test("VariableSettingPanel.filteredTableItems：没有搜索词时不序列化复杂值", () => {
  let calls = 0;
  const panel = makeVariablePanel({
    tableItems: [
      { id: 2, name: "Party", value: { members: ["A"] } },
      { id: 3, name: "Gold", value: 100 },
    ],
    formatValueForSearch(value) {
      calls++;
      return JSON.stringify(value);
    },
  });

  assert.deepEqual(
    VariableSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id),
    [2, 3],
  );
  assert.equal(calls, 0);

  panel.search = " party ";
  assert.deepEqual(
    VariableSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id),
    [2],
  );
  assert.equal(calls, 2);
});

test("VariableSettingPanel：数值类型筛选正数 / 负数 / 零", () => {
  const panel = makeVariablePanel({
    tableItems: [
      { id: 1, name: "A", value: 5 },
      { id: 2, name: "B", value: -2 },
      { id: 3, name: "C", value: 0 },
      { id: 4, name: "D", value: null },
      { id: 5, name: "E", value: "text" },
    ],
  });

  const ids = () =>
    VariableSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id);

  assert.deepEqual(ids(), [1, 2, 3, 4, 5]);

  panel.valueFilter = "positive";
  assert.deepEqual(ids(), [1]);

  panel.valueFilter = "negative";
  assert.deepEqual(ids(), [2]);

  panel.valueFilter = "zero";
  assert.deepEqual(ids(), [3, 4]);
});

test("VariableSettingPanel.filteredTableItems：按名称 / 值搜索并隐藏无名项", () => {
  const panel = makeVariablePanel({
    tableItems: [
      { id: 0, name: "", value: "" },
      { id: 1, name: "", value: "secret" },
      { id: 2, name: "Gold", value: 100 },
      { id: 3, name: "Party", value: { members: ["A"] } },
    ],
  });

  assert.deepEqual(
    VariableSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id),
    [2, 3],
  );

  panel.excludeNameless = false;
  assert.deepEqual(
    VariableSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id),
    [0, 1, 2, 3],
  );

  panel.search = "members";
  assert.deepEqual(
    VariableSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id),
    [3],
  );

  panel.search = "gold";
  assert.deepEqual(
    VariableSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id),
    [2],
  );
});

test("VariableSettingPanel.filteredTableItems：按锁定状态过滤", () => {
  const panel = makeVariablePanel({
    lockFilter: "locked",
    excludeNameless: false,
    tableItems: [
      { id: 0, name: "", value: "", lockEnabled: true },
      { id: 1, name: "A", value: 1, lockEnabled: true },
      { id: 2, name: "B", value: 2, lockEnabled: false },
      { id: 3, name: "C", value: 3, lockEnabled: 1 },
    ],
  });

  const ids = () =>
    VariableSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id);

  assert.deepEqual(ids(), [0, 1, 3], "变量面板按锁定时 0 号仍按名字规则显示");

  panel.lockFilter = "unlocked";
  assert.deepEqual(ids(), [2]);

  panel.lockFilter = "all";
  assert.deepEqual(ids(), [0, 1, 2, 3]);

  panel.lockFilter = "bad";
  assert.deepEqual(ids(), [0, 1, 2, 3]);
});

test("VariableSettingPanel.openJsonEditor / closeJsonEditor：对象格式化与异常兜底", () => {
  const panel = makeVariablePanel();
  const item = { id: 2, name: "Party", value: { members: [1, 2] } };

  panel.openJsonEditor(item);

  assert.equal(panel.jsonDialog.show, true);
  assert.equal(panel.jsonDialog.id, 2);
  assert.equal(panel.jsonDialog.name, "Party");
  assert.equal(panel.jsonDialog.text, JSON.stringify(item.value, null, 2));

  panel.openJsonEditor(null);
  assert.equal(panel.jsonDialog.id, 2, "空条目直接忽略");

  const circular = { a: 1 };
  circular.self = circular;
  panel.openJsonEditor({ id: 3, name: "Circular", value: circular });
  assert.equal(panel.jsonDialog.text, "[object Object]");

  panel.closeJsonEditor();
  assert.equal(panel.jsonDialog.show, false);
  assert.equal(panel.jsonDialog.error, "");
});

test("VariableSettingPanel.saveJsonEditor：合法 JSON 写回，非法 JSON 显示错误", () => {
  const writes = [];
  let refreshed = 0;

  globalThis.$gameVariables = {
    value: () => null,
    setValue: (id, value) => writes.push([id, value]),
  };

  const panel = makeVariablePanel({
    tableItems: [{ id: 2, name: "Party", value: null }],
    afterValueChange() {
      refreshed++;
    },
  });

  panel.jsonDialog = {
    show: true,
    id: 2,
    name: "Party",
    text: '{"members":[1,2]}',
    error: "",
  };

  panel.saveJsonEditor();

  assert.deepEqual(writes, [[2, { members: [1, 2] }]]);
  assert.equal(refreshed, 1);
  assert.equal(panel.jsonDialog.show, false);

  panel.jsonDialog = {
    show: true,
    id: 2,
    name: "Party",
    text: "{bad",
    error: "",
  };
  panel.saveJsonEditor();

  assert.equal(writes.length, 1, "非法 JSON 不应写回");
  assert.match(panel.jsonDialog.error, /JSON|格式/);
  assert.equal(panel.jsonDialog.show, true);
});

test("VariableSettingPanel.onItemChange：数字 / 字符串 / 复杂值分别处理", () => {
  const writes = [];
  let refreshed = 0;
  let opened = null;

  const values = { 1: 10, 2: "text", 3: { a: 1 } };
  globalThis.$gameVariables = {
    value: (id) => values[id],
    setValue: (id, value) => writes.push([id, value]),
  };

  const panel = makeVariablePanel({
    afterValueChange() {
      refreshed++;
    },
    openJsonEditor(item) {
      opened = item;
    },
  });

  const numberItem = { id: 1, value: 10 };
  panel.onItemChange(numberItem, "20");
  assert.deepEqual(writes, [[1, 20]]);
  assert.equal(refreshed, 1);

  numberItem.value = "not-number";
  panel.onItemChange(numberItem, "bad");
  assert.equal(writes.length, 1);
  assert.equal(numberItem.value, 10, "非法数字回滚显示");

  const stringItem = { id: 2, value: "text" };
  panel.onItemChange(stringItem, "new text");
  assert.deepEqual(writes, [
    [1, 20],
    [2, "new text"],
  ]);

  const complexItem = { id: 3, value: { a: 1 } };
  panel.onItemChange(complexItem, "ignored");
  assert.equal(opened, complexItem);
  assert.equal(writes.length, 2);

  delete globalThis.$gameVariables;
  panel.onItemChange({ id: 1, value: 10 }, "30");
  assert.equal(writes.length, 2, "数据未就绪时不写回");
});

test("VariableSettingPanel.filteredTableItems：收藏 / 监视过滤与三种排序", () => {
  const items = [
    { id: 1, name: "bravo", value: 10, favorite: false, lockEnabled: false },
    { id: 2, name: "alpha", value: 5, favorite: true, lockEnabled: false },
    { id: 3, name: "charlie", value: 0, favorite: true, lockEnabled: false },
    { id: 4, name: "delta", value: "x", favorite: false, lockEnabled: false },
  ];
  const panel = makeVariablePanel({
    tableItems: items,
    excludeNameless: false,
    lockFilter: "all",
    favoriteFilter: "all",
    watchFilter: false,
    sortMode: "id",
    isWatched: (_kind, id) => id === 4,
  });

  const ids = () =>
    VariableSettingPanel.computed.filteredTableItems
      .call(panel)
      .map((item) => item.id);

  assert.deepEqual(ids(), [1, 2, 3, 4]);

  panel.favoriteFilter = "favorite";
  assert.deepEqual(ids(), [2, 3]);

  panel.favoriteFilter = "other";
  assert.deepEqual(ids(), [1, 4]);

  panel.favoriteFilter = "all";
  panel.watchFilter = true;
  assert.deepEqual(ids(), [4]);

  panel.watchFilter = false;
  panel.sortMode = "name";
  assert.deepEqual(ids(), [2, 1, 3, 4]);

  panel.sortMode = "value";
  panel.tableItems = [
    { id: 1, name: "ten", value: 10 },
    { id: 2, name: "five", value: 5 },
    { id: 3, name: "zero", value: 0 },
  ];
  assert.deepEqual(ids(), [3, 2, 1]);

  panel.tableItems = [
    { id: 1, name: "b", value: "b" },
    { id: 2, name: "a", value: "a" },
  ];
  assert.deepEqual(ids(), [2, 1]);

  panel.tableItems = [
    { id: 1, name: "object", value: { a: 1 } },
    { id: 2, name: "string", value: "text" },
    { id: 3, name: "array", value: [] },
    { id: 4, name: "number", value: 2 },
    { id: 5, name: "empty", value: null },
    { id: 6, name: "boolean", value: true },
  ];
  panel.sortMode = "kind";
  const kinds = VariableSettingPanel.computed.filteredTableItems
    .call(panel)
    .map((item) => panel.valueKind(item.value));
  assert.deepEqual(kinds, [
    "array",
    "boolean",
    "empty",
    "number",
    "object",
    "string",
  ]);
});

test("VariableSettingPanel：值类型判断与日期转换", () => {
  const panel = makeVariablePanel();

  assert.equal(panel.valueKind(null), "empty");
  assert.equal(panel.valueKind(undefined), "empty");
  assert.equal(panel.valueKind(new Date()), "date");
  assert.equal(panel.valueKind([]), "array");
  assert.equal(panel.valueKind({}), "object");
  assert.equal(panel.valueKind(1), "number");
  assert.equal(panel.valueKind("x"), "string");
  assert.equal(panel.valueKind(true), "boolean");
  assert.equal(
    panel.valueKind(() => {}),
    "function",
  );
  assert.equal(panel.valueKind(Symbol("x")), "object");

  assert.equal(typeof panel.kindLabel(null), "string");
  assert.equal(panel.isBooleanValue(true), true);
  assert.equal(panel.isBooleanValue(1), false);

  assert.equal(panel.isDateValue(new Date()), true);
  assert.equal(panel.isDateValue("2024-01-01"), false);

  assert.equal(
    panel.toDateTimeLocal(new Date(2024, 0, 2, 3, 4)),
    "2024-01-02T03:04",
  );
  assert.equal(panel.toDateTimeLocal(new Date("invalid")), "");
  assert.equal(panel.toDateTimeLocal("2024-01-01"), "");
});

test("VariableSettingPanel：布尔 / 日期 / 条目修改写入游戏变量", () => {
  const writes = [];
  let refreshed = 0;
  const values = {
    1: false,
    2: new Date(2024, 0, 1, 10, 30),
    3: 7,
    4: { a: 1 },
  };
  globalThis.$gameVariables = {
    value: (id) => values[id],
    setValue: (id, value) => {
      writes.push([id, value]);
      values[id] = value;
    },
  };

  const panel = makeVariablePanel({
    tableItems: [{ id: 1, name: "Flag", value: false }],
    afterValueChange() {
      refreshed++;
    },
  });

  const flag = { id: 1, value: false };
  panel.onBooleanChange(flag, 1);
  assert.deepEqual(writes.at(-1), [1, true]);
  assert.equal(refreshed, 1);

  const dateItem = { id: 2, value: values[2] };
  panel.onDateChange(dateItem, "2024-05-06T07:08");
  assert.equal(writes.at(-1)[0], 2);
  assert.equal(writes.at(-1)[1] instanceof Date, true);

  dateItem.value = values[2];
  panel.onDateChange(dateItem, "not-a-date");
  assert.equal(writes.filter(([id]) => id === 2).length, 1);
  assert.equal(dateItem.value, values[2], "非法日期回滚显示");

  delete globalThis.$gameVariables;
  panel.onDateChange(dateItem, "2024-05-06T07:08");
  assert.equal(
    writes.filter(([id]) => id === 2).length,
    1,
    "数据未就绪时不写回",
  );
});

test("VariableSettingPanel：复杂对象树展开、路径写入与字段编辑", () => {
  const panel = makeVariablePanel({
    jsonDialog: {
      show: true,
      id: 9,
      name: "Party",
      mode: "fields",
      text: "",
      draft: null,
      error: "",
    },
  });

  const date = new Date(2024, 0, 2, 3, 4);
  const value = {
    first: 1,
    list: [2, { nested: "x" }],
    when: date,
    empty: null,
  };

  const rows = [];
  panel.collectTreeRows(value, [], rows, 0, new Set());

  const byPath = new Map(rows.map((row) => [row.path.join("."), row]));
  assert.equal(byPath.get("first").kind, "number");
  assert.equal(byPath.get("list.0").value, 2);
  assert.equal(byPath.get("list.1.nested").value, "x");
  assert.equal(byPath.get("when").kind, "string");
  assert.equal(byPath.get("when").value, "2024-01-02T03:04");
  assert.equal(byPath.get("empty").kind, "empty");
  assert.equal(byPath.get("empty").value, "");

  const circular = { name: "loop" };
  circular.self = circular;
  const circularRows = [];
  panel.collectTreeRows(circular, [], circularRows, 0, new Set());
  assert.deepEqual(
    circularRows.map((row) => row.path.join(".")),
    ["name"],
  );

  const limited = [];
  for (let index = 0; index < 300; index++) {
    limited.push({ path: [] });
  }
  panel.collectTreeRows({ a: 1 }, [], limited, 0, new Set());
  assert.equal(limited.length, 300);

  let deep = { leaf: true };
  for (let index = 0; index < 11; index++) {
    deep = { child: deep };
  }
  const deepRows = [];
  panel.collectTreeRows(deep, [], deepRows, 0, new Set());
  assert.ok(deepRows.length > 0);
  assert.ok(deepRows.every((row) => row.path.length <= 12));

  let tooDeep = { leaf: true };
  for (let index = 0; index < 15; index++) {
    tooDeep = { child: tooDeep };
  }
  const tooDeepRows = [];
  panel.collectTreeRows(tooDeep, [], tooDeepRows, 0, new Set());
  assert.deepEqual(tooDeepRows, []);

  const target = { a: { b: 1 }, list: [{ c: 2 }] };
  panel.setAtPath(target, ["a", "b"], 5);
  panel.setAtPath(target, ["list", "0", "c"], 6);
  panel.setAtPath(target, ["a", "b", "x"], 7);
  panel.setAtPath(target, ["missing", "x"], 8);
  panel.setAtPath(target, ["list", undefined], 9);
  assert.deepEqual(target, { a: { b: 5 }, list: [{ c: 6 }] });

  panel.jsonDialog.draft = { flag: false, count: 1, empty: null, text: "old" };
  panel.jsonDialog.text = "";

  panel.onTreeFieldChange({ path: ["flag"], kind: "boolean", value: false }, 1);
  panel.onTreeFieldChange({ path: ["count"], kind: "number", value: 1 }, "3");
  panel.onTreeFieldChange({ path: ["count"], kind: "number", value: 3 }, "bad");
  panel.onTreeFieldChange(
    { path: ["empty"], kind: "empty", value: null },
    "  ",
  );
  panel.onTreeFieldChange({ path: ["text"], kind: "string", value: "old" }, 5);

  assert.deepEqual(panel.jsonDialog.draft, {
    flag: true,
    count: 3,
    empty: null,
    text: "5",
  });
  assert.equal(
    panel.jsonDialog.text,
    JSON.stringify(panel.jsonDialog.draft, null, 2),
  );

  panel.onTreeFieldChange(
    { path: ["empty"], kind: "empty", value: null },
    "filled",
  );
  assert.equal(panel.jsonDialog.draft.empty, "filled");
});

test("VariableSettingPanel：JSON 对话框在字段 / 文本模式间切换", () => {
  const panel = makeVariablePanel();
  const watcher = VariableSettingPanel.watch["jsonDialog.mode"];

  panel.jsonDialog = {
    show: false,
    id: 1,
    name: "A",
    mode: "json",
    text: "",
    draft: { a: 1 },
    error: "old",
  };
  watcher.call(panel, "fields");
  assert.equal(panel.jsonDialog.error, "old", "关闭时不处理");

  panel.jsonDialog.show = true;
  panel.jsonDialog.mode = "json";
  panel.jsonDialog.draft = { a: 1 };
  watcher.call(panel, "json");
  assert.equal(panel.jsonDialog.text, JSON.stringify({ a: 1 }, null, 2));
  assert.equal(panel.jsonDialog.error, "");

  panel.jsonDialog.text = '{"b":2}';
  watcher.call(panel, "fields");
  assert.deepEqual(panel.jsonDialog.draft, { b: 2 });
  assert.equal(panel.jsonDialog.error, "");

  panel.jsonDialog.text = "{bad";
  watcher.call(panel, "fields");
  assert.match(panel.jsonDialog.error, /JSON|格式/);
  assert.equal(panel.jsonDialog.mode, "json", "解析失败退回文本模式");
});

test("VariableSettingPanel：生命周期与复杂值克隆兜底", () => {
  const focused = [];
  const cleared = [];
  const panel = makeVariablePanel({
    initialVariableId: 5,
    focusInitialId(id) {
      focused.push(id);
    },
    clearHighlight() {
      cleared.push(true);
    },
  });

  VariableSettingPanel.created.call(panel);
  VariableSettingPanel.mounted.call(panel);
  VariableSettingPanel.deactivated.call(panel);
  VariableSettingPanel.beforeUnmount.call(panel);

  assert.deepEqual(focused, [5, 5]);
  assert.equal(cleared.length, 2);

  const noFocus = makeVariablePanel();
  assert.doesNotThrow(() => VariableSettingPanel.created.call(noFocus));
  assert.doesNotThrow(() => VariableSettingPanel.mounted.call(noFocus));

  const circular = { a: 1 };
  circular.self = circular;
  assert.equal(panel.cloneComplexValue(circular), circular);

  const clone = panel.cloneComplexValue({ a: [1, 2] });
  assert.deepEqual(clone, { a: [1, 2] });
  assert.notEqual(clone, panel.cloneComplexValue({ a: [1, 2] }));
});

/* --------------------------------------------------------------- StatsSettingPanel */

function makeStatsPanel(overrides = {}) {
  return makePanel(StatsSettingPanel, {
    selectedTab: null,
    selectedSubTab: "attributes",
    paramNames: [],
    classOptions: [],
    actors: [],
    ...overrides,
  });
}

function makeActor(id = 1) {
  const actor = new globalThis.Game_Actor();

  actor._actorId = id;
  actor._name = `Actor ${id}`;
  actor._nickname = "";
  actor._profile = "";
  actor._classId = 1;
  actor.level = 5;
  actor._paramPlus = [1, 2, 3];
  actor.param = (paramId) => paramId * 10;
  actor.currentExp = () => 123;
  actor.paramBase = (paramId) => paramId * 5;
  actor.paramGrowth = (paramId) => paramId;
  actor.equips = () => [{ params: [1, 2, 3] }, null];
  actor.equipSlots = () => [1, 2];
  actor.currentClass = () => ({ name: "Hero" });
  actor.setName = (name) => {
    actor._name = name;
  };
  actor.setNickname = (nickname) => {
    actor._nickname = nickname;
  };
  actor.setProfile = (profile) => {
    actor._profile = profile;
  };
  actor.changeClass = (classId) => {
    actor._classId = classId;
  };
  actor.changeEquip = (slotId, equip) => {
    actor.lastEquip = { slotId, equip };
  };
  actor.states = () => [];
  actor.isStateAffected = () => false;
  actor.addState = (stateId) => {
    actor.lastAddedState = stateId;
  };
  actor.removeState = (stateId) => {
    actor.lastRemovedState = stateId;
  };
  actor.changeLevel = (level) => {
    actor.level = level;
  };
  actor.changeExp = (exp) => {
    actor.exp = exp;
  };
  actor.skills = () => [];
  actor.isLearnedSkill = () => false;
  actor.learnSkill = (skillId) => {
    actor.lastLearnedSkill = skillId;
  };
  actor.forgetSkill = (skillId) => {
    actor.lastForgottenSkill = skillId;
  };

  return actor;
}

test("StatsSettingPanel.extractActorData：读取等级 / 经验 / 参数", () => {
  const actor = makeActor(2);
  const data = StatsSettingPanel.methods.extractActorData.call(
    makeStatsPanel(),
    actor,
  );

  assert.equal(data._actor, actor);
  assert.equal(data.id, 2);
  assert.equal(data.name, "Actor 2");
  assert.equal(data.godMode, false);
  assert.equal(data.level, 5);
  assert.equal(data.exp, 123);
  assert.deepEqual(data.param, [0, 10, 20]);
});

test("StatsSettingPanel.initializeVariables：队伍未就绪时清空，就绪时保留当前标签", () => {
  const panel = makeStatsPanel({ selectedTab: 1 });

  panel.initializeVariables();
  assert.deepEqual(panel.paramNames, []);
  assert.deepEqual(panel.actors, []);

  const actor = makeActor(1);
  globalThis.$gamePlayer = {};
  globalThis.$gameParty = { members: () => [actor] };
  globalThis.$dataSystem = { terms: { params: ["MHP", "MMP"] } };

  panel.initializeVariables();

  assert.deepEqual(panel.paramNames, ["MHP", "MMP"]);
  assert.equal(panel.actors.length, 1);
  assert.equal(panel.selectedTab, 1);

  const other = makeActor(2);
  globalThis.$gameParty.members = () => [other];
  panel.initializeVariables();
  assert.equal(panel.selectedTab, 2, "当前角色不在队伍里时切到第一个角色");
});

test("StatsSettingPanel.onLevelChange / onExpChange：合法值写回，非法值只刷新", () => {
  const actor = makeActor();
  let refreshed = 0;
  const panel = makeStatsPanel({
    initializeVariables() {
      refreshed++;
    },
  });

  globalThis.$gamePlayer = {};
  globalThis.$gameParty = { members: () => [actor] };

  const item = { _actor: actor, level: 5, exp: 0 };

  panel.onLevelChange({ ...item, level: "8" });
  assert.equal(actor.level, 8);

  panel.onLevelChange({ ...item, level: "0" });
  panel.onLevelChange({ ...item, level: "bad" });
  panel.onLevelChange({ ...item, level: "" });
  panel.onLevelChange({ ...item, level: "   " });
  assert.equal(actor.level, 8);

  panel.onExpChange({ ...item, exp: "456" });
  assert.equal(actor.exp, 456);

  panel.onExpChange({ ...item, exp: "-1" });
  panel.onExpChange({ ...item, exp: "bad" });
  panel.onExpChange({ ...item, exp: "" });
  assert.equal(actor.exp, 456);
  assert.equal(refreshed, 9);
});

test("StatsSettingPanel.onParamChange：写入扣除基础值 / 装备 / 成长的追加值", () => {
  const actor = makeActor();
  let refreshed = 0;
  let actorRefreshed = 0;
  actor.refresh = () => {
    actorRefreshed++;
  };
  const panel = makeStatsPanel({
    initializeVariables() {
      refreshed++;
    },
  });

  globalThis.$gamePlayer = {};
  globalThis.$gameParty = { members: () => [actor] };

  const item = { _actor: actor, param: [0, 20, 0] };

  // newVal(20) - base(5) - equip(2) - growth(1) = 12
  panel.onParamChange(item, 1);
  assert.equal(actor._paramPlus[1], 12);

  item.param[1] = "bad";
  panel.onParamChange(item, 1);
  assert.equal(actor._paramPlus[1], 12);

  item.param[1] = "";
  panel.onParamChange(item, 1);
  assert.equal(actor._paramPlus[1], 12, "清空输入不应把能力值改成 0");

  // 有 +100% Buff 时输入 20，应反算出 (20 / 2 - 5 - 2 - 1) = 2。
  actor.paramBuffRate = () => 2;
  item.param[1] = 20;
  panel.onParamChange(item, 1);
  assert.equal(actor._paramPlus[1], 2);

  // VisuStella CoreEngine 的参数公式还会乘 paramRate、加 paramFlatBonus。
  actor.paramRate = () => 1.5;
  actor.paramFlatBonus = () => 4;
  actor.paramBuffRate = () => 1;
  item.param[1] = 28;
  panel.onParamChange(item, 1);
  assert.equal(actor._paramPlus[1], (28 - 4) / 1.5 - 5 - 2 - 1);

  // 已有 refresh() 的角色在写入 _paramPlus 后必须刷新参数缓存。
  assert.equal(actorRefreshed, 3);
  assert.equal(refreshed, 5);
});

test("StatsSettingPanel.onGodModeChange：切换无敌并刷新", () => {
  const actor = makeActor();
  const calls = [];
  const original = GeneralCheat.toggleGodMode;
  GeneralCheat.toggleGodMode = (value) => calls.push(value);

  const panel = makeStatsPanel({
    initializeVariables() {
      this.refreshed = true;
    },
  });

  try {
    panel.onGodModeChange({ _actor: actor });
  } finally {
    GeneralCheat.toggleGodMode = original;
  }

  assert.deepEqual(calls, [actor]);
  assert.equal(panel.refreshed, true);
});

test("StatsSettingPanel（全角色模式）：遍历数据库角色、标记队伍与技能", () => {
  const hero = makeActor(1);
  hero.skills = () => [{ id: 10, name: "Fire", iconIndex: 3 }];
  const npc = makeActor(2);

  globalThis.$dataActors = [
    null,
    { id: 1, name: "Hero" },
    { id: 2, name: "NPC" },
  ];
  globalThis.$dataClasses = [null, { id: 1, name: "Hero" }];
  globalThis.$dataSkills = [
    null,
    { id: 10, name: "Fire", iconIndex: 3 },
    { id: 11, name: "Ice", iconIndex: 4 },
  ];
  globalThis.$dataWeapons = [];
  globalThis.$dataArmors = [];
  globalThis.$dataStates = [];
  globalThis.$gameActors = {
    actor: (id) => (id === 1 ? hero : id === 2 ? npc : null),
  };
  globalThis.$gameParty = { members: () => [hero] };
  globalThis.$gamePlayer = {};
  globalThis.$dataSystem = { terms: { params: ["MHP", "MMP", "ATK"] } };

  const panel = makeStatsPanel({
    scope: "all",
    actorSearch: "",
    actorGroup: "all",
  });

  panel.initializeVariables();

  assert.deepEqual(
    panel.actors.map((actor) => [actor.id, actor.inParty]),
    [
      [1, true],
      [2, false],
    ],
  );
  assert.deepEqual(
    panel.actors[0].skills.map((skill) => skill.id),
    [10],
  );
  assert.deepEqual(
    panel.actors[1].availableSkillOptions.map((option) => option.value),
    [10, 11],
  );
  assert.equal(panel.selectedTab, 1);

  panel.actorSearch = "actor 2";
  assert.deepEqual(
    panel.filterActors(panel.actors).map((actor) => actor.id),
    [2],
  );

  panel.actorSearch = "";
  panel.actorGroup = "party";
  assert.deepEqual(
    panel.filterActors(panel.actors).map((actor) => actor.id),
    [1],
  );

  assert.equal(StatsSettingPanel.computed.panelStateId.call(panel), "actors");
});

test("StatsSettingPanel：面板状态保存 / 恢复 selectedTab 与 selectedSubTab", () => {
  const panel = makeStatsPanel({
    selectedTab: 3,
    selectedSubTab: "equipment",
  });

  assert.deepEqual(panel.getPanelStateSnapshot(), {
    selectedTab: 3,
    selectedSubTab: "equipment",
  });

  panel.applyPanelState({ selectedTab: 9, selectedSubTab: "states" });
  assert.equal(panel.selectedTab, 9);
  assert.equal(panel.selectedSubTab, "states");

  panel.applyPanelState({ selectedTab: 1, selectedSubTab: "unknown" });
  assert.equal(panel.selectedSubTab, "attributes");

  assert.equal(StatsSettingPanel.computed.panelStateId.call(panel), "stats");
});

/* --------------------------------------------------------------- SkillSettingPanel */

function makeSkillPanel(overrides = {}) {
  return makePanel(SkillSettingPanel, {
    selectedTab: null,
    allSkills: [],
    actors: [],
    ...overrides,
  });
}

test("SkillSettingPanel.extractSkillData / extractActorData：整理技能与角色数据", () => {
  const panel = makeSkillPanel();

  assert.deepEqual(
    panel.extractSkillData({
      id: 10,
      name: "Fire",
      description: "Burn",
      iconIndex: 3,
    }),
    {
      _skill: {
        id: 10,
        name: "Fire",
        description: "Burn",
        iconIndex: 3,
      },
      id: 10,
      name: "Fire",
      description: "Burn",
      iconIndex: 3,
    },
  );

  assert.deepEqual(
    panel.extractSkillData({ id: 11, name: undefined, description: undefined }),
    {
      _skill: { id: 11, name: undefined, description: undefined },
      id: 11,
      name: "",
      description: "",
      iconIndex: undefined,
    },
  );

  const actor = {
    _actorId: 2,
    _name: "Mage",
    level: 7,
    skills: () => [{ id: 1 }, null, { id: 2 }],
  };
  const data = panel.extractActorData(actor);

  assert.equal(data._actor, actor);
  assert.equal(data.id, 2);
  assert.equal(data.name, "Mage");
  assert.equal(data.level, 7);
  assert.deepEqual(data.learnedSkillIds, [1, 2]);
  assert.deepEqual(data.pagination, { page: 1, itemsPerPage: -2 });
});

test("SkillSettingPanel.getFilteredSkills：只学 / 搜索 / 缓存失效", () => {
  const panel = makeSkillPanel({
    allSkills: [
      { id: 1, name: "Fire", description: "Burn" },
      { id: 2, name: "Ice", description: "Freeze" },
      { id: 3, name: "Cure", description: "Heal" },
    ],
  });

  const actor = {
    id: 1,
    learnedSkillIds: [1, 3],
    skillFilter: "all",
    skillSearch: "",
  };

  const first = panel.getFilteredSkills(actor);
  assert.deepEqual(
    first.map((skill) => [skill.id, skill.isLearned]),
    [
      [1, true],
      [2, false],
      [3, true],
    ],
  );

  assert.equal(panel.getFilteredSkills(actor), first, "条件不变时复用结果");

  actor.skillFilter = "learned";
  assert.deepEqual(
    panel.getFilteredSkills(actor).map((skill) => skill.id),
    [1, 3],
  );

  actor.skillFilter = "available";
  assert.deepEqual(
    panel.getFilteredSkills(actor).map((skill) => skill.id),
    [2],
  );

  actor.skillFilter = "all";
  actor.skillSearch = "FIRE";
  assert.deepEqual(
    panel.getFilteredSkills(actor).map((skill) => skill.id),
    [1],
  );

  actor.skillSearch = "3";
  assert.deepEqual(
    panel.getFilteredSkills(actor).map((skill) => skill.id),
    [3],
  );

  actor.skillSearch = "freeze";
  assert.deepEqual(
    panel.getFilteredSkills(actor).map((skill) => skill.id),
    [2],
  );
});

test("SkillSettingPanel：分页与页码收敛", () => {
  const panel = makeSkillPanel({
    allSkills: Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      name: `Skill ${index + 1}`,
      description: "",
    })),
  });
  const actor = {
    id: 1,
    learnedSkillIds: [],
    skillFilter: "all",
    skillSearch: "",
    pagination: { page: 1, itemsPerPage: 5 },
  };

  assert.equal(panel.totalCountFor(actor), 12);
  assert.equal(panel.pageCountFor(actor), 3);

  panel.jumpToPage(actor, 2);
  assert.equal(actor.pagination.page, 2);

  actor.pagination.page = 99;
  panel.clampActorPage(actor);
  assert.equal(actor.pagination.page, 3);

  assert.doesNotThrow(() => panel.clampActorPage(null));
  assert.doesNotThrow(() => panel.clampActorPage({}));
});

test("SkillSettingPanel.getPagedSkills：排序后再切出当前页", () => {
  const panel = makeSkillPanel({
    allSkills: [
      { id: 1, name: "Cure", description: "" },
      { id: 2, name: "Fire", description: "" },
      { id: 3, name: "Ice", description: "" },
    ],
  });
  const actor = {
    id: 1,
    learnedSkillIds: [],
    skillFilter: "all",
    skillSearch: "",
    sortBy: [],
    pagination: { page: 1, itemsPerPage: 2 },
  };

  const firstPage = panel.getPagedSkills(actor);
  assert.equal(panel.getPagedSkills(actor), firstPage);
  assert.deepEqual(
    firstPage.map((skill) => skill.name),
    ["Cure", "Fire"],
  );

  panel.onActorSortChange(actor, [{ key: "name", order: "desc" }]);
  assert.equal(actor.pagination.page, 1);
  assert.deepEqual(
    panel.getPagedSkills(actor).map((skill) => skill.name),
    ["Ice", "Fire"],
  );
  assert.equal(
    SkillSettingPanel.computed.skillSortComparators
      .call(panel)
      .name("Fire", "Ice") < 0,
    true,
  );
});

test("SkillSettingPanel.addSkill / removeSkill：学会 / 遗忘后刷新已学列表", () => {
  const panel = makeSkillPanel({
    allSkills: [
      { id: 1, name: "Fire", description: "" },
      { id: 2, name: "Ice", description: "" },
    ],
  });

  globalThis.$gamePlayer = {};
  globalThis.$gameParty = { members: () => [] };

  const skills = [{ id: 1 }];
  const actorObject = {
    isLearnedSkill: (id) => id === 1,
    learnSkill: (id) => skills.push({ id }),
    forgetSkill: (id) => {
      const index = skills.findIndex((skill) => skill.id === id);
      if (index >= 0) {
        skills.splice(index, 1);
      }
    },
    skills: () => skills.slice(),
  };

  const actor = {
    _actor: actorObject,
    id: 1,
    learnedSkillIds: [1],
    pagination: { page: 1, itemsPerPage: 5 },
  };

  // 已学会时不重复学习
  panel.addSkill(actor, { _skill: { id: 1 } });
  assert.deepEqual(actor.learnedSkillIds, [1]);

  panel.addSkill(actor, { _skill: { id: 2 } });
  assert.deepEqual(actor.learnedSkillIds, [1, 2]);

  panel.removeSkill(actor, { _skill: { id: 1 } });
  assert.deepEqual(actor.learnedSkillIds, [2]);

  delete globalThis.$gamePlayer;
  panel.addSkill(actor, { _skill: { id: 3 } });
  assert.deepEqual(actor.learnedSkillIds, [2], "队伍未就绪时不学习");
});

test("SkillSettingPanel：面板状态保存 / 恢复每个角色的筛选与分页", () => {
  const panel = makeSkillPanel({
    selectedTab: 1,
    actors: [
      {
        id: 1,
        skillFilter: "all",
        skillSearch: "",
        pagination: { page: 1, itemsPerPage: 5 },
      },
      {
        id: 2,
        skillFilter: "learned",
        skillSearch: "ice",
        pagination: { page: 2, itemsPerPage: 10 },
      },
    ],
  });

  assert.deepEqual(panel.getPanelStateSnapshot(), {
    selectedTab: 1,
    paginationVersion: 2,
    actors: [
      {
        id: 1,
        skillFilter: "all",
        skillSearch: "",
        pagination: { page: 1, itemsPerPage: 5 },
      },
      {
        id: 2,
        skillFilter: "learned",
        skillSearch: "ice",
        pagination: { page: 2, itemsPerPage: 10 },
      },
    ],
  });

  panel.applyPanelState({
    selectedTab: 2,
    actors: [
      { id: 1, skillFilter: "learned", skillSearch: "fire" },
      { id: 2, pagination: { page: 3 } },
      { id: 99, skillFilter: "learned" },
    ],
  });

  assert.equal(panel.selectedTab, 2);
  assert.equal(panel.actors[0].skillFilter, "learned");
  assert.equal(panel.actors[0].skillSearch, "fire");
  assert.deepEqual(panel.actors[0].pagination, { page: 1, itemsPerPage: 5 });
  assert.deepEqual(panel.actors[1].pagination, { page: 3, itemsPerPage: 10 });

  panel.applyPanelState({ selectedTab: 2 });
  assert.deepEqual(panel.actors, [
    {
      id: 1,
      skillFilter: "learned",
      skillSearch: "fire",
      pagination: { page: 1, itemsPerPage: 5 },
    },
    {
      id: 2,
      skillFilter: "learned",
      skillSearch: "ice",
      pagination: { page: 3, itemsPerPage: 10 },
    },
  ]);
});

test("SkillSettingPanel：审查入口 / 无游戏 / 计算属性", async () => {
  const panel = makeSkillPanel({
    review: {
      show: false,
      skillName: "",
      skill: null,
      rows: [],
      scanning: false,
      stop: false,
      progress: 0,
      total: 0,
      error: "",
    },
    reviewDb: null,
  });
  const originalWindow = globalThis.window;

  try {
    delete globalThis.window;
    panel.openSkillReview(null, { _skill: { id: 1, name: "Fire" } });
    assert.equal(panel.review.show, true);
    assert.equal(panel.review.error, t("skill.reviewNoGame"));

    globalThis.window = {};
    panel.openSkillReview(null, { _skill: { id: 1, name: "Fire" } });
    assert.deepEqual(panel.review.rows, []);

    assert.equal(
      SkillSettingPanel.computed.reviewHeaders.call(panel).length,
      4,
    );
    assert.equal(
      SkillSettingPanel.computed.filterOptions.call(panel).length,
      3,
    );
    assert.equal(
      SkillSettingPanel.computed.itemsPerPageOptions.call(panel).length > 0,
      true,
    );

    await panel.scanReviewAllMaps();
    panel.reviewDb = {};
    panel.review.skill = null;
    await panel.scanReviewAllMaps();
    panel.review.skill = { id: 1, name: "Fire" };
    panel.review.scanning = true;
    await panel.scanReviewAllMaps();

    panel.openSkillReview(null, null);
    panel.reviewDb = null;
    assert.deepEqual(panel.scanReviewInDatabase({ id: 1, name: "Fire" }), []);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("SkillSettingPanel：技能引用审查格式化", () => {
  const panel = makeSkillPanel();
  const game = {
    $gameSwitches: { value: (id) => id === 1 },
    $gameVariables: { value: () => 3 },
    $gameSelfSwitches: { value: () => true },
  };

  const originalWindow = globalThis.window;
  globalThis.window = game;

  try {
    assert.equal(panel.reviewKindLabel("learn"), t("skill.reviewKindLearn"));
    assert.equal(panel.reviewKindLabel("forget"), t("skill.reviewKindForget"));
    assert.equal(panel.reviewKindLabel("other"), t("skill.reviewKindName"));

    assert.match(
      panel.reviewLocation({
        source: "common",
        eventId: 2,
        eventName: "Tutorial",
      }),
      /Tutorial/,
    );
    assert.match(
      panel.reviewLocation({
        source: "battle",
        eventId: 3,
        eventName: "Boss",
        page: 1,
      }),
      /Boss/,
    );
    assert.match(
      panel.reviewLocation({
        source: "map",
        mapId: 1,
        eventId: 4,
        eventName: "Chest",
        page: 2,
      }),
      /Chest/,
    );

    assert.equal(panel.reviewConditions([]), "—");
    assert.equal(
      panel.reviewConditions([
        { type: "switch", label: "Door", value: true },
        { type: "variable", label: "Counter", value: 3 },
      ]),
      "Door: ON · Counter: 3",
    );

    panel.review = {
      show: true,
      skillName: "Fire",
      skill: { id: 1, name: "Fire" },
      rows: [],
      scanning: false,
      stop: false,
      progress: 0,
      total: 0,
      error: "",
    };
    panel.closeReview();
    assert.equal(panel.review.show, false);
    assert.equal(panel.review.stop, true);

    panel.review = { show: true, stop: false };
    SkillSettingPanel.deactivated.call(panel);
    assert.equal(panel.review.show, false);
    assert.equal(panel.review.stop, true);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("SkillSettingPanel：扫描当前数据库 / 全部地图", async () => {
  const panel = makeSkillPanel();
  const game = {
    $dataSystem: { switches: [null, "S"], variables: [null, "V"] },
    $gameSwitches: { value: () => false },
    $gameVariables: { value: () => 0 },
    $gameSelfSwitches: { value: () => false },
  };
  const originalWindow = globalThis.window;
  globalThis.window = game;

  try {
    const event = {
      id: 1,
      name: "Chest",
      pages: [{ conditions: {}, list: [{ code: 318, parameters: [1, 0, 9] }] }],
    };
    panel.reviewDb = {
      getCurrentMapId: () => 1,
      getMapEvents: () => [event],
      getAllCommonEvents: () => [],
      getAllBattleTroops: () => [],
    };
    assert.equal(panel.scanReviewInDatabase({ id: 9, name: "Fire" }).length, 1);

    panel.review = {
      show: true,
      skillName: "Fire",
      skill: { id: 9, name: "Fire" },
      rows: [],
      scanning: false,
      stop: false,
      progress: 0,
      total: 0,
      error: "",
    };
    panel.reviewDb = {
      getAllMapInfos: () => [
        { id: 1, name: "A" },
        { id: 2, name: "B" },
      ],
      isMapLoaded: (id) => id === 1,
      loadMap: async () => true,
      getMapEvents: (id) =>
        id === 2
          ? [
              {
                id: 2,
                name: "B chest",
                pages: [
                  {
                    conditions: {},
                    list: [{ code: 318, parameters: [1, 0, 9] }],
                  },
                ],
              },
            ]
          : [],
    };

    await panel.scanReviewAllMaps();

    assert.equal(panel.review.scanning, false);
    assert.equal(panel.review.progress, 2);
    assert.equal(panel.review.rows.length, 1);

    panel.review.rows = [];
    panel.review.progress = 0;
    let loads = 0;
    panel.reviewDb = {
      getAllMapInfos: () => [
        { id: 1, name: "A" },
        { id: 2, name: "B" },
      ],
      isMapLoaded: () => false,
      loadMap: async () => {
        loads += 1;
        panel.review.stop = true;
        return true;
      },
      getMapEvents: () => [],
    };

    await panel.scanReviewAllMaps();
    assert.equal(loads, 1);
    assert.equal(panel.review.progress, 1);
    assert.equal(panel.review.stop, false);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("SkillSettingPanel.initializeVariables：过滤空技能并保留已有筛选状态", () => {
  const existing = {
    id: 1,
    skillFilter: "learned",
    skillSearch: "fire",
    pagination: { page: 2, itemsPerPage: 10 },
  };
  const panel = makeSkillPanel({ selectedTab: 1, actors: [existing] });

  const actor = {
    _actorId: 1,
    _name: "Mage",
    level: 3,
    skills: () => [{ id: 1 }],
  };

  globalThis.$gamePlayer = {};
  globalThis.$gameParty = { members: () => [actor] };
  globalThis.$dataSkills = [
    { id: 1, name: "Fire", description: "" },
    null,
    { id: 2, name: "", description: "" },
  ];

  try {
    panel.initializeVariables();
  } finally {
    delete globalThis.$dataSkills;
  }

  assert.equal(panel.allSkills.length, 1);
  assert.equal(panel.actors.length, 1);
  assert.equal(panel.actors[0].skillFilter, "learned");
  assert.equal(panel.actors[0].skillSearch, "fire");
  assert.deepEqual(panel.actors[0].pagination, {
    page: 2,
    itemsPerPage: 10,
  });

  delete globalThis.$gamePlayer;
  panel.initializeVariables();
  assert.deepEqual(panel.allSkills, []);
  assert.deepEqual(panel.actors, []);
});

/* -------------------------------------------------------------- HealthSettingPanel */

test("HealthSettingPanel.initializeVariables：队伍未就绪时清空并同步开关", () => {
  const panel = makePanel(HealthSettingPanel);

  panel.initializeVariables();
  assert.deepEqual(panel.enemy, []);
  assert.deepEqual(panel.party, []);
  assert.equal(panel.disableRandomEncounter, false);

  const enemy = { id: 1 };
  const member = { id: 2 };
  globalThis.$gamePlayer = {};
  globalThis.$gameParty = { members: () => [member] };
  globalThis.$gameTroop = { members: () => [enemy] };
  BattleCheat.disableRandomEncounter = true;

  try {
    panel.initializeVariables();
  } finally {
    BattleCheat.disableRandomEncounter = false;
  }

  assert.deepEqual(panel.enemy, [enemy]);
  assert.deepEqual(panel.party, [member]);
  assert.equal(panel.disableRandomEncounter, true);
});

test("HealthSettingPanel：我方状态列表与增删状态", () => {
  const calls = [];
  const activeStates = [{ id: 1, name: "Poison", iconIndex: 0 }];
  const member = {
    actorId: () => 3,
    name: () => "Alice",
    states: () => activeStates,
    isStateAffected: (id) => activeStates.some((state) => state.id === id),
    addState(id) {
      calls.push(["add", id]);
      activeStates.push({ id, name: "Sleep", iconIndex: 0 });
    },
    removeState(id) {
      calls.push(["remove", id]);
      const index = activeStates.findIndex((state) => state.id === id);
      if (index >= 0) activeStates.splice(index, 1);
    },
  };

  globalThis.$gamePlayer = {};
  globalThis.$gameParty = { members: () => [member] };
  globalThis.$gameTroop = { members: () => [] };
  globalThis.$dataStates = [
    null,
    { id: 1, name: "Poison" },
    { id: 2, name: "Sleep" },
  ];

  const panel = makePanel(HealthSettingPanel);

  panel.initializeVariables();
  assert.equal(panel.partyStateRows.length, 1);
  assert.equal(panel.partyStateRows[0].name, "Alice");
  assert.deepEqual(
    panel.partyStateRows[0].activeStates.map((state) => state.id),
    [1],
  );
  assert.deepEqual(
    panel.partyStateRows[0].availableStateOptions.map((state) => state.value),
    [2],
  );

  panel.partyStateRows[0].stateToAdd = 2;
  panel.addPartyState(panel.partyStateRows[0]);
  assert.deepEqual(calls, [["add", 2]]);
  assert.deepEqual(
    panel.partyStateRows[0].activeStates.map((state) => state.id),
    [1, 2],
  );

  panel.removePartyState(panel.partyStateRows[0], 1);
  assert.deepEqual(calls, [
    ["add", 2],
    ["remove", 1],
  ]);
  assert.deepEqual(
    panel.partyStateRows[0].activeStates.map((state) => state.id),
    [2],
  );
});

test("HealthSettingPanel：敌方 / 我方能力增减益读写与清除", () => {
  const makeBattler = (name) => {
    const battler = {
      _buffs: [0, 0, 0, 0, 0, 0, 0, 0],
      _buffTurns: [0, 0, 0, 0, 0, 0, 0, 0],
      refreshed: 0,
      name: () => name,
      paramBuffRate(id) {
        return [0.5, 0.75, 1, 1.25, 1.5][this._buffs[id] + 2];
      },
      refresh() {
        this.refreshed++;
      },
    };

    return battler;
  };
  const enemy = makeBattler("Slime");
  const ally = makeBattler("Alice");

  globalThis.$gamePlayer = {};
  globalThis.$gameParty = { members: () => [ally] };
  globalThis.$gameTroop = { members: () => [enemy] };
  globalThis.$dataSystem = { terms: { params: ["MHP", "MMP", "ATK"] } };
  globalThis.$dataStates = [];

  const panel = makePanel(HealthSettingPanel);
  let refreshes = 0;
  panel.initializeVariables = () => {
    refreshes++;
  };

  const enemyRow = panel.buildStateRows([enemy], "enemy", [])[0];
  const partyRow = panel.buildStateRows([ally], "party", [])[0];
  assert.equal(enemyRow.buffs.length, 8);
  assert.equal(enemyRow.buffs[2].name, "ATK");
  assert.equal(partyRow.buffs.length, 8);
  assert.equal(partyRow.buffs[1].name, "MMP");
  assert.deepEqual(
    HealthSettingPanel.computed.buffLevelOptions
      .call(panel)
      .map((option) => option.value),
    [-2, -1, 0, 1, 2],
  );

  panel.onBuffLevelChange(enemyRow, enemyRow.buffs[2], 2);
  assert.equal(enemy._buffs[2], 2);
  assert.equal(enemy._buffTurns[2], 1);

  const turnsBuff = { id: 2, level: 2, turns: "3" };
  panel.onBuffTurnsChange(enemyRow, turnsBuff);
  assert.equal(enemy._buffTurns[2], 3);

  turnsBuff.turns = "";
  panel.onBuffTurnsChange(enemyRow, turnsBuff);
  assert.equal(enemy._buffTurns[2], 1);

  panel.onBuffTurnsChange(enemyRow, { id: 2, level: 0, turns: "9" });
  assert.equal(enemy._buffTurns[2], 1);

  panel.onBuffLevelChange(partyRow, partyRow.buffs[0], -1);
  assert.equal(ally._buffs[0], -1);

  panel.onBuffTurnsChange(partyRow, { id: 0, level: 0, turns: "5" });
  assert.equal(ally._buffTurns[0], 1);

  panel.onBuffLevelChange({ _member: null }, partyRow.buffs[0], 1);
  assert.equal(ally._buffs[0], -1);
  panel.onBuffTurnsChange({ _member: null }, { id: 0, level: 1, turns: "5" });
  assert.equal(ally._buffTurns[0], 1);

  panel.enemyStateRows = [enemyRow];
  panel.partyStateRows = [partyRow];
  panel.clearEnemyBuffs();
  assert.equal(enemy._buffs[2], 0);
  assert.equal(enemy._buffTurns[2], 0);
  panel.clearPartyBuffs();
  assert.equal(ally._buffs[0], 0);
  assert.equal(ally._buffTurns[0], 0);
  panel.clearRowBuffs(null);
  assert.ok(refreshes >= 7);

  delete globalThis.$gamePlayer;
  panel.onBuffLevelChange(enemyRow, enemyRow.buffs[2], 1);
  panel.onBuffTurnsChange(enemyRow, turnsBuff);
  panel.clearEnemyBuffs();
  assert.equal(enemy._buffs[2], 0);
});

test("HealthSettingPanel：按百分比设置 HP 按钮转调并记住比例", () => {
  const calls = [];
  const originals = {
    changeAllEnemyHealthPercent: BattleCheat.changeAllEnemyHealthPercent,
    changeAllPartyHealthPercent: BattleCheat.changeAllPartyHealthPercent,
  };
  BattleCheat.changeAllEnemyHealthPercent = (percent) => {
    calls.push(["enemy", percent]);
    return percent !== 999;
  };
  BattleCheat.changeAllPartyHealthPercent = (percent) => {
    calls.push(["party", percent]);
    return true;
  };
  const panel = makePanel(HealthSettingPanel, {
    initializeVariables() {
      this.refreshed = (this.refreshed || 0) + 1;
    },
  });

  try {
    panel.changeAllEnemyHealthPercent(25);
    assert.equal(panel.enemyHpPercent, 25);
    assert.equal(panel.refreshed, 1);

    panel.changeAllEnemyHealthPercent(150);
    assert.equal(panel.enemyHpPercent, 100);

    panel.changeAllEnemyHealthPercent(999);
    assert.equal(panel.enemyHpPercent, 100, "失败时保持不变");

    panel.changeAllPartyHealthPercent(75);
    assert.equal(panel.partyHpPercent, 75);
    assert.equal(panel.refreshed, 3);
    assert.deepEqual(
      HealthSettingPanel.computed.hpPercentPresets.call(panel),
      [25, 50, 75],
    );
  } finally {
    Object.assign(BattleCheat, originals);
  }

  assert.deepEqual(calls, [
    ["enemy", 25],
    ["enemy", 150],
    ["enemy", 999],
    ["party", 75],
  ]);
});

test("HealthSettingPanel.onDetailChange：只写回有效 HP / MP / TP 并刷新", () => {
  const calls = [];
  const member = {
    setHp: (hp) => calls.push(["hp", hp]),
    setMp: (mp) => calls.push(["mp", mp]),
    setTp: (tp) => calls.push(["tp", tp]),
  };

  const panel = makePanel(HealthSettingPanel, {
    initializeVariables() {
      this.refreshed = true;
    },
  });

  panel.onDetailChange([
    {
      _member: member,
      hp: { hp: "50" },
      mp: { mp: "20" },
      tp: { tp: "30" },
    },
    { _member: null, hp: { hp: 1 }, mp: { mp: 1 }, tp: { tp: 1 } },
    {
      _member: member,
      hp: { hp: "bad" },
      mp: { mp: "bad" },
      tp: { tp: "bad" },
    },
    {
      _member: member,
      hp: { hp: "" },
      mp: { mp: "   " },
      tp: { tp: null },
    },
  ]);

  assert.deepEqual(calls, [
    ["hp", 50],
    ["mp", 20],
    ["tp", 30],
  ]);
  assert.equal(panel.refreshed, true);

  panel.refreshed = false;
  panel.onDetailChange("not-array");
  assert.equal(panel.refreshed, false);
});

test("HealthSettingPanel：按钮方法转调 BattleCheat 并刷新", () => {
  const calls = [];
  const originals = {};

  for (const name of [
    "recoverAllEnemy",
    "recoverAllParty",
    "fillTpAllEnemy",
    "fillTpAllParty",
    "changeAllEnemyHealth",
    "changeAllPartyHealth",
    "encounterBattle",
    "victory",
    "defeat",
    "escape",
    "abort",
    "toggleDisableRandomEncounter",
  ]) {
    originals[name] = BattleCheat[name];
    BattleCheat[name] = (...args) => calls.push([name, ...args]);
  }

  const panel = makePanel(HealthSettingPanel, {
    initializeVariables() {
      this.refreshed = (this.refreshed || 0) + 1;
    },
  });

  try {
    panel.recoverAllEnemy();
    panel.recoverAllParty();
    panel.fillTpAllEnemy();
    panel.fillTpAllParty();
    panel.changeAllEnemyHealth(1);
    panel.changeAllPartyHealth(2);
    panel.encounterBattle();
    panel.victory();
    panel.defeat();
    panel.escape();
    panel.abort();
    panel.onDisableRandomEncounterChange();
  } finally {
    Object.assign(BattleCheat, originals);
  }

  assert.deepEqual(calls, [
    ["recoverAllEnemy"],
    ["recoverAllParty"],
    ["fillTpAllEnemy"],
    ["fillTpAllParty"],
    ["changeAllEnemyHealth", 1],
    ["changeAllPartyHealth", 2],
    ["encounterBattle"],
    ["victory"],
    ["defeat"],
    ["escape"],
    ["abort"],
    ["toggleDisableRandomEncounter"],
  ]);
  assert.equal(panel.refreshed, 7);
});

test("设置类面板 data / created / panelStateId 默认值", () => {
  const switches = SwitchSettingPanel.data.call({});
  assert.equal(switches.lockKind, "switch");
  assert.deepEqual(
    SwitchSettingPanel.computed.tableHeaders
      .call(switches)
      .map((header) => header.key),
    ["name", "value", "watch", "favorite", "lock"],
  );
  assert.equal(SwitchSettingPanel.computed.panelStateId.call({}), "switches");
  assert.deepEqual(
    SwitchSettingPanel.computed.switchNames.call({ names: ["a", "b"] }),
    ["a", "b"],
  );

  const variables = VariableSettingPanel.data.call({});
  assert.equal(variables.lockKind, "variable");
  assert.deepEqual(
    VariableSettingPanel.computed.tableHeaders
      .call(variables)
      .map((header) => header.key),
    ["name", "kind", "value", "watch", "favorite", "lock"],
  );
  assert.deepEqual(variables.jsonDialog, {
    show: false,
    id: 0,
    name: "",
    mode: "fields",
    text: "",
    draft: null,
    error: "",
  });
  assert.equal(
    VariableSettingPanel.computed.panelStateId.call({}),
    "variables",
  );
  assert.deepEqual(
    VariableSettingPanel.computed.variableNames.call({ names: ["x"] }),
    ["x"],
  );

  const skills = SkillSettingPanel.data.call({});
  assert.equal(skills.selectedTab, null);
  assert.deepEqual(skills.actors, []);
  assert.deepEqual(skills.allSkills, []);
  assert.deepEqual(
    SkillSettingPanel.computed.skillHeaders
      .call(skills)
      .map((header) => header.key),
    ["isLearned", "name", "description", "actions"],
  );
  assert.ok(
    Array.isArray(
      tablePanelMixin.computed.itemsPerPageOptions.call({
        search: "",
        pagination: { page: 1, itemsPerPage: 5 },
      }),
    ),
  );
  assert.equal(SkillSettingPanel.computed.panelStateId.call({}), "skills");

  let skillInitialized = 0;
  SkillSettingPanel.created.call({
    initializeVariables() {
      skillInitialized++;
    },
  });
  assert.equal(skillInitialized, 1);

  const stats = StatsSettingPanel.data.call({});
  assert.deepEqual(stats, {
    selectedTab: null,
    selectedSubTab: "attributes",
    actorSearch: "",
    actorGroup: "all",
    paramNames: [],
    classOptions: [],
    actors: [],
    profileOpen: false,
    profile: null,
    highlightStat: "",
    keepLevel: true,
    onlyUsableSkills: false,
  });
  assert.equal(StatsSettingPanel.computed.panelStateId.call({}), "stats");

  let statsInitialized = 0;
  StatsSettingPanel.created.call({
    initializeVariables() {
      statsInitialized++;
    },
  });
  assert.equal(statsInitialized, 1);
});

test("StatsSettingPanel 非法职业 / 状态输入不写游戏数据", () => {
  const actor = {
    setName() {},
    setNickname() {},
    setProfile() {},
    changeClass() {},
    addState() {},
    removeState() {},
    forceChangeEquip() {},
  };

  globalThis.$gamePlayer = {};
  globalThis.$gameParty = { members: () => [actor] };
  globalThis.$dataClasses = [null, { id: 1, name: "Hero" }];
  globalThis.$dataStates = [null, { id: 1, name: "Poison" }];

  let refreshed = 0;
  const panel = {
    ...StatsSettingPanel.methods,
    initializeVariables() {
      refreshed++;
    },
  };

  const item = { _actor: actor, classId: 1 };

  // 与当前职业相同 / 非法 id / 数据库中不存在的职业：只刷新
  panel.onClassChange(item, 1);
  panel.onClassChange(item, 0);
  panel.onClassChange(item, 99);
  assert.equal(refreshed, 3);

  // 非法状态 id / 数据库中不存在的状态：不处理
  panel.onAddState({ _actor: actor, stateToAdd: 0 });
  panel.onAddState({ _actor: actor, stateToAdd: 99 });
  panel.onRemoveState({ _actor: actor }, 0);
  assert.equal(refreshed, 3);
});
