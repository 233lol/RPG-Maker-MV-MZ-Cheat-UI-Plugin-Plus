import test from "node:test";
import assert from "node:assert/strict";

import {
  buildLockPayload,
  lockTableMixin,
} from "../../cheat-engine/www/cheat/js/LockTableMixin.js";
import { tablePanelMixin } from "../../cheat-engine/www/cheat/js/TablePanelMixin.js";

const table = tablePanelMixin.methods;
const tableComputed = tablePanelMixin.computed;
const lock = lockTableMixin.methods;

function makePanel(extra = {}) {
  return {
    search: "",
    pagination: { page: 1, itemsPerPage: 5 },
    panelStateExtraKeys: [],
    ...extra,
  };
}

// 组件的所有方法都在同一个实例上，单测里手动把它们摊平
function makeLockPanel(extra = {}) {
  return {
    ...lock,
    lockKind: "switch",
    tableItems: [],
    persistedLockMap: {},
    ...extra,
  };
}

test("tablePanelMixin.data 提供搜索 / 分页默认值", () => {
  const data = tablePanelMixin.data.call({});

  assert.equal(data.search, "");
  assert.deepEqual(data.pagination, { page: 1, itemsPerPage: -2 });
  assert.equal(data.allItemsPerPageOption, true);
  assert.equal(data.autoPageSizeEnabled, true);
  assert.deepEqual(data.panelStateExtraKeys, []);
  assert.equal(data.hideIds, false);
  assert.equal(data.hideImages, false);
  const options = tablePanelMixin.computed.itemsPerPageOptions.call({});
  assert.ok(Array.isArray(options));
  assert.ok(options.length > 0);
  assert.deepEqual(options[0], { title: "自动", value: -2 });

  const noAll = tablePanelMixin.computed.itemsPerPageOptions.call({
    allItemsPerPageOption: false,
  });
  assert.equal(noAll.includes(-1), false);

  const noAuto = tablePanelMixin.computed.itemsPerPageOptions.call({
    autoPageSizeEnabled: false,
  });
  assert.equal(
    noAuto.some((option) => typeof option === "object" && option.value === -2),
    false,
  );
});

test("tablePanelMixin：快照包含搜索、分页与声明的额外字段", () => {
  const panel = makePanel({
    search: "abc",
    pagination: { page: 2, itemsPerPage: 10 },
    panelStateExtraKeys: ["excludeNameless"],
    excludeNameless: false,
  });

  assert.deepEqual(table.getPanelStateSnapshot.call(panel), {
    search: "abc",
    pagination: { page: 2, itemsPerPage: 10 },
    paginationVersion: 2,
    hideIds: false,
    hideImages: false,
    excludeNameless: false,
  });
});

test("tablePanelMixin：恢复状态时只覆盖存在的字段", () => {
  const panel = makePanel({
    panelStateExtraKeys: ["excludeNameless"],
    excludeNameless: true,
  });

  table.applyPanelState.call(panel, {
    search: "剑",
    // 旧版本只存了 page；当前值 5 是旧版默认值，升级后迁移成「自动」
    pagination: { page: 3 },
    excludeNameless: false,
  });

  assert.equal(panel.search, "剑");
  assert.deepEqual(panel.pagination, { page: 3, itemsPerPage: -2 });
  assert.equal(panel.excludeNameless, false);

  table.applyPanelState.call(panel, { hideIds: true, hideImages: true });
  assert.equal(panel.hideIds, true);
  assert.equal(panel.hideImages, true);

  // 状态里没有的额外字段保持原值，非字符串搜索词不覆盖
  table.applyPanelState.call(panel, { search: 42 });
  assert.equal(panel.search, "剑");
  assert.equal(panel.excludeNameless, false);
  assert.equal(panel.hideIds, true);
});

test("tablePanelMixin：去掉「全部」的面板把旧状态的 -1 回退到 20", () => {
  const panel = makePanel({
    allItemsPerPageOption: false,
    pagination: { page: 2, itemsPerPage: 5 },
  });

  table.applyPanelState.call(panel, {
    pagination: { page: 2, itemsPerPage: -1 },
  });

  assert.deepEqual(panel.pagination, { page: 2, itemsPerPage: 20 });

  // 正常页大小保持不变
  table.applyPanelState.call(panel, {
    pagination: { page: 2, itemsPerPage: 50 },
  });
  assert.equal(panel.pagination.itemsPerPage, 50);
});

test("tablePanelMixin：恢复状态时收敛异常页码与页大小", () => {
  const panel = makePanel();

  table.applyPanelState.call(panel, {
    pagination: { page: "bad", itemsPerPage: 999 },
  });
  assert.deepEqual(panel.pagination, { page: 1, itemsPerPage: 100 });

  table.applyPanelState.call(panel, {
    pagination: { page: 2.9, itemsPerPage: 0 },
  });
  assert.deepEqual(panel.pagination, { page: 2, itemsPerPage: 5 });

  table.applyPanelState.call(panel, {
    pagination: { page: 3, itemsPerPage: -1 },
  });
  assert.deepEqual(panel.pagination, { page: 3, itemsPerPage: -1 });
});

