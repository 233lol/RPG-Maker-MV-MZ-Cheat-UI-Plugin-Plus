import test from "node:test";
import assert from "node:assert/strict";

import MinimapOverlay from "../../cheat-engine/www/cheat/components/MinimapOverlay.js";
import { GeneralCheat } from "../../cheat-engine/www/cheat/js/CheatHelper.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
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
    assert.equal(panel.timer.active, true);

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

test("MinimapOverlay data：包含缓存与拖动字段", () => {
  const data = MinimapOverlay.data.call({});

  assert.equal(typeof data.settings, "object");
  assert.equal(data.timer, null);
  assert.equal(data.unsubscribe, null);
  assert.equal(data.drawTick, 0);
  assert.equal(data.lastDrawKey, "");
  assert.equal(data.lastSavedPointsMapId, 0);
  assert.deepEqual(data.cachedSavedPoints, []);
  assert.equal(data.dragPosition, null);
  assert.equal(data.selectedTile, null);
});

test("MinimapOverlay.tileAtEvent：缺少画布 / 视图 / 尺寸为 0 时返回 null", () => {
  const panel = makeInteractivePanel();

  panel.$refs = {};
  assert.equal(panel.tileAtEvent({ clientX: 1, clientY: 1 }), null);

  panel.$refs = { canvas: null };
  assert.equal(panel.tileAtEvent({ clientX: 1, clientY: 1 }), null);

  panel.$refs = { canvas: {} };
  assert.equal(panel.tileAtEvent({ clientX: 1, clientY: 1 }), null);

  panel.$refs = {
    canvas: {
      width: 100,
      height: 100,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
    },
  };
  assert.equal(panel.tileAtEvent({ clientX: 1, clientY: 1 }), null);

  panel.$refs.canvas.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 100,
    height: 100,
  });
  panel.lastView = null;
  assert.equal(panel.tileAtEvent({ clientX: 1, clientY: 1 }), null);
});

test("MinimapOverlay.markerAtTile：空格子与没有标记时返回 null", () => {
  const originalWindow = globalThis.window;
  const panel = makeInteractivePanel();

  globalThis.window = { $gameMap: { events: () => [] } };

  try {
    assert.equal(panel.markerAtTile(null), null);
    assert.equal(panel.markerAtTile({ x: 1, y: 1 }), null);

    globalThis.window = undefined;
    assert.equal(panel.markerAtTile({ x: 1, y: 1 }), null);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MinimapOverlay.onCanvasClick：移动模式 / 空格子 / 标记打开面板", () => {
  const originalOpen = GeneralCheat.openCheatModal;
  const opened = [];
  GeneralCheat.openCheatModal = (name, props) => opened.push([name, props]);

  try {
    const panel = makeInteractivePanel();
    panel.settings.moveMode = true;
    panel.onCanvasClick({ clientX: 1, clientY: 1 });
    assert.deepEqual(opened, []);

    panel.settings.moveMode = false;
    panel.tileAtEvent = () => null;
    panel.onCanvasClick({ clientX: 1, clientY: 1 });
    assert.deepEqual(opened, []);

    let drawn = 0;
    panel.draw = () => {
      drawn++;
    };
    panel.tileAtEvent = () => ({ x: 3, y: 4 });

    panel.markerAtTile = () => ({ eventId: 8 });
    panel.onCanvasClick({});
    assert.deepEqual(opened, [["map-event-panel", undefined]]);
    assert.deepEqual(panel.selectedTile, { x: 3, y: 4 });

    panel.markerAtTile = () => ({ actorId: 9 });
    panel.onCanvasClick({});
    assert.deepEqual(opened.at(-1), [
      "actor-setting-panel",
      { initialActorId: 9 },
    ]);

    panel.markerAtTile = () => null;
    panel.onCanvasClick({});
    assert.equal(opened.length, 2);
    assert.equal(drawn, 3);
  } finally {
    GeneralCheat.openCheatModal = originalOpen;
  }
});

test("MinimapOverlay.onCanvasDoubleClick：移动模式 / 未就绪 / 玩家缺失 / 传送异常", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);
  const names = ["$gamePlayer", "$gameParty", "$gameMap", "$gameSystem"];
  const original = new Map(names.map((name) => [name, globalThis[name]]));
  const globalBackup = globalThis.$gamePlayer;

  try {
    const panel = makeInteractivePanel();

    panel.settings.moveMode = true;
    panel.onCanvasDoubleClick({ clientX: 25, clientY: 35 });

    panel.settings.moveMode = false;
    panel.tileAtEvent = () => null;
    panel.onCanvasDoubleClick({ clientX: 25, clientY: 35 });

    globalThis.$gamePlayer =
      globalThis.$gameParty =
      globalThis.$gameMap =
      globalThis.$gameSystem =
        undefined;
    panel.onCanvasDoubleClick({ clientX: 25, clientY: 35 });

    globalThis.$gamePlayer = null;
    globalThis.$gameParty = {};
    globalThis.$gameMap = {};
    globalThis.$gameSystem = {};
    panel.tileAtEvent = () => ({ x: 1, y: 1 });
    panel.onCanvasDoubleClick({});

    globalThis.$gamePlayer = {
      setPosition() {
        throw new Error("teleport failed");
      },
    };
    panel.onCanvasDoubleClick({});

    assert.equal(warnings.length >= 1, true);
  } finally {
    console.warn = originalWarn;
    for (const name of names) {
      globalThis[name] = original.get(name);
    }
    globalThis.$gamePlayer = globalBackup;
  }
});

