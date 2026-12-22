import test from "node:test";
import assert from "node:assert/strict";

import { mapEventCanvasMethods } from "../../cheat-engine/www/cheat/js/map-event/canvas.js";

function makeContext(width, height) {
  const calls = {
    fillRect: 0,
    strokeRect: 0,
    putImageData: 0,
    images: [],
  };

  return {
    calls,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
    clearRect() {},
    fillRect() {
      calls.fillRect++;
    },
    strokeRect() {
      calls.strokeRect++;
    },
    createImageData(w, h) {
      return { data: new Uint8ClampedArray(w * h * 4) };
    },
    putImageData(image) {
      calls.putImageData++;
      calls.images.push(image);
    },
    _size: { width, height },
  };
}

function makePanel(cellSize, passable) {
  return {
    cellSize,
    isTilePassable(x) {
      return passable(x);
    },
    isTooLargeToDrawWalkableBoundaries() {
      return true;
    },
  };
}

test("drawMapGrid：cellSize=1 时用 ImageData 一次绘制，不画网格线", () => {
  const ctx = makeContext(3, 2);
  const panel = makePanel(1, (x) => x === 0);

  mapEventCanvasMethods.drawMapGrid.call(panel, ctx, 0, 0, 3, 2);

  assert.equal(ctx.calls.putImageData, 1);
  assert.equal(ctx.calls.fillRect, 0);
  assert.equal(ctx.calls.strokeRect, 0);

  const data = ctx.calls.images[0].data;
  // (0,0) 可通行 -> 0x88；同一列向下 (0,1) 也是；第二列不可通行 -> 0x33
  assert.equal(data[0], 0x88);
  assert.equal(data[1], 0x88);
  assert.equal(data[2], 0x88);
  assert.equal(data[3], 255);
  assert.equal(data[(0 * 3 + 1) * 4], 0x33);
});

test("drawMapGrid：cellSize>=2 时保留 fillRect / strokeRect", () => {
  const ctx = makeContext(4, 4);
  const panel = makePanel(2, () => true);

  mapEventCanvasMethods.drawMapGrid.call(panel, ctx, 0, 0, 2, 2);

  assert.equal(ctx.calls.putImageData, 0);
  assert.equal(ctx.calls.fillRect, 4);
  assert.equal(ctx.calls.strokeRect, 4);
});

test("renderRadarMap：getContext 返回 null 时安全返回", () => {
  const panel = {
    $refs: {
      mapCanvas: {
        width: 100,
        height: 100,
        getContext: () => null,
      },
    },
    mapData: { width: 10, height: 10 },
  };

  assert.doesNotThrow(() => mapEventCanvasMethods.renderRadarMap.call(panel));
});

function makeSceneContext() {
  const calls = [];
  const ctx = new Proxy(
    {
      calls,
      imageSmoothingEnabled: true,
      measureText: () => ({ width: 10 }),
    },
    {
      get(target, prop) {
        if (prop in target) {
          return target[prop];
        }

        return (...args) => {
          calls.push([prop, ...args]);
        };
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    },
  );

  return ctx;
}

function makeRealisticGame() {
  const sceneCanvas = {
    width: 0,
    height: 0,
    getContext: () => makeSceneContext(),
  };

  return {
    $dataMap: {
      width: 2,
      height: 2,
      data: new Array(24).fill(0),
      tilesetId: 1,
    },
    $dataTilesets: [null, { tilesetNames: ["Tiles"], flags: [] }],
    $gameMap: {
      tilesetId: () => 1,
      mapId: () => 1,
    },
    $gamePlayer: { x: 0, y: 0 },
    ImageManager: {
      loadTileset: () => ({
        isReady: () => true,
        canvas: { width: 48, height: 48 },
      }),
    },
    Tilemap: {
      prototype: {
        _drawTile() {},
      },
    },
    document: {
      createElement: () => sceneCanvas,
    },
    Graphics: { frameCount: 0 },
  };
}

function makeScenePanel(overrides = {}) {
  const ctx = makeSceneContext();
  const canvas = {
    width: 200,
    height: 200,
    getContext: () => ctx,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
    }),
    setPointerCapture() {},
    releasePointerCapture() {},
  };
  const panel = {
    ...mapEventCanvasMethods,
    $refs: { mapCanvas: canvas },
    mapData: { width: 2, height: 2, data: new Array(24).fill(0) },
    mapLayers: {
      shadows: true,
      upperTiles: true,
      blockedCells: false,
      markerScale: 1,
    },
    viewMode: "realistic",
    followPlayer: false,
    playerPosition: { x: 0, y: 0 },
    realisticCamera: { x: 1, y: 1 },
    realisticUnit: 50,
    realisticView: {
      width: 200,
      height: 200,
      unit: 50,
      ox: 0,
      oy: 0,
      mapWidth: 2,
      mapHeight: 2,
      markerScale: 1,
      camera: { x: 1, y: 1 },
    },
    realView: null,
    canvasWidth: 200,
    canvasHeight: 200,
    canvasSize: 0,
    limitedView: false,
    maxViewSize: 10,
    cellSize: 20,
    markerRows: [],
    treasureBoxes: [],
    enemies: [],
    mapEvents: [],
    renderedView: null,
    clickToTeleportEnabled: true,
    needsRedraw: false,
    $nextTick(callback) {
      if (callback) callback();
    },
    renderMap() {
      this.renderCount = (this.renderCount || 0) + 1;
    },
    ...overrides,
  };

  return { panel, canvas, ctx };
}

