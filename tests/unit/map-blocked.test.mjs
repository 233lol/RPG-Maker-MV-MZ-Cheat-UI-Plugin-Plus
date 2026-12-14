import test from "node:test";
import assert from "node:assert/strict";

import { readBlockedCells } from "../../cheat-engine/www/cheat/js/map/MapBlocked.js";

function makeGame(passable) {
  const dataMap = { width: 3, height: 2, data: [1, 2, 3, 4, 5, 6] };

  return {
    $dataMap: dataMap,
    $gameMap: {
      isPassable(x, y) {
        return passable.includes(`${x},${y}`);
      },
    },
  };
}

test("readBlockedCells：只收集四个方向都不能走的地块", () => {
  const game = makeGame(["0,0", "2,1"]);
  const blocked = readBlockedCells(game);

  assert.deepEqual([...blocked].sort(), ["0,1", "1,0", "1,1", "2,0"]);
});

test("readBlockedCells：同一张地图复用缓存，缺数据时返回空集合", () => {
  const game = makeGame(["0,0", "1,0", "2,0", "0,1", "1,1", "2,1"]);

  assert.equal(readBlockedCells(game).size, 0);

  game.$gameMap.isPassable = () => {
    throw new Error("should not be called again");
  };
  assert.equal(readBlockedCells(game).size, 0);

  assert.equal(readBlockedCells(null).size, 0);
  assert.equal(readBlockedCells({ $dataMap: { width: 3, height: 2 } }).size, 0);
});

test("readBlockedCells：尺寸非法 / 缺少地图方法 / 引擎抛错时安全降级", () => {
  const noWidth = {
    $dataMap: { width: 0, height: 2, data: [1, 2, 3] },
    $gameMap: { isPassable: () => true },
  };
  assert.equal(readBlockedCells(noWidth).size, 0);

  const noHeight = {
    $dataMap: { width: 3, height: 0, data: [1, 2, 3] },
    $gameMap: { isPassable: () => true },
  };
  assert.equal(readBlockedCells(noHeight).size, 0);

  const noMap = {
    $dataMap: { width: 3, height: 2, data: [1, 2, 3] },
  };
  assert.equal(readBlockedCells(noMap).size, 0);

  const noMethod = {
    $dataMap: { width: 3, height: 2, data: [1, 2, 3] },
    $gameMap: {},
  };
  assert.equal(readBlockedCells(noMethod).size, 0);

  const throwing = {
    $dataMap: { width: 3, height: 2, data: [1, 2, 3] },
    $gameMap: {
      isPassable() {
        throw new Error("engine not ready");
      },
    },
  };
  assert.equal(readBlockedCells(throwing).size, 0);

  const partiallyBlocked = {
    $dataMap: { width: 2, height: 1, data: [1, 2] },
    $gameMap: {
      isPassable(x) {
        if (x === 1) {
          throw new Error("edge tile");
        }
        return false;
      },
    },
  };
  assert.deepEqual([...readBlockedCells(partiallyBlocked)], ["0,0"]);
});