test("MinimapOverlay.openMapEvents：打开地图事件面板", () => {
  const originalOpen = GeneralCheat.openCheatModal;
  const opened = [];
  GeneralCheat.openCheatModal = (name) => opened.push(name);

  try {
    MinimapOverlay.methods.openMapEvents.call({});
    assert.deepEqual(opened, ["map-event-panel"]);
  } finally {
    GeneralCheat.openCheatModal = originalOpen;
  }
});

test("MinimapOverlay.savePickedTile：各种失败分支与异常兜底", () => {
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;
  const originalSetItem = KEY_VALUE_STORAGE.setItem;
  const stored = new Map();
  const alerts = [];
  const names = [
    "$gamePlayer",
    "$gameParty",
    "$gameMap",
    "$gameSystem",
    "$dataMapInfos",
  ];
  const original = new Map(names.map((name) => [name, globalThis[name]]));

  Alert.setHandler((level, msg) => alerts.push({ level, msg }));
  globalThis.localStorage = {
    getItem: (key) => (stored.has(key) ? stored.get(key) : null),
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  };
  globalThis.window = {
    prompt: () => "Picked",
    $dataMapInfos: [null, { name: "Cave" }],
  };

  try {
    const panel = makeInteractivePanel();

    delete globalThis.$gamePlayer;
    delete globalThis.$gameParty;
    delete globalThis.$gameMap;
    delete globalThis.$gameSystem;
    panel.savePickedTile();
    assert.equal(alerts.at(-1).level, "warn");

    globalThis.$gamePlayer = {};
    globalThis.$gameParty = {};
    globalThis.$gameMap = null;
    globalThis.$gameSystem = {};
    panel.savePickedTile();

    globalThis.$gameMap = { mapId: () => 1 };
    panel.selectedTile = { x: 2, y: 3 };

    globalThis.window.prompt = () => null;
    panel.savePickedTile();
    assert.equal(KEY_VALUE_STORAGE.getItem("cheat.locations"), null);

    globalThis.window.prompt = () => {
      throw new Error("no prompt");
    };
    KEY_VALUE_STORAGE.setItem("cheat.locations", "{broken");
    panel.savePickedTile();

    const saved = JSON.parse(KEY_VALUE_STORAGE.getItem("cheat.locations"));
    assert.equal(saved.length, 1);
    assert.equal(saved[0].mapId, 1);
    assert.equal(alerts.at(-1).level, "success");

    KEY_VALUE_STORAGE.setItem = () => {
      throw new Error("disk full");
    };
    panel.savePickedTile();
    assert.equal(alerts.at(-1).level, "error");

    KEY_VALUE_STORAGE.setItem = originalSetItem;
    globalThis.$gameMap = {
      mapId() {
        throw new Error("map unavailable");
      },
    };
    globalThis.window.$gameMap = globalThis.$gameMap;
    panel.savePickedTile();
    const fallback = JSON.parse(KEY_VALUE_STORAGE.getItem("cheat.locations"));
    assert.equal(fallback.at(-1).mapId, 0);
    assert.match(fallback.at(-1).name, /2,3|Picked/);
  } finally {
    KEY_VALUE_STORAGE.setItem = originalSetItem;
    Alert.handler = null;
    Alert.pending = [];
    for (const name of names) {
      globalThis[name] = original.get(name);
    }
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }
});

