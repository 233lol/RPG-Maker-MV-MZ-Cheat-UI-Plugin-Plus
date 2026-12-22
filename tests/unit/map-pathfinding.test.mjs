import test from "node:test";
import assert from "node:assert/strict";

import {
  buildMoveRoute,
  findPath,
  pathToDirections,
} from "../../cheat-engine/www/cheat/js/map/MapPathfinding.js";

test("findPath：绕开不可通行格找到最短路", () => {
  const blocked = new Set(["1,0"]);
  const path = findPath({ x: 0, y: 0 }, { x: 2, y: 0 }, 3, 3, blocked);

  assert.ok(path);
  assert.deepEqual(path[0], { x: 0, y: 0 });
  assert.deepEqual(path[path.length - 1], { x: 2, y: 0 });
  assert.equal(path.length, 5);
  assert.equal(path.some((tile) => tile.x === 1 && tile.y === 0), false);
});

test("findPath：起点终点相同 / 无法到达 / 目标格不可通行", () => {
  assert.deepEqual(
    findPath({ x: 1, y: 1 }, { x: 1, y: 1 }, 3, 3, new Set()),
    [{ x: 1, y: 1 }],
  );

  // 目标被墙完全包围
  const blocked = new Set(["1,0", "0,1", "2,1", "1,2"]);
  assert.equal(
    findPath({ x: 0, y: 0 }, { x: 1, y: 1 }, 3, 3, blocked),
    null,
  );

  // 终点本身不可通行时仍允许到达终点
  const targetBlocked = findPath(
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    2,
    1,
    new Set(["1,0"]),
  );
  assert.deepEqual(targetBlocked, [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ]);
});

test("findPath：非法坐标 / 空地图 / blocked 缺失时安全处理", () => {
  assert.equal(findPath(null, { x: 0, y: 0 }, 3, 3), null);
  assert.equal(findPath({ x: 0, y: 0 }, { x: 3, y: 0 }, 3, 3), null);
  assert.equal(findPath({ x: 0, y: 0 }, { x: 0, y: 0 }, 0, 0), null);
  assert.equal(findPath({ x: 0.5, y: 0 }, { x: 1, y: 0 }, 3, 3), null);
  assert.equal(
    findPath({ x: 0, y: 0 }, { x: 2, y: 0 }, 3, 1).length,
    3,
  );
});

test("pathToDirections / buildMoveRoute：方向码与移动路线指令", () => {
  const path = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
    { x: 0, y: 0 },
  ];

  assert.deepEqual(pathToDirections(path), [6, 2, 4, 8]);
  assert.deepEqual(pathToDirections([{ x: 0, y: 0 }]), []);
  assert.deepEqual(pathToDirections(null), []);

  const route = buildMoveRoute(path);

  assert.equal(route.repeat, false);
  assert.equal(route.skippable, true);
  assert.equal(route.wait, false);
  assert.deepEqual(
    route.list.map((item) => item.code),
    [3, 1, 2, 4, 0],
  );
});
