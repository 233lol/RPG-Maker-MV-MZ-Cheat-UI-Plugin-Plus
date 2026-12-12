import test from "node:test";
import assert from "node:assert/strict";

import {
  WatchService,
  WATCH_OVERLAY_DEFAULTS,
  normalizeWatchEntries,
  normalizeWatchOverlaySettings,
  readWatchRows,
  subscribeWatchList,
  subscribeWatchOverlay,
  toggleWatchEntry,
  watchEntryKey,
  watchKey,
} from "../../cheat-engine/www/cheat/js/WatchService.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

test("watchKey：只接受开关 / 变量和正整数 ID", () => {
  assert.equal(watchKey("switch", 3), "switch:3");
  assert.equal(watchKey("VARIABLE", "12"), "variable:12");
  assert.equal(watchKey("switch", 0), "");
  assert.equal(watchKey("other", 1), "");
  assert.equal(watchKey("switch", "x"), "");
});

test("normalizeWatchEntries：去重 / 截断 / 过滤非法值", () => {
  assert.deepEqual(
    normalizeWatchEntries([
      { type: "switch", id: 1 },
      { type: "switch", id: 1 },
      { type: "variable", id: 2 },
      { type: "bad", id: 3 },
      { type: "switch", id: 0 },
      null,
    ]),
    [
      { type: "switch", id: 1 },
      { type: "variable", id: 2 },
    ],
  );
  assert.deepEqual(normalizeWatchEntries(null), []);
});

test("toggleWatchEntry：添加 / 移除且不修改原数组", () => {
  const original = [{ type: "switch", id: 1 }];

  assert.deepEqual(toggleWatchEntry(original, "variable", 2), [
    { type: "switch", id: 1 },
    { type: "variable", id: 2 },
  ]);
  assert.deepEqual(toggleWatchEntry(original, "switch", 1), []);
  assert.deepEqual(toggleWatchEntry(original, "switch", 0), original);
  assert.deepEqual(original, [{ type: "switch", id: 1 }]);
});

test("WatchService：设置 / 查询 / 移除 / 清空", () => {
  WatchService.clear();
  assert.equal(WatchService.has("switch", 1), false);

  assert.equal(WatchService.toggle("switch", 1), true);
  assert.equal(WatchService.toggle("variable", 2), true);
  assert.deepEqual(WatchService.getEntries(), [
    { type: "switch", id: 1 },
    { type: "variable", id: 2 },
  ]);

  assert.equal(WatchService.toggle("switch", 1), false);
  assert.deepEqual(WatchService.getEntries(), [{ type: "variable", id: 2 }]);

  WatchService.remove("variable", 2);
  assert.deepEqual(WatchService.getEntries(), []);

  WatchService.toggle("switch", 3);
  WatchService.clear();
  assert.deepEqual(WatchService.getEntries(), []);

  WatchService.remove("bad", 1);
  WatchService.remove("switch", 0);
  assert.deepEqual(WatchService.getEntries(), []);
});

test("normalizeWatchOverlaySettings：默认关闭并限制不透明度", () => {
  assert.deepEqual(normalizeWatchOverlaySettings(null), WATCH_OVERLAY_DEFAULTS);
  assert.deepEqual(normalizeWatchOverlaySettings({ enabled: true }), {
    enabled: true,
    opacity: 0.9,
    x: null,
    y: null,
    interactive: true,
    collapsed: false,
  });
  assert.deepEqual(
    normalizeWatchOverlaySettings({ enabled: true, opacity: 0.1 }),
    {
      enabled: true,
      opacity: 0.2,
      x: null,
      y: null,
      interactive: true,
      collapsed: false,
    },
  );
  assert.deepEqual(
    normalizeWatchOverlaySettings({ enabled: "yes", opacity: 5 }),
    {
      enabled: false,
      opacity: 1,
      x: null,
      y: null,
      interactive: true,
      collapsed: false,
    },
  );
});

