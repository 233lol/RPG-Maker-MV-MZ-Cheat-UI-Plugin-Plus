import test from "node:test";
import assert from "node:assert/strict";

import { buildCommandTreeRows } from "../../cheat-engine/www/cheat/js/event-analyzer/CommandTree.js";

test("buildCommandTreeRows：文本、条件分支与公共事件名称", () => {
  const rows = buildCommandTreeRows(
    [
      { code: 101, indent: 0, parameters: ["", 0, 0, 2, "Hero"] },
      { code: 401, indent: 0, parameters: ["Hello"] },
      { code: 111, indent: 0, parameters: [0, 1, 0] },
      { code: 117, indent: 1, parameters: [2] },
      { code: 0, indent: 1, parameters: [] },
      { code: 0, indent: 0, parameters: [] },
    ],
    { getCommonEvent: (id) => (id === 2 ? { id: 2, name: "Intro" } : null) },
    null,
  );

  assert.deepEqual(
    rows.map((row) => row.depth),
    [0, 0, 1],
  );
  assert.match(rows[0].label, /Show Text \[Hero\]: "Hello"/);
  assert.match(rows[1].label, /IF:/);
  assert.match(rows[2].label, /Call Common Event \[2: Intro\]/);
});

test("buildCommandTreeRows：空列表与无效输入", () => {
  assert.deepEqual(buildCommandTreeRows([], null, null), []);
  assert.deepEqual(buildCommandTreeRows(null, null, null), []);
});
