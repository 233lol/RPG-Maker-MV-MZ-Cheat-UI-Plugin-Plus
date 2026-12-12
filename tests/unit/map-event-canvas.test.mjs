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