test("readWatchRows：名称 / 开关 / 变量 / 缺省值", () => {
  const game = {
    $dataSystem: {
      switches: [null, "Door"],
      variables: [null, "Unused", "Count"],
    },
    $gameSwitches: { value: (id) => id === 1 },
    $gameVariables: {
      value: (id) => (id === 2 ? { nested: true } : 0),
    },
  };

  const rows = readWatchRows(game, [
    { type: "switch", id: 1 },
    { type: "variable", id: 2 },
    { type: "switch", id: 5 },
  ]);

  assert.equal(rows.length, 3);
  assert.equal(rows[0].name, "Door");
  assert.equal(rows[0].value, true);
  assert.equal(rows[0].valueText, t("watch.on"));
  assert.equal(rows[1].name, "Count");
  assert.equal(rows[1].valueText, '{"nested":true}');
  assert.equal(rows[2].name, `${t("watch.typeSwitch")} 5`);
  assert.equal(rows[2].valueText, t("watch.off"));

  assert.deepEqual(readWatchRows(null), []);
});

test("WatchService：读取 / 写入失败时降级", () => {
  const originalStorage = WatchService.storage;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  try {
    WatchService.storage = {
      getItem() {
        throw new Error("read failed");
      },
    };
    assert.deepEqual(WatchService.readStorage(), []);

    WatchService.storage = {
      getItem() {
        return JSON.stringify([{ type: "switch", id: 9 }]);
      },
    };
    assert.deepEqual(WatchService.readStorage(), [{ type: "switch", id: 9 }]);

    WatchService.storage = {
      setItem() {
        throw new Error("write failed");
      },
    };
    assert.doesNotThrow(() => WatchService.writeStorage());
  } finally {
    WatchService.storage = originalStorage;
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 2);
});

test("WatchService：浮层监听器抛错 / 循环对象 / 损坏存储都安全降级", () => {
  WatchService.clear();
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  const unsubscribe = subscribeWatchOverlay(() => {
    throw new Error("overlay listener failed");
  });

  try {
    assert.doesNotThrow(() =>
      WatchService.writeOverlaySettings({ enabled: true }),
    );
    assert.ok(warnings.length >= 1);

    // 循环引用无法 JSON.stringify 时显示空值
    const circular = {};
    circular.self = circular;
    const rows = readWatchRows(
      {
        $dataSystem: { variables: ["", "Loop"] },
        $gameVariables: { value: () => circular },
        $gameSwitches: { value: () => false },
      },
      [{ type: "variable", id: 1 }],
    );
    assert.equal(rows[0].valueText, "");

    // 损坏的监视列表 / 浮层设置按空数据降级
    WatchService.storage.setItem("data", "{bad");
    WatchService.storage.setItem("overlay", "{bad");
    assert.deepEqual(WatchService.readStorage(), []);
    assert.deepEqual(WatchService.readStorageFresh(), []);
    assert.equal(WatchService.readOverlaySettings().enabled, false);
    assert.equal(WatchService.readOverlaySettingsFresh().enabled, false);
  } finally {
    unsubscribe();
    WatchService.clear();
    console.warn = originalWarn;
  }
});

test("watchKey / normalizeWatchEntries：扩展类型与别名 / 路径", () => {
  assert.equal(watchKey("item", 3), "item:3");
  assert.equal(watchKey("weapon", 4), "weapon:4");
  assert.equal(watchKey("armor", 5), "armor:5");
  assert.equal(watchKey("actor", 1, { field: "hp" }), "actor:1:hp");
  assert.equal(watchKey("actor", 1, { field: "bad" }), "");
  assert.equal(watchKey("system", undefined, { field: "gold" }), "system:gold");
  assert.equal(
    watchKey("global", undefined, { path: ["$gameParty", "_gold"] }),
    `global:${JSON.stringify(["$gameParty", "_gold"])}`,
  );
  assert.equal(watchKey("global", undefined, { path: ["__proto__"] }), "");

  const entries = normalizeWatchEntries([
    { type: "actor", id: 1, field: "hp", alias: "  主角 HP  " },
    { type: "global", path: ["a", "b"] },
    { type: "system", field: "gold" },
    { type: "item", id: 4, alias: "   " },
  ]);

  assert.deepEqual(entries, [
    { type: "actor", id: 1, field: "hp", alias: "主角 HP" },
    { type: "global", path: ["a", "b"] },
    { type: "system", field: "gold" },
    { type: "item", id: 4 },
  ]);
  assert.equal(entries[0] && watchEntryKey(entries[0]), "actor:1:hp");
});

