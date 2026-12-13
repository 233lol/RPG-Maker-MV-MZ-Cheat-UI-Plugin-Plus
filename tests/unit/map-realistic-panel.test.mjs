import test from "node:test";
import assert from "node:assert/strict";

import MapEventPanel from "../../cheat-engine/www/cheat/panels/MapEventPanel.js";
import { GeneralCheat } from "../../cheat-engine/www/cheat/js/CheatHelper.js";
import { MAP_LAYER_DEFAULTS } from "../../cheat-engine/www/cheat/js/map/MapLayers.js";
import { MINIMAP_DEFAULTS } from "../../cheat-engine/www/cheat/js/map/MinimapSettings.js";

function makePanel(overrides = {}) {
  const panel = {
    ...MapEventPanel.methods,

    viewMode: "realistic",
    mapLayers: { ...MAP_LAYER_DEFAULTS },
    mapSearch: "",
    selectedMarker: null,
    followPlayer: true,
    realisticUnit: 20,
    realisticCamera: { x: 5, y: 5 },
    minimap: { ...MINIMAP_DEFAULTS },
    mapData: { width: 20, height: 10, data: [] },
    canvasWidth: 200,
    canvasHeight: 100,
    playerPosition: { x: 4, y: 5 },
    needsRedraw: false,
    _realisticView: null,
    renderedRealistic: false,

    $refs: {},
    $nextTick(callback) {
      if (callback) callback();
    },
    renderMap() {
      this.rendered = true;
    },
    ...overrides,
  };

  for (const [name, fn] of Object.entries(MapEventPanel.computed)) {
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  return panel;
}

function makeMarkerGame() {
  return {
    $gameMap: {
      mapId: () => 1,
      events: () => [
        null,
        {
          _eventId: 1,
          _realX: 2,
          _realY: 3,
          _pageIndex: 0,
          event: () => ({ name: "Slime", pages: [] }),
          page: () => ({ moveType: 1, list: [], image: {} }),
          isTransparent: () => false,
          opacity: () => 255,
        },
      ],
    },
    $dataMap: { events: { 1: { name: "Slime", pages: [] } } },
    $gamePlayer: {
      x: 0,
      y: 0,
      setPosition(x, y) {
        this.x = x;
        this.y = y;
      },
      center() {},
      makeEncounterCount() {},
    },
    $gameParty: null,
    $gameScreen: null,
  };
}

test("地图视图：模式文案、小地图范围与真实视图几何", () => {
  const panel = makePanel();

  assert.equal(panel.viewModeItems.length, 2);
  assert.equal(panel.minimapModeItems.length, 2);

  const view = panel.realisticView;
  assert.equal(view.width, 200);
  assert.equal(view.height, 100);
  assert.equal(view.mapWidth, 20);
  assert.equal(view.mapHeight, 10);
  assert.equal(view.unit, 20);
  assert.equal(view.camera.x, 5);
  assert.equal(view.camera.y, 5.5);

  panel.mapData = null;
  assert.equal(panel.realisticView, null);
});

test("地图视图：缩放、全图与跟随", () => {
  const panel = makePanel();

  panel.zoomMap(1.5);
  assert.equal(panel.followPlayer, false);
  assert.equal(panel.realisticUnit > 20, true);
  assert.equal(panel.rendered, true);

  panel.fitMap();
  assert.equal(panel.followPlayer, false);
  assert.equal(panel.realisticUnit, 10);
  assert.deepEqual(panel.realisticCamera, { x: 10, y: 5 });

  panel.toggleFollow();
  assert.equal(panel.followPlayer, true);
  assert.equal(panel.realisticCamera.x, 4.5);

  panel.onMapWheel({ deltaY: -1, preventDefault() {} });
  assert.equal(panel.rendered, true);
});

test("地图视图：搜索标记并选中 / 传送", () => {
  const originalWindow = globalThis.window;
  globalThis.window = makeMarkerGame();

  const originalPlayer = globalThis.$gamePlayer;
  globalThis.$gamePlayer = globalThis.window.$gamePlayer;

  try {
    const panel = makePanel();

    const rows = panel.collectMarkerRows();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, "Slime");
    assert.equal(panel.collectMarkerRows(), rows, "短时间内的重复调用复用缓存");

    panel.mapSearch = "slime";
    assert.equal(panel.markerOptions.length, 1);

    panel._realisticView = {
      width: 200,
      height: 100,
      unit: 20,
      ox: 0,
      oy: 0,
      mapWidth: 20,
      mapHeight: 10,
      camera: { x: 5, y: 5 },
    };
    panel.$refs = {
      mapCanvas: {
        width: 200,
        height: 100,
        getBoundingClientRect: () => ({
          left: 0,
          top: 0,
          width: 100,
          height: 50,
        }),
      },
    };
    panel.renderedRealistic = true;
    // 画布被 CSS 缩小一半：显示坐标 (25, 35) 对应内部 (50, 70)。
    panel.onCanvasClick({ clientX: 25, clientY: 35 });

    assert.equal(panel.selectedMarker.name, "Slime");

    panel.teleportSelectedMarker();
    assert.equal(globalThis.window.$gamePlayer.x, 2);
    assert.equal(globalThis.window.$gamePlayer.y, 3);
  } finally {
    globalThis.window = originalWindow;
    globalThis.$gamePlayer = originalPlayer;
  }
});

