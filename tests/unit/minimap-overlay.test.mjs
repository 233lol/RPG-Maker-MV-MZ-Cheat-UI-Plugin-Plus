import test from "node:test";
import assert from "node:assert/strict";

import MinimapOverlay from "../../cheat-engine/www/cheat/components/MinimapOverlay.js";
import { KEY_VALUE_STORAGE } from "../../cheat-engine/www/cheat/js/KeyValueStorage.js";
import {
  MINIMAP_DEFAULTS,
  writeMinimapSettings,
} from "../../cheat-engine/www/cheat/js/map/MinimapSettings.js";

function createContext() {
  const calls = [];
  const record =
    (name) =>
    (...args) =>
      calls.push([name, ...args]);

  return {
    calls,
    clearRect: record("clearRect"),
    fillRect: record("fillRect"),
    drawImage: record("drawImage"),
    save: record("save"),
    restore: record("restore"),
    beginPath: record("beginPath"),
    closePath: record("closePath"),
    moveTo: record("moveTo"),
    lineTo: record("lineTo"),
    quadraticCurveTo: record("quadraticCurveTo"),
    arc: record("arc"),
    fill: record("fill"),
    stroke: record("stroke"),
    translate: record("translate"),
    fillText: record("fillText"),
    strokeRect: record("strokeRect"),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    imageSmoothingEnabled: true,
  };
}

function makeMapGame() {
  return {
    $dataMap: {
      width: 10,
      height: 8,
      data: new Array(80).fill(0),
      tilesetId: 1,
    },
    $gameMap: { events: () => [], mapId: () => 1, tilesetId: () => 1 },
    $gamePlayer: { x: 2, y: 3 },
    $dataTilesets: [{ tilesetNames: ["tiles"], flags: [] }],
    $dataSystem: { tileSize: 48 },
    ImageManager: { loadTileset: () => null },
    Graphics: { frameCount: 0 },
    document: null,
  };
}

test("MinimapOverlay：四角定位与尺寸样式", () => {
  const panel = {
    settings: { ...MINIMAP_DEFAULTS, enabled: true, width: 200, height: 120 },
  };

  for (const [corner, top, left, right, bottom] of [
    ["top-left", "8px", "8px", undefined, undefined],
    ["top-right", "8px", undefined, "8px", undefined],
    ["bottom-left", undefined, "8px", undefined, "8px"],
    ["bottom-right", undefined, undefined, "8px", "8px"],
  ]) {
    panel.settings.corner = corner;
    const style = MinimapOverlay.computed.containerStyle.call(panel);

    assert.equal(style.width, "200px");
    assert.equal(style.height, "120px");
    assert.equal(style.top, top);
    assert.equal(style.left, left);
    assert.equal(style.right, right);
    assert.equal(style.bottom, bottom);
  }
});

test("MinimapOverlay：手动位置优先于四角设置", () => {
  const panel = {
    settings: {
      ...MINIMAP_DEFAULTS,
      enabled: true,
      width: 200,
      height: 120,
      corner: "bottom-right",
      x: 100,
      y: 40,
    },
    dragPosition: null,
  };

  const style = MinimapOverlay.computed.containerStyle.call(panel);
  assert.equal(style.left, "100px");
  assert.equal(style.top, "40px");
  assert.equal(style.right, undefined);
  assert.equal(style.bottom, undefined);

  panel.dragPosition = { x: 12, y: 18 };
  const dragging = MinimapOverlay.computed.containerStyle.call(panel);
  assert.equal(dragging.left, "12px");
  assert.equal(dragging.top, "18px");
});

