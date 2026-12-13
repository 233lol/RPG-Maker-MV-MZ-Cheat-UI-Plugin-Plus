import test from "node:test";
import assert from "node:assert/strict";

import {
  baseUnit,
  cameraOrigin,
  clamp,
  clampCamera,
  coverUnit,
  fitMapView,
  fitUnit,
  pointerToTile,
} from "../../cheat-engine/www/cheat/js/map/MapGeometry.js";
import {
  isInsideMapBounds,
  mapExists,
  normalizeTeleportTarget,
} from "../../cheat-engine/www/cheat/js/map/TeleportTarget.js";

test("clamp / fitUnit / baseUnit：边界与自适应格子", () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
  assert.equal(clamp("x", 2, 10), 2);

  assert.equal(fitUnit(100, 50, 200, 200), 2);
  assert.equal(fitUnit(0, 0, 200, 200), 200);
  assert.equal(baseUnit(100, 50, 200, 200), 8);
  assert.equal(baseUnit(2, 2, 200, 200), 48);
});

test("coverUnit：铺满画布时取宽高缩放比的最大值", () => {
  // 宽画布：按宽度铺满；高画布：按高度铺满。
  assert.equal(coverUnit(100, 50, 200, 200), 4);
  assert.equal(coverUnit(100, 50, 200, 100), 2);
  assert.equal(coverUnit(100, 50, 100, 200), 4);
  // 非法 / 空尺寸回退到最小安全值。
  assert.equal(coverUnit(0, 0, 200, 200), 200);
  assert.equal(coverUnit(100, 50, 0, 0), 2);
});

test("clampCamera / cameraOrigin：相机不会跑出地图中心", () => {
  const camera = clampCamera({ x: -100, y: 100 }, 20, 10, 10, 200, 200);

  assert.deepEqual(camera, { x: 10, y: 5 });
  assert.deepEqual(cameraOrigin({ x: 10, y: 5 }, 10, 200, 200), {
    ox: 0,
    oy: 50,
  });

  const bigMap = clampCamera({ x: 50, y: 50 }, 100, 100, 10, 200, 200);
  assert.deepEqual(bigMap, { x: 50, y: 50 });
});

test("pointerToTile：只接受画布内且在地图范围内的坐标", () => {
  const rect = { left: 10, top: 20, width: 200, height: 100 };
  const origin = { ox: 0, oy: 0 };
  const unit = 10;

  assert.deepEqual(pointerToTile(15, 25, rect, origin, unit, 20, 10), {
    x: 0,
    y: 0,
  });
  assert.deepEqual(pointerToTile(105, 75, rect, origin, unit, 20, 10), {
    x: 9,
    y: 5,
  });
  assert.equal(pointerToTile(5, 25, rect, origin, unit, 20, 10), null);
  assert.equal(pointerToTile(15, 25, rect, origin, unit, 0, 10), null);
  assert.equal(pointerToTile(15, 25, null, origin, unit, 20, 10), null);
});

test("pointerToTile：CSS 缩放后的画布会先换算回内部像素", () => {
  const rect = { left: 10, top: 20, width: 100, height: 50 };
  const canvasSize = { width: 200, height: 100 };
  const origin = { ox: 0, oy: 0 };
  const unit = 10;

  // 显示坐标 (60, 45) => 内部 (100, 50) => 格子 (10, 5)
  assert.deepEqual(
    pointerToTile(60, 45, rect, origin, unit, 20, 10, canvasSize),
    { x: 10, y: 5 },
  );

  // 显示范围外仍然返回 null
  assert.equal(
    pointerToTile(5, 45, rect, origin, unit, 20, 10, canvasSize),
    null,
  );
});

test("fitMapView：整图视图居中", () => {
  assert.deepEqual(fitMapView(100, 50, 200, 200), {
    unit: 2,
    camera: { x: 50, y: 25 },
  });
});

test("几何默认值：非法输入回退到安全值", () => {
  assert.equal(clamp(NaN, 3, 5), 3);
  assert.equal(clamp(Infinity, 3, 5), 3);
  assert.equal(fitUnit(0, 0, 0, 0), 2);
  assert.equal(baseUnit(NaN, NaN, NaN, NaN), 8);
  assert.deepEqual(cameraOrigin(null, 0, null, null), { ox: 0, oy: 0 });
  assert.deepEqual(clampCamera(null, 0, 0, 1, 0, 0), { x: 0, y: 0 });
  assert.deepEqual(fitMapView(0, 0, 0, 0), {
    unit: 2,
    camera: { x: 0, y: 0 },
  });
  assert.equal(
    pointerToTile(
      0,
      0,
      { left: 0, top: 0, width: 0, height: 1 },
      { ox: 0, oy: 0 },
      10,
      1,
      1,
    ),
    null,
  );
  assert.equal(
    pointerToTile(
      0,
      0,
      { left: 0, top: 0, width: 10, height: 10 },
      { ox: 0, oy: 0 },
      0,
      1,
      1,
    ),
    null,
  );
});

test("normalizeTeleportTarget / mapExists / isInsideMapBounds：统一传送校验", () => {
  assert.deepEqual(normalizeTeleportTarget("2", "3", 4), {
    mapId: 2,
    x: 3,
    y: 4,
  });
  assert.equal(normalizeTeleportTarget(0, 1, 1), null);
  assert.equal(normalizeTeleportTarget(1, -1, 1), null);
  assert.equal(normalizeTeleportTarget(1, 1.5, 1), null);
  assert.equal(normalizeTeleportTarget("bad", 1, 1), null);

  const maps = [null, { id: 1 }];
  assert.equal(mapExists(maps, 1), true);
  assert.equal(mapExists(maps, 2), false);
  assert.equal(mapExists(null, 1), false);

  assert.equal(isInsideMapBounds({ width: 10, height: 8 }, 9, 7), true);
  assert.equal(isInsideMapBounds({ width: 10, height: 8 }, 10, 7), false);
  assert.equal(isInsideMapBounds({ width: 10, height: 8 }, 0, -1), false);
  assert.equal(
    isInsideMapBounds({ isValid: (x, y) => x < 5 && y < 5 }, 4, 4),
    true,
  );
  assert.equal(
    isInsideMapBounds({ isValid: (x, y) => x < 5 && y < 5 }, 5, 4),
    false,
  );
  assert.equal(isInsideMapBounds(null, 100, 100), true);
  assert.equal(
    isInsideMapBounds(
      {
        isValid() {
          throw new Error("broken");
        },
      },
      1,
      1,
    ),
    false,
  );
  assert.equal(
    isInsideMapBounds({ width: Number.NaN, height: 8 }, 999, 999),
    true,
  );
  assert.equal(
    isInsideMapBounds({ width: "bad", height: "bad" }, 999, 999),
    true,
  );
});
