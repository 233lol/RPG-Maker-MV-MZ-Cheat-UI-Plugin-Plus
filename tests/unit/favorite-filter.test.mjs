import test from "node:test";
import assert from "node:assert/strict";

import {
  FAVORITE_FILTER_ALL,
  FAVORITE_FILTER_ONLY,
  FAVORITE_FILTER_OTHER,
  getFavoriteFilterOptions,
  matchesFavoriteFilter,
} from "../../cheat-engine/www/cheat/js/FavoriteFilter.js";

test("matchesFavoriteFilter：全部 / 已收藏 / 未收藏", () => {
  assert.equal(matchesFavoriteFilter(FAVORITE_FILTER_ALL, true), true);
  assert.equal(matchesFavoriteFilter(FAVORITE_FILTER_ALL, false), true);
  assert.equal(matchesFavoriteFilter(FAVORITE_FILTER_ONLY, true), true);
  assert.equal(matchesFavoriteFilter(FAVORITE_FILTER_ONLY, false), false);
  assert.equal(matchesFavoriteFilter(FAVORITE_FILTER_OTHER, true), false);
  assert.equal(matchesFavoriteFilter(FAVORITE_FILTER_OTHER, false), true);

  // 旧版本 / 手工改坏的值按「全部」处理
  assert.equal(matchesFavoriteFilter("bad", false), true);
  assert.equal(matchesFavoriteFilter(undefined, false), true);
});

test("getFavoriteFilterOptions：三个固定选项", () => {
  const options = getFavoriteFilterOptions();

  assert.deepEqual(
    options.map((option) => option.value),
    [FAVORITE_FILTER_ALL, FAVORITE_FILTER_ONLY, FAVORITE_FILTER_OTHER],
  );
  assert.deepEqual(
    options.map((option) => option.title),
    ["全部", "已收藏", "未收藏"],
  );
});
