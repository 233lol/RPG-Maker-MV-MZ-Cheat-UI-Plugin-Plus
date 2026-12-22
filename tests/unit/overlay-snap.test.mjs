import test from "node:test";
import assert from "node:assert/strict";

import { snapOverlayPosition } from "../../cheat-engine/www/cheat/js/OverlaySnap.js";

const size = { width: 200, height: 120 };
const viewport = { width: 800, height: 600 };

test("snapOverlayPosition：靠近边缘 / 角落时吸附", () => {
  assert.deepEqual(
    snapOverlayPosition(12, 300, size, viewport),
    { x: 8, y: 300 },
  );
  assert.deepEqual(
    snapOverlayPosition(590, 300, size, viewport),
    { x: 592, y: 300 },
  );
  assert.deepEqual(
    snapOverlayPosition(500, 490, size, viewport),
    { x: 500, y: 472 },
  );
  assert.deepEqual(
    snapOverlayPosition(3, 2, size, viewport),
    { x: 8, y: 8 },
  );
});

test("snapOverlayPosition：远离边缘时只夹取范围", () => {
  assert.deepEqual(
    snapOverlayPosition(300, 240, size, viewport),
    { x: 300, y: 240 },
  );
  assert.deepEqual(
    snapOverlayPosition(9999, 9999, size, viewport),
    { x: 592, y: 472 },
  );
  assert.deepEqual(
    snapOverlayPosition(-50, -50, size, viewport),
    { x: 8, y: 8 },
  );
});

test("snapOverlayPosition：自定义边距 / 阈值 / 异常视口", () => {
  assert.deepEqual(
    snapOverlayPosition(400, 300, size, viewport, 16, 24),
    { x: 400, y: 300 },
  );
  assert.deepEqual(
    snapOverlayPosition(50, 50, size, viewport, 16, 40),
    { x: 16, y: 16 },
  );
  assert.deepEqual(
    snapOverlayPosition(10, 20, size, { width: 0, height: 0 }),
    { x: 10, y: 20 },
  );
  assert.deepEqual(
    snapOverlayPosition(NaN, "bad", size, viewport),
    { x: 0, y: 0 },
  );
  // 浮层比视口还大时回落到 0，不产生负坐标
  assert.deepEqual(
    snapOverlayPosition(10, 10, { width: 900, height: 700 }, viewport),
    { x: 0, y: 0 },
  );
});