test("MinimapOverlay：启停定时器", () => {
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  const timers = [];

  globalThis.setInterval = () => {
    timers.push(1);
    return timers.length;
  };
  globalThis.clearInterval = () => {};

  try {
    const panel = {
      settings: { ...MINIMAP_DEFAULTS, enabled: true },
      timer: null,
      draw() {},
    };

    Object.assign(panel, {
      restart: MinimapOverlay.methods.restart,
      stop: MinimapOverlay.methods.stop,
    });

    panel.restart();
    assert.equal(timers.length, 1);
    assert.equal(panel.timer, 1);

    panel.settings.enabled = false;
    panel.restart();
    assert.equal(panel.timer, null);
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});

test("MinimapOverlay.draw：缺少画布 / 数据时安全返回，有数据时绘制", () => {
  const originalWindow = globalThis.window;
  const game = makeMapGame();
  const ctx = createContext();
  const canvas = { width: 240, height: 160, getContext: () => ctx };

  globalThis.window = game;

  try {
    const panel = {
      $refs: {},
      settings: { ...MINIMAP_DEFAULTS, enabled: true },
      draw: MinimapOverlay.methods.draw,
    };

    assert.doesNotThrow(() => panel.draw());

    panel.$refs = { canvas };
    panel.draw();
    assert.equal(ctx.calls.length > 0, true);

    // 玩家没动时跳过重绘
    const calls = ctx.calls.length;
    panel.draw();
    assert.equal(ctx.calls.length, calls);

    // 玩家移动后立刻重绘
    game.$gamePlayer.x = 4;
    panel.draw();
    assert.equal(ctx.calls.length > calls, true);

    // 没有地图数据
    globalThis.window = { $dataMap: null };
    assert.doesNotThrow(() => panel.draw());
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MinimapOverlay：拖动位置受限 / 键盘移动 / 停止拖动", () => {
  const originalWindow = globalThis.window;
  const listeners = new Map();
  const removed = [];
  const writes = [];

  globalThis.window = {
    innerWidth: 800,
    innerHeight: 600,
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    removeEventListener(type, handler) {
      if (listeners.get(type) === handler) {
        listeners.delete(type);
      }
      removed.push(type);
    },
  };

  const panel = {
    settings: { ...MINIMAP_DEFAULTS, enabled: true, x: 10, y: 20 },
    dragPosition: null,
    dragCleanup: null,
    $el: {
      getBoundingClientRect: () => ({
        left: 100,
        top: 50,
        width: 200,
        height: 120,
      }),
    },
    stopDrag: MinimapOverlay.methods.stopDrag,
    clampPosition: MinimapOverlay.methods.clampPosition,
    startDrag: MinimapOverlay.methods.startDrag,
    onHandleKey: MinimapOverlay.methods.onHandleKey,
  };

  try {
    assert.deepEqual(panel.clampPosition(-5, 9999), { x: 0, y: 480 });

    // 非左键 / 没有根节点时不开始拖动
    assert.doesNotThrow(() => panel.startDrag({ button: 2 }));
    panel.$el = null;
    assert.doesNotThrow(() => panel.startDrag({ button: 0 }));
    assert.equal(listeners.size, 0);

    panel.$el = {
      getBoundingClientRect: () => ({
        left: 100,
        top: 50,
        width: 200,
        height: 120,
      }),
    };
    panel.startDrag({ button: 0, clientX: 120, clientY: 70 });
    assert.deepEqual(panel.dragPosition, { x: 100, y: 50 });
    assert.equal(listeners.size, 3);

    listeners.get("pointermove")({ clientX: 150, clientY: 100 });
    assert.deepEqual(panel.dragPosition, { x: 130, y: 80 });

    listeners.get("pointerup")();
    assert.equal(panel.dragPosition, null);
    assert.equal(listeners.size, 0);
    assert.ok(removed.includes("pointermove"));

    // 键盘移动：普通 16px / Shift 64px / 非方向键忽略
    panel.settings = { ...MINIMAP_DEFAULTS, enabled: true, x: 5, y: 5 };
    const prevented = [];
    panel.onHandleKey({
      key: "ArrowRight",
      shiftKey: false,
      preventDefault: () => prevented.push(1),
    });
    panel.onHandleKey({
      key: "ArrowDown",
      shiftKey: true,
      preventDefault: () => prevented.push(1),
    });
    panel.onHandleKey({ key: "a", preventDefault: () => prevented.push(1) });

    assert.equal(prevented.length, 2);

    // 没有 window 时只保证坐标非负
    globalThis.window = undefined;
    assert.deepEqual(panel.clampPosition(-1, -2), { x: 0, y: 0 });
  } finally {
    globalThis.window = originalWindow;
  }

  assert.deepEqual(writes, []);
});

test("MinimapOverlay：生命周期订阅设置并清理", () => {
  const panel = {
    settings: { ...MINIMAP_DEFAULTS, enabled: true },
    timer: null,
    unsubscribe: null,
    dragCleanup: null,
    dragPosition: null,
    calls: [],
    restart() {
      this.calls.push("restart");
    },
    draw() {
      this.calls.push("draw");
    },
    stop() {
      this.calls.push("stop");
    },
    stopDrag: MinimapOverlay.methods.stopDrag,
    $nextTick(callback) {
      callback.call(this);
    },
  };

  MinimapOverlay.mounted.call(panel);
  assert.equal(typeof panel.unsubscribe, "function");
  assert.deepEqual(panel.calls, ["restart", "draw"]);

  // 设置变更回调：更新设置并重新启动定时器 / 重绘
  writeMinimapSettings({ enabled: true, x: 33, y: 44 });
  assert.equal(panel.settings.x, 33);
  assert.equal(panel.settings.y, 44);
  assert.deepEqual(panel.calls, ["restart", "draw", "restart", "draw"]);

  MinimapOverlay.beforeUnmount.call(panel);
  assert.equal(panel.unsubscribe, null);
  assert.deepEqual(panel.calls, ["restart", "draw", "restart", "draw", "stop"]);
});

function makeInteractivePanel() {
  const canvas = {
    width: 200,
    height: 100,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }),
  };

  return {
    $refs: { canvas },
    settings: { ...MINIMAP_DEFAULTS, enabled: true, moveMode: false },
    lastView: { ox: 0, oy: 0, unit: 10, mapWidth: 20, mapHeight: 10 },
    selectedTile: null,
    draw() {},
    tileAtEvent: MinimapOverlay.methods.tileAtEvent,
    markerAtTile: MinimapOverlay.methods.markerAtTile,
    onCanvasClick: MinimapOverlay.methods.onCanvasClick,
    onCanvasDoubleClick: MinimapOverlay.methods.onCanvasDoubleClick,
    savePickedTile: MinimapOverlay.methods.savePickedTile,
  };
}

