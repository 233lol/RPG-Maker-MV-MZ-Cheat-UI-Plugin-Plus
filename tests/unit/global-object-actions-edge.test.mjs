import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  globalVariableEditMethods,
  globalVariableFavoriteMethods,
} from "../../cheat-engine/www/cheat/js/global-object/panel-actions.js";
import { globalVariableSearchMethods } from "../../cheat-engine/www/cheat/js/global-object/search-actions.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { SEARCH_LIMITS } from "../../cheat-engine/www/cheat/js/GlobalObjectHelper.js";

function captureAlerts() {
  const messages = [];
  Alert.setHandler((level, msg, err) => messages.push({ level, msg, err }));
  return messages;
}

beforeEach(() => {
  globalThis.window = {};
  Alert.handler = null;
  Alert.pending = [];
});

afterEach(() => {
  delete globalThis.window;
  delete globalThis.document;
  Alert.handler = null;
  Alert.pending = [];
});

test("全局变量收藏方法：无效输入、切换与名称点击", () => {
  const navigations = [];
  const entered = [];
  const panel = {
    ...globalVariableFavoriteMethods,
    path: ["root"],
    favoritePaths: [],
    showFavoritesOnly: false,
    navigateTo(path, options) {
      navigations.push([path, options]);
    },
    enterEntry(item) {
      entered.push(item);
    },
  };

  assert.equal(panel.isEntryFavorite(null), false);
  assert.equal(panel.isEntryFavorite({}), false);
  assert.equal(panel.isEntryFavorite({ key: "a" }), false);

  panel.toggleEntryFavorite(null);
  panel.toggleEntryFavorite({});
  assert.deepEqual(panel.favoritePaths, []);

  panel.toggleEntryFavorite({ key: "a" });
  assert.deepEqual(panel.favoritePaths, [["root", "a"]]);
  assert.equal(panel.isEntryFavorite({ key: "a" }), true);

  panel.jumpToFavorite(null);
  panel.jumpToFavorite({ fullPath: "bad" });
  panel.jumpToFavorite({ fullPath: [] });
  assert.deepEqual(navigations, []);

  panel.jumpToFavorite({ fullPath: ["root", "nested", "value"] });
  assert.deepEqual(navigations.at(-1), [
    ["root", "nested"],
    { highlightKey: "value" },
  ]);

  panel.onEntryNameClick({ key: "plain" });
  assert.deepEqual(entered, [{ key: "plain" }]);

  panel.toggleFavoritesOnly();
  assert.equal(panel.showFavoritesOnly, true);
});

test("全局变量历史：空记录、根对象与失败 / 成功撤销", () => {
  const alerts = captureAlerts();
  const navigations = [];
  const panel = {
    ...globalVariableFavoriteMethods,
    undoStack: [],
    path: ["root"],
    recordUndo: globalVariableFavoriteMethods.recordUndo,
    navigateTo(path, options) {
      navigations.push([path, options]);
    },
  };

  panel.undoStack = [];
  panel.recordUndo(null);
  assert.deepEqual(panel.undoStack, []);
  panel.recordUndo({
    action: "set",
    path: ["root"],
    key: "a",
    hadOwn: true,
    oldValue: 1,
  });
  assert.equal(panel.undoStack.length, 1);
  panel.undoStack = [];

  panel.historyRoot();
  assert.equal(panel.historyRoot(), globalThis.window);

  delete globalThis.window;
  assert.deepEqual(panel.historyRoot(), {});
  globalThis.window = {};

  panel.undoLastChange();
  assert.equal(alerts.at(-1).level, "warn");

  panel.undoStack = "not-array";
  panel.undoLastChange();
  assert.equal(alerts.at(-1).level, "warn");

  panel.undoStack = [
    {
      action: "set",
      path: ["missing"],
      key: "value",
      hadOwn: true,
      oldValue: 1,
    },
  ];
  panel.undoLastChange();
  assert.equal(alerts.at(-1).level, "error");
  assert.equal(panel.undoStack.length, 1);

  globalThis.window = { root: { a: 1 } };
  panel.undoStack = [
    { action: "set", path: ["root"], key: "a", hadOwn: true, oldValue: 5 },
  ];
  panel.undoLastChange();
  assert.equal(globalThis.window.root.a, 5);
  assert.equal(panel.undoStack.length, 0);
  assert.equal(alerts.at(-1).level, "success");
  assert.deepEqual(navigations.at(-1), [["root"], { highlightKey: "a" }]);
});

