import test from "node:test";
import assert from "node:assert/strict";

import FeatureFinder from "../../cheat-engine/www/cheat/components/FeatureFinder.js";

const entries = [
  {
    id: "panel-map",
    label: "Map event",
    type: "panel",
    panel: "map-event-panel",
    keywords: ["map", "event"],
  },
  {
    id: "setting-theme",
    label: "Theme",
    type: "setting",
    panel: "appearance-panel",
    keywords: ["theme", "color"],
  },
  {
    id: "shortcut-quick-save",
    label: "Quick save",
    type: "shortcut",
    panel: "shortcut-panel",
    keywords: ["save"],
    shortcut: "Ctrl + S",
  },
];

function makePanel(extra = {}) {
  return {
    search: "",
    selectedIndex: 0,
    entries,
    ...FeatureFinder.methods,
    ...extra,
  };
}

test("FeatureFinder.data / props / emits", () => {
  assert.deepEqual(FeatureFinder.data.call({}), {
    search: "",
    selectedIndex: 0,
  });
  assert.equal(FeatureFinder.props.modelValue.default, false);
  assert.deepEqual(FeatureFinder.props.entries.default(), []);
  assert.deepEqual(FeatureFinder.emits, ["update:modelValue", "select"]);
});

test("FeatureFinder：搜索结果与类型文案", () => {
  const panel = makePanel({ search: "save" });
  assert.deepEqual(
    FeatureFinder.computed.results.call(panel).map((entry) => entry.id),
    ["shortcut-quick-save"],
  );

  const all = makePanel();
  Object.defineProperty(all, "results", {
    get() {
      return FeatureFinder.computed.results.call(this);
    },
  });
  assert.match(FeatureFinder.computed.resultSummary.call(all), /3/);

  assert.equal(FeatureFinder.methods.typeLabel.call(panel, "setting"), "设置");
  assert.equal(
    FeatureFinder.methods.typeLabel.call(panel, "shortcut"),
    "快捷键",
  );
  assert.equal(FeatureFinder.methods.typeLabel.call(panel, "panel"), "面板");
});

test("FeatureFinder.onKeyDown：方向键 / 回车 / Esc", () => {
  const events = [];
  const preventDefault = () => events.push("prevent");
  const panel = makePanel({
    results: entries,
    $emit(event, value) {
      events.push([event, value]);
    },
  });

  FeatureFinder.methods.onKeyDown.call(panel, {
    key: "ArrowDown",
    preventDefault,
  });
  assert.equal(panel.selectedIndex, 1);

  FeatureFinder.methods.onKeyDown.call(panel, {
    key: "ArrowUp",
    preventDefault,
  });
  assert.equal(panel.selectedIndex, 0);

  panel.choose = (entry) => events.push(["choose", entry.id]);
  FeatureFinder.methods.onKeyDown.call(panel, { key: "Enter", preventDefault });
  assert.deepEqual(events.at(-1), ["choose", "panel-map"]);

  FeatureFinder.methods.onKeyDown.call(panel, {
    key: "Escape",
    preventDefault,
  });
  assert.deepEqual(events.at(-1), ["update:modelValue", false]);

  // 其它键 / 空事件不处理
  FeatureFinder.methods.onKeyDown.call(panel, { key: "a", preventDefault });
  assert.doesNotThrow(() => FeatureFinder.methods.onKeyDown.call(panel, null));
});

test("FeatureFinder.moveSelection：循环移动与空列表", () => {
  const panel = makePanel({ selectedIndex: 0, results: entries });

  FeatureFinder.methods.moveSelection.call(panel, 1);
  assert.equal(panel.selectedIndex, 1);

  panel.selectedIndex = 0;
  FeatureFinder.methods.moveSelection.call(panel, -1);
  assert.equal(panel.selectedIndex, 2);

  panel.results = [];
  FeatureFinder.methods.moveSelection.call(panel, 1);
  assert.equal(panel.selectedIndex, 2);
});

test("FeatureFinder.choose：先选中再关闭", () => {
  const emitted = [];
  const panel = makePanel({
    $emit(event, value) {
      emitted.push([event, value]);
    },
  });

  FeatureFinder.methods.choose.call(panel, entries[1]);
  assert.deepEqual(emitted, [
    ["select", entries[1]],
    ["update:modelValue", false],
  ]);
});

test("FeatureFinder.ensureVisible：滚动到当前项", () => {
  const scrolled = [];
  const panel = makePanel({
    $nextTick(callback) {
      callback();
    },
    $el: {
      querySelector: () => ({
        scrollIntoView(options) {
          scrolled.push(options);
        },
      }),
    },
  });

  FeatureFinder.methods.ensureVisible.call(panel);
  assert.deepEqual(scrolled, [{ block: "nearest" }]);

  // 找不到活动项 / 没有 scrollIntoView / 没有根节点时安全返回
  for (const $el of [
    { querySelector: () => null },
    { querySelector: () => ({}) },
    null,
    {},
  ]) {
    assert.doesNotThrow(() =>
      FeatureFinder.methods.ensureVisible.call(
        makePanel({
          $nextTick(callback) {
            callback();
          },
          $el,
        }),
      ),
    );
  }
});

test("FeatureFinder watch：搜索重置 / 选中项滚动 / 打开时聚焦搜索框", () => {
  const calls = [];
  const panel = makePanel({
    selectedIndex: 4,
    ensureVisible() {
      calls.push("ensureVisible");
    },
  });

  FeatureFinder.watch.search.call(panel);
  assert.equal(panel.selectedIndex, 0);

  FeatureFinder.watch.selectedIndex.call(panel);
  assert.deepEqual(calls, ["ensureVisible"]);

  const field = {
    focused: 0,
    focus() {
      this.focused += 1;
    },
  };
  const opened = makePanel({
    search: "old",
    selectedIndex: 3,
    $refs: { search: field },
    $nextTick(callback) {
      callback();
    },
  });

  FeatureFinder.watch.modelValue.call(opened, true);
  assert.equal(opened.search, "");
  assert.equal(opened.selectedIndex, 0);
  assert.equal(field.focused, 1);

  // 关闭时不清空搜索词
  opened.search = "keep";
  FeatureFinder.watch.modelValue.call(opened, false);
  assert.equal(opened.search, "keep");

  // 没有搜索框时也不报错
  assert.doesNotThrow(() =>
    FeatureFinder.watch.modelValue.call(
      makePanel({
        $refs: { search: null },
        $nextTick(callback) {
          callback();
        },
      }),
      true,
    ),
  );
});
