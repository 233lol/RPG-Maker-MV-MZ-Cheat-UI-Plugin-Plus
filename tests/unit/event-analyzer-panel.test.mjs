import test from "node:test";
import assert from "node:assert/strict";

import EventAnalyzerPanel, {
  countNodes,
  flattenNodes,
} from "../../cheat-engine/www/cheat/panels/EventAnalyzerPanel.js";

test("flattenNodes：分支 / 循环 / 选项 / 战斗 / 公共事件引用", () => {
  const nodes = [
    { kind: "command", code: 121, label: "Switch", commandIndex: 0 },
    {
      kind: "branch",
      condition: "Switch 1",
      trueNodes: [{ kind: "command", code: 101, label: "Text" }],
      falseNodes: [{ kind: "command", code: 102, label: "Choices" }],
    },
    {
      kind: "loop",
      bodyNodes: [{ kind: "command", code: 230, label: "Wait" }],
    },
    {
      kind: "choices",
      choiceTexts: ["Yes", "No"],
      branches: [
        { label: "Yes", nodes: [{ kind: "command", code: 121, label: "A" }] },
        { label: "No", nodes: [] },
      ],
    },
    {
      kind: "battle",
      label: "Battle",
      sections: [
        { label: "Win", nodes: [{ kind: "command", code: 121, label: "W" }] },
      ],
    },
    {
      kind: "event-ref",
      label: "Common",
      nodes: [{ kind: "command", code: 122, label: "V" }],
    },
    { kind: "cycle-ref", label: "Cycle", nodes: [] },
    null,
  ];

  const rows = flattenNodes(nodes);

  assert.equal(rows.length > 10, true);
  assert.equal(rows[0].depth, 0);
  assert.equal(
    rows.some((row) => row.label === "ELSE"),
    true,
  );
  assert.equal(
    rows.some((row) => row.label === "LOOP"),
    true,
  );
  assert.equal(
    rows.some((row) => row.label === "WHEN: Yes"),
    true,
  );
  assert.equal(
    rows.some((row) => row.label === "Win"),
    true,
  );
  assert.equal(
    rows.some((row) => row.label === "Cycle"),
    true,
  );
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length);
});

test("flattenNodes：超大子树不会因展开运算符爆栈", () => {
  const huge = Array.from({ length: 150000 }, (_, index) => ({
    kind: "command",
    code: 121,
    label: "Command " + index,
  }));
  const rows = flattenNodes([
    { kind: "event-ref", label: "Huge Common Event", nodes: huge },
  ]);

  assert.equal(rows.length, huge.length + 1);
  assert.equal(rows[1].depth, 1);
});

test("flattenNodes：截断的公共事件使用警告图标", () => {
  const rows = flattenNodes([
    {
      kind: "event-ref",
      label: "Common Event [9] (expansion stopped: node limit)",
      truncated: true,
      nodes: [],
    },
  ]);

  assert.equal(rows[0].icon, "mdi-alert-circle-outline");
});

test("countNodes：递归统计所有节点", () => {
  const nodes = [
    { kind: "command" },
    { kind: "branch", trueNodes: [{ kind: "command" }], falseNodes: [] },
    { kind: "loop", bodyNodes: [{ kind: "command" }] },
    {
      kind: "choices",
      branches: [{ nodes: [{ kind: "command" }] }, { nodes: [] }],
    },
    { kind: "battle", sections: [{ nodes: [{ kind: "command" }] }] },
    { kind: "event-ref", nodes: [{ kind: "command" }] },
  ];

  assert.equal(countNodes(nodes), 11);
  assert.equal(countNodes([]), 0);
});

