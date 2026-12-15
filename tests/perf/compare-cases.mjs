// 优化前后对比用的兼容基准用例。
//
// 这个文件需要同时在当前工作区和旧提交的临时 worktree 中运行，
// 因此只调用新旧版本都存在的 API，不依赖新增的辅助函数。

import { filterByKeyword } from "../../cheat-engine/www/cheat/js/SearchFilter.js";
import {
  buildDatabasePatch,
  createDatabaseEditorState,
  hasDatabaseDraftChanges,
  readDatabaseReferences,
  selectDatabaseRecord,
} from "../../cheat-engine/www/cheat/js/database/DatabaseEditorState.js";
import { DatabaseOverrides } from "../../cheat-engine/www/cheat/js/database/DatabaseOverrides.js";
import { mapEventToolsMethods } from "../../cheat-engine/www/cheat/js/map-event/tools-actions.js";
import { autoPageSizeMixin } from "../../cheat-engine/www/cheat/js/AutoPageSizeMixin.js";
import { FavoriteService } from "../../cheat-engine/www/cheat/js/FavoriteService.js";
import { LockService } from "../../cheat-engine/www/cheat/js/LockService.js";
import { lockTableMixin } from "../../cheat-engine/www/cheat/js/LockTableMixin.js";
import { WatchService } from "../../cheat-engine/www/cheat/js/WatchService.js";
import { watchListMixin } from "../../cheat-engine/www/cheat/js/WatchListMixin.js";
import TroopPanel from "../../cheat-engine/www/cheat/panels/TroopPanel.js";

const SAMPLE_ROWS = 5000;

