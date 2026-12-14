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