test("renderRealisticMap / renderMap：真实视图成功、失败回退与各提前返回", () => {
  const originalWindow = globalThis.window;
  const game = makeRealisticGame();
  globalThis.window = game;

  try {
    const { panel } = makeScenePanel();
    panel.collectMarkerRows = () => [];
    panel.selectedMarker = { x: 1.2, y: 0.8 };

    assert.equal(panel.renderRealisticMap(), true);
    assert.equal(panel._realisticView, panel.realisticView);

    // renderMap 在真实视图成功后直接返回，不再回退雷达
    let radarCalls = 0;
    panel.renderRadarMap = () => {
      radarCalls += 1;
    };
    mapEventCanvasMethods.renderMap.call(panel);
    assert.equal(panel.renderedRealistic, true);
    assert.equal(radarCalls, 0);

    // 跟随玩家时同步相机
    panel.followPlayer = true;
    panel.realisticCamera = null;
    panel.collectMarkerRows = () => [];
    assert.equal(panel.renderRealisticMap(), true);
    assert.deepEqual(panel.realisticCamera, { x: 1, y: 1 });

    // 缺少 canvas / mapData / ctx / view
    assert.equal(
      mapEventCanvasMethods.renderRealisticMap.call({
        $refs: {},
        mapData: panel.mapData,
      }),
      false,
    );
    assert.equal(
      mapEventCanvasMethods.renderRealisticMap.call({
        $refs: { mapCanvas: { getContext: () => makeSceneContext() } },
        mapData: null,
      }),
      false,
    );
    assert.equal(
      mapEventCanvasMethods.renderRealisticMap.call({
        $refs: { mapCanvas: { getContext: () => null } },
        mapData: panel.mapData,
      }),
      false,
    );
    assert.equal(
      mapEventCanvasMethods.renderRealisticMap.call({
        ...panel,
        realisticView: null,
      }),
      false,
    );

    // 没有游戏窗口 / 素材渲染失败
    delete globalThis.window;
    assert.equal(
      mapEventCanvasMethods.renderRealisticMap.call({ ...panel }),
      false,
    );
    globalThis.window = {};
    assert.equal(
      mapEventCanvasMethods.renderRealisticMap.call({ ...panel }),
      false,
    );
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
});

test("collectMarkerRows：缓存命中 / 刷新 / mapId 异常 / 缺数据", () => {
  const originalWindow = globalThis.window;

  try {
    delete globalThis.window;
    assert.deepEqual(
      mapEventCanvasMethods.collectMarkerRows.call({
        mapData: { width: 1, height: 1 },
      }),
      [],
    );

    globalThis.window = {};
    assert.deepEqual(
      mapEventCanvasMethods.collectMarkerRows.call({ mapData: null }),
      [],
    );

    globalThis.window = {
      $gameMap: {
        mapId() {
          throw new Error("map broken");
        },
        events: () => [],
      },
    };
    const panel = {
      mapData: { width: 1, height: 1 },
      mapSearch: "",
      __markerCacheKey: "0|",
      __markerCacheTime: Date.now(),
      __markerCacheRows: ["cached"],
    };
    assert.deepEqual(mapEventCanvasMethods.collectMarkerRows.call(panel), [
      "cached",
    ]);

    panel.__markerCacheRows = null;
    assert.deepEqual(mapEventCanvasMethods.collectMarkerRows.call(panel), []);

    globalThis.window = {
      $gameMap: {
        mapId: () => 0,
        events: () => [],
      },
    };
    panel.__markerCacheKey = "other";
    panel.__markerCacheRows = null;
    assert.deepEqual(mapEventCanvasMethods.collectMarkerRows.call(panel), []);
    assert.equal(panel.__markerCacheKey, "0|");
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
});

test("缩放、适应、跟随与滚轮：边界值与相机更新", () => {
  const { panel } = makeScenePanel();

  // 没有地图数据时全部直接返回
  for (const name of ["updateRealisticUnit", "zoomMap", "fitMap"]) {
    assert.doesNotThrow(() =>
      mapEventCanvasMethods[name].call({ mapData: null }),
    );
  }

  panel._realisticManualZoom = true;
  const previousUnit = panel.realisticUnit;
  panel.updateRealisticUnit();
  assert.equal(panel.realisticUnit, previousUnit);

  panel.updateRealisticUnit(true);
  assert.equal(panel._realisticManualZoom, false);
  assert.ok(panel.realisticUnit > 0);

  panel.canvasSize = 400;
  panel.updateRealisticUnit(true);
  assert.ok(panel.realisticUnit > 0);

  panel.canvasSize = 0;
  panel._realisticManualZoom = false;
  panel.realisticUnit = 50;
  panel.realisticView = { camera: { x: 1, y: 1 } };
  panel.zoomMap(2);
  assert.equal(panel.followPlayer, false);
  assert.equal(panel._realisticManualZoom, true);
  assert.deepEqual(panel.realisticCamera, { x: 1, y: 1 });
  assert.ok(panel.realisticUnit > 50);
  assert.equal(panel.needsRedraw, true);

  panel.realisticView = null;
  panel.realisticUnit = Number.NaN;
  panel.zoomMap(0);
  assert.equal(panel.realisticCamera.x, 1);
  assert.equal(panel.realisticCamera.y, 1);

  panel.zoomMap("bad");
  assert.ok(Number.isFinite(panel.realisticUnit));

  mapEventCanvasMethods.fitMap.call(panel);
  assert.equal(panel.followPlayer, false);
  assert.equal(panel._realisticManualZoom, true);
  assert.deepEqual(panel.realisticCamera, { x: 1, y: 1 });

  panel.playerPosition = { x: 2, y: 3 };
  panel.followPlayer = false;
  panel.toggleFollow();
  assert.equal(panel.followPlayer, true);
  assert.deepEqual(panel.realisticCamera, { x: 2.5, y: 3.5 });
  panel.toggleFollow();
  assert.equal(panel.followPlayer, false);

  const zooms = [];
  panel.zoomMap = (factor) => zooms.push(factor);
  panel.viewMode = "radar";
  const event = {
    deltaY: -1,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  panel.onMapWheel(event);
  assert.equal(event.prevented, false);
  assert.deepEqual(zooms, []);

  panel.viewMode = "realistic";
  panel.onMapWheel(event);
  panel.onMapWheel({ ...event, deltaY: 1 });
  assert.equal(event.prevented, true);
  assert.equal(zooms.length, 2);
  assert.ok(zooms[0] > 1);
  assert.ok(zooms[1] < 1);

  panel.mapData = null;
  panel.onMapWheel({ ...event, deltaY: 1 });
  assert.equal(zooms.length, 2);
});

test("真实视图拖动：按下 / 移动 / 松开 / 取消与指针捕获异常", () => {
  const { panel, canvas } = makeScenePanel();
  panel.viewMode = "radar";
  panel.onMapPointerDown({});
  panel.viewMode = "realistic";

  panel.mapData = null;
  panel.onMapPointerDown({});
  panel.mapData = { width: 2, height: 2 };

  panel.onMapPointerDown({ button: 2 });
  panel._realisticView = null;
  panel.onMapPointerDown({});
  assert.equal(panel._mapDrag, undefined);

  panel._realisticView = panel.realisticView;
  const captures = [];
  const releases = [];
  canvas.setPointerCapture = (id) => captures.push(id);
  canvas.releasePointerCapture = (id) => releases.push(id);

  panel.onMapPointerDown({
    button: 0,
    pointerId: 7,
    clientX: 30,
    clientY: 40,
  });
  assert.equal(panel._mapDrag.pointerId, 7);
  assert.equal(panel._mapDrag.startX, 30);
  assert.equal(panel._mapDrag.moved, false);
  assert.deepEqual(captures, [7]);

  // 指针不匹配 / 位移不足 / 没有拖动时都直接返回
  panel.onMapPointerMove({ pointerId: 8, clientX: 100, clientY: 100 });
  assert.equal(panel._mapDrag.moved, false);
  panel.onMapPointerMove({ pointerId: 7, clientX: 31, clientY: 41 });
  assert.equal(panel._mapDrag.moved, false);
  panel.onMapPointerUp({ pointerId: 8 });
  assert.notEqual(panel._mapDrag, null);

  let prevented = false;
  panel.onMapPointerMove({
    pointerId: 7,
    clientX: 80,
    clientY: 90,
    preventDefault: () => {
      prevented = true;
    },
  });
  assert.equal(panel._mapDrag.moved, true);
  assert.equal(panel.mapDragging, true);
  assert.equal(panel.followPlayer, false);
  assert.equal(panel.needsRedraw, true);
  assert.equal(panel.renderCount, 1);
  assert.equal(prevented, true);

  const originalSetTimeout = globalThis.setTimeout;
  let timeoutCallback = null;
  globalThis.setTimeout = (callback) => {
    timeoutCallback = callback;
    return 1;
  };

  try {
    panel.onMapPointerUp({ pointerId: 7 });
    assert.deepEqual(releases, [7]);
    assert.equal(panel._mapDrag, null);
    assert.equal(panel.mapDragging, false);
    assert.equal(panel.__suppressCanvasClick, true);
    assert.equal(typeof timeoutCallback, "function");
    timeoutCallback();
    assert.equal(panel.__suppressCanvasClick, false);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
  }

  panel.onMapPointerUp({});
  canvas.releasePointerCapture = () => {
    throw new Error("release failed");
  };
  panel._mapDrag = { pointerId: 9, moved: false };
  assert.doesNotThrow(() => panel.onMapPointerUp({ pointerId: 9 }));

  panel._mapDrag = { pointerId: 1 };
  panel.onMapPointerCancel();
  assert.equal(panel._mapDrag, null);
  assert.equal(panel.mapDragging, false);

  // getBoundingClientRect 抛错 / setPointerCapture 抛错也安全
  canvas.getBoundingClientRect = () => {
    throw new Error("rect failed");
  };
  canvas.setPointerCapture = () => {
    throw new Error("capture failed");
  };
  panel._mapDrag = undefined;
  panel.onMapPointerDown({ button: 0, pointerId: 2, clientX: 1, clientY: 2 });
  assert.equal(panel._mapDrag.scaleX, 1);
  assert.equal(panel._mapDrag.scaleY, 1);

  // 没有拖动的 pointerup 直接清理
  panel.onMapPointerUp({});
  assert.equal(panel._mapDrag, null);
});

test("真实视图点击 / 双击 / 聚焦标记 / 传送与图层设置", () => {
  const { panel } = makeScenePanel();
  panel._realisticView = panel.realisticView;
  panel.$refs.mapCanvas = {
    width: 200,
    height: 200,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
    }),
  };

  assert.equal(
    mapEventCanvasMethods.realisticMarkerAtEvent.call({
      $refs: {},
      _realisticView: panel._realisticView,
      mapData: panel.mapData,
    }),
    null,
  );
  assert.equal(
    panel.realisticMarkerAtEvent({ clientX: -1, clientY: -1 }),
    null,
  );

  panel.markerRows = [];
  const tileMarker = panel.realisticMarkerAtEvent({ clientX: 25, clientY: 75 });
  assert.deepEqual(tileMarker, {
    id: "tile-0-1",
    x: 0,
    y: 1,
    kind: "tile",
    name: "",
  });

  panel.markerRows = [{ id: "m1", x: 0.4, y: 1.2, name: "Chest", eventId: 9 }];
  assert.equal(
    panel.realisticMarkerAtEvent({ clientX: 25, clientY: 75 }).id,
    "m1",
  );

  // onCanvasClick 抑制一次点击 / 委派真实视图
  panel.__suppressCanvasClick = true;
  panel.onCanvasClick({});
  assert.equal(panel.__suppressCanvasClick, false);

  panel.renderedRealistic = true;
  const selected = [];
  panel.pendingMoveEventId = 5;
  panel.selectedMarker = null;
  panel.moveSelectedEventTo = (...args) => selected.push(["move", ...args]);
  mapEventCanvasMethods.onRealisticCanvasClick.call(panel, {
    clientX: 25,
    clientY: 75,
  });
  assert.deepEqual(selected, [["move", 0.4, 1.2]]);

  panel.pendingMoveEventId = 0;
  panel.syncEventToolsSelection = (marker) => selected.push(["sync", marker]);
  mapEventCanvasMethods.onRealisticCanvasClick.call(panel, {
    clientX: 25,
    clientY: 75,
  });
  assert.equal(panel.selectedMarker.id, "m1");
  assert.equal(selected.at(-1)[0], "sync");
  assert.equal(panel.needsRedraw, true);

  // 无法命中标记时直接返回
  panel.renderMap = () => {
    panel.renderCount = (panel.renderCount || 0) + 1;
  };
  mapEventCanvasMethods.onRealisticCanvasClick.call(panel, {
    clientX: -10,
    clientY: -10,
  });

  // 双击：非真实视图 / 未命中 / 事件 / 角色
  const opened = [];
  panel.openMarkerEventEditor = () => opened.push("event-editor");
  panel.openActorById = (id) => opened.push(["actor", id]);

  panel.renderedRealistic = false;
  panel.onCanvasDoubleClick({ clientX: 25, clientY: 75 });
  panel.renderedRealistic = true;
  panel.onCanvasDoubleClick({ clientX: -10, clientY: -10 });

  panel.markerRows = [{ id: "m1", x: 0, y: 1, eventId: 3 }];
  panel.onCanvasDoubleClick({ clientX: 25, clientY: 75 });
  assert.equal(opened.at(-1), "event-editor");

  panel.markerRows = [{ id: "actor", x: 0, y: 1, actorId: 2 }];
  panel.onCanvasDoubleClick({ clientX: 25, clientY: 75 });
  assert.deepEqual(opened.at(-1), ["actor", 2]);

  panel.markerRows = [{ id: "bad", x: 0, y: 1, actorId: 0 }];
  panel.onCanvasDoubleClick({ clientX: 25, clientY: 75 });
  assert.equal(opened.length, 2);

  // focusMarker：找不到标记时不改变选中
  panel.collectMarkerRows = () => [{ id: "m1", x: 2, y: 3, eventId: 4 }];
  panel.selectedMarker = null;
  panel.focusMarker("missing");
  assert.equal(panel.selectedMarker, null);
  panel.focusMarker("m1");
  assert.equal(panel.selectedMarker.id, "m1");
  assert.equal(panel.followPlayer, false);
  assert.deepEqual(panel.realisticCamera, { x: 2.5, y: 3.5 });
  assert.equal(panel.needsRedraw, true);

  delete panel.syncEventToolsSelection;
  panel.focusMarker("m1");

  // teleportSelectedMarker
  const teleports = [];
  panel.teleportPlayerTo = (x, y) => teleports.push([x, y]);
  panel.selectedMarker = null;
  panel.teleportSelectedMarker();
  assert.deepEqual(teleports, []);
  panel.selectedMarker = { x: 2.9, y: 3.1 };
  panel.teleportSelectedMarker();
  assert.deepEqual(teleports, [[2, 3]]);

  // 图层 / 标记缩放 / 小地图设置
  const originalWindow = globalThis.window;
  globalThis.window = { addEventListener() {}, dispatchEvent() {} };
  try {
    mapEventCanvasMethods.onLayerToggle.call(panel, "grid", true);
    assert.equal(panel.mapLayers.grid, true);
    assert.equal(panel.needsRedraw, true);

    mapEventCanvasMethods.onMarkerScaleChange.call(panel, 1.25);
    assert.equal(panel.mapLayers.markerScale, 1.25);
    mapEventCanvasMethods.onMarkerScaleChange.call(panel, 9);
    assert.equal(panel.mapLayers.markerScale, 1);

    mapEventCanvasMethods.onMinimapChange.call(panel, "enabled", true);
    assert.equal(panel.minimap.enabled, true);
    mapEventCanvasMethods.resetMinimapPosition.call(panel);
    assert.equal(panel.minimap.x, null);
    assert.equal(panel.minimap.y, null);
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
});

test("雷达点击与传送：抑制、越界、标记同步与玩家异常", () => {
  const originalWindow = globalThis.window;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(...args);

  const teleports = [];
  const synced = [];
  const panel = {
    ...mapEventCanvasMethods,
    clickToTeleportEnabled: true,
    renderedRealistic: false,
    $refs: {
      mapCanvas: {
        width: 100,
        height: 100,
        getBoundingClientRect: () => ({
          left: 0,
          top: 0,
          width: 100,
          height: 100,
        }),
      },
    },
    mapData: { width: 5, height: 5 },
    limitedView: false,
    cellSize: 20,
    renderedView: null,
    markerRows: [{ id: "m", x: 1, y: 1 }],
    syncEventToolsSelection: (marker) => synced.push(marker),
    teleportPlayerTo: (x, y) => teleports.push([x, y]),
    needsRedraw: false,
    $nextTick(callback) {
      if (callback) callback();
    },
    renderMap() {},
  };

  panel.__suppressCanvasClick = true;
  panel.onCanvasClick({ clientX: 0, clientY: 0 });
  assert.equal(panel.__suppressCanvasClick, false);

  panel.renderedRealistic = true;
  panel.onCanvasClick({ clientX: 30, clientY: 30 });
  panel.renderedRealistic = false;

  panel.clickToTeleportEnabled = false;
  panel.onCanvasClick({ clientX: 30, clientY: 30 });
  panel.clickToTeleportEnabled = true;
  panel.mapData = null;
  panel.onCanvasClick({ clientX: 30, clientY: 30 });
  panel.mapData = { width: 5, height: 5 };
  panel.$refs.mapCanvas = null;
  panel.onCanvasClick({ clientX: 30, clientY: 30 });
  panel.$refs.mapCanvas = {
    width: 100,
    height: 100,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 0,
      height: 0,
    }),
  };

  // 命中标记并同步选中
  panel.onCanvasClick({ clientX: 30, clientY: 30 });
  assert.deepEqual(teleports.at(-1), [1, 1]);
  assert.equal(synced.length, 1);

  // 没有标记时只传送
  panel.markerRows = [];
  panel.onCanvasClick({ clientX: 30, clientY: 30 });
  assert.deepEqual(teleports.at(-1), [1, 1]);

  // 超出边界只提示
  panel.onCanvasClick({ clientX: 500, clientY: 500 });
  assert.ok(warnings.length > 0);

  // 限制视图且没有 renderedView（使用角色位置计算起点）
  panel.limitedView = true;
  panel.maxViewSize = 2;
  panel.playerPosition = { x: 4, y: 4 };
  panel.cellSize = 20;
  panel.onCanvasClick({ clientX: 10, clientY: 10 });
  assert.deepEqual(teleports.at(-1), [3, 3]);

  // 使用 renderedView 的起点
  panel.renderedView = {
    limitedView: true,
    startX: 2,
    startY: 2,
    cellSize: 20,
  };
  panel.onCanvasClick({ clientX: 10, clientY: 10 });
  assert.deepEqual(teleports.at(-1), [2, 2]);

  // 真实视图点击走委派
  panel.renderedRealistic = true;
  panel.onRealisticCanvasClick = () => {
    panel.realisticClicked = true;
  };
  panel.onCanvasClick({ clientX: 10, clientY: 10 });
  assert.equal(panel.realisticClicked, true);

  // teleportPlayerTo：非整数 / 越界 / 无玩家 / 玩家抛错
  warnings.length = 0;
  panel.mapData = { width: 5, height: 5 };
  mapEventCanvasMethods.teleportPlayerTo.call(panel, 1.5, 2);
  mapEventCanvasMethods.teleportPlayerTo.call(panel, 9, 9);
  assert.ok(
    warnings.some((item) => String(item).includes("outside map bounds")),
  );

  delete globalThis.$gamePlayer;
  assert.doesNotThrow(() =>
    mapEventCanvasMethods.teleportPlayerTo.call(panel, 1, 2),
  );

  globalThis.$gamePlayer = {
    setPosition() {
      throw new Error("player broken");
    },
    center() {},
    makeEncounterCount() {},
  };
  assert.doesNotThrow(() =>
    mapEventCanvasMethods.teleportPlayerTo.call(panel, 1, 2),
  );

  globalThis.$gamePlayer = {
    setPosition() {},
    center() {},
    makeEncounterCount() {},
  };
  panel.mapData = null;
  assert.doesNotThrow(() =>
    mapEventCanvasMethods.teleportPlayerTo.call(panel, 99, 99),
  );

  delete globalThis.$gamePlayer;

  // drawMapGrid 空宽 / 高直接返回
  const ctx = makeContext(4, 4);
  mapEventCanvasMethods.drawMapGrid.call(panel, ctx, 0, 0, 0, 2);
  mapEventCanvasMethods.drawMapGrid.call(panel, ctx, 0, 0, 2, 0);
  assert.equal(ctx.calls.putImageData, 0);

  try {
    // 恢复
  } finally {
    console.warn = originalWarn;
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
    delete globalThis.$gamePlayer;
  }
});

