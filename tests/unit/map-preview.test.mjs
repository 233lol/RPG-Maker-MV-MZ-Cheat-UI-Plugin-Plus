import test from "node:test";
import assert from "node:assert/strict";

import { previewView } from "../../cheat-engine/www/cheat/js/map/MapPreview.js";

test("previewView：按比例把整张地图放进画布并居中", () => {
  const view = previewView(20, 10, 400, 200);

  assert.deepEqual(view, {
    width: 400,
    height: 200,
    unit: 20,
    ox: 0,
    oy: 0,
    mapWidth: 20,
    mapHeight: 10,
  });

  const narrow = previewView(20, 10, 200, 200);
  assert.equal(narrow.unit, 10);
  assert.equal(narrow.ox, 0);
  assert.equal(narrow.oy, 50);
});

test("previewView：地图大于画布时按小数比例缩放到整图", () => {
  const view = previewView(1000, 500, 400, 200);

  assert.equal(view.unit, 0.4);
  assert.equal(view.ox, 0);
  assert.equal(view.oy, 0);
  assert.ok(view.mapWidth * view.unit <= view.width);
  assert.ok(view.mapHeight * view.unit <= view.height);

  const tall = previewView(2000, 500, 400, 400);

  assert.equal(tall.unit, 0.2);
  assert.equal(tall.oy, 150);
});

test("previewView：非法尺寸回退到 1x1", () => {
  const view = previewView(0, -1, 0, 0);

  assert.equal(view.mapWidth, 1);
  assert.equal(view.mapHeight, 1);
  assert.equal(view.width, 1);
  assert.equal(view.height, 1);
  assert.equal(view.unit, 1);
  assert.equal(view.ox, 0);
  assert.equal(view.oy, 0);
});
