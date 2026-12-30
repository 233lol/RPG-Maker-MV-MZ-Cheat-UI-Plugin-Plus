import test from "node:test";
import assert from "node:assert/strict";

import { valuesEqual } from "../../cheat-engine/www/cheat/js/DeepEqual.js";
import {
  cloneJson,
  cloneJsonSafe,
  cloneValueDeep,
  cloneValueForJson,
} from "../../cheat-engine/www/cheat/js/JsonClone.js";
import {
  createKeywordMatcher,
  filterByKeyword,
  matchesKeyword,
} from "../../cheat-engine/www/cheat/js/SearchFilter.js";
import { sortTableItems } from "../../cheat-engine/www/cheat/js/TableSort.js";
import {
  getPageBounds,
  getPageCount,
  paginate,
} from "../../cheat-engine/www/cheat/js/PaginationHelper.js";
import {
  diffLabeledValues,
  diffNamedValues,
  diffPluginFields,
  sameValue,
} from "../../cheat-engine/www/cheat/js/snapshot/diff.js";
import { genJsonValue, genString, runFuzz } from "./harness.mjs";

test(
  "fuzz: valuesEqual 自反、对称且深拷贝后保持相等",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "deep-equal",
      gen: (rng) => ({
        left: genJsonValue(rng, { maxDepth: 3 }),
        right: genJsonValue(rng, { maxDepth: 3 }),
      }),
      check: ({ left, right }) => {
        assert.equal(valuesEqual(left, left), true);
        assert.equal(valuesEqual(right, right), true);
        assert.equal(valuesEqual(left, right), valuesEqual(right, left));

        const copied = cloneValueDeep(left);
        assert.equal(valuesEqual(left, copied), true);
      },
    });
  },
);

test(
  "fuzz: JsonClone 系列对任意 JSON 值可序列化往返",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "json-clone",
      gen: (rng) => genJsonValue(rng, { maxDepth: 4 }),
      check: (value) => {
        const cloned = cloneJson(value);
        assert.equal(
          JSON.stringify(cloned),
          JSON.stringify(value),
          "cloneJson 应保持 JSON 表示",
        );

        assert.equal(
          JSON.stringify(cloneJsonSafe(value)),
          JSON.stringify(value),
        );

        const deep = cloneValueDeep(value);
        assert.equal(valuesEqual(value, deep), true);

        const portable = cloneValueForJson(value);
        assert.equal(typeof JSON.stringify(portable), "string");
      },
    });
  },
);

test("fuzz: 搜索过滤结果始终是原列表的保序子集", { timeout: 30000 }, () => {
  runFuzz({
    name: "search-filter",
    gen: (rng) => ({
      items: Array.from({ length: rng.int(0, 12) }, () =>
        genJsonValue(rng, { maxDepth: 2 }),
      ),
      keyword: rng.bool(0.7)
        ? genString(rng, { maxLength: 16 })
        : genJsonValue(rng, { maxDepth: 1 }),
    }),
    check: ({ items, keyword }) => {
      const filtered = filterByKeyword(items, keyword, (item) => [item]);

      assert.ok(filtered.length <= items.length);
      assert.equal(
        filtered.length,
        items.filter((item) => matchesKeyword(keyword, item)).length,
      );

      if (typeof keyword === "string" && keyword.trim() === "") {
        assert.deepEqual(filtered, items);
        return;
      }

      const matcher = createKeywordMatcher(keyword);
      assert.ok(filtered.every((item) => matcher(item)));

      let cursor = 0;

      for (const item of filtered) {
        while (cursor < items.length && items[cursor] !== item) {
          cursor++;
        }
        assert.ok(cursor < items.length, "过滤结果必须保持原顺序");
        cursor++;
      }
    },
  });
});

test(
  "fuzz: sortTableItems 不丢项不重复且输出可重复排序",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "table-sort",
      gen: (rng) => ({
        items: Array.from({ length: rng.int(0, 15) }, (_, id) => ({
          id,
          value: genJsonValue(rng, { maxDepth: 2 }),
        })),
        order: rng.pick(["asc", "desc", false, undefined]),
      }),
      check: ({ items, order }) => {
        const sortBy =
          order === false ? [] : [{ key: "value", order: order ?? "asc" }];
        const sorted = sortTableItems(items, sortBy);

        assert.equal(sorted.length, items.length);
        assert.deepEqual(
          sorted.map((item) => item.id).sort((a, b) => a - b),
          items.map((item) => item.id),
        );
        assert.equal(typeof JSON.stringify(sorted), "string");
      },
    });
  },
);