test("全局变量编辑：输入状态与值修改失败分支", () => {
  const alerts = captureAlerts();
  const panel = {
    ...globalVariableEditMethods,
    $el: {},
    $refs: {},
    container: { a: 1 },
    path: ["root"],
    applyValue(entry, value) {
      this.applied = [entry, value];
    },
    recordUndo(entry) {
      this.undoes = (this.undoes || []).concat(entry);
    },
    refresh(force) {
      this.refreshed = force;
    },
  };

  // isEditingInput 各种缺失 / 非输入元素
  globalThis.document = { activeElement: null };
  assert.equal(panel.isEditingInput(), false);
  panel.$el = { contains: () => true };
  globalThis.document = { activeElement: { tagName: "DIV" } };
  assert.equal(panel.isEditingInput(), false);
  globalThis.document = { activeElement: { tagName: "INPUT" } };
  assert.equal(panel.isEditingInput(), true);
  globalThis.document = { activeElement: { tagName: "TEXTAREA" } };
  assert.equal(panel.isEditingInput(), true);
  globalThis.document = {
    activeElement: { tagName: "DIV", isContentEditable: true },
  };
  assert.equal(panel.isEditingInput(), true);
  panel.$el = null;
  assert.equal(panel.isEditingInput(), false);
  panel.$el = { contains: () => true };
  panel.$refs = {
    searchField: {
      $el: {
        contains: (active) => active && active.tagName === "INPUT",
      },
    },
  };
  globalThis.document = { activeElement: { tagName: "INPUT" } };
  assert.equal(panel.isEditingInput(), false);
  panel.$refs = {};

  // onValueInput 解析失败
  panel.onValueInput({ key: "a", kind: "number" }, "bad");
  assert.equal(alerts.at(-1).level, "warn");
  assert.equal(panel.refreshed, true);

  // onValueInput / onBoolInput 成功
  panel.onValueInput({ key: "a", kind: "number" }, "3");
  assert.deepEqual(panel.applied, [{ key: "a", kind: "number" }, 3]);
  panel.onBoolInput({ key: "a" }, true);
  assert.deepEqual(panel.applied, [{ key: "a" }, true]);
  panel.onBoolInput({ key: "a" }, 1);
  assert.deepEqual(panel.applied, [{ key: "a" }, false]);

  // 空容器 / 读取 / 写入失败
  const applyValue = globalVariableEditMethods.applyValue;
  panel.container = null;
  applyValue.call(panel, { key: "a" }, 1);
  assert.equal(panel.refreshed, true);

  const broken = {
    get bad() {
      throw new Error("read failed");
    },
  };
  panel.container = broken;
  applyValue.call(panel, { key: "bad" }, 1);
  assert.equal(alerts.at(-1).level, "error");

  panel.container = Object.freeze({ a: 1 });
  applyValue.call(panel, { key: "a" }, 2);
  assert.equal(alerts.at(-1).level, "error");

  // 相同值且自有属性不产生撤销记录；新增 / 修改会产生
  panel.container = { a: 1 };
  panel.undoes = [];
  applyValue.call(panel, { key: "a" }, 1);
  assert.deepEqual(panel.undoes, []);
  applyValue.call(panel, { key: "a" }, 2);
  applyValue.call(panel, { key: "newKey" }, 3);
  assert.equal(panel.undoes.length, 2);
});