test("drawRadarRoute / togglePathfindingMode / clearPath：路线渲染与模式切换", () => {
  const ctx = makeContext(10, 10);
  ctx.save = () => {};
  ctx.restore = () => {};
  ctx.beginPath = () => {};
  ctx.moveTo = () => {};
  ctx.lineTo = () => {};
  ctx.stroke = () => {};
  ctx.fill = () => {};
  ctx.arc = () => {};

  const panel = {
    cellSize: 20,
    pathRoute: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
    pathfindingMode: true,
    pathTarget: { x: 1, y: 0 },
    needsRedraw: false,
    isCanvasVisible: false,
    clearPath: mapEventCanvasMethods.clearPath,
  };

  assert.doesNotThrow(() =>
    mapEventCanvasMethods.drawRadarRoute.call(panel, ctx, 0, 0),
  );
  assert.doesNotThrow(() =>
    mapEventCanvasMethods.drawRadarRoute.call(
      { ...panel, pathRoute: [] },
      ctx,
      0,
      0,
    ),
  );

  assert.equal(
    mapEventCanvasMethods.togglePathfindingMode.call(panel, false),
    false,
  );
  assert.equal(panel.pathfindingMode, false);
  assert.deepEqual(panel.pathRoute, []);
  assert.equal(panel.pathTarget, null);
  assert.equal(panel.needsRedraw, true);

  assert.equal(mapEventCanvasMethods.togglePathfindingMode.call(panel), true);
  assert.equal(panel.pathfindingMode, true);
  panel.pathRoute = [{ x: 0, y: 0 }];
  mapEventCanvasMethods.clearPath.call(panel);
  assert.deepEqual(panel.pathRoute, []);
});