function expect(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function saveGlobals(names) {
  const saved = {};

  for (const name of names) {
    saved[name] = Object.prototype.hasOwnProperty.call(globalThis, name)
      ? { present: true, value: globalThis[name] }
      : { present: false };
  }

  return saved;
}

function restoreGlobals(saved) {
  for (const [name, entry] of Object.entries(saved)) {
    if (entry.present) {
      globalThis[name] = entry.value;
    } else {
      delete globalThis[name];
    }
  }
}

function makeDatabaseGame() {
  const makeTable = (length, prefix) =>
    Array.from({ length }, (_, index) => ({
      id: index + 1,
      name: `${prefix} ${index + 1}`,
    }));
  const enemies = Array.from({ length: 2000 }, (_, index) => {
    const id = index + 1;

    return {
      id,
      name: `Enemy ${id}`,
      description: "A test enemy with a moderately long description.",
      params: [100 + id, 20, 10, 5, 8, 6, 4, 3],
      exp: id * 2,
      gold: id,
      actions: [
        {
          skillId: (id % 100) + 1,
          rating: 5,
          conditionType: 0,
          conditionParam1: 0,
          conditionParam2: 0,
        },
      ],
      traits: [
        { code: 22, dataId: 1, value: 0.5 },
        { code: 21, dataId: 2, value: 0.2 },
      ],
      dropItems: [{ kind: 1, dataId: 1, denominator: 4 }],
    };
  });

  return {
    $dataSystem: {
      elements: ["", "Fire", "Ice"],
      skillTypes: ["", "Magic"],
      weaponTypes: ["", "Sword"],
      armorTypes: ["", "Light"],
      equipTypes: ["", "Weapon", "Shield"],
      switches: Array.from({ length: 5000 }, (_, index) =>
        index === 0 ? "" : `Switch ${index}`,
      ),
      terms: {
        params: ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"],
        xparams: Array.from({ length: 10 }, (_, index) => `X${index}`),
        sparams: Array.from({ length: 10 }, (_, index) => `S${index}`),
      },
    },
    $dataEnemies: [null, ...enemies],
    $dataItems: [null, ...makeTable(1500, "Item")],
    $dataSkills: [null, ...makeTable(1000, "Skill")],
    $dataWeapons: [null, ...makeTable(1000, "Weapon")],
    $dataArmors: [null, ...makeTable(1000, "Armor")],
    $dataStates: [null, ...makeTable(1000, "State")],
    $dataCommonEvents: [null, ...makeTable(1000, "Common")],
    $dataTroops: [null, ...makeTable(1000, "Troop")],
    $dataAnimations: [null, ...makeTable(1000, "Animation")],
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
  };
}

function makeTroopGame() {
  class Scene_Map {}
  class Scene_Battle {}

  const enemyCount = 600;
  const troopCount = 1200;
  const mapEventCount = 500;
  const dataEnemies = [
    null,
    ...Array.from({ length: enemyCount }, (_, index) => ({
      id: index + 1,
      name: `Enemy ${index + 1}`,
    })),
  ];
  const dataTroops = [
    null,
    ...Array.from({ length: troopCount }, (_, index) => ({
      id: index + 1,
      name: `Troop ${index + 1}`,
      members: Array.from({ length: 4 }, (_, slot) => ({
        enemyId: ((index + slot) % enemyCount) + 1,
        x: 100 + slot * 80,
        y: 200,
        hidden: slot === 3,
      })),
    })),
  ];
  const dataMap = { events: {} };
  const liveEvents = [];

  for (let index = 1; index <= mapEventCount; index++) {
    const page = {
      trigger: 0,
      priority: 1,
      moveType: 0,
      image: { characterName: "Actor1" },
      list: [
        { code: 401, parameters: [`Event ${index}`] },
        { code: 301, parameters: [(index % troopCount) + 1, true, false] },
      ],
      conditions:
        index % 5 === 0
          ? { switch1Valid: true, switch1Id: (index % 50) + 1 }
          : {},
    };

    dataMap.events[index] = {
      id: index,
      name: `Event ${index}`,
      x: index % 20,
      y: Math.floor(index / 20),
      pages: [page],
    };
    liveEvents.push({
      _eventId: index,
      _pageIndex: 0,
      _realX: index % 20,
      _realY: Math.floor(index / 20),
      _erased: false,
      _through: false,
      page: () => page,
      event: () => dataMap.events[index],
    });
  }

  return {
    Scene_Map,
    Scene_Battle,
    Game_Enemy: class {},
    SceneManager: { _scene: new Scene_Map(), push() {} },
    BattleManager: { _phase: "input", setup() {} },
    $gameMap: {
      mapId: () => 1,
      events: () => liveEvents,
      isEventRunning: () => false,
    },
    $gamePlayer: { isTransferring: () => false, makeEncounterCount() {} },
    $gameMessage: { isBusy: () => false },
    $gameTroop: {
      _enemies: [],
      members: () => [],
      makeUniqueNames() {},
    },
    $dataTroops: dataTroops,
    $dataEnemies: dataEnemies,
    $dataMap: dataMap,
  };
}

function makeMapEventPanel() {
  const eventCount = 600;
  const events = [];

  for (let index = 1; index <= eventCount; index++) {
    const page = {
      trigger: index % 4,
      priority: 1,
      moveType: 0,
      image: { characterName: index % 2 === 0 ? "Actor1" : "" },
      list: [
        { code: 401, parameters: [`Hello from event ${index}`] },
        { code: 0 },
      ],
      conditions:
        index % 3 === 0
          ? {
              switch1Valid: true,
              switch1Id: (index % 40) + 1,
              variableValid: true,
              variableId: (index % 20) + 1,
              variableValue: 3,
            }
          : {},
    };

    events[index] = {
      id: index,
      name: `Event ${index}`,
      x: index % 25,
      y: Math.floor(index / 25),
      note: index % 7 === 0 ? "boss" : "",
      pages: [page],
    };
  }

  return { eventCount, events };
}

function installMapEventGlobals(eventCount, events) {
  globalThis.$gameMap = { _events: {} };
  globalThis.$gamePlayer = { x: 0, y: 0 };

  for (let index = 1; index <= eventCount; index++) {
    const dataEvent = events[index];
    const page = dataEvent.pages[0];

    globalThis.$gameMap._events[index] = {
      _eventId: index,
      _pageIndex: index % 5 === 0 ? -1 : 0,
      _realX: dataEvent.x,
      _realY: dataEvent.y,
      _erased: index % 17 === 0,
      _through: false,
      page: () => page,
      findProperPageIndex: () => 0,
      isThrough: () => false,
    };
  }

  globalThis.$gameParty = { members: () => [], hasItem: () => false };
  globalThis.$gameSwitches = { value: () => false };
  globalThis.$gameVariables = { value: () => 0 };
  globalThis.$gameSelfSwitches = { value: () => false };
  globalThis.$dataItems = [null, { id: 1, name: "Potion" }];
}

const MAP_EVENT_GLOBALS = [
  "$gameMap",
  "$gamePlayer",
  "$gameParty",
  "$gameSwitches",
  "$gameVariables",
  "$gameSelfSwitches",
  "$dataItems",
];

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

function setupFakeAutoPageDom() {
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

  globalThis.document = {};
  globalThis.Element = FakeElement;
  globalThis.window = {
    getComputedStyle: () => ({ paddingTop: "6px", paddingBottom: "10px" }),
  };

  return root;
}

const compareCases = [
  {
    id: "search-filter-5k",
    title: "搜索过滤 5000 行",
    iterations: 30,
    setup() {
      const items = Array.from({ length: SAMPLE_ROWS }, (_, index) => ({
        id: index + 1,
        name: index % 7 === 0 ? `Iron Sword ${index}` : `Item ${index}`,
        description:
          index % 11 === 0 ? "Crafted in the forge" : "A common trinket",
        category: index % 3 === 0 ? "weapon" : "misc",
      }));

      return { items };
    },
    run({ items }) {
      return filterByKeyword(items, "iron sword", (item) => [
        item.name,
        item.description,
        item.category,
      ]);
    },
    verify(result) {
      expect(result.length === 715, `预期 715 行，实际 ${result.length}`);
    },
  },
  {
    id: "database-reference-read",
    title: "数据库引用表读取（大表 + 5000 开关）",
    iterations: 40,
    setup() {
      return { game: makeDatabaseGame() };
    },
    run({ game }) {
      const references = readDatabaseReferences(game);
      return references.items.length;
    },
    verify(result) {
      expect(result === 1500, "items 引用数量异常");
    },
  },
  {
    id: "database-editor-switch",
    title: "数据库面板打开并切换记录（2000 敌人）",
    iterations: 30,
    setup() {
      const saved = saveGlobals(["window", "$dataEnemies"]);
      const game = makeDatabaseGame();
      const references = readDatabaseReferences(game);

      globalThis.window = game;
      DatabaseOverrides.resetAll(false);

      return { game, references, saved };
    },
    run({ references }) {
      const state = createDatabaseEditorState("enemy", references);

      selectDatabaseRecord(state, 1000);
      state.draft.gold += 1;

      return {
        changed: hasDatabaseDraftChanges(state),
        patch: buildDatabasePatch("enemy", state.draft, state.original),
        rows: state.rows.length,
      };
    },
    verify(result) {
      expect(result.rows === 2000, "应列出 2000 条敌人记录");
      expect(result.changed === true, "修改草稿后应检测到变化");
      expect(result.patch.gold === 1001, "补丁应只包含修改后的 gold");
    },
    teardown({ saved }) {
      DatabaseOverrides.resetAll(false);
      restoreGlobals(saved);
    },
  },
  {
    id: "troop-refresh-1k",
    title: "敌群面板每秒刷新（1200 敌群 + 500 事件）",
    iterations: 120,
    setup() {
      const saved = saveGlobals(["window"]);
      const game = makeTroopGame();
      const panel = {
        ...TroopPanel.methods,
        ...TroopPanel.data.call({}),
      };

      globalThis.window = game;
      panel.refresh();

      return { panel, game, saved };
    },
    run({ panel }) {
      panel.refresh();
      return panel.troops.length;
    },
    verify(result, { panel }) {
      expect(result === 1200, "敌群数量应为 1200");
      expect(panel.enemyOptions.length === 600, "敌人选项应为 600");
      expect(panel.mapBattleEvents.length === 500, "地图战斗事件应为 500");
    },
    teardown({ saved }) {
      restoreGlobals(saved);
    },
  },
  {
    id: "map-event-refresh-600",
    title: "地图事件浏览器刷新（600 事件）",
    iterations: 25,
    setup() {
      const saved = saveGlobals(MAP_EVENT_GLOBALS);
      const { eventCount, events } = makeMapEventPanel();
      const panel = {
        ...mapEventToolsMethods,
        currentMapId: 4,
        mapEvents: events.slice(1),
        eventTools: {
          show: true,
          selectedEventId: 600,
          selectionPinned: false,
          selfSwitches: { A: false, B: false, C: false, D: false },
          commonEventId: null,
          rows: [],
        },
      };

      installMapEventGlobals(eventCount, events);
      panel.refreshEventRows();

      return { panel, eventCount, saved };
    },
    run({ panel }) {
      return panel.refreshEventRows().length;
    },
    verify(result, { panel, eventCount }) {
      expect(result === eventCount, "事件行数异常");
      expect(panel.getSelectedInspectorRow().id === 600, "选中行查找异常");
    },
    teardown({ saved }) {
      restoreGlobals(saved);
    },
  },
  {
    id: "map-event-selected-lookup",
    title: "事件浏览器查找选中行（600 行）",
    iterations: 5000,
    setup() {
      const saved = saveGlobals(MAP_EVENT_GLOBALS);
      const { eventCount, events } = makeMapEventPanel();
      const panel = {
        ...mapEventToolsMethods,
        currentMapId: 4,
        mapEvents: events.slice(1),
        eventTools: {
          show: true,
          selectedEventId: 600,
          selectionPinned: false,
          selfSwitches: { A: false, B: false, C: false, D: false },
          commonEventId: null,
          rows: [],
        },
      };

      installMapEventGlobals(eventCount, events);
      panel.refreshEventRows();

      return { panel, saved };
    },
    run({ panel }) {
      return panel.getSelectedInspectorRow().id;
    },
    verify(result) {
      expect(result === 600, "选中行应为 600");
    },
    teardown({ saved }) {
      restoreGlobals(saved);
    },
  },
  {
    id: "auto-page-size-update",
    title: "自动分页更新时测量表格布局",
    iterations: 2000,
    setup() {
      const saved = saveGlobals(["window", "document", "Element"]);
      const root = setupFakeAutoPageDom();
      const panel = {
        autoItemsPerPage: 3,
        autoPageSizeEnabled: true,
        ...autoPageSizeMixin.methods,
        filteredTableItems: Array.from({ length: 5000 }, (_, index) => ({
          id: index + 1,
        })),
        totalCount: 5000,
        resolvedItemsPerPage: 20,
        pagination: { page: 2, itemsPerPage: -2 },
        tableHeaders: [{ key: "id" }, { key: "name" }, { key: "actions" }],
        selectedTab: null,
        $el: root,
        __autoPageRowHeight: 0,
        measurements: 0,
        scheduleAutoPageSizeMeasure() {
          this.measurements += 1;
          this.measureAutoPageSize();
        },
      };

      autoPageSizeMixin.updated.call(panel);

      return { panel, saved };
    },
    run({ panel }) {
      autoPageSizeMixin.updated.call(panel);
    },
    verify(_result, { panel }) {
      expect(panel.measurements >= 1, "首次更新应执行测量");
      expect(panel.autoItemsPerPage > 0, "应计算出自动页大小");
    },
    teardown({ saved }) {
      restoreGlobals(saved);
    },
  },
  {
    id: "watch-lookup-100",
    title: "监视列表查询（100 项 × 100 次）",
    iterations: 120,
    setup() {
      WatchService.ensureLoaded();
      const previousEntries = WatchService.entries;

      WatchService.entries = Array.from({ length: 100 }, (_, index) => ({
        type: "switch",
        id: index + 1,
      }));

      const panel = {
        watchKeys: [],
        ...watchListMixin.methods,
      };

      panel.refreshWatchKeys();

      return { panel, previousEntries };
    },
    run({ panel }) {
      let matched = 0;

      for (let id = 1; id <= 100; id++) {
        if (panel.isWatched("switch", id)) matched += 1;
      }

      return matched;
    },
    verify(result) {
      expect(result === 100, "100 个监视项应全部命中");
    },
    teardown({ previousEntries }) {
      WatchService.entries = previousEntries;
    },
  },
  {
    id: "favorite-lookup-1000",
    title: "收藏查询（1000 项 × 1000 次）",
    iterations: 80,
    setup() {
      const previousKeys = FavoriteService.getKeys();

      FavoriteService.setKeys(
        Array.from({ length: 1000 }, (_, index) => `switch:${index + 1}`),
      );

      return { previousKeys };
    },
    run() {
      let matched = 0;

      for (let id = 1; id <= 1000; id++) {
        if (FavoriteService.has("switch", id)) matched += 1;
      }

      return matched;
    },
    verify(result) {
      expect(result === 1000, "1000 个收藏项应全部命中");
    },
    teardown({ previousKeys }) {
      FavoriteService.setKeys(previousKeys);
    },
  },
  {
    id: "lock-sync-5k",
    title: "锁定同步（5000 行中 10 行锁定）",
    iterations: 60,
    setup() {
      const originalHasAnyLock = LockService.hasAnyLock;

      LockService.hasAnyLock = () => true;

      const panel = {
        ...lockTableMixin.methods,
        tableItems: Array.from({ length: 5000 }, (_, index) => ({
          id: index + 1,
          value: 0,
          lockEnabled: index < 10,
        })),
        isDataReady: () => true,
        isVariableLock: () => false,
        normalizeValue: (value) => value,
        readValue: () => 1,
      };

      if (typeof panel.invalidateLockedSyncCache === "function") {
        panel.invalidateLockedSyncCache();
      }

      return { panel, originalHasAnyLock };
    },
    run({ panel }) {
      lockTableMixin.methods.syncLockedRows.call(panel);
      return panel.tableItems[0].value;
    },
    verify(result, { panel }) {
      expect(result === 1, "已锁定行应同步为 1");
      expect(panel.tableItems[10].value === 0, "未锁定行不应被同步");
    },
    teardown({ originalHasAnyLock }) {
      LockService.hasAnyLock = originalHasAnyLock;
    },
  },
  {
    id: "database-draft-large-500",
    title: "数据库草稿比较（500 条 actions / traits）",
    iterations: 80,
    setup() {
      const makeRows = (count, prefix) =>
        Array.from({ length: count }, (_, index) => ({
          code: 21,
          dataId: index,
          value: index / 100,
          [prefix]: index,
        }));
      const original = {
        id: 1,
        name: "Enemy",
        description: "Large nested record",
        params: Array.from({ length: 8 }, (_, index) => index * 10),
        exp: 100,
        gold: 50,
        actions: makeRows(500, "rating").map((row) => ({
          skillId: 1,
          rating: 5,
          conditionType: 0,
          conditionParam1: 0,
          conditionParam2: 0,
          ...row,
        })),
        traits: makeRows(500, "trait"),
        dropItems: makeRows(200, "drop"),
      };
      const draft = JSON.parse(JSON.stringify(original));

      draft.actions[250].rating = 9;

      return { original, draft };
    },
    run({ original, draft }) {
      return {
        changed: hasDatabaseDraftChanges({
          kind: "enemy",
          draft,
          original,
        }),
        patch: buildDatabasePatch("enemy", draft, original),
      };
    },
    verify(result) {
      expect(result.changed === true, "修改 action 后应检测到变化");
      expect(
        Object.keys(result.patch).join(",") === "actions",
        "补丁应只包含 actions",
      );
    },
  },
];

function measure(caseDef, ctx, samples) {
  const iterations = Math.max(1, Number(caseDef.iterations) || 1);
  const durations = [];
  let lastResult;

  for (let sample = 0; sample < samples; sample++) {
    const startedAt = process.hrtime.bigint();

    for (let index = 0; index < iterations; index++) {
      lastResult = caseDef.run(ctx);
    }

    durations.push(
      Number(process.hrtime.bigint() - startedAt) / 1_000_000 / iterations,
    );
  }

  const sorted = durations.slice().sort((left, right) => left - right);

  return {
    lastResult,
    median: sorted[Math.floor(sorted.length / 2)],
    p95: sorted[
      Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)
    ],
  };
}