test("全局变量 JSON 编辑 / 新增：失败分支与对话框操作", () => {
  const alerts = captureAlerts();
  const panel = {
    ...globalVariableEditMethods,
    path: [],
    container: { child: { a: 1 } },
    jsonDialog: {},
    recordUndo(entry) {
      this.undoes = (this.undoes || []).concat(entry);
    },
    rebuildEntries() {
      this.rebuilt = true;
    },
  };

  panel.openJsonEditor(null);
  panel.openJsonEditor({ key: "child", isContainer: false });
  panel.container = null;
  panel.openJsonEditor({ key: "child", isContainer: true });

  panel.container = {
    get bad() {
      throw new Error("read failed");
    },
  };
  panel.openJsonEditor({ key: "bad", isContainer: true });
  assert.equal(alerts.at(-1).level, "error");

  const circular = {};
  circular.self = circular;
  panel.container = { circular };
  panel.openJsonEditor({ key: "circular", isContainer: true });
  assert.equal(alerts.at(-1).level, "error");

  panel.container = { child: { a: 1 } };
  panel.openJsonEditor({ key: "child", isContainer: true });
  assert.equal(panel.jsonDialog.mode, "edit");
  assert.equal(panel.jsonDialog.show, true);

  panel.closeJsonDialog();
  assert.equal(panel.jsonDialog.show, false);
  assert.equal(panel.jsonDialog.error, "");

  panel.container = null;
  panel.openJsonAdd(null);

  panel.container = {
    get bad() {
      throw new Error("read failed");
    },
  };
  panel.openJsonAdd({ key: "bad" });
  assert.equal(alerts.at(-1).level, "error");

  panel.container = { child: [1, 2], plain: { a: 1 } };
  panel.openJsonAdd({ key: "child" });
  assert.equal(panel.jsonDialog.requireKey, false);
  assert.equal(panel.jsonDialog.text, "null");
  panel.openJsonAdd({ key: "plain" });
  assert.equal(panel.jsonDialog.requireKey, true);
  panel.path = ["root"];
  panel.openJsonAdd(null);
  assert.equal(panel.jsonDialog.targetKey, null);
});

test("全局变量 JSON 提交 / 删除：目标解析与写入失败分支", () => {
  const alerts = captureAlerts();
  const panel = {
    ...globalVariableEditMethods,
    path: [],
    container: { child: { a: 1 } },
    recordUndo(entry) {
      this.undoes = (this.undoes || []).concat(entry);
    },
    rebuildEntries() {
      this.rebuilt = true;
    },
  };

  panel.jsonDialog = {
    show: true,
    mode: "add",
    targetKey: "missing",
    text: "1",
    error: "",
    keyText: "x",
    requireKey: true,
  };
  panel.submitJsonDialog();
  assert.notEqual(panel.jsonDialog.error, "");

  panel.container = Object.freeze({ a: 1 });
  panel.jsonDialog = {
    show: true,
    mode: "edit",
    targetKey: "a",
    text: "2",
    error: "",
    keyText: "",
    requireKey: false,
  };
  panel.submitJsonDialog();
  assert.notEqual(panel.jsonDialog.error, "");

  panel.container = {
    get bad() {
      throw new Error("read failed");
    },
  };
  panel.deleteEntry({ key: "bad", name: "bad" });
  assert.equal(alerts.at(-1).level, "error");
});

test("全局变量深度搜索：根节点、取消 / 失活、截断与异常", async () => {
  const alerts = captureAlerts();
  globalThis.window = {
    foo: { needle: 1 },
    setTimeout: () => 1,
    clearTimeout: () => {},
    get broken() {
      throw new Error("window getter failed");
    },
  };
  const panel = {
    ...globalVariableSearchMethods,
    isRoot: false,
    container: null,
    path: [],
    search: "needle",
    deepSearch: true,
    searchActive: true,
    pagination: { page: 2, itemsPerPage: 10 },
    searchLimits: { ...SEARCH_LIMITS, maxResults: 1 },
    buildSearchRoot: globalVariableSearchMethods.buildSearchRoot,
    clearSearchTimer() {
      this.cleared = true;
    },
    cancelDeepSearch: globalVariableSearchMethods.cancelDeepSearch,
    scheduleSearch: globalVariableSearchMethods.scheduleSearch,
    runDeepSearch: globalVariableSearchMethods.runDeepSearch,
  };

  assert.equal(panel.buildSearchRoot(), globalThis.window);
  panel.isRoot = true;
  panel.rootScan = { rpg: ["foo", "broken"], plugin: [] };
  panel.rootFilter = "all";
  const root = panel.buildSearchRoot();
  assert.equal(root.foo, globalThis.window.foo);
  assert.equal(Object.hasOwn(root, "broken"), false);

  panel.isRoot = false;
  panel.container = { needle: 1, nested: { needle: 2 } };
  await panel.runDeepSearch("needle");
  assert.equal(panel.deepSearchTruncated, true);
  assert.equal(panel.deepSearchLimitReason.length > 0, true);
  assert.equal(panel.deepSearching, false);

  // 没有匹配时清空截断原因
  panel.searchLimits = { ...SEARCH_LIMITS };
  await panel.runDeepSearch("needle");
  assert.equal(panel.deepSearchTruncated, false);
  assert.equal(panel.deepSearchLimitReason, "");

  // 扫描异常进入错误提示
  panel.buildSearchRoot = () => {
    throw new Error("root broken");
  };
  await panel.runDeepSearch("needle");
  assert.equal(alerts.at(-1).level, "error");
  assert.deepEqual(panel.deepSearchResults, []);
  panel.buildSearchRoot = globalVariableSearchMethods.buildSearchRoot;

  // 等待期间失活：不再扫描并清掉 searching
  panel.buildSearchRoot = () => ({ needle: 1 });
  const pending = panel.runDeepSearch("needle");
  panel.searchActive = false;
  await pending;
  assert.equal(panel.deepSearching, false);
  assert.deepEqual(panel.deepSearchResults, []);

  // 新搜索接管后旧搜索丢弃结果
  panel.searchActive = true;
  panel.buildSearchRoot = () => {
    throw new Error("should not run");
  };
  const stale = panel.runDeepSearch("needle");
  panel.cancelDeepSearch();
  await stale;
  assert.equal(panel.deepSearching, false);
  assert.equal(alerts.filter((entry) => entry.level === "error").length, 1);

  assert.equal(panel.searchActive, true);
  panel.scheduleSearch();
  assert.equal(panel.pagination.page, 1);
  assert.equal(panel.cleared, true);
  panel.toggleDeepSearch();
  assert.equal(panel.deepSearch, false);

  panel.jumpToSearchResult(null);
  panel.navigateTo = (path, options) => {
    panel.navigated = [path, options];
  };
  panel.jumpToSearchResult({ path: ["a", "b"] });
  assert.deepEqual(panel.navigated, [["a"], { highlightKey: "b" }]);
});