test("handlePathfindingClick：规划路线 / 不可达 / 非法目标", () => {
  const originalWindow = globalThis.window;
  const ctx = makeSceneContext();

  try {
    globalThis.window = {
      $dataMap: { width: 3, height: 3, data: new Array(24).fill(0) },
      $gameMap: {
        isPassable(x, y) {
          return !(x === 1 && y === 0);
        },
      },
    };

    const panel = {
      ...mapEventCanvasMethods,
      $refs: { mapCanvas: { getContext: () => ctx } },
      mapData: { width: 3, height: 3, data: new Array(24).fill(0) },
      playerPosition: { x: 0, y: 0 },
      pathRoute: [],
      pathTarget: null,
      pathfindingMode: true,
      needsRedraw: false,
      isCanvasVisible: false,
      $nextTick(cb) {
        if (cb) cb();
      },
      renderMap() {},
    };

    assert.equal(panel.handlePathfindingClick(2, 0), true);
    assert.deepEqual(panel.pathTarget, { x: 2, y: 0 });
    assert.equal(panel.pathRoute.length, 5);

    // 不可达：目标被墙完全包围（换一份 dataMap 避免命中不可通行格缓存）
    globalThis.window.$dataMap = {
      width: 3,
      height: 3,
      data: new Array(24).fill(0),
    };
    panel.mapData = globalThis.window.$dataMap;
    globalThis.window.$gameMap.isPassable = (x, y) =>
      !(
        (x === 1 && y === 1) ||
        (x === 1 && y === 0) ||
        (x === 0 && y === 1) ||
        (x === 2 && y === 1) ||
        (x === 1 && y === 2)
      );

    assert.equal(panel.handlePathfindingClick(1, 1), false);
    assert.deepEqual(panel.pathRoute, []);

    // 越界 / 非整数 / 缺少地图
    assert.equal(panel.handlePathfindingClick(9, 9), false);
    assert.equal(panel.handlePathfindingClick("bad", 0), false);
    assert.equal(
      mapEventCanvasMethods.handlePathfindingClick.call(
        { ...panel, mapData: null },
        0,
        0,
      ),
      false,
    );
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
});

test("moveAlongPath：给玩家设置移动路线并清空路线", () => {
  const originalPlayer = globalThis.$gamePlayer;
  const routes = [];

  try {
    globalThis.$gamePlayer = {
      forceMoveRoute(route) {
        routes.push(route);
      },
    };

    const panel = {
      pathRoute: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
      ],
      pathTarget: { x: 1, y: 1 },
      pathfindingMode: true,
      needsRedraw: false,
    };

    assert.equal(mapEventCanvasMethods.moveAlongPath.call(panel), true);
    assert.equal(routes.length, 1);
    assert.deepEqual(
      routes[0].list.map((item) => item.code),
      [3, 1, 0],
    );
    assert.equal(panel.pathfindingMode, false);
    assert.deepEqual(panel.pathRoute, []);

    // 路线太短 / 没有玩家
    assert.equal(
      mapEventCanvasMethods.moveAlongPath.call({ ...panel, pathRoute: [] }),
      false,
    );
    delete globalThis.$gamePlayer;
    assert.equal(
      mapEventCanvasMethods.moveAlongPath.call({
        ...panel,
        pathRoute: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
        ],
      }),
      false,
    );
  } finally {
    if (originalPlayer === undefined) {
      delete globalThis.$gamePlayer;
    } else {
      globalThis.$gamePlayer = originalPlayer;
    }
  }
});

