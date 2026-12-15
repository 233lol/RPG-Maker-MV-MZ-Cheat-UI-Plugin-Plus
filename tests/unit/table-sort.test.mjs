import test from "node:test";
import assert from "node:assert/strict";

import {
  compareTableValues,
  sortTableItems,
} from "../../cheat-engine/www/cheat/js/TableSort.js";

test("compareTableValues：空值、数字与本地化字符串顺序", () => {
  assert.equal(compareTableValues(null, ""), 0);
  assert.equal(compareTableValues("", "a"), -1);
  assert.equal(compareTableValues("b", ""), 1);
  assert.equal(compareTableValues("2", "10"), -8);
  assert.equal(compareTableValues("Alpha", "beta") < 0, true);
  assert.equal(compareTableValues("same", "SAME"), 0);
});

test("sortTableItems：保持原数组，支持升序 / 降序与多字段", () => {
  const rows = [
    { id: 3, name: "Cave" },
    { id: 1, name: "Castle" },
    { id: 2, name: "Town" },
  ];

  assert.equal(sortTableItems(rows, []), rows);

  const byId = sortTableItems(rows, [{ key: "id", order: "asc" }]);
  assert.deepEqual(
    byId.map((row) => row.id),
    [1, 2, 3],
  );
  assert.notEqual(byId, rows);

  assert.deepEqual(
    sortTableItems(rows, [{ key: "name", order: "desc" }]).map(
      (row) => row.name,
    ),
    ["Town", "Cave", "Castle"],
  );

  const grouped = [
    { group: "b", id: 2 },
    { group: "a", id: 2 },
    { group: "a", id: 1 },
  ];
  assert.deepEqual(
    sortTableItems(grouped, [
      { key: "group", order: "asc" },
      { key: "id", order: "desc" },
    ]).map((row) => `${row.group}:${row.id}`),
    ["a:2", "a:1", "b:2"],
  );

  assert.deepEqual(
    sortTableItems(
      [{ value: { x: 2, y: 0 } }, { value: { x: 1, y: 5 } }],
      [{ key: "value" }],
      (item, key) => {
        const value = item[key];
        return `${value.x},${value.y}`;
      },
    ),
    [{ value: { x: 1, y: 5 } }, { value: { x: 2, y: 0 } }],
  );

  assert.deepEqual(sortTableItems(null, [{ key: "id" }]), []);
  assert.deepEqual(sortTableItems([null, { id: 1 }], [{ key: "id" }]), [
    null,
    { id: 1 },
  ]);
  assert.equal(compareTableValues(undefined, null), 0);
  assert.equal(compareTableValues(null, null), 0);
  assert.equal(compareTableValues(undefined, undefined), 0);
  assert.equal(sortTableItems(rows, [null, { key: "id", order: false }]), rows);
});
