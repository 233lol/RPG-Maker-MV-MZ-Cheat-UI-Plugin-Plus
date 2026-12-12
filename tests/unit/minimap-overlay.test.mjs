import test from "node:test";
import assert from "node:assert/strict";

import MinimapOverlay from "../../cheat-engine/www/cheat/components/MinimapOverlay.js";
import { MINIMAP_DEFAULTS } from "../../cheat-engine/www/cheat/js/map/MinimapSettings.js";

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
