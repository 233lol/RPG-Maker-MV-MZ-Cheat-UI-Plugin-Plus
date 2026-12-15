// 性能基准用例：直接调用构建后的纯逻辑 / 面板方法，不依赖真实游戏与浏览器。
//
// 每个用例的预算按「单次操作毫秒数」计算，并故意留出较大余量：
// 目标是拦截复杂度回退（O(n^2)、全量重算、DOM 重复测量等），
// 而不是卡死不同机器之间的微小波动。

import { filterByKeyword } from "../../cheat-engine/www/cheat/js/SearchFilter.js";
import {
  compareTableValues,
  sortTableItems,
} from "../../cheat-engine/www/cheat/js/TableSort.js";
import {
  getPageCount,
  paginate,
} from "../../cheat-engine/www/cheat/js/PaginationHelper.js";
import {
  buildDatabasePatch,
  createDatabaseEditorState,
  getCachedDatabaseReferences,
  hasDatabaseDraftChanges,
  readDatabaseReferences,
  selectDatabaseRecord,
} from "../../cheat-engine/www/cheat/js/database/DatabaseEditorState.js";
import { DatabaseOverrides } from "../../cheat-engine/www/cheat/js/database/DatabaseOverrides.js";
import {
  buildEventInspectorRows,
  filterEventInspectorRows,
  sortEventInspectorRows,
} from "../../cheat-engine/www/cheat/js/map-event/inspector.js";
import { mapEventToolsMethods } from "../../cheat-engine/www/cheat/js/map-event/tools-actions.js";
import { autoPageSizeMixin } from "../../cheat-engine/www/cheat/js/AutoPageSizeMixin.js";
import { FavoriteService } from "../../cheat-engine/www/cheat/js/FavoriteService.js";
import { LockService } from "../../cheat-engine/www/cheat/js/LockService.js";
import { lockTableMixin } from "../../cheat-engine/www/cheat/js/LockTableMixin.js";
import { WatchService } from "../../cheat-engine/www/cheat/js/WatchService.js";
import { watchListMixin } from "../../cheat-engine/www/cheat/js/WatchListMixin.js";
import {
  buildEntries,
  entriesShallowEqual,
  filterEntries,
} from "../../cheat-engine/www/cheat/js/GlobalVariableRows.js";
import { MESSAGE_LOG_DEFAULTS } from "../../cheat-engine/www/cheat/js/message/MessageLogPreferences.js";
import TroopPanel from "../../cheat-engine/www/cheat/panels/TroopPanel.js";
import MessageLogPanel from "../../cheat-engine/www/cheat/panels/MessageLogPanel.js";
import SaveRecallPanel from "../../cheat-engine/www/cheat/panels/SaveRecallPanel.js";
import SkillSettingPanel from "../../cheat-engine/www/cheat/panels/SkillSettingPanel.js";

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

function installComputed(panel, definition, names) {
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(panel, name)) {
      continue;
    }

    const fn = definition.computed[name];

    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }
}

function makeSearchRows() {
  return Array.from({ length: SAMPLE_ROWS }, (_, index) => ({
    id: index + 1,
    name: index % 7 === 0 ? `Iron Sword ${index}` : `Item ${index}`,
    description: index % 11 === 0 ? "Crafted in the forge" : "A common trinket",
    category: index % 3 === 0 ? "weapon" : "misc",
  }));
}

function makeSortRows() {
  return Array.from({ length: SAMPLE_ROWS }, (_, index) => ({
    id: index + 1,
    name: `Unit ${(index * 7919) % SAMPLE_ROWS}`,
    level: (index * 31) % 100,
    xp: (index * 37) % 10000,
  }));
}

