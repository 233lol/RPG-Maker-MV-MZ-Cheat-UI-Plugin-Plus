import test from "node:test";
import assert from "node:assert/strict";

import {
  MARKER_GLYPHS,
  drawMapScene,
  drawMarker,
  drawPathRoute,
  drawPlayerArrow,
  drawSelection,
  tileCenter,
} from "../../cheat-engine/www/cheat/js/map/MapScene.js";
import { MAP_LAYER_DEFAULTS } from "../../cheat-engine/www/cheat/js/map/MapLayers.js";

function createContext() {
  const calls = [];
  const record =
    (name) =>
    (...args) =>
      calls.push([name, ...args]);
  const ctx = {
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

  return ctx;
}

const view = {
  width: 200,
  height: 100,
  unit: 10,
  ox: 0,
  oy: 0,
  mapWidth: 20,
  mapHeight: 10,
};

test("tileCenter：格子中心换算", () => {
  assert.deepEqual(tileCenter({ x: 2, y: 3 }, view), { x: 25, y: 35 });
});

test("drawMapScene：背景、标记、角色与选中框", () => {
  const ctx = createContext();
  const markers = [
    {
      id: "event-1",
      name: "Slime",
      x: 1,
      y: 1,
      kind: "enemy",
      color: "#f00",
      opacity: 255,
    },
    {
      id: "event-2",
      name: "Chest",
      x: 2,
      y: 2,
      kind: "treasure",
      color: "#ff0",
      opacity: 255,
    },
  ];

  drawMapScene(ctx, {
    base: { width: 200, height: 100 },
    view,
    layers: { ...MAP_LAYER_DEFAULTS, grid: true, labels: true },
    markers,
    player: { x: 3, y: 4 },
    selection: { x: 1, y: 1 },
    time: 100,
  });

  const names = ctx.calls.map((call) => call[0]);

  assert.equal(names[0], "clearRect");
  assert.equal(names.includes("drawImage"), true);
  assert.equal(names.includes("strokeRect"), true);
  assert.equal(names.includes("arc"), true);
  assert.equal(
    ctx.calls.some((call) => call[0] === "fillText" && call[1] === "Slime"),
    true,
  );
  assert.equal(MARKER_GLYPHS.enemy, "!");
});

test("drawMapScene：关闭背景 / 网格后不画素材，隐藏标记图层", () => {
  const ctx = createContext();

  drawMapScene(ctx, {
    base: { width: 200, height: 100 },
    view,
    layers: {
      ...MAP_LAYER_DEFAULTS,
      background: false,
      grid: false,
      enemies: false,
      player: false,
    },
    markers: [
      { id: "event-1", name: "Slime", x: 1, y: 1, kind: "enemy", opacity: 255 },
    ],
  });

  assert.equal(
    ctx.calls.some((call) => call[0] === "drawImage"),
    false,
  );
  assert.equal(
    ctx.calls.some((call) => call[0] === "fillText" && call[1] === "Slime"),
    false,
  );
  assert.equal(
    ctx.calls.some((call) => call[0] === "arc"),
    false,
  );
});

test("drawMapScene：真实行走图优先于分类图钉", () => {
  const ctx = createContext();
  const sprite = {
    image: { width: 144, height: 192 },
    sx: 0,
    sy: 0,
    sw: 12,
    sh: 24,
  };

  drawMapScene(ctx, {
    base: null,
    view,
    layers: { ...MAP_LAYER_DEFAULTS, labels: true },
    markers: [
      {
        id: "event-1",
        name: "Maid",
        x: 1,
        y: 1,
        kind: "npc",
        characterName: "People1",
        opacity: 255,
      },
    ],
    spriteImage: (marker) =>
      marker.characterName === "People1" ? sprite : null,
  });

  const draw = ctx.calls.find((call) => call[0] === "drawImage");
  assert.ok(draw);
  assert.equal(draw.length, 10);
  assert.equal(draw[1], sprite.image);
  assert.equal(
    ctx.calls.some((call) => call[0] === "fillText" && call[1] === "Maid"),
    true,
  );

  // 关闭 sprites 后回到图钉
  const pinCtx = createContext();
  drawMapScene(pinCtx, {
    view,
    layers: { ...MAP_LAYER_DEFAULTS, sprites: false },
    markers: [
      {
        id: "event-1",
        name: "Maid",
        x: 1,
        y: 1,
        kind: "npc",
        characterName: "People1",
        opacity: 255,
      },
    ],
    spriteImage: () => sprite,
  });

  assert.equal(
    pinCtx.calls.some((call) => call[0] === "drawImage"),
    false,
  );
  assert.equal(
    pinCtx.calls.some((call) => call[0] === "quadraticCurveTo"),
    true,
  );
});

test("drawMarker / drawPlayerArrow / drawSelection：多余标记跳过", () => {
  const ctx = createContext();
  const point = tileCenter({ x: 100, y: 100 }, view);

  drawMarker(ctx, { x: 100, y: 100, kind: "npc", name: "Far" }, view, false);
  assert.equal(ctx.calls.length, 0);

  drawPlayerArrow(ctx, { x: 1, y: 1 }, false, 0);
  drawSelection(ctx, { x: 1, y: 1 }, view);
  assert.equal(
    ctx.calls.some((call) => call[0] === "arc"),
    true,
  );
  assert.equal(
    ctx.calls.some((call) => call[0] === "strokeRect"),
    true,
  );
  assert.ok(point.x > 0);
});

test("drawMapScene：不可通行格图层使用半透明遮罩", () => {
  const ctx = createContext();

  drawMapScene(ctx, {
    view,
    layers: { ...MAP_LAYER_DEFAULTS, background: false, blockedCells: true },
    blockedCells: new Set(["1,1", "5,5", "bad"]),
    showMarkers: false,
  });

  const rects = ctx.calls.filter(
    (call) => call[0] === "fillRect" && call[3] === 10,
  );

  assert.deepEqual(rects, [
    ["fillRect", 10, 10, 10, 10],
    ["fillRect", 50, 50, 10, 10],
  ]);
});

test("drawMapScene：绘制寻路路线和目标标记", () => {
  const ctx = createContext();

  drawPathRoute(
    ctx,
    [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 2 },
    ],
    view,
  );

  assert.equal(
    ctx.calls.some((call) => call[0] === "moveTo"),
    true,
  );
  assert.equal(ctx.calls.filter((call) => call[0] === "lineTo").length, 2);
  assert.equal(
    ctx.calls.some((call) => call[0] === "arc"),
    true,
  );
  assert.equal(ctx.calls.at(-1)[0], "restore");

  assert.doesNotThrow(() => drawPathRoute(ctx, [], view));
  assert.doesNotThrow(() => drawPathRoute(ctx, null, view));

  // 只有终点时仍绘制目标圈，不画路线
  const dots = createContext();
  drawPathRoute(dots, [{ x: 1, y: 1 }], view);
  assert.equal(
    dots.calls.some((call) => call[0] === "lineTo"),
    false,
  );
  assert.equal(
    dots.calls.some((call) => call[0] === "arc"),
    true,
  );
});

test("drawMapScene：route 选项在标记之前绘制", () => {
  const ctx = createContext();

  drawMapScene(ctx, {
    base: null,
    view,
    layers: { ...MAP_LAYER_DEFAULTS, background: false, grid: false },
    markers: [{ id: "m1", x: 2, y: 2, kind: "npc", color: "#fff" }],
    route: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
  });

  const lineIndex = ctx.calls.findIndex((call) => call[0] === "lineTo");
  const arcIndex = ctx.calls.findIndex((call) => call[0] === "arc");
  assert.ok(lineIndex >= 0);
  assert.ok(arcIndex > lineIndex);
});