test("全局变量搜索上限：首次从存储合并、缓存复用与保存失败", () => {
  const alerts = captureAlerts();
  const stored = new Map();
  const fakeWindow = {
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  globalThis.window = fakeWindow;
  const panel = {
    ...globalVariableSearchMethods,
    limitStorage: {
      getItem: (key) => (stored.has(key) ? stored.get(key) : null),
      setItem: (key, value) => stored.set(key, value),
    },
    searchLimits: {},
    limitsDialog: { show: false },
    deepSearch: false,
    search: "",
    pagination: { page: 1, itemsPerPage: 10 },
    searchActive: false,
    searchTimer: 5,
    scheduleSearch() {
      this.scheduled = (this.scheduled || 0) + 1;
    },
  };

  stored.set(
    "limits",
    JSON.stringify({
      maxDepth: 8,
      maxResults: 77,
      maxNodes: "bad",
      maxKeysPerNode: -3,
      maxTimeMs: 250,
    }),
  );
  panel.loadSearchLimits();
  assert.equal(panel.searchLimits.maxDepth, 8);
  assert.equal(panel.searchLimits.maxResults, 77);
  assert.equal(panel.searchLimits.maxNodes, SEARCH_LIMITS.maxNodes);
  assert.equal(panel.searchLimits.maxKeysPerNode, SEARCH_LIMITS.maxKeysPerNode);
  assert.equal(panel.searchLimits.maxTimeMs, 250);

  stored.set("limits", JSON.stringify({ maxDepth: 99 }));
  panel.loadSearchLimits();
  assert.equal(panel.searchLimits.maxDepth, 8, "命中模块级缓存");

  panel.openSearchLimits();
  assert.equal(panel.limitsDialog.show, true);
  panel.resetSearchLimits();
  assert.equal(panel.limitsDialog.maxDepth, SEARCH_LIMITS.maxDepth);

  panel.limitsDialog = {
    show: true,
    maxDepth: 12.9,
    maxResults: 0,
    maxNodes: "x",
    maxKeysPerNode: 50,
    maxTimeMs: 1234,
  };
  panel.saveSearchLimits();
  assert.equal(panel.searchLimits.maxDepth, 12);
  assert.equal(panel.searchLimits.maxResults, SEARCH_LIMITS.maxResults);
  assert.equal(panel.searchLimits.maxKeysPerNode, 50);
  assert.equal(panel.searchLimits.maxTimeMs, 1234);
  assert.equal(panel.limitsDialog.show, false);
  assert.equal(panel.scheduled, 1);

  panel.limitStorage.setItem = () => {
    throw new Error("disk full");
  };
  panel.saveSearchLimits();
  assert.equal(alerts.at(-1).level, "warn");

  panel.searchTimer = 7;
  let cleared = null;
  fakeWindow.clearTimeout = (id) => {
    cleared = id;
  };
  panel.clearSearchTimer();
  assert.equal(cleared, 7);
  assert.equal(panel.searchTimer, null);
});