test("地图视图：双击标记打开事件编辑器 / 角色编辑器", (t) => {
  const panel = makePanel({ renderedRealistic: true, mapDragging: false });
  const original = GeneralCheat.openCheatModal;
  const opened = [];

  t.after(() => {
    GeneralCheat.openCheatModal = original;
  });
  GeneralCheat.openCheatModal = (...args) => opened.push(args);

  panel._realisticView = {
    width: 200,
    height: 100,
    unit: 20,
    ox: 0,
    oy: 0,
    mapWidth: 20,
    mapHeight: 10,
    camera: { x: 5, y: 5 },
  };
  panel.$refs = {
    mapCanvas: {
      width: 200,
      height: 100,
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
      }),
    },
  };

  // 事件标记：双击打开事件分析器。
  panel.collectMarkerRows = () => [
    { id: "event-3", eventId: 3, name: "Chest", x: 2, y: 3, kind: "treasure" },
  ];
  panel.onCanvasDoubleClick({ clientX: 50, clientY: 70 });

  assert.equal(panel.selectedMarker.eventId, 3);
  assert.deepEqual(opened, [
    ["event-analyzer-panel", { initialMapId: 0, initialEventId: 3 }],
  ]);

  // 角色标记：双击打开角色编辑器。
  const actors = [];
  panel.openActorById = (id) => actors.push(id);
  panel.collectMarkerRows = () => [
    { id: "actor-2", actorId: 2, name: "Theresa", x: 2, y: 3, kind: "actor" },
  ];
  panel.onCanvasDoubleClick({ clientX: 50, clientY: 70 });
  assert.deepEqual(actors, [2]);
  assert.equal(opened.length, 1);

  // 空白地块 / 雷达视图：双击不做任何事。
  panel.collectMarkerRows = () => [];
  panel.onCanvasDoubleClick({ clientX: 50, clientY: 70 });
  assert.equal(opened.length, 1);
  assert.deepEqual(actors, [2]);

  panel.renderedRealistic = false;
  panel.onCanvasDoubleClick({ clientX: 50, clientY: 70 });
  assert.equal(opened.length, 1);
});

test("地图视图：拖动平移，松手后抑制误点击", () => {
  const panel = makePanel({ mapDragging: false });

  panel._realisticView = {
    width: 200,
    height: 100,
    unit: 20,
    ox: 0,
    oy: 0,
    mapWidth: 20,
    mapHeight: 10,
    camera: { x: 5, y: 5 },
  };

  // 雷达视图不响应拖动。
  panel.viewMode = "radar";
  panel.onMapPointerDown({ button: 0, clientX: 100, clientY: 100 });
  assert.equal(panel._mapDrag, undefined);

  panel.viewMode = "realistic";

  // 非左键忽略。
  panel.onMapPointerDown({ button: 2, clientX: 100, clientY: 100 });
  assert.equal(panel._mapDrag, undefined);

  panel.onMapPointerDown({
    button: 0,
    pointerId: 1,
    clientX: 100,
    clientY: 100,
  });
  assert.deepEqual(panel._mapDrag.camera, { x: 5, y: 5 });
  assert.equal(panel._mapDrag.unit, 20);
  assert.equal(panel._mapDrag.scaleX, 1);
  assert.equal(panel._mapDrag.scaleY, 1);

  // 小于阈值只当作点击，不移动相机 / 不关闭跟随。
  panel.onMapPointerMove({ clientX: 102, clientY: 101 });
  assert.equal(panel.followPlayer, true);
  assert.equal(panel.mapDragging, false);
  assert.equal(panel.rendered, undefined);

  panel.onMapPointerMove({ clientX: 140, clientY: 140 });
  assert.equal(panel.followPlayer, false);
  assert.equal(panel.mapDragging, true);
  assert.deepEqual(panel.realisticCamera, { x: 3, y: 3 });
  assert.equal(panel.rendered, true);

  // 松手：结束拖动，并吞掉紧随其后的 click。
  panel.onMapPointerUp();
  assert.equal(panel.mapDragging, false);
  assert.equal(panel.__suppressCanvasClick, true);

  panel.selectedMarker = null;
  panel.onCanvasClick({ clientX: 140, clientY: 140 });
  assert.equal(panel.selectedMarker, null);
  assert.equal(panel.__suppressCanvasClick, false);

  // pointercancel 直接清理拖动状态。
  panel.onMapPointerDown({ button: 0, pointerId: 2, clientX: 0, clientY: 0 });
  panel.onMapPointerCancel();
  assert.equal(panel._mapDrag, null);
  assert.equal(panel.mapDragging, false);
});