function makeDatabaseGame() {
  const makeEnemies = () =>
    Array.from({ length: 2000 }, (_, index) => {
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
  const enemies = makeEnemies();
  const smallTable = Array.from({ length: 200 }, (_, index) => ({
    id: index + 1,
    name: `Entry ${index + 1}`,
  }));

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
    $dataSkills: [null, ...smallTable],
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
    $dataItems: [null, ...smallTable],
    $dataWeapons: [null, ...smallTable],
    $dataArmors: [null, ...smallTable],
    $dataStates: [null, ...smallTable],
    $dataCommonEvents: [null, ...smallTable],
    $dataTroops: [null, ...smallTable],
    $dataAnimations: [null, ...smallTable],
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

  const panel = {
    ...mapEventToolsMethods,
    currentMapId: 4,
    mapEvents: events.slice(1),
    eventTools: {
      show: true,
      selectedEventId: 10,
      selectionPinned: false,
      selfSwitches: { A: false, B: false, C: false, D: false },
      commonEventId: null,
      rows: [],
    },
  };

  return { panel, eventCount };
}

function makeMessagePanel(history, rows) {
  const panel = {
    ...MessageLogPanel.methods,
    search: "",
    rows,
    error: "",
    confirmClear: false,
    preferences: { ...MESSAGE_LOG_DEFAULTS },
    followLatest: true,
    retentionMin: 100,
    retentionMax: 5000,
    $refs: {
      history: { scrollTop: 0, clientHeight: 100, scrollHeight: 300 },
    },
    $nextTick(callback) {
      if (callback) callback();
    },
  };

  return { panel, history };
}

export const perfCases = [
  {
    id: "search-filter-5k",
    title: "搜索过滤：5000 行多项关键词",
    iterations: 30,
    budgetMs: 4,
    setup() {
      return { items: makeSearchRows() };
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
    id: "table-sort-page-5k",
    title: "表格排序分页：5000 行排序后取当前页",
    iterations: 12,
    budgetMs: 40,
    setup() {
      const rows = makeSortRows();
      const sortBy = [
        { key: "name", order: "desc" },
        { key: "id", order: "asc" },
      ];

      return { rows, sortBy };
    },
    run({ rows, sortBy }) {
      const sorted = sortTableItems(rows, sortBy);
      const page = paginate(sorted, 7, 20);

      return { page, pageCount: getPageCount(sorted.length, 20) };
    },
    verify(result) {
      expect(result.page.length === 20, "当前页应有 20 行");
      expect(result.pageCount === 250, "5000 行 / 20 应得到 250 页");

      for (let index = 1; index < result.page.length; index++) {
        const previous = result.page[index - 1];
        const current = result.page[index];

        expect(
          compareTableValues(previous.name, current.name) >= 0,
          "降序排序结果不正确",
        );
      }
    },
  },
  {
    id: "database-references-lazy",
    title: "数据库引用：按需构建并命中同局缓存",
    iterations: 200,
    budgetMs: 1,
    setup() {
      const accessed = [];
      const smallTable = Array.from({ length: 1000 }, (_, index) => ({
        id: index + 1,
        name: `Entry ${index + 1}`,
      }));
      const enemies = Array.from({ length: 3000 }, (_, index) => ({
        id: index + 1,
        name: `Enemy ${index + 1}`,
      }));
      const items = Array.from({ length: 1500 }, (_, index) => ({
        id: index + 1,
        name: `Item ${index + 1}`,
      }));
      const game = {
        $dataSystem: {
          elements: ["", "Fire"],
          skillTypes: ["", "Magic"],
          weaponTypes: ["", "Sword"],
          armorTypes: ["", "Light"],
          equipTypes: ["", "Weapon"],
          switches: Array.from({ length: 5000 }, (_, index) =>
            index === 0 ? "" : `Switch ${index}`,
          ),
          terms: {},
        },
      };

      for (const [property, table] of [
        ["$dataItems", items],
        ["$dataEnemies", enemies],
        ["$dataSkills", smallTable],
        ["$dataWeapons", smallTable],
        ["$dataArmors", smallTable],
        ["$dataStates", smallTable],
        ["$dataCommonEvents", smallTable],
        ["$dataTroops", smallTable],
        ["$dataAnimations", smallTable],
      ]) {
        Object.defineProperty(game, property, {
          enumerable: true,
          configurable: true,
          get() {
            accessed.push(property);
            return table;
          },
        });
      }

      const references = readDatabaseReferences(game);

      expect(references.items.length === 1500, "items 引用未按需构建");
      expect(
        accessed.join(",") === "$dataItems",
        `只应读取 $dataItems，实际读取 ${accessed.join(",")}`,
      );

      const cachedRefs = getCachedDatabaseReferences(game);

      cachedRefs.items.length;
      accessed.length = 0;

      return { game, cachedRefs, accessed };
    },
    run({ game }) {
      let total = 0;

      for (let index = 0; index < 50; index++) {
        total += getCachedDatabaseReferences(game).items.length;
      }

      return total;
    },
    verify(result, { accessed }) {
      expect(result === 1500 * 50, "缓存引用长度异常");
      expect(accessed.length === 0, "缓存命中时不应重复访问游戏数据表");
    },
  },
  {
    id: "database-editor-open-2k",
    title: "数据库面板：2000 行敌人表打开并切换记录",
    iterations: 20,
    budgetMs: 10,
    setup() {
      const names = ["window", "$dataEnemies"];
      const saved = saveGlobals(names);
      const game = makeDatabaseGame();

      globalThis.window = game;
      DatabaseOverrides.resetAll(false);

      const references = getCachedDatabaseReferences(game);

      return { game, references, saved };
    },
    run({ game, references }) {
      const state = createDatabaseEditorState("enemy", references);

      selectDatabaseRecord(state, 1000);
      state.draft.gold += 1;

      const changed = hasDatabaseDraftChanges(state);
      const patch = buildDatabasePatch("enemy", state.draft, state.original);

      return {
        changed,
        patch,
        selectedId: state.selectedId,
        rows: state.rows.length,
      };
    },
    verify(result) {
      expect(result.rows === 2000, "应列出 2000 条敌人记录");
      expect(result.selectedId === 1000, "应选中第 1000 条记录");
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
    title: "敌群面板：每秒刷新复用静态表与地图战斗事件",
    iterations: 150,
    budgetMs: 4,
    setup() {
      const saved = saveGlobals(["window"]);
      const game = makeTroopGame();
      const data = TroopPanel.data.call({});
      const panel = {
        ...TroopPanel.methods,
        ...data,
      };

      globalThis.window = game;
      panel.refresh();

      const initial = {
        troops: panel.troops,
        enemyOptions: panel.enemyOptions,
        mapBattleEvents: panel.mapBattleEvents,
      };

      return { panel, game, initial, saved };
    },
    run({ panel }) {
      panel.refresh();

      return panel.troops.length + panel.enemyOptions.length;
    },
    verify(_result, { panel, initial }) {
      expect(panel.troops === initial.troops, "静态敌群表应复用引用");
      expect(panel.enemyOptions === initial.enemyOptions, "敌人选项应复用引用");
      expect(
        panel.mapBattleEvents === initial.mapBattleEvents,
        "地图战斗事件应复用引用",
      );
      expect(panel.troops.length === 1200, "敌群数量应为 1200");
      expect(panel.enemyOptions.length === 600, "敌人选项应为 600");
      expect(panel.mapBattleEvents.length === 500, "地图战斗事件应为 500");
      expect(panel.troopLabel(600) === "Troop 600", "敌群索引查找异常");
    },
    teardown({ saved }) {
      restoreGlobals(saved);
    },
  },
  {
    id: "map-event-refresh-600",
    title: "地图事件浏览器：600 事件轮询复用未变化行",
    iterations: 25,
    budgetMs: 10,
    setup() {
      const names = [
        "$gameMap",
        "$gamePlayer",
        "$gameParty",
        "$gameSwitches",
        "$gameVariables",
        "$gameSelfSwitches",
        "$dataItems",
      ];
      const saved = saveGlobals(names);
      const { panel, eventCount } = makeMapEventPanel();

      globalThis.$gameMap = {
        _events: {},
      };
      globalThis.$gamePlayer = { x: 0, y: 0 };

      // 复用 inspector 需要的运行时事件，避免在基准里重复搭 DOM。
      for (let index = 1; index <= eventCount; index++) {
        const dataEvent = panel.mapEvents[index - 1];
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

      panel.refreshEventRows();
      const initialRows = panel.eventTools.rows;
      const initialFirst = initialRows[0];

      return { panel, initialRows, initialFirst, eventCount, saved };
    },
    run({ panel }) {
      return panel.refreshEventRows().length;
    },
    verify(_result, { panel, initialRows, initialFirst, eventCount }) {
      expect(panel.eventTools.rows === initialRows, "整表未变化时应复用数组");
      expect(
        panel.eventTools.rows[0] === initialFirst,
        "单行未变化时应复用行对象",
      );
      expect(panel.eventTools.rows.length === eventCount, "事件行数异常");
      expect(panel.getSelectedInspectorRow().id === 10, "选中行查找异常");
    },
    teardown({ saved }) {
      restoreGlobals(saved);
    },
  },
  {
    id: "map-event-filter-sort-600",
    title: "地图事件浏览器：600 行过滤并排序",
    iterations: 20,
    budgetMs: 6,
    setup() {
      const { panel } = makeMapEventPanel();
      const rows = buildEventInspectorRows({
        events: panel.mapEvents,
        mapId: 4,
        gamePlayer: { x: 0, y: 0 },
      });

      return { rows };
    },
    run({ rows }) {
      return sortEventInspectorRows(
        filterEventInspectorRows(rows, {
          search: "event",
          kind: "npc",
          state: "all",
        }),
        "name",
      );
    },
    verify(result) {
      expect(result.length > 0, "过滤结果不应为空");

      for (let index = 1; index < result.length; index++) {
        expect(
          result[index - 1].name.localeCompare(result[index].name) <= 0,
          "事件名称排序结果不正确",
        );
      }
    },
  },
  {
    id: "message-log-poll-5k",
    title: "消息记录：5000 条历史版本未变时跳过取列表",
    iterations: 5000,
    budgetMs: 0.5,
    setup() {
      const saved = saveGlobals(["window"]);
      const rows = Array.from({ length: 5000 }, (_, index) => ({
        id: index + 1,
        text: `Line ${index + 1}`,
        speaker: index % 5 === 0 ? "Guide" : "",
        speakerDisplay: "",
        textStyle: "",
        type: "message",
        mapId: (index % 20) + 1,
        mapName: `Map ${(index % 20) + 1}`,
        timestamp: new Date(2026, 0, 1 + (index % 28), 12, 0, 0).toISOString(),
      }));
      const history = {
        rows,
        calls: 0,
        version() {
          return 1;
        },
        list() {
          this.calls += 1;
          return this.rows;
        },
      };

      globalThis.window = { __CHEAT_MESSAGE_HISTORY__: history };
      const { panel } = makeMessagePanel(history, []);
      panel.refresh();

      return { panel, history, saved };
    },
    run({ panel }) {
      panel.refresh();
      return panel.rows.length;
    },
    verify(result, { history }) {
      expect(result === 5000, "首次刷新应读取 5000 条记录");
      expect(history.calls === 1, "版本未变时不应再次调用 history.list()");
    },
    teardown({ saved }) {
      restoreGlobals(saved);
    },
  },
  {
    id: "message-log-display-5k",
    title: "消息记录：5000 条记录格式化显示行",
    iterations: 6,
    budgetMs: 35,
    setup() {
      const saved = saveGlobals(["window"]);
      const rows = Array.from({ length: 5000 }, (_, index) => ({
        id: index + 1,
        text: `Line ${index + 1}`,
        speaker: index % 5 === 0 ? "Guide" : "",
        speakerDisplay: "",
        textStyle: index % 4 === 0 ? '{"fontSize":18}' : "",
        type: "message",
        mapId: (index % 20) + 1,
        mapName: `Map ${(index % 20) + 1}`,
        timestamp: new Date(2026, 0, 1 + (index % 28), 12, 0, 0).toISOString(),
      }));
      globalThis.window = {};
      const { panel } = makeMessagePanel(
        { version: () => 1, list: () => rows },
        rows,
      );

      return { panel, saved };
    },
    run({ panel }) {
      return MessageLogPanel.computed.displayRows.call(panel);
    },
    verify(result) {
      expect(result.length === 5000, "应生成 5000 行显示数据");
      expect(result[0].lineText.includes("Map 1"), "行文本缺少地图信息");
      expect(result[0].style, "应生成文本样式");
    },
    teardown({ saved }) {
      restoreGlobals(saved);
    },
  },
  {
    id: "auto-page-size-noop-update",
    title: "自动分页：表格布局未变化时跳过 DOM 测量",
    iterations: 10000,
    budgetMs: 0.5,
    setup() {
      let scheduled = 0;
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
        scheduleAutoPageSizeMeasure() {
          scheduled += 1;
        },
      };

      autoPageSizeMixin.updated.call(panel);

      return {
        panel,
        getScheduled: () => scheduled,
      };
    },
    run({ panel }) {
      autoPageSizeMixin.updated.call(panel);
    },
    verify(_result, { getScheduled }) {
      expect(getScheduled() === 1, "布局未变化时不应重复安排测量");
    },
  },
  {
    id: "save-recall-page-5k",
    title: "存档点面板：5000 条搜索、排序后只切当前页",
    iterations: 10,
    budgetMs: 20,
    setup() {
      const tableItems = Array.from({ length: 5000 }, (_, index) => ({
        locationIndex: index,
        name: `Location ${(index * 7919) % 5000}`,
        mapName: index % 4 === 0 ? "Town" : "Cave",
        tags: index % 10 === 0 ? ["shop"] : [],
        coord: { x: index % 100, y: Math.floor(index / 100) },
      }));
      const panel = {
        ...SaveRecallPanel.methods,
        tableItems,
        search: "town",
        sortBy: [{ key: "name", order: "desc" }],
        pagination: { page: 7, itemsPerPage: 20 },
        resolvedItemsPerPage: 20,
      };

      installComputed(panel, SaveRecallPanel, [
        "filteredTableItems",
        "sortedTableItems",
        "pagedTableItems",
      ]);

      return { panel };
    },
    run({ panel }) {
      return panel.pagedTableItems;
    },
    verify(result) {
      expect(result.length === 20, "当前页应有 20 行");

      for (let index = 1; index < result.length; index++) {
        expect(
          compareTableValues(result[index - 1].name, result[index].name) >= 0,
          "存档点表应按名称降序",
        );
        expect(result[index].mapName === "Town", "搜索结果应只包含 Town");
      }
    },
  },
  {
    id: "skill-panel-page-cache",
    title: "技能面板：重复渲染命中筛选与分页缓存",
    iterations: 5000,
    budgetMs: 0.5,
    setup() {
      const skills = Array.from({ length: 400 }, (_, index) => ({
        id: index + 1,
        name: `Skill ${String(index + 1).padStart(3, "0")}`,
        description: index % 3 === 0 ? "Fire damage" : "Support magic",
        mpCost: index % 80,
        stypeId: 1,
      }));
      const panel = {
        ...SkillSettingPanel.methods,
        allSkills: skills,
        autoItemsPerPage: 20,
      };
      const actor = {
        id: 1,
        learnedSkillIds: skills
          .filter((_, index) => index % 2 === 0)
          .map((skill) => skill.id),
        skillFilter: "all",
        skillSearch: "",
        sortBy: [{ key: "name", order: "desc" }],
        pagination: { page: 2, itemsPerPage: 20 },
      };

      panel.getFilteredSkills(actor);
      const first = panel.getPagedSkills(actor);

      return { panel, actor, first };
    },
    run({ panel, actor }) {
      return panel.getPagedSkills(actor);
    },
    verify(result, { first }) {
      expect(result === first, "输入未变化时应复用分页结果数组");
      expect(result.length === 20, "当前页应有 20 个技能");
    },
  },
  {
    id: "watch-lookup-100",
    title: "监视列表：100 个监视项中查询 100 次",
    iterations: 120,
    budgetMs: 2,
    setup() {
      WatchService.ensureLoaded();
      const previousEntries = WatchService.entries;
      const entries = Array.from({ length: 100 }, (_, index) => ({
        type: "switch",
        id: index + 1,
      }));

      WatchService.entries = entries;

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
    title: "收藏查询：1000 个收藏项中查询 1000 次",
    iterations: 80,
    budgetMs: 3,
    setup() {
      const previousKeys = FavoriteService.getKeys();
      const keys = Array.from(
        { length: 1000 },
        (_, index) => `switch:${index + 1}`,
      );

      FavoriteService.setKeys(keys);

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
    title: "锁定同步：5000 行中只有 10 行锁定",
    iterations: 60,
    budgetMs: 3,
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

      lockTableMixin.methods.invalidateLockedSyncCache.call(panel);

      return { panel, originalHasAnyLock };
    },
    run({ panel }) {
      lockTableMixin.methods.syncLockedRows.call(panel);
      return panel.tableItems[0].value;
    },
    verify(result, { panel }) {
      expect(result === 1, "已锁定行应同步为 1");
      expect(panel.tableItems[10].value === 0, "未锁定行不应被同步");
      expect(panel.tableItems[4999].value === 0, "未锁定行不应被同步");
    },
    teardown({ originalHasAnyLock }) {
      LockService.hasAnyLock = originalHasAnyLock;
    },
  },
  {
    id: "global-variable-refresh-5k",
    title: "全局变量刷新：5000 个属性构建、比较与过滤",
    iterations: 15,
    budgetMs: 40,
    setup() {
      const container = {};

      for (let index = 0; index < 5000; index++) {
        container[`key${index}`] = `value ${index}`;
      }

      const previous = buildEntries({ container, atRoot: false });

      return { container, previous };
    },
    run({ container, previous }) {
      const next = buildEntries({ container, atRoot: false });

      return {
        equal: entriesShallowEqual(previous, next),
        filtered: filterEntries(next, "value 4999"),
        length: next.length,
      };
    },
    verify(result) {
      expect(result.length === 5000, "应构建 5000 行");
      expect(result.equal === true, "相同容器应判定为未变化");
      expect(result.filtered.length === 1, "搜索应命中 1 行");
    },
  },
  {
    id: "database-draft-large-500",
    title: "数据库草稿：500 条 actions / traits 差异比较",
    iterations: 80,
    budgetMs: 30,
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
      const draft = structuredClone(original);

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
      expect(result.patch.actions.length === 500, "补丁 actions 长度异常");
    },
  },
];
