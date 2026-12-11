import test from "node:test";
import assert from "node:assert/strict";

import {
  FavoriteService,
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

test("FavoriteService：设置 / 查询 / 切换收藏", () => {
  assert.deepEqual(FavoriteService.setKeys(["switch:1", "bad"]), ["switch:1"]);
  assert.deepEqual(FavoriteService.getKeys(), ["switch:1"]);
  assert.equal(FavoriteService.has("switch", 1), true);
  assert.equal(FavoriteService.has("switch", 2), false);
  assert.equal(FavoriteService.has("variable", 1), false);

  assert.equal(FavoriteService.toggle("switch", 2), true);
  assert.deepEqual(FavoriteService.getKeys(), ["switch:1", "switch:2"]);

  assert.equal(FavoriteService.toggle("switch", 1), false);
  assert.deepEqual(FavoriteService.getKeys(), ["switch:2"]);

  FavoriteService.setKeys(null);
  assert.deepEqual(FavoriteService.getKeys(), []);
});

test("FavoriteService：读取 / 写入失败时降级", () => {
  const originalStorage = FavoriteService.storage;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  try {
    FavoriteService.storage = {
      getItem() {
        throw new Error("read failed");
      },
    };
    assert.deepEqual(FavoriteService.readStorage(), []);

    FavoriteService.storage = {
      getItem() {
        return JSON.stringify(["switch:2"]);
      },
    };
    assert.deepEqual(FavoriteService.readStorage(), ["switch:2"]);

    FavoriteService.storage = {
      getItem() {
        return "{bad";
      },
    };
    assert.deepEqual(FavoriteService.readStorage(), []);

    FavoriteService.storage = {
      setItem() {
        throw new Error("write failed");
      },
    };
    assert.doesNotThrow(() => FavoriteService.writeStorage());

    FavoriteService.storage = {
      setItem() {},
    };
    assert.doesNotThrow(() => FavoriteService.writeStorage());
  } finally {
    FavoriteService.storage = originalStorage;
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 3);
});