test("handlePathfindingClick：寻路会避开运行时占位事件", () => {
  const originalWindow = globalThis.window;

  try {
    const makeContext = () => ({
      save() {},
      restore() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      fill() {},
      arc() {},
      clearRect() {},
      fillRect() {},
      strokeRect() {},
    });
    const dataMap = { width: 3, height: 3, data: new Array(24).fill(0) };
    const events = [];
    globalThis.window = {
      $dataMap: dataMap,
      $gameMap: {
        isPassable: () => true,
        events: () => events,
      },
    };

    const panel = {
      ...mapEventCanvasMethods,
      $refs: { mapCanvas: { getContext: makeContext } },
      mapData: dataMap,
      playerPosition: { x: 0, y: 0 },
      pathRoute: [],
      pathTarget: null,
      pathfindingMode: true,
      needsRedraw: false,
      isCanvasVisible: false,
      $nextTick(cb) {
        if (cb) cb();
      },
      renderMap() {},
    };

    // 没有事件时走直线（3 个格子）
    assert.equal(panel.handlePathfindingClick(2, 0), true);
    assert.equal(panel.pathRoute.length, 3);

    // (1,0) 站着事件后必须绕路（5 个格子）
    events.push({ _x: 1, _y: 0 });
    dataMap.data = new Array(24).fill(0);
    panel.mapData = { ...dataMap };
    globalThis.window.$dataMap = panel.mapData;
    assert.equal(panel.handlePathfindingClick(2, 0), true);
    assert.equal(panel.pathRoute.length, 5);

    // 擦除 / 穿透事件不影响寻路
    events[0]._through = true;
    panel.mapData = { width: 3, height: 3, data: new Array(24).fill(0) };
    globalThis.window.$dataMap = panel.mapData;
    assert.equal(panel.handlePathfindingClick(2, 0), true);
    assert.equal(panel.pathRoute.length, 3);
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
});

test("updatePathRoute：玩家移动时重新规划并处理不可达", () => {
  const originalWindow = globalThis.window;

  try {
    const dataMap = { width: 3, height: 3, data: new Array(24).fill(0) };
    globalThis.window = {
      $dataMap: dataMap,
      $gameMap: { isPassable: () => true, events: () => [] },
    };
    const panel = {
      mapData: dataMap,
      playerPosition: { x: 0, y: 0 },
      pathTarget: { x: 2, y: 2 },
      pathRoute: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 1 },
        { x: 2, y: 2 },
      ],
      needsRedraw: false,
    };

    // 路线一致时不重算
    assert.equal(mapEventCanvasMethods.updatePathRoute.call(panel), false);
    assert.equal(panel.needsRedraw, false);

    // 玩家移动到 (1,1) 后路线变短 / 更新
    panel.playerPosition = { x: 1, y: 1 };
    assert.equal(mapEventCanvasMethods.updatePathRoute.call(panel), true);
    assert.equal(panel.pathRoute[0].x, 1);
    assert.equal(panel.needsRedraw, true);

    // 没有目标 / 不可达时清空
    assert.equal(
      mapEventCanvasMethods.updatePathRoute.call({
        ...panel,
        pathTarget: null,
      }),
      false,
    );
    globalThis.window.$gameMap.isPassable = () => false;
    panel.mapData = { ...dataMap };
    globalThis.window.$dataMap = panel.mapData;
    panel.playerPosition = { x: 0, y: 0 };
    panel.pathRoute = [{ x: 0, y: 0 }];
    panel.pathTarget = { x: 2, y: 2 };
    assert.equal(mapEventCanvasMethods.updatePathRoute.call(panel), true);
    assert.deepEqual(panel.pathRoute, []);
    assert.equal(panel.pathTarget, null);
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
});
