import test from "node:test";
import assert from "node:assert/strict";

import {
  favoriteKey,
  normalizeFavoriteKeys,
  sortRowsByFavorite,
  toggleFavoriteKey,
} from "../../cheat-engine/www/cheat/js/FavoriteService.js";

test("favoriteKey：只接受已知类型和正整数 ID", () => {
  assert.equal(favoriteKey("switch", 3), "switch:3");
  assert.equal(favoriteKey("VARIABLE", "12"), "variable:12");
  assert.equal(favoriteKey("switch", 0), "");
  assert.equal(favoriteKey("switch", -1), "");
  assert.equal(favoriteKey("switch", "x"), "");
  assert.equal(favoriteKey("actor", 1), "");
});

test("normalizeFavoriteKeys：去重、过滤非法值并保留顺序", () => {
  assert.deepEqual(
    normalizeFavoriteKeys([
      "switch:1",
      "switch:1",
      "variable:2",
      "bad",
      "switch:0",
      "actor:3",
      null,
      4,
    ]),
    ["switch:1", "variable:2"],
  );
  assert.deepEqual(normalizeFavoriteKeys(null), []);
  assert.deepEqual(normalizeFavoriteKeys({}), []);
});

test("toggleFavoriteKey：添加 / 移除且不修改原数组", () => {
  const original = ["switch:1"];

  assert.deepEqual(toggleFavoriteKey(original, "switch", 2), [
    "switch:1",
    "switch:2",
  ]);
  assert.deepEqual(toggleFavoriteKey(original, "switch", 1), []);
  assert.deepEqual(original, ["switch:1"]);
  assert.deepEqual(toggleFavoriteKey(original, "switch", 0), ["switch:1"]);
});

test("sortRowsByFavorite：收藏置顶且保持组内原顺序", () => {
  const rows = [
    { id: 1 },
    { id: 2, favorite: true },
    { id: 3 },
    { id: 4, favorite: true },
  ];

  assert.deepEqual(
    sortRowsByFavorite(rows).map((row) => row.id),
    [2, 4, 1, 3],
  );
  assert.deepEqual(sortRowsByFavorite([]), []);
});
