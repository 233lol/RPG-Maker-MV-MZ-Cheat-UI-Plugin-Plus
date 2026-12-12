import test from "node:test";
import assert from "node:assert/strict";

import {
  AUTO_PAGE_MAX_ROWS,
  AUTO_PAGE_MIN_ROWS,
  computeAutoItemsPerPage,
  isAutoItemsPerPage,
  measureAutoItemsPerPage,
  resolveItemsPerPage,
} from "../../cheat-engine/www/cheat/js/AutoPageSize.js";

test("isAutoItemsPerPage：只认 -2 哨兵", () => {
  assert.equal(isAutoItemsPerPage(-2), true);
  assert.equal(isAutoItemsPerPage("-2"), true);
  assert.equal(isAutoItemsPerPage(-1), false);
  assert.equal(isAutoItemsPerPage(5), false);
  assert.equal(isAutoItemsPerPage(null), false);
});

test("resolveItemsPerPage：自动用测量值，其它值原样返回", () => {
  assert.equal(resolveItemsPerPage(-2, 23), 23);
  assert.equal(resolveItemsPerPage("-2", 23), 23);
  assert.equal(resolveItemsPerPage(-2, 0), AUTO_PAGE_MIN_ROWS);
  assert.equal(resolveItemsPerPage(-2, "bad"), AUTO_PAGE_MIN_ROWS);
  assert.equal(resolveItemsPerPage(10, 23), 10);
  assert.equal(resolveItemsPerPage(-1, 23), -1);
});

test("computeAutoItemsPerPage：扣除表头 / 底部分页栏后按行高取整", () => {
  assert.equal(
    computeAutoItemsPerPage({
      availableHeight: 500,
      headerHeight: 40,
      footerHeight: 30,
      rowHeight: 40,
    }),
    10,
  );

  // 不足一行时向下取整
  assert.equal(
    computeAutoItemsPerPage({
      availableHeight: 319,
      headerHeight: 40,
      footerHeight: 30,
      rowHeight: 40,
    }),
    6,
  );
});

test("computeAutoItemsPerPage：最小 / 最大行数与非法输入收敛", () => {
  assert.equal(
    computeAutoItemsPerPage({ availableHeight: 10, rowHeight: 40 }),
    AUTO_PAGE_MIN_ROWS,
  );
  assert.equal(
    computeAutoItemsPerPage({
      availableHeight: 100000,
      rowHeight: 1,
    }),
    AUTO_PAGE_MAX_ROWS,
  );
  assert.equal(
    computeAutoItemsPerPage({ availableHeight: NaN, rowHeight: 40 }),
    AUTO_PAGE_MIN_ROWS,
  );
  assert.equal(
    computeAutoItemsPerPage({ availableHeight: 500, rowHeight: 0 }),
    AUTO_PAGE_MIN_ROWS,
  );
  assert.equal(
    computeAutoItemsPerPage({
      availableHeight: 500,
      rowHeight: 40,
      minRows: 2,
      maxRows: 5,
    }),
    5,
  );
});

test("measureAutoItemsPerPage：非 DOM 环境安全返回 0", () => {
  assert.equal(measureAutoItemsPerPage(null), 0);
  assert.equal(measureAutoItemsPerPage({}), 0);
});
