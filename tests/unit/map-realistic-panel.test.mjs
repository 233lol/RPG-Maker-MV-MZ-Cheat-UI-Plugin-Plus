import test from "node:test";
import assert from "node:assert/strict";

import MapEventPanel from "../../cheat-engine/www/cheat/panels/MapEventPanel.js";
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
