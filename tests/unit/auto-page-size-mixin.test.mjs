import test from "node:test";
import assert from "node:assert/strict";

import {
  AUTO_PAGE_MIN_ROWS,
  measureAutoItemsPerPage,
  measureAutoPageLayout,
} from "../../cheat-engine/www/cheat/js/AutoPageSize.js";
import { autoPageSizeMixin } from "../../cheat-engine/www/cheat/js/AutoPageSizeMixin.js";

const methods = autoPageSizeMixin.methods;
const originalWindow = globalThis.window;
const originalDocument = globalThis.document;
const originalElement = globalThis.Element;
const originalResizeObserver = globalThis.ResizeObserver;

class FakeElement {
  constructor(rect = {}) {
    this.rect = {
      top: 0,
      left: 0,
      width: 100,
      height: 100,
      ...rect,
    };
    this.offsetParent = this;
    this.clientHeight = 0;
    this.scrollTop = 0;
  }

  getBoundingClientRect() {
    return this.rect;
  }

  closest() {
    return null;
  }

  querySelector() {
    return null;
  }

  querySelectorAll() {
    return [];
  }
}

function restoreGlobals() {
  globalThis.window = originalWindow;
  globalThis.document = originalDocument;
  globalThis.Element = originalElement;
  globalThis.ResizeObserver = originalResizeObserver;
}

function makePanel(extra = {}) {
  return {
    autoItemsPerPage: AUTO_PAGE_MIN_ROWS,
    autoPageSizeEnabled: true,
    ...methods,
    ...extra,
  };
}

/** 搭一个最小的假 DOM：pane + 一个可见数据表格。 */
function setupFakeDom() {
  globalThis.document = {};
  globalThis.Element = FakeElement;
  globalThis.window = {
    getComputedStyle: () => ({ paddingTop: "6px", paddingBottom: "10px" }),
  };

  const pane = new FakeElement({ top: 100, width: 800, height: 800 });
  pane.clientHeight = 800;
  pane.scrollTop = 0;

  const header = new FakeElement({ height: 30 });
  const footer = new FakeElement({ height: 40 });
  const row = new FakeElement({ height: 33 });
  const table = new FakeElement({ top: 300, width: 700, height: 500 });
  table.querySelector = (selector) => {
    if (selector === "thead") return header;
    if (selector === ".pagination-footer") return footer;
    if (selector === "tbody tr") return row;
    return null;
  };
  table.querySelectorAll = (selector) => (selector === "tbody tr" ? [row] : []);

  const root = new FakeElement();
  root.closest = (selector) =>
    selector === ".cheat-panel-scroll" ? pane : null;
  root.querySelectorAll = () => [table];

  return { pane, table, root, header, footer, row };
}

test("autoPageSizeMixin.data：自动行数从最小行数开始", () => {
  assert.deepEqual(autoPageSizeMixin.data.call({}), {
    autoItemsPerPage: AUTO_PAGE_MIN_ROWS,
  });
});

test("autoPageSizeMixin：生命周期启动 / 重新测量 / 清理", () => {
  const calls = [];
  const panel = makePanel({
    startAutoPageSizeWatch() {
      calls.push("start");
    },
    scheduleAutoPageSizeMeasure() {
      calls.push("schedule");
    },
    stopAutoPageSizeWatch() {
      calls.push("stop");
    },
  });

  autoPageSizeMixin.mounted.call(panel);
  panel.__autoPageRowHeight = 40;
  autoPageSizeMixin.activated.call(panel);
  assert.equal(panel.__autoPageRowHeight, 0);
  autoPageSizeMixin.updated.call(panel);
  autoPageSizeMixin.beforeUnmount.call(panel);

  assert.deepEqual(calls, [
    "start",
    "schedule",
    "schedule",
    "schedule",
    "stop",
  ]);
});