test("WatchService：扩展类型的新增 / 别名 / 排序 / 订阅", () => {
  WatchService.clear();
  const snapshots = [];
  const unsubscribe = subscribeWatchList((entries) => {
    snapshots.push(entries.length);
  });

  try {
    assert.equal(WatchService.toggle("actor", 1, { field: "hp" }), true);
    assert.equal(WatchService.has("actor", 1, { field: "hp" }), true);
    assert.equal(
      WatchService.toggle("global", undefined, { path: ["a"] }),
      true,
    );
    assert.equal(
      WatchService.toggle("system", undefined, { field: "gold" }),
      true,
    );

    assert.deepEqual(
      WatchService.getEntries().map((entry) => watchEntryKey(entry)),
      ["actor:1:hp", `global:${JSON.stringify(["a"])}`, "system:gold"],
    );
    assert.deepEqual(snapshots, [1, 2, 3]);

    const actorKey = "actor:1:hp";

    assert.equal(WatchService.setAlias(actorKey, "  主角  "), true);
    assert.equal(WatchService.getEntries()[0].alias, "主角");
    assert.equal(WatchService.setAlias("missing", "x"), false);

    assert.equal(WatchService.move("system:gold", -1), true);
    assert.deepEqual(
      WatchService.getEntries().map((entry) => watchEntryKey(entry)),
      ["actor:1:hp", "system:gold", `global:${JSON.stringify(["a"])}`],
    );
    assert.equal(WatchService.move("actor:1:hp", -1), false);
    assert.equal(WatchService.move("actor:1:hp", 99), false);

    assert.equal(WatchService.add({ type: "item", id: 9 }), true);
    assert.equal(WatchService.add({ type: "item", id: 9 }), false);
    assert.equal(WatchService.add({ type: "bad" }), false);

    WatchService.removeByKey("item:9");
    assert.equal(
      WatchService.getEntries().some((entry) => entry.type === "item"),
      false,
    );
    WatchService.removeByKey("item:9");

    WatchService.clear();
    assert.deepEqual(WatchService.getEntries(), []);
    assert.ok(snapshots.length >= 5);
  } finally {
    unsubscribe();
    WatchService.clear();
  }
});