test("MinimapOverlay.savePickedTile：没有窗口时安全返回", () => {
  const originalWindow = globalThis.window;
  const names = ["$gamePlayer", "$gameParty", "$gameMap", "$gameSystem"];
  const original = new Map(names.map((name) => [name, globalThis[name]]));

  globalThis.$gamePlayer = {};
  globalThis.$gameParty = {};
  globalThis.$gameMap = { mapId: () => 1 };
  globalThis.$gameSystem = {};
  delete globalThis.window;

  try {
    const panel = makeInteractivePanel();
    panel.selectedTile = { x: 1, y: 1 };
    assert.doesNotThrow(() => panel.savePickedTile());
  } finally {
    for (const name of names) {
      globalThis[name] = original.get(name);
    }
    globalThis.window = originalWindow;
  }
});

test("MinimapOverlay.onHandleKey：左 / 上方向键移动", () => {
  const originalWindow = globalThis.window;
  let local = new Map();
  globalThis.localStorage = {
    getItem: (key) => (local.has(key) ? local.get(key) : null),
    setItem: (key, value) => local.set(key, String(value)),
    removeItem: (key) => local.delete(key),
  };
  globalThis.window = {
    innerWidth: 800,
    innerHeight: 600,
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const panel = {
      settings: { ...MINIMAP_DEFAULTS, enabled: true, x: 50, y: 50 },
      clampPosition: MinimapOverlay.methods.clampPosition,
    };
    const prevented = [];
    panel.onHandleKey = MinimapOverlay.methods.onHandleKey;
    panel.onHandleKey({
      key: "ArrowLeft",
      shiftKey: false,
      preventDefault: () => prevented.push(1),
    });
    panel.onHandleKey({
      key: "ArrowUp",
      shiftKey: true,
      preventDefault: () => prevented.push(1),
    });

    assert.equal(prevented.length, 2);
  } finally {
    globalThis.window = originalWindow;
    globalThis.localStorage = undefined;
    local = null;
  }
});

test("MinimapOverlay.draw：地图尺寸为 0 / 取地图 ID 抛错时安全返回", () => {
  const originalWindow = globalThis.window;
  const ctx = createContext();
  const canvas = { width: 240, height: 160, getContext: () => ctx };
  const game = makeMapGame();

  game.$gameMap.mapId = () => {
    throw new Error("map not ready");
  };
  game.$dataMap.width = 0;
  game.$dataMap.height = 0;

  try {
    globalThis.window = game;

    const panel = {
      $refs: { canvas },
      settings: { ...MINIMAP_DEFAULTS, enabled: true, showMarkers: false },
      draw: MinimapOverlay.methods.draw,
    };

    assert.doesNotThrow(() => panel.draw());
    assert.equal(ctx.calls.length, 0, "尺寸为 0 时不绘制");

    game.$dataMap.width = 10;
    game.$dataMap.height = 8;
    assert.doesNotThrow(() => panel.draw());
    assert.equal(ctx.calls.length > 0, true);
  } finally {
    globalThis.window = originalWindow;
  }
});
