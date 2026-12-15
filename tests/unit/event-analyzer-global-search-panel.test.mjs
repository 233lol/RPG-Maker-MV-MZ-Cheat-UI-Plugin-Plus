import test from "node:test";
import assert from "node:assert/strict";

import EventAnalyzerPanel from "../../cheat-engine/www/cheat/panels/EventAnalyzerPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

function emptySearchState() {
  return {
    running: false,
    stop: false,
    done: 0,
    total: 0,
    truncated: false,
    scanned: false,
    scannedQuery: "",
    scannedScope: "all",
  };
}

function makePanel(overrides = {}) {
  const panel = {
    ...EventAnalyzerPanel.methods,

    entryMode: "search",
    rootType: "map",
    selectedMapId: 0,
    selectedEventId: 0,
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
    globalQuery: "",
    globalScope: "all",
    globalResults: [],
    searchPage: 1,
    selectedSearchRowId: "",
    globalSearch: emptySearchState(),
    globalSearchRunId: 0,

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

function makeSearchDb() {
  const commonRecord = {
    id: 1,
    name: "Heal Common",
    list: [{ code: 401, parameters: ["Heal from common"] }],
  };
  const troopRecord = {
    id: 2,
    name: "Heal Troop",
    pages: [{ list: [{ code: 355, parameters: ["healBattle()"] }] }],
  };
  const townEvents = [
    null,
    {
      id: 1,
      name: "Town NPC",
      pages: [{ list: [{ code: 401, parameters: ["Heal in town"] }] }],
    },
  ];
  const caveData = {
    events: [
      null,
      {
        id: 3,
        name: "Cave",
        pages: [{ list: [{ code: 355, parameters: ["const healCave = 1;"] }] }],
      },
    ],
  };

  return {
    getAllCommonEvents: () => [{ id: 1, name: "Heal Common" }],
    getCommonEvent: (id) => (Number(id) === 1 ? commonRecord : null),
    getAllBattleTroops: () => [{ id: 2, name: "Heal Troop" }],
    getBattleTroop: (id) => (Number(id) === 2 ? troopRecord : null),
    getAllMapInfos: () => [
      { id: 1, name: "Town" },
      { id: 2, name: "Cave" },
    ],
    getCurrentMapId: () => 1,
    isMapLoaded: (id) => Number(id) === 1,
    getMapEvents: (id) => (Number(id) === 1 ? townEvents : []),
    loadMapData: async (id) => (Number(id) === 2 ? caveData : null),
  };
}

test("runGlobalSearch：扫描公共事件 / 敌群 / 当前地图与异步地图文件", async () => {
  const panel = makePanel({ db: makeSearchDb(), globalQuery: "  HEAL " });

  await panel.runGlobalSearch();

  assert.equal(panel.error, "");
  assert.equal(panel.globalSearch.running, false);
  assert.equal(panel.globalSearch.scanned, true);
  assert.equal(panel.globalSearch.scannedQuery, "heal");
  assert.equal(panel.globalSearch.scannedScope, "all");
  assert.equal(panel.globalSearch.done, 2);
  assert.equal(panel.globalSearch.total, 2);
  assert.equal(panel.globalSearch.truncated, false);

  assert.deepEqual(
    panel.globalResults.map((row) => [row.source, row.kind, row.eventId]),
    [
      ["common", "event", 1],
      ["common", "message", 1],
      ["battle", "event", 2],
      ["battle", "script", 2],
      ["map", "message", 1],
      ["map", "script", 3],
    ],
  );
  assert.equal(panel.searchStale, false);

  panel.globalQuery = "other";
  assert.equal(panel.searchStale, true);
  panel.globalQuery = " HEAL ";
  assert.equal(panel.searchStale, false);
  panel.globalScope = "message";
  assert.equal(panel.searchStale, true);

  await panel.runGlobalSearch();
  assert.equal(panel.searchStale, false);
  assert.equal(panel.globalSearch.scannedScope, "message");
  assert.deepEqual(
    panel.globalResults.map((row) => row.kind),
    ["message", "message"],
  );

  // 非法范围回退 all
  panel.globalScope = "not-a-scope";
  await panel.runGlobalSearch();
  assert.equal(panel.globalSearch.scannedScope, "all");
  assert.equal(panel.globalResults.length, 6);
});

test("runGlobalSearch：空关键词 / 无数据库 / 缺少可选来源时安全返回", async () => {
  const originalHandler = Alert.handler;
  const messages = [];
  Alert.handler = (level, message) => messages.push([level, message]);

  try {
    const panel = makePanel({ globalQuery: "   " });
    await panel.runGlobalSearch();
    assert.equal(messages.at(-1)[0], "warn");
    assert.equal(panel.globalSearch.running, false);
    assert.equal(panel.globalResults.length, 0);

    let reloaded = 0;
    const noDb = makePanel({
      globalQuery: "heal",
      reload() {
        reloaded += 1;
      },
    });
    await noDb.runGlobalSearch();
    assert.equal(reloaded, 1);
    assert.equal(noDb.globalResults.length, 0);

    // 没有公共事件 / 敌群方法、loadMapData 返回空时只走地图分支
    const minimal = makePanel({
      globalQuery: "heal",
      db: {
        getAllMapInfos: () => [{ id: 4, name: "Empty" }],
        getCurrentMapId: () => 4,
        isMapLoaded: () => false,
        loadMapData: async () => null,
      },
    });
    await minimal.runGlobalSearch();
    assert.equal(minimal.globalSearch.done, 1);
    assert.equal(minimal.globalSearch.scanned, true);
    assert.deepEqual(minimal.globalResults, []);
  } finally {
    Alert.handler = originalHandler;
  }
});

test("runGlobalSearch：达到 500 条上限时提前停止并标记截断", async () => {
  const commands = Array.from({ length: 520 }, (_, index) => ({
    code: 401,
    parameters: [`heal ${index}`],
  }));
  const panel = makePanel({
    globalQuery: "heal",
    db: {
      getAllMapInfos: () => [{ id: 1, name: "Big" }],
      getCurrentMapId: () => 1,
      isMapLoaded: () => true,
      getMapEvents: () => [
        { id: 1, name: "Big Event", pages: [{ list: commands }] },
      ],
    },
  });

  await panel.runGlobalSearch();

  assert.equal(panel.globalResults.length, 500);
  assert.equal(panel.globalSearch.truncated, true);
  assert.equal(panel.globalSearchLimit, 500);
  assert.equal(panel.globalSearch.done, 1);
  assert.equal(panel.globalSearch.running, false);
});

test("runGlobalSearch：可中途停止，重置会丢弃进行中的旧结果", async () => {
  let panel;
  const stopped = makePanel({
    globalQuery: "heal",
    db: {
      getAllMapInfos: () => [
        { id: 1, name: "A" },
        { id: 2, name: "B" },
        { id: 3, name: "C" },
      ],
      loadMapData: async (id) => {
        if (Number(id) === 1) {
          stopped.globalSearch.stop = true;
        }

        return {
          events: [
            null,
            {
              id: Number(id),
              name: `Heal ${id}`,
              pages: [{ list: [{ code: 401, parameters: ["heal"] }] }],
            },
          ],
        };
      },
    },
  });
  await stopped.runGlobalSearch();

  assert.equal(stopped.globalSearch.stop, false);
  assert.equal(stopped.globalSearch.scanned, true);
  assert.equal(stopped.globalSearch.done, 1);
  assert.equal(
    stopped.globalResults.every((row) => row.mapId === 1),
    true,
  );

  // 每 8 张地图让出一次主线程，8 张都能扫完
  const eight = makePanel({
    globalQuery: "heal",
    db: {
      getAllMapInfos: () =>
        Array.from({ length: 8 }, (_, index) => ({
          id: index + 1,
          name: `Map ${index + 1}`,
        })),
      loadMapData: async (id) => ({
        events: [
          null,
          {
            id: 1,
            name: "NPC",
            pages: [{ list: [{ code: 401, parameters: ["heal"] }] }],
          },
        ],
      }),
    },
  });
  await eight.runGlobalSearch();
  assert.equal(eight.globalSearch.done, 8);
  assert.equal(eight.globalResults.length, 8);
  assert.equal(eight.globalSearch.truncated, false);

  // 读取第一张地图期间被 reset 时，旧任务不能把结果写回来
  panel = makePanel({
    globalQuery: "heal",
    db: {
      getAllMapInfos: () => [
        { id: 1, name: "A" },
        { id: 2, name: "B" },
      ],
      loadMapData: async () => {
        panel.resetGlobalSearch();

        return {
          events: [
            null,
            {
              id: 1,
              name: "Heal",
              pages: [{ list: [{ code: 401, parameters: ["heal"] }] }],
            },
          ],
        };
      },
    },
  });
  await panel.runGlobalSearch();

  assert.deepEqual(panel.globalResults, []);
  assert.equal(panel.selectedSearchRowId, "");
  assert.equal(panel.globalSearch.running, false);
  assert.equal(panel.globalSearch.scanned, false);
  assert.equal(panel.searchPage, 1);
});

test("runGlobalSearch：读取异常写入 error，保留已收集结果并结束运行态", async () => {
  const panel = makePanel({
    globalQuery: "heal",
    db: {
      getAllMapInfos: () => [
        { id: 1, name: "A" },
        { id: 2, name: "B" },
      ],
      loadMapData: async (id) => {
        if (Number(id) === 2) {
          throw new Error("map read failed");
        }

        return {
          events: [
            null,
            {
              id: 1,
              name: "Heal A",
              pages: [{ list: [{ code: 401, parameters: ["heal"] }] }],
            },
          ],
        };
      },
    },
  });

  await panel.runGlobalSearch();

  assert.equal(panel.error, "map read failed");
  assert.equal(panel.globalSearch.running, false);
  assert.equal(panel.globalSearch.scanned, true);
  assert.equal(panel.globalSearch.done, 1);
  assert.equal(panel.globalResults.length, 2);
});

test("openGlobalResult：按来源设置选中状态并打开对应检查器", async () => {
  const built = [];
  const panel = makePanel({
    db: {},
    selectedMapId: 9,
    buildInspector: async () => {
      built.push({
        kind: panel.selectedKind,
        mapId: panel.selectedMapId,
        eventId: panel.selectedEventId,
        pageIndex: panel.selectedPageIndex,
        rowId: panel.selectedSearchRowId,
      });
    },
  });

  await panel.openGlobalResult({
    id: "map-row",
    source: "map",
    mapId: 7,
    mapName: "Town",
    eventId: 3,
    page: 2,
  });
  assert.deepEqual(built.at(-1), {
    kind: "map",
    mapId: 7,
    eventId: 3,
    pageIndex: 1,
    rowId: "map-row",
  });

  await panel.openGlobalResult({
    id: "common-row",
    source: "common",
    mapId: 0,
    eventId: 4,
    page: 0,
  });
  assert.deepEqual(built.at(-1), {
    kind: "common",
    mapId: 7,
    eventId: 4,
    pageIndex: 0,
    rowId: "common-row",
  });

  await panel.openGlobalResult(null);
  assert.equal(built.length, 2);

  panel.db = null;
  await panel.openGlobalResult({ id: "ignored", source: "map" });
  assert.equal(built.length, 2);
});

test("buildInspector：全图检索模式按 selectedKind 分派到公共 / 敌群检查器", async () => {
  let common = 0;
  let battle = 0;
  const panel = makePanel({
    entryMode: "search",
    db: {},
    tracer: {},
    selectedEventId: 5,
    buildCommonInspector: () => {
      common += 1;
    },
    buildBattleInspector: () => {
      battle += 1;
    },
  });

  panel.selectedKind = "common";
  await panel.buildInspector();
  assert.equal(common, 1);

  panel.selectedKind = "battle";
  await panel.buildInspector();
  assert.equal(battle, 1);
  assert.equal(common, 1);
});

test("reload：全图检索模式下清空旧结果与选中状态", () => {
  const panel = makePanel({
    entryMode: "search",
    hasSelection: true,
    selectedEventId: 6,
    selectedSearchRowId: "old",
    globalResults: [{ id: "old" }],
    globalSearch: { ...emptySearchState(), scanned: true, scannedQuery: "x" },
    createDatabase() {
      return {
        game: { $dataSystem: {} },
        db: {
          getAllMapInfos: () => [{ id: 1, name: "Town" }],
          getCurrentMapId: () => 1,
        },
      };
    },
  });
  let built = 0;
  panel.buildInspector = () => {
    built += 1;
  };

  panel.reload();

  assert.equal(panel.error, "");
  assert.equal(panel.availableMaps.length, 1);
  assert.equal(panel.hasSelection, false);
  assert.equal(panel.selectedEventId, 0);
  assert.deepEqual(panel.globalResults, []);
  assert.equal(panel.selectedSearchRowId, "");
  assert.equal(panel.globalSearch.scanned, false);
  assert.equal(panel.selectedMapId, 1);
  assert.equal(built, 0);
});

test("globalKindLabel / globalResultLocation：所有类型与来源文案", () => {
  const panel = makePanel();

  const kinds = [
    "event",
    "message",
    "script",
    "comment",
    "plugin",
    "unknown",
  ].map((kind) => panel.globalKindLabel(kind));

  assert.equal(new Set(kinds.slice(0, 5)).size, 5);
  assert.equal(kinds[5], kinds[0]);
  for (const label of kinds) {
    assert.ok(label);
  }

  assert.equal(
    panel.globalResultLocation({
      source: "map",
      mapId: 3,
      mapName: "Town",
      eventId: 5,
      page: 0,
    }),
    t("eventAnalyzer.globalResultMapLocation", { map: "Town", event: 5 }),
  );
  assert.equal(
    panel.globalResultLocation({
      source: "map",
      mapId: 3,
      mapName: "",
      eventId: 5,
      page: 2,
    }),
    `${t("eventAnalyzer.globalResultMapLocation", {
      map: 3,
      event: 5,
    })} · ${t("eventAnalyzer.pageNumber", { page: 2 })}`,
  );
  assert.equal(
    panel.globalResultLocation({
      source: "common",
      eventId: 4,
      page: 0,
    }),
    t("eventAnalyzer.commonEventSubtitle", { id: 4 }),
  );
  assert.equal(
    panel.globalResultLocation({
      source: "battle",
      eventId: 8,
      page: 1,
    }),
    `${t("eventAnalyzer.battleEventSubtitle", { id: 8 })} · ${t(
      "eventAnalyzer.pageNumber",
      { page: 1 },
    )}`,
  );
});

test("全图检索分页：每页 50 条并收敛越界页码", () => {
  const rows = Array.from({ length: 120 }, (_, index) => ({ id: index + 1 }));
  const panel = makePanel({ globalResults: rows });

  assert.equal(panel.globalSearchPageCount, 3);
  assert.equal(panel.pagedGlobalResults.length, 50);
  assert.equal(panel.pagedGlobalResults[0].id, 1);

  panel.searchPage = 2;
  assert.equal(panel.pagedGlobalResults.length, 50);
  assert.equal(panel.pagedGlobalResults[0].id, 51);

  panel.searchPage = 3;
  assert.equal(panel.pagedGlobalResults.length, 20);

  panel.searchPage = 99;
  assert.equal(panel.pagedGlobalResults[0].id, 101);

  panel.searchPage = "bad";
  assert.equal(panel.pagedGlobalResults[0].id, 1);

  panel.globalResults = [];
  assert.equal(panel.globalSearchPageCount, 1);
  assert.deepEqual(panel.pagedGlobalResults, []);

  assert.deepEqual(
    panel.globalScopes.map((entry) => entry.value),
    ["all", "message", "script", "plugin", "event"],
  );
});