test("地图视图：CSS 缩放后的画布拖动按内部像素换算", () => {
  const panel = makePanel({ mapDragging: false });

  panel._realisticView = {
    width: 400,
    height: 300,
    unit: 20,
    ox: 0,
    oy: 0,
    mapWidth: 20,
    mapHeight: 10,
    camera: { x: 5, y: 5 },
  };
  panel.$refs = {
    mapCanvas: {
      width: 400,
      height: 300,
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 200,
        height: 150,
      }),
      setPointerCapture() {},
      releasePointerCapture() {},
    },
  };

  panel.onMapPointerDown({ button: 0, pointerId: 1, clientX: 0, clientY: 0 });
  assert.equal(panel._mapDrag.scaleX, 2);
  assert.equal(panel._mapDrag.scaleY, 2);

  // 屏幕拖动 (20, 10) 对应画布内部 (40, 20)，单位 20 → 相机移动 (2, 1)。
  panel.onMapPointerMove({ pointerId: 1, clientX: 20, clientY: 10 });
  assert.deepEqual(panel.realisticCamera, { x: 3, y: 4 });
});

test("地图视图：手动缩放后窗口尺寸变化不覆盖缩放级别", () => {
  const panel = makePanel();

  panel.zoomMap(1.5);
  assert.equal(panel._realisticManualZoom, true);
  const zoomed = panel.realisticUnit;

  panel.updateRealisticUnit();
  assert.equal(panel.realisticUnit, zoomed, "普通重算保留用户缩放");

  panel.updateRealisticUnit(true);
  assert.equal(panel._realisticManualZoom, false);
  // 200x100 画布、20x10 地图：cover = max(10, 10) = 10
  assert.equal(panel.realisticUnit, 10);
});

test("地图视图：标记缓存按地图 / 搜索失效，并在 200ms 后过期", () => {
  const originalWindow = globalThis.window;
  const originalPlayer = globalThis.$gamePlayer;
  const originalNow = Date.now;
  const game = makeMarkerGame();
  let now = 1000;

  globalThis.window = game;
  globalThis.$gamePlayer = game.$gamePlayer;
  Date.now = () => now;

  try {
    const panel = makePanel();

    const first = panel.collectMarkerRows();
    assert.equal(first.length, 1);
    assert.equal(panel.__markerCacheKey, "1|");
    assert.equal(panel.__markerCacheRows, first);

    // 非响应式实例字段缓存：不会写回 data 里已删除的 markerCache* 字段。
    for (const key of [
      "markerCacheKey",
      "markerCacheTime",
      "markerCacheRows",
    ]) {
      assert.equal(key in panel, false);
    }

    now += 100;
    assert.equal(panel.collectMarkerRows(), first);

    // 搜索词变化后立即重新扫描。
    panel.mapSearch = "slime";
    const filtered = panel.collectMarkerRows();
    assert.notEqual(filtered, first);
    assert.equal(filtered.length, 1);
    assert.equal(panel.__markerCacheKey, "1|slime");

    // 200ms 内继续复用，超过 200ms 后重新扫描。
    now += 199;
    assert.equal(panel.collectMarkerRows(), filtered);
    now += 2;
    const expired = panel.collectMarkerRows();
    assert.notEqual(expired, filtered);

    // 地图切换后即使搜索词不变也会失效。
    game.$gameMap.mapId = () => 2;
    const changedMap = panel.collectMarkerRows();
    assert.notEqual(changedMap, expired);
    assert.equal(panel.__markerCacheKey, "2|slime");

    // 没有地图数据时不扫描。
    panel.mapData = null;
    assert.deepEqual(panel.collectMarkerRows(), []);
  } finally {
    Date.now = originalNow;
    globalThis.window = originalWindow;
    globalThis.$gamePlayer = originalPlayer;
  }
});

test("地图视图：图层与小地图设置写回", () => {
  const panel = makePanel();

  panel.onLayerToggle("grid", true);
  assert.equal(panel.mapLayers.grid, true);
  assert.equal(panel.rendered, true);

  panel.saveMinimap({ enabled: true, width: 300 });
  assert.equal(panel.minimap.enabled, true);
  assert.equal(panel.minimap.width, 300);

  panel.onMinimapChange("corner", "top-left");
  assert.equal(panel.minimap.corner, "top-left");
});