test("readWatchRows：角色 / 物品 / 全局 / 系统 / 别名 / 不可用", () => {
  const actor = {
    name: () => "Harold",
    hp: 120,
    mp: 50,
    tp: 10,
    level: 5,
    mhp: 200,
    mmp: 100,
    currentExp: () => 77,
    param: (index) => [200, 100, 30, 20, 10, 5, 8, 6][index],
  };
  const game = {
    $dataSystem: { switches: [null, "Door"], variables: [null, "Count"] },
    $gameSwitches: { value: () => true },
    $gameVariables: { value: () => 5 },
    $dataActors: [null, { name: "Harold" }],
    $dataItems: [null, { name: "Potion" }],
    $dataWeapons: [null, { name: "Sword" }],
    $dataArmors: [null, { name: "Shield" }],
    $gameActors: { actor: () => actor },
    $gameParty: {
      numItems: (item) => (item && item.name === "Potion" ? 3 : 0),
      _gold: 99,
      _steps: 12,
      members: () => [1, 2],
    },
    $gameSystem: {
      playtime: () => 125,
      _saveCount: 1,
      _battleCount: 2,
      _winCount: 3,
      _escapeCount: 4,
    },
    $gameMap: { mapId: () => 7, displayName: () => "Map" },
    $gamePlayer: { x: 1, y: 2 },
    Graphics: { frameCount: 125 * 60 },
    Utils: { RPGMAKER_NAME: "MV" },
  };

  const rows = readWatchRows(game, [
    { type: "switch", id: 1, alias: "门" },
    { type: "variable", id: 1 },
    { type: "actor", id: 1, field: "hp" },
    { type: "item", id: 1 },
    { type: "weapon", id: 1 },
    { type: "armor", id: 1 },
    { type: "global", path: ["$gameParty", "_gold"] },
    { type: "global", path: ["$gameParty", "missing"] },
    { type: "system", field: "playtime" },
    { type: "system", field: "gold" },
  ]);

  assert.deepEqual(
    rows.map((row) => [row.type, row.name, row.valueText]),
    [
      ["switch", "门", t("watch.on")],
      ["variable", "Count", "5"],
      ["actor", "Harold · HP", "120"],
      ["item", "Potion", "3"],
      ["weapon", "Sword", "0"],
      ["armor", "Shield", "0"],
      ["global", "$gameParty._gold", "99"],
      ["global", "$gameParty.missing", t("watch.unavailable")],
      ["system", "游戏时间", "00:02:05"],
      ["system", "金钱", "99"],
    ],
  );

  assert.equal(rows[0].alias, "门");
  assert.equal(rows[0].defaultName, "Door");
  assert.equal(rows[0].editable, true);
  assert.equal(rows[2].editable, false);
  assert.deepEqual(rows[2].source, {
    panel: "health-setting-panel",
    props: { initialActorId: 1, initialStat: "hp" },
  });
  assert.equal(rows[6].source && rows[6].source.panel, "global-variable-panel");
  assert.equal(rows[8].source && rows[8].source.panel, "game-system-panel");
});

test("normalizeWatchOverlaySettings：位置 / 交互 / 折叠", () => {
  assert.deepEqual(
    normalizeWatchOverlaySettings({
      enabled: true,
      opacity: 0.5,
      x: 12.4,
      y: "24",
      interactive: false,
      collapsed: true,
    }),
    {
      enabled: true,
      opacity: 0.5,
      x: 12,
      y: 24,
      interactive: false,
      collapsed: true,
    },
  );
  assert.deepEqual(
    normalizeWatchOverlaySettings({
      enabled: true,
      x: -1,
      y: "bad",
      interactive: "no",
      collapsed: "no",
    }),
    {
      enabled: true,
      opacity: 0.9,
      x: null,
      y: null,
      interactive: true,
      collapsed: false,
    },
  );
});

test("WatchService：非函数订阅 / 满额 / 浮层写入失败", () => {
  const unsubscribeOverlay = subscribeWatchOverlay(null);
  const unsubscribeList = subscribeWatchList(null);

  assert.equal(typeof unsubscribeOverlay, "function");
  assert.equal(typeof unsubscribeList, "function");
  unsubscribeOverlay();
  unsubscribeList();

  WatchService.clear();
  WatchService.entries = Array.from({ length: 100 }, (_, index) => ({
    type: "switch",
    id: index + 1,
  }));
  assert.equal(WatchService.add({ type: "switch", id: 101 }), false);
  WatchService.clear();

  const originalStorage = WatchService.storage;
  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    WatchService.storage = {
      getItem() {
        return "{}";
      },
      setItem() {
        throw new Error("write failed");
      },
    };
    assert.doesNotThrow(() =>
      WatchService.writeOverlaySettings({ opacity: 0.5 }),
    );
  } finally {
    WatchService.storage = originalStorage;
    console.warn = originalWarn;
    WatchService.clear();
  }
});