test("autoPageSizeMixin：updated 在表格布局依赖未变化时跳过 DOM 测量", () => {
  let scheduled = 0;
  const panel = makePanel({
    filteredTableItems: [1, 2],
    totalCount: 2,
    pagination: { page: 1, itemsPerPage: 10 },
    resolvedItemsPerPage: 10,
    tableHeaders: [{ key: "name" }],
    scheduleAutoPageSizeMeasure() {
      scheduled += 1;
    },
  });

  autoPageSizeMixin.updated.call(panel);
  autoPageSizeMixin.updated.call(panel);
  assert.equal(scheduled, 1);

  // 单元格值刷新但不影响表格结构时，updated 仍然跳过。
  panel.totalCount = 2;
  autoPageSizeMixin.updated.call(panel);
  assert.equal(scheduled, 1);

  panel.filteredTableItems = [1, 2, 3];
  panel.totalCount = 3;
  autoPageSizeMixin.updated.call(panel);
  assert.equal(scheduled, 2);

  panel.pagination = { page: 2, itemsPerPage: 10 };
  autoPageSizeMixin.updated.call(panel);
  assert.equal(scheduled, 3);

  let fallbackScheduled = 0;
  autoPageSizeMixin.updated.call({
    scheduleAutoPageSizeMeasure() {
      fallbackScheduled += 1;
    },
  });
  assert.equal(fallbackScheduled, 1);
});

test("autoPageSizeMixin.autoPageSizeLayoutSignature：兼容不同表格面板字段", () => {
  const mapsPanel = makePanel({
    filteredMaps: [1],
    pagination: { page: 2, itemsPerPage: 20 },
    tableHeaders: [{ key: "name" }],
    selectedTab: 3,
  });

  assert.deepEqual(methods.autoPageSizeLayoutSignature.call(mapsPanel), [
    [1],
    null,
    20,
    2,
    [{ key: "name" }],
    3,
  ]);

  const empty = methods.autoPageSizeLayoutSignature.call({});
  assert.equal(empty[0], null);
  assert.deepEqual(empty.slice(1), [null, null, null, null, null]);
});

test("autoPageSizeMixin.startAutoPageSizeWatch：监听滚动容器并在回调里重排", () => {
  let observed = null;
  let scheduled = 0;
  globalThis.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
    }

    observe(element) {
      observed = element;
    }

    disconnect() {}
  };

  const pane = {};
  const panel = makePanel({
    $el: {
      closest: (selector) => (selector === ".cheat-panel-scroll" ? pane : null),
    },
    scheduleAutoPageSizeMeasure() {
      scheduled += 1;
    },
  });

  methods.startAutoPageSizeWatch.call(panel);
  assert.equal(observed, pane);
  assert.ok(panel.__autoPageObserver);

  panel.__autoPageRowHeight = 40;
  panel.__autoPageObserver.callback();
  assert.equal(scheduled, 1);
  assert.equal(panel.__autoPageRowHeight, 0, "面板尺寸变化后重新采样行高");

  // 关闭自动的面板不注册观察器
  const disabled = makePanel({
    autoPageSizeEnabled: false,
    $el: { closest: () => pane },
  });
  methods.startAutoPageSizeWatch.call(disabled);
  assert.equal(disabled.__autoPageObserver, undefined);

  // 没有 $el / 找不到 pane 时安全返回
  assert.doesNotThrow(() =>
    methods.startAutoPageSizeWatch.call(makePanel({ $el: null })),
  );
  assert.doesNotThrow(() =>
    methods.startAutoPageSizeWatch.call(
      makePanel({ $el: { closest: () => null } }),
    ),
  );

  globalThis.ResizeObserver = originalResizeObserver;
});

test("autoPageSizeMixin.stopAutoPageSizeWatch：断开观察器并取消待执行帧", () => {
  let cancelled = null;
  globalThis.window = {
    cancelAnimationFrame(id) {
      cancelled = id;
    },
  };

  let disconnected = 0;
  const panel = makePanel({
    __autoPageObserver: {
      disconnect() {
        disconnected += 1;
      },
    },
    __autoPageFrame: 7,
  });

  methods.stopAutoPageSizeWatch.call(panel);
  assert.equal(disconnected, 1);
  assert.equal(cancelled, 7);
  assert.equal(panel.__autoPageObserver, null);
  assert.equal(panel.__autoPageFrame, 0);

  // 重复调用 / 没有帧时是空操作
  assert.doesNotThrow(() => methods.stopAutoPageSizeWatch.call(panel));
});

