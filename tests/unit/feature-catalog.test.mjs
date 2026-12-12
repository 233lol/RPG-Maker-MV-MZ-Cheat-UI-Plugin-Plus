import test from "node:test";
import assert from "node:assert/strict";

import {
  buildFeatureCatalog,
  collectPanelFeatures,
  searchFeatures,
} from "../../cheat-engine/www/cheat/js/FeatureCatalog.js";

const ENTRIES = [
  {
    id: "panel:general-panel",
    label: "常用",
    type: "panel",
    panel: "general-panel",
    keywords: ["常见", "general", "panel"],
  },
  {
    id: "setting-opacity",
    label: "窗口不透明度",
    type: "setting",
    panel: "appearance-panel",
    keywords: ["opacity", "transparent", "透明"],
  },
  {
    id: "shortcut:quickSave",
    label: "快速保存",
    type: "shortcut",
    panel: "shortcut-panel",
    keywords: ["quick", "save", "快捷键"],
    shortcut: "Ctrl S",
  },
];

test("searchFeatures：空查询保留全部条目", () => {
  assert.deepEqual(searchFeatures("", ENTRIES), ENTRIES);
  assert.deepEqual(searchFeatures("   ", ENTRIES), ENTRIES);
  assert.deepEqual(searchFeatures("x", []), []);
});

test("searchFeatures：标签 / 关键词 / 快捷键键位都能命中", () => {
  assert.deepEqual(searchFeatures("不透明度", ENTRIES), [ENTRIES[1]]);
  assert.deepEqual(searchFeatures("opacity", ENTRIES), [ENTRIES[1]]);
  assert.deepEqual(searchFeatures("ctrl s", ENTRIES), [ENTRIES[2]]);
  assert.deepEqual(searchFeatures("快捷 保存", ENTRIES), [ENTRIES[2]]);
  assert.deepEqual(searchFeatures("不存在", ENTRIES), []);
});

test("searchFeatures：精确 / 前缀匹配优先", () => {
  const rows = [
    {
      id: "a",
      label: "游戏速度",
      type: "setting",
      panel: "general-panel",
      keywords: ["speed"],
    },
    {
      id: "b",
      label: "速度",
      type: "setting",
      panel: "general-panel",
      keywords: [],
    },
    {
      id: "c",
      label: "变速",
      type: "setting",
      panel: "general-panel",
      keywords: ["速度"],
    },
  ];

  assert.deepEqual(
    searchFeatures("速度", rows).map((entry) => entry.id),
    ["b", "a", "c"],
  );
});

test("collectPanelFeatures：展开分组并跳过分组本身", () => {
  const entries = collectPanelFeatures([
    {
      id: "items",
      name: "物品",
      icon: "x",
      children: [
        { name: "道具", icon: "x", component: "item-setting-panel" },
        { name: "武器", icon: "x", component: "weapon-setting-panel" },
      ],
    },
    { name: "常用", icon: "x", component: "general-panel" },
  ]);

  assert.deepEqual(
    entries.map((entry) => entry.panel),
    ["item-setting-panel", "weapon-setting-panel", "general-panel"],
  );
  assert.deepEqual(entries[0].keywords.includes("物品"), true);
});

test("buildFeatureCatalog：面板 / 设置 / 快捷键合并且 id 唯一", () => {
  const catalog = buildFeatureCatalog([
    { name: "常用", icon: "x", component: "general-panel" },
  ]);

  assert.ok(catalog.some((entry) => entry.id === "panel:general-panel"));
  assert.ok(catalog.some((entry) => entry.id === "setting-opacity"));
  assert.ok(catalog.some((entry) => entry.id === "shortcut:toggleCheatModal"));
  assert.equal(new Set(catalog.map((entry) => entry.id)).size, catalog.length);
});