async function runCase(caseDef, samples) {
  let ctx = null;

  try {
    ctx = await caseDef.setup();

    for (let index = 0; index < 2; index++) {
      caseDef.run(ctx);
    }

    const verifyResult = caseDef.run(ctx);

    if (typeof caseDef.verify === "function") {
      caseDef.verify(verifyResult, ctx);
    }

    const measured = measure(caseDef, ctx, samples);

    return {
      id: caseDef.id,
      title: caseDef.title,
      iterations: caseDef.iterations,
      medianMs: Number(measured.median.toFixed(6)),
      p95Ms: Number(measured.p95.toFixed(6)),
      opsPerSecond: Math.round(1000 / measured.median),
      status: "passed",
    };
  } catch (error) {
    return {
      id: caseDef.id,
      title: caseDef.title,
      iterations: caseDef.iterations,
      status: "failed",
      error: error && error.stack ? error.stack : String(error),
    };
  } finally {
    if (ctx && typeof caseDef.teardown === "function") {
      await caseDef.teardown(ctx);
    }
  }
}

async function main() {
  const json = process.argv.includes("--json");
  const samples = Math.max(
    1,
    Math.floor(Number(process.env.PERF_SAMPLES) || 15),
  );
  const filterArg = process.argv.find((arg) => arg.startsWith("--filter="));
  const filter = filterArg
    ? filterArg.slice("--filter=".length).toLowerCase()
    : "";
  const cases = compareCases.filter((caseDef) =>
    `${caseDef.id} ${caseDef.title}`.toLowerCase().includes(filter),
  );
  const results = [];

  for (const caseDef of cases) {
    results.push(await runCase(caseDef, samples));
  }

  if (json) {
    console.log(JSON.stringify({ results }, null, 2));
  } else {
    for (const result of results) {
      console.log(
        `${result.id}: ${
          result.status === "passed" ? `${result.medianMs} ms/op` : result.error
        }`,
      );
    }
  }

  if (results.some((result) => result.status !== "passed")) {
    process.exitCode = 1;
  }
}

await main();