test("autoPageSizeMixin.scheduleAutoPageSizeMeasure：rAF 合并并调用测量", () => {
  let measured = 0;
  const callbacks = [];
  globalThis.window = {
    requestAnimationFrame(callback) {
      callbacks.push(callback);
      return 9;
    },
  };

  const panel = makePanel({
    measureAutoPageSize() {
      measured += 1;
    },
  });

  methods.scheduleAutoPageSizeMeasure.call(panel);
  assert.equal(panel.__autoPageFrame, 9);
  callbacks.shift()();
  assert.equal(panel.__autoPageFrame, 0);
  assert.equal(measured, 1);

  // 已有待执行帧时直接返回
  panel.__autoPageFrame = 3;
  methods.scheduleAutoPageSizeMeasure.call(panel);
  assert.equal(callbacks.length, 0);
  assert.equal(measured, 1);
  assert.equal(panel.__autoPageFrame, 3);
});

test("autoPageSizeMixin.measureAutoPageSize：写入测量结果并缓存行高", () => {
  try {
    const { root, row } = setupFakeDom();
    const panel = makePanel({ $el: root });

    methods.measureAutoPageSize.call(panel);
    assert.equal(panel.autoItemsPerPage, 15);
    assert.equal(panel.__autoPageRowHeight, 33);

    // 行内容换行导致行高变大时立即减少页大小，保证分页栏留在可视区
    row.rect.height = 66;
    methods.measureAutoPageSize.call(panel);
    assert.equal(panel.autoItemsPerPage, 7);
    assert.equal(panel.__autoPageRowHeight, 66);

    // 行高回落也不把页大小调回去，避免再次换行形成循环
    row.rect.height = 33;
    methods.measureAutoPageSize.call(panel);
    assert.equal(panel.autoItemsPerPage, 7);
    assert.equal(panel.__autoPageRowHeight, 66);

    // 面板尺寸变化 / 重新激活后清空缓存，重新采样
    panel.__autoPageRowHeight = 0;
    methods.measureAutoPageSize.call(panel);
    assert.equal(panel.autoItemsPerPage, 15);
    assert.equal(panel.__autoPageRowHeight, 33);

    // 关闭自动 / 无法测量时保留原值
    const disabled = makePanel({ $el: root, autoPageSizeEnabled: false });
    methods.measureAutoPageSize.call(disabled);
    assert.equal(disabled.autoItemsPerPage, AUTO_PAGE_MIN_ROWS);

    const noDom = makePanel({ $el: null });
    methods.measureAutoPageSize.call(noDom);
    assert.equal(noDom.autoItemsPerPage, AUTO_PAGE_MIN_ROWS);
  } finally {
    restoreGlobals();
  }
});

test("measureAutoPageLayout：返回行数与测量行高，可复用缓存行高", () => {
  try {
    const { root, table } = setupFakeDom();

    assert.deepEqual(measureAutoPageLayout(root), { rows: 15, rowHeight: 33 });
    assert.deepEqual(measureAutoPageLayout(root, 66), {
      rows: 7,
      rowHeight: 33,
    });
    assert.deepEqual(measureAutoPageLayout(root, -1), {
      rows: 15,
      rowHeight: 33,
    });

    // 只取第一行会低估后续长描述行的高度，取当前页最高行。
    table.querySelectorAll = (selector) =>
      selector === "tbody tr"
        ? [new FakeElement({ height: 33 }), new FakeElement({ height: 66 })]
        : [];
    assert.deepEqual(measureAutoPageLayout(root), { rows: 7, rowHeight: 66 });
  } finally {
    restoreGlobals();
  }
});

test("measureAutoItemsPerPage：按可用高度计算，并跳过隐藏 / 弹窗表格", () => {
  try {
    const { root, table, pane } = setupFakeDom();

    assert.equal(measureAutoItemsPerPage(root), 15);

    // 面板滚动后仍然只算可见高度
    pane.scrollTop = 50;
    assert.equal(measureAutoItemsPerPage(root), 14);

    // 隐藏表格（v-window 非当前页）不参与
    table.offsetParent = null;
    assert.equal(measureAutoItemsPerPage(root), 0);
    table.offsetParent = table;

    // 弹窗里的表格不参与
    table.closest = (selector) =>
      selector === ".v-dialog" ? new FakeElement() : null;
    assert.equal(measureAutoItemsPerPage(root), 0);

    // 没有表格 / 不在滚动面板里
    root.querySelectorAll = () => [];
    assert.equal(measureAutoItemsPerPage(root), 0);
    root.closest = () => null;
    assert.equal(measureAutoItemsPerPage(root), 0);

    // 非 Element 入参
    assert.equal(measureAutoItemsPerPage({}), 0);
  } finally {
    restoreGlobals();
  }
});