test("MinimapOverlay.tileAtEvent：画布坐标换算为格子并排除界外", () => {
  const panel = makeInteractivePanel();

  assert.deepEqual(panel.tileAtEvent({ clientX: 25, clientY: 35 }), {
    x: 2,
    y: 3,
  });
  assert.equal(panel.tileAtEvent({ clientX: -5, clientY: 10 }), null);
  assert.equal(panel.tileAtEvent({ clientX: 500, clientY: 10 }), null);
  assert.equal(panel.tileAtEvent(null), null);
});

test("MinimapOverlay.onCanvasDoubleClick：双击空地移动玩家，双击标记不传送", () => {
  const globalNames = ["$gamePlayer", "$gameParty", "$gameMap", "$gameSystem"];
  const original = new Map(globalNames.map((name) => [name, globalThis[name]]));
  const calls = [];
  const player = {
    x: 0,
    y: 0,
    setPosition(x, y) {
      calls.push(["setPosition", x, y]);
      this.x = x;
      this.y = y;
    },
    center(x, y) {
      calls.push(["center", x, y]);
    },
    makeEncounterCount() {
      calls.push(["makeEncounterCount"]);
    },
  };

  globalThis.$gamePlayer = player;
  globalThis.$gameParty = {};
  globalThis.$gameMap = {};
  globalThis.$gameSystem = {};

  try {
    const panel = makeInteractivePanel();
    panel.markerAtTile = () => null;

    panel.onCanvasDoubleClick({ clientX: 25, clientY: 35 });
    assert.deepEqual(calls, [
      ["setPosition", 2, 3],
      ["center", 2, 3],
      ["makeEncounterCount"],
    ]);
    assert.deepEqual(panel.selectedTile, { x: 2, y: 3 });

    calls.length = 0;
    panel.markerAtTile = () => ({ eventId: 7 });
    panel.onCanvasClick = () => calls.push(["open"]);
    panel.onCanvasDoubleClick({ clientX: 25, clientY: 35 });
    assert.deepEqual(calls, [["open"]]);
  } finally {
    for (const name of globalNames) {
      globalThis[name] = original.get(name);
    }
  }
});

test("MinimapOverlay.savePickedTile：写入保存位置，未选格子时拒绝", () => {
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;
  const stored = new Map();
  const alerts = [];

  globalThis.window = { prompt: () => "Secret spot" };
  globalThis.localStorage = {
    getItem(key) {
      return stored.has(key) ? stored.get(key) : null;
    },
    setItem(key, value) {
      stored.set(key, String(value));
    },
    removeItem(key) {
      stored.delete(key);
    },
  };
  globalThis.$gameMap = { mapId: () => 1 };
  globalThis.$gameParty = {};
  globalThis.$gamePlayer = {};
  globalThis.$gameSystem = {};
  globalThis.$dataMapInfos = [{}, { name: "Cave" }];

  try {
    const panel = makeInteractivePanel();
    const originalWarn = globalThis.console.warn;
    globalThis.console.warn = () => {};
    const originalAlert = alerts.length;

    panel.savePickedTile();
    assert.equal(alerts.length, originalAlert);
    globalThis.console.warn = originalWarn;

    panel.selectedTile = { x: 4, y: 5 };
    panel.savePickedTile();

    const raw = KEY_VALUE_STORAGE.getItem("cheat.locations");
    assert.ok(raw);
    assert.deepEqual(JSON.parse(raw), [
      { name: "Secret spot", tags: [], mapId: 1, x: 4, y: 5 },
    ]);
  } finally {
    delete globalThis.$gameMap;
    delete globalThis.$gameParty;
    delete globalThis.$gamePlayer;
    delete globalThis.$gameSystem;
    delete globalThis.$dataMapInfos;
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }
});