function makePanel(overrides = {}) {
  const panel = {
    ...EventAnalyzerPanel.methods,

    entryMode: "facing",
    rootType: "map",
    selectedMapId: 1,
    selectedEventId: 3,
    selectedPageIndex: 0,
    eventSearch: "",
    nearbySearch: "",
    referenceSearch: "",
    availableMaps: [],
    browseRows: [],
    nearbyEvents: [],
    facingEvent: null,
    loadingMaps: false,
    hasSelection: false,
    selectedTitle: "",
    selectedSubtitle: "",
    selectedRecord: null,
    selectedKind: "map",
    pageOptions: [],
    detailTab: "overview",
    treeRows: [],
    commandsPage: 1,
    commandsPerPage: 100,
    referenceRows: [],
    conditionLines: [],
    commandCount: 0,
    triggerLabel: "",
    error: "",
    db: null,
    tracer: null,
    timer: null,

    $nextTick(callback) {
      if (callback) callback();
    },

    ...overrides,
  };

  for (const [name, fn] of Object.entries(EventAnalyzerPanel.computed)) {
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  return panel;
}

test("EventAnalyzerPanel：模式 / 类型 / 页签 / 搜索过滤", () => {
  const panel = makePanel({
    nearbyEvents: [
      { id: 1, name: "Slime", distance: 2 },
      { id: 2, name: "Chest", distance: 5 },
    ],
    browseRows: [
      { id: 1, name: "Slime" },
      { id: 2, name: "Chest" },
    ],
    referenceRows: [
      { label: "Door", id: 1, type: "switch", source: "Page" },
      { label: "Steps", id: 2, type: "variable", source: "Command" },
    ],
  });

  assert.equal(panel.entryModes.length, 5);
  assert.equal(panel.entryModes.at(-1).value, "search");
  assert.equal(
    panel.entryModes.some((mode) => mode.value === "recent"),
    true,
  );
  assert.equal(panel.rootTypes.length, 3);
  assert.equal(panel.tabs.length, 3);

  panel.nearbySearch = "  slime  ";
  assert.equal(panel.filteredNearbyEvents.length, 1);
  panel.nearbySearch = "slime 2";
  assert.equal(panel.filteredNearbyEvents.length, 0);

  panel.eventSearch = "chest 2";
  assert.equal(panel.filteredBrowseRows.length, 1);
  panel.eventSearch = "chest 3";
  assert.equal(panel.filteredBrowseRows.length, 0);

  panel.referenceSearch = "door page";
  assert.equal(panel.filteredReferenceRows.length, 1);
  panel.referenceSearch = "door command";
  assert.equal(panel.filteredReferenceRows.length, 0);
});

test("EventAnalyzerPanel：触发方式文案", () => {
  const panel = makePanel();

  const none = panel.mapTriggerLabel(null);
  assert.ok(none);
  assert.ok(panel.mapTriggerLabel({ trigger: 0 }));
  assert.notEqual(panel.mapTriggerLabel({ trigger: 1 }), none);
  assert.notEqual(panel.mapTriggerLabel({ trigger: 2 }), none);
  assert.notEqual(panel.mapTriggerLabel({ trigger: 3 }), none);
  assert.notEqual(panel.mapTriggerLabel({ trigger: 4 }), none);
  assert.equal(
    new Set(
      [0, 1, 2, 3, 4].map((trigger) => panel.mapTriggerLabel({ trigger })),
    ).size,
    5,
  );
});

test("EventAnalyzerPanel：applyTrace 生成指令树 / 引用 / 条件", () => {
  const originalWindow = globalThis.window;
  const game = {
    $dataSystem: {
      switches: { 1: "Door" },
      variables: { 2: "Steps" },
    },
    $gameSwitches: { value: () => true, setValue() {} },
    $gameVariables: { value: () => 5, setValue() {} },
    $gameSelfSwitches: { value: () => false, setValue() {} },
  };
  globalThis.window = game;

  try {
    const panel = makePanel();
    const trace = {
      kind: "root",
      eventKind: "map",
      nodes: [
        { kind: "command", code: 121, label: "Switch" },
        { kind: "branch", condition: "c", trueNodes: [], falseNodes: [] },
      ],
      conditions: { switch1Valid: true, switch1Id: 1 },
    };
    const page = {
      trigger: 0,
      list: [{ code: 121, parameters: [1, 1, 0] }],
    };

    panel.applyTrace(trace, page, page.list);

    assert.equal(panel.hasSelection, true);
    assert.equal(panel.treeRows.length > 0, true);
    assert.equal(panel.commandCount > 0, true);
    assert.equal(panel.conditionLines.length, 1);
    assert.equal(panel.referenceRows.length, 1);
    assert.equal(panel.referenceRows[0].value, true);
    assert.ok(panel.triggerLabel);

    panel.applyTrace(null, page, page.list);
    assert.equal(panel.hasSelection, false);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：指令树按页渲染，大事件只显示当前页", () => {
  const rows = Array.from({ length: 250 }, (_, index) => ({
    id: index + 1,
    depth: 0,
    icon: "mdi-chevron-right",
    label: "Command " + index,
  }));
  const panel = makePanel({
    treeRows: rows,
    commandsPage: 1,
    commandsPerPage: 100,
  });

  assert.equal(panel.showCommandsPaging, true);
  assert.equal(panel.paginatedTreeRows.length, 100);
  assert.equal(panel.paginatedTreeRows[0].label, "Command 0");

  panel.onCommandsPageChange(3);
  assert.equal(panel.commandsPage, 3);
  assert.equal(panel.paginatedTreeRows.length, 50);
  assert.equal(panel.paginatedTreeRows[0].label, "Command 200");

  panel.setCommandsPerPage(50);
  assert.equal(panel.commandsPerPage, 50);
  assert.equal(panel.commandsPage, 1);
  assert.equal(panel.paginatedTreeRows.length, 50);

  const small = makePanel({
    treeRows: rows.slice(0, 80),
    commandsPerPage: 500,
  });

  assert.equal(small.showCommandsPaging, false);
  assert.equal(small.paginatedTreeRows.length, 80);
});

test("EventAnalyzerPanel.applyInitialSelection：定位到指定地图 / 事件", async () => {
  const calls = [];
  const panel = makePanel({
    initialMapId: 7,
    initialEventId: 12,
    db: { getCurrentMapId: () => 99 },
    refreshBrowse: async () => calls.push("browse"),
    buildInspector: async () => calls.push("inspect"),
  });

  await panel.applyInitialSelection();

  assert.equal(panel.entryMode, "browse");
  assert.equal(panel.rootType, "map");
  assert.equal(panel.selectedMapId, 7);
  assert.equal(panel.selectedEventId, 12);
  assert.equal(panel.selectedPageIndex, 0);
  assert.deepEqual(calls, ["browse", "inspect"]);
});

test("EventAnalyzerPanel：写入引用失败时保留可读状态", () => {
  const originalWindow = globalThis.window;
  const game = {
    $dataSystem: {},
    $gameSwitches: {
      value: () => false,
      setValue() {
        throw new Error("boom");
      },
    },
    $gameVariables: { value: () => 0, setValue() {} },
    $gameSelfSwitches: { value: () => false, setValue() {} },
  };
  globalThis.window = game;

  try {
    const panel = makePanel();
    const row = { type: "switch", id: 1, value: false };

    assert.doesNotThrow(() => panel.onReferenceChange(row, true));
    assert.equal(row.value, false);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("EventAnalyzerPanel：最近触发列表、清空与打开触发项", async () => {
  const { clearEventTrace, recordEventTrace, getEventTraceEntries } =
    await import("../../cheat-engine/www/cheat/js/event-analyzer/EventTrace.js");
  clearEventTrace();
  recordEventTrace({
    kind: "map",
    mapId: 2,
    eventId: 4,
    name: "Chest",
    x: 5,
    y: 6,
  });
  recordEventTrace({
    kind: "common",
    mapId: 2,
    eventId: 1,
    name: "Heal",
  });

  const selected = [];
  const built = [];
  const panel = makePanel({
    entryMode: "recent",
    db: {},
    recentEvents: getEventTraceEntries(),
    selectEvent(mapId, eventId) {
      selected.push(["map", mapId, eventId]);
    },
    async buildInspector() {
      built.push("built");
    },
  });

  assert.equal(panel.recentEvents.length, 2);
  assert.match(panel.recentEventDetail(panel.recentEvents[0]), /公共事件/);
  assert.match(panel.recentEventDetail(panel.recentEvents[1]), /地图 2/);
  assert.match(panel.recentEventDetail(panel.recentEvents[1]), /5, 6/);

  await panel.openRecentEvent(panel.recentEvents[1]);
  assert.deepEqual(selected, [["map", 2, 4]]);

  await panel.openRecentEvent(panel.recentEvents[0]);
  assert.equal(panel.selectedKind, "common");
  assert.equal(panel.selectedEventId, 1);
  assert.deepEqual(built, ["built"]);

  // 没有 db / 空条目直接返回
  await panel.openRecentEvent(null);
  panel.db = null;
  await panel.openRecentEvent(panel.recentEvents[0]);

  panel.clearRecentEvents();
  assert.deepEqual(panel.recentEvents, []);
  assert.deepEqual(getEventTraceEntries(), []);
});