test("tablePanelMixin：totalCount / pageCount 的默认实现", () => {
  assert.equal(tableComputed.totalCount.call({}), 0);
  assert.equal(
    tableComputed.totalCount.call({ filteredTableItems: [1, 2, 3] }),
    3,
  );

  const pageCount = (totalCount, itemsPerPage) =>
    tableComputed.pageCount.call({
      totalCount,
      pagination: { itemsPerPage },
    });

  assert.equal(pageCount(0, 5), 1);
  assert.equal(pageCount(12, 5), 3);
  assert.equal(pageCount(12, 20), 1);
  // -1 = 「全部」
  assert.equal(pageCount(12, -1), 1);
});

test("tablePanelMixin：pagedTableItems 只切出当前页", () => {
  const panel = makePanel({
    filteredTableItems: [1, 2, 3, 4, 5, 6, 7],
    pagination: { page: 2, itemsPerPage: 3 },
    resolvedItemsPerPage: 3,
  });

  assert.deepEqual(tableComputed.pagedTableItems.call(panel), [4, 5, 6]);

  panel.pagination = { page: 1, itemsPerPage: -1 };
  panel.resolvedItemsPerPage = -1;
  assert.deepEqual(
    tableComputed.pagedTableItems.call(panel),
    [1, 2, 3, 4, 5, 6, 7],
  );
});

test("tablePanelMixin：resolvedItemsPerPage 只在「自动」时使用测量值", () => {
  const resolve = tableComputed.resolvedItemsPerPage;

  assert.equal(
    resolve.call({ pagination: { itemsPerPage: -2 }, autoItemsPerPage: 23 }),
    23,
  );
  assert.equal(
    resolve.call({ pagination: { itemsPerPage: 10 }, autoItemsPerPage: 23 }),
    10,
  );
  assert.equal(
    resolve.call({ pagination: { itemsPerPage: -1 }, autoItemsPerPage: 23 }),
    -1,
  );
});

test("tablePanelMixin：自动页大小能持久化 / 恢复，关闭自动时回退", () => {
  const panel = makePanel({
    autoPageSizeEnabled: true,
    pagination: { page: 2, itemsPerPage: 5 },
  });

  table.applyPanelState.call(panel, {
    pagination: { page: 2, itemsPerPage: -2 },
  });
  assert.deepEqual(panel.pagination, { page: 2, itemsPerPage: -2 });

  const disabled = makePanel({
    autoPageSizeEnabled: false,
    pagination: { page: 1, itemsPerPage: 50 },
  });

  table.applyPanelState.call(disabled, {
    pagination: { page: 1, itemsPerPage: -2 },
  });
  assert.deepEqual(disabled.pagination, { page: 1, itemsPerPage: 5 });
});

test("tablePanelMixin：旧版默认页大小 5 迁移为自动，显式选择保留", () => {
  const legacy = makePanel({
    autoPageSizeEnabled: true,
    pagination: { page: 1, itemsPerPage: 5 },
  });
  table.applyPanelState.call(legacy, {
    pagination: { page: 1, itemsPerPage: 5 },
  });
  assert.deepEqual(legacy.pagination, { page: 1, itemsPerPage: -2 });

  const explicit = makePanel({
    autoPageSizeEnabled: true,
    pagination: { page: 1, itemsPerPage: 10 },
  });
  table.applyPanelState.call(explicit, {
    paginationVersion: 2,
    pagination: { page: 1, itemsPerPage: 5 },
  });
  assert.deepEqual(explicit.pagination, { page: 1, itemsPerPage: 5 });
});

test("tablePanelMixin：jumpToPage 只改当前页", () => {
  const panel = makePanel();

  table.jumpToPage.call(panel, 4);

  assert.equal(panel.pagination.page, 4);
  assert.equal(panel.pagination.itemsPerPage, 5);
});

test("lockTableMixin：开关锁定值归一化为布尔，变量保留原值", () => {
  const switchPanel = makeLockPanel({ lockKind: "switch" });
  const variablePanel = makeLockPanel({ lockKind: "variable" });

  for (const value of ["", 0, null, undefined]) {
    assert.equal(switchPanel.normalizeLockValue(value), false);
  }
  assert.equal(switchPanel.normalizeLockValue("x"), true);

  const object = { a: 1 };
  assert.equal(variablePanel.normalizeLockValue(object), object);
  assert.equal(variablePanel.normalizeLockValue("text"), "text");
});

test("buildLockPayload：只保留有效的锁定项，并按面板类型归一化", () => {
  const items = [
    { id: 0, lockEnabled: true, lockValue: true },
    { id: 1, lockEnabled: false, lockValue: false },
    { id: 2, lockEnabled: true, lockValue: 1 },
    { id: -3, lockEnabled: true, lockValue: "x" },
    { id: "bad", lockEnabled: true, lockValue: "x" },
    null,
  ];

  assert.deepEqual(buildLockPayload(items, false), {
    2: { lockEnabled: true, lockValue: true },
  });

  assert.deepEqual(
    buildLockPayload(
      [
        { id: 3, lockEnabled: true, lockValue: { nested: [1, 2] } },
        { id: 4, lockEnabled: true, lockValue: 0 },
      ],
      true,
    ),
    {
      3: { lockEnabled: true, lockValue: { nested: [1, 2] } },
      4: { lockEnabled: true, lockValue: 0 },
    },
  );

  assert.deepEqual(buildLockPayload(null, false), {});
});