test("fuzz: 分页边界与切片范围始终合法", { timeout: 30000 }, () => {
  const numericish = (rng) =>
    rng.pick([
      () => rng.int(-100, 100000),
      () => rng.int(0, 30),
      () => (rng.bool() ? null : undefined),
      () => genString(rng, { maxLength: 8 }),
      () => rng.bool(),
      () => NaN,
      () => Infinity,
      () => -Infinity,
    ])();

  runFuzz({
    name: "pagination",
    gen: (rng) => {
      const items = Array.from({ length: rng.int(0, 25) }, (_, id) => id);
      return {
        items,
        page: numericish(rng),
        itemsPerPage: numericish(rng),
      };
    },
    check: ({ items, page, itemsPerPage }) => {
      const bounds = getPageBounds(items.length, page, itemsPerPage);

      assert.ok(bounds.pageCount >= 1);
      assert.ok(Number.isInteger(bounds.pageCount));
      assert.ok(bounds.page >= 1 && bounds.page <= bounds.pageCount);
      assert.ok(Number.isInteger(bounds.startIndex));
      assert.ok(Number.isInteger(bounds.endIndex));
      assert.ok(bounds.startIndex >= 0);
      assert.ok(bounds.endIndex <= items.length);
      assert.ok(bounds.endIndex >= bounds.startIndex);
      assert.equal(
        bounds.start,
        items.length === 0 ? 0 : bounds.startIndex + 1,
      );
      assert.equal(bounds.stop, bounds.endIndex);
      assert.equal(getPageCount(items.length, itemsPerPage), bounds.pageCount);

      const sliced = paginate(items, page, itemsPerPage);

      assert.deepEqual(sliced, items.slice(bounds.startIndex, bounds.endIndex));
    },
  });
});

test(
  "fuzz: 快照 diff 辅助函数对任意值不崩溃并返回稳定行结构",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "snapshot-diff-helpers",
      gen: (rng) => ({
        a: genJsonValue(rng, { maxDepth: 3 }),
        b: genJsonValue(rng, { maxDepth: 3 }),
        mapA: rng.bool(0.5)
          ? Object.fromEntries(
              Array.from({ length: rng.int(0, 4) }, () => [
                genString(rng, { maxLength: 6 }),
                rng.bool(0.8)
                  ? {
                      name: genString(rng, { maxLength: 6 }),
                      value: genJsonValue(rng),
                    }
                  : genJsonValue(rng),
              ]),
            )
          : genJsonValue(rng, { maxDepth: 1 }),
        mapB: rng.bool(0.5)
          ? Object.fromEntries(
              Array.from({ length: rng.int(0, 4) }, () => [
                genString(rng, { maxLength: 6 }),
                rng.bool(0.8)
                  ? {
                      name: genString(rng, { maxLength: 6 }),
                      value: genJsonValue(rng),
                    }
                  : genJsonValue(rng),
              ]),
            )
          : genJsonValue(rng, { maxDepth: 1 }),
      }),
      check: ({ a, b, mapA, mapB }) => {
        assert.equal(typeof sameValue(a, b), "boolean");

        for (const rows of [
          diffLabeledValues(
            mapA && typeof mapA === "object" ? mapA : undefined,
            mapB && typeof mapB === "object" ? mapB : undefined,
          ),
          diffPluginFields(
            mapA && typeof mapA === "object" ? mapA : undefined,
            mapB && typeof mapB === "object" ? mapB : undefined,
            "prefix",
            "Label",
          ),
        ]) {
          assert.ok(Array.isArray(rows));

          for (const row of rows) {
            assert.equal(typeof row.key, "string");
            assert.equal(typeof row.label, "string");
            assert.equal(typeof row.before, "string");
            assert.equal(typeof row.after, "string");
            assert.ok(["added", "removed", "changed"].includes(row.kind));
          }
        }

        const namedA = Object.fromEntries(
          Object.entries(
            mapA && typeof mapA === "object" && !Array.isArray(mapA)
              ? mapA
              : {},
          ).map(([key, value], index) => [
            key,
            {
              name: `A${index}`,
              value,
            },
          ]),
        );
        const namedB = Object.fromEntries(
          Object.entries(
            mapB && typeof mapB === "object" && !Array.isArray(mapB)
              ? mapB
              : {},
          ).map(([key, value], index) => [
            key,
            {
              name: `B${index}`,
              value,
            },
          ]),
        );

        assert.ok(Array.isArray(diffNamedValues(namedA, namedB)));
      },
    });
  },
);
