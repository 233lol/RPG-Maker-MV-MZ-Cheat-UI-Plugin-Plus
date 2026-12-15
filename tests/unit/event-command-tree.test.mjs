import test from "node:test";
import assert from "node:assert/strict";

import {
  buildCommandTreeRows,
  flattenCommandNodes,
} from "../../cheat-engine/www/cheat/js/event-analyzer/CommandTree.js";
import { getCommandLabel } from "../../cheat-engine/www/cheat/js/event-analyzer/EventAnalyzerCommands.js";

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

test("flattenCommandNodes：忽略空节点与未知节点，命令使用显式或回退标签", () => {
  const node = {
    kind: "command",
    code: 401,
    label: "Hello",
    commandIndex: 3,
  };
  const fallbackLabelNode = { kind: "command", code: 101, commandIndex: 7 };

  assert.deepEqual(flattenCommandNodes(null), []);
  assert.deepEqual(flattenCommandNodes([null, { kind: "unknown" }]), []);

  const rows = flattenCommandNodes([
    node,
    null,
    fallbackLabelNode,
    { kind: "other" },
  ]);

  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, 1);
  assert.equal(rows[0].depth, 0);
  assert.equal(rows[0].label, "Hello");
  assert.equal(rows[0].commandIndex, 3);
  assert.equal(rows[0].node, node);
  assert.equal(typeof rows[0].icon, "string");
  assert.ok(rows[0].icon.length > 0);

  assert.equal(rows[1].id, 2);
  assert.equal(rows[1].label, getCommandLabel(101));
  assert.equal(rows[1].commandIndex, 7);
});

test("flattenCommandNodes：条件分支展开 true / else 子树", () => {
  const node = {
    kind: "branch",
    condition: "Gold >= 10",
    commandIndex: 4,
    trueNodes: [{ kind: "command", code: 401, label: "Rich", commandIndex: 5 }],
    falseNodes: [
      { kind: "command", code: 401, label: "Poor", commandIndex: 6 },
    ],
  };

  const rows = flattenCommandNodes([node]);

  assert.deepEqual(
    rows.map((row) => [row.id, row.depth, row.label, row.commandIndex]),
    [
      [1, 0, "IF: Gold >= 10", 4],
      [2, 1, "Rich", 5],
      [3, 0, "ELSE", 4],
      [4, 1, "Poor", 6],
    ],
  );
  assert.equal(rows[0].icon, "mdi-source-branch");
  assert.equal(rows[0].node, node);

  const noElse = flattenCommandNodes([
    { kind: "branch", condition: "X", trueNodes: [] },
  ]);
  assert.deepEqual(
    noElse.map((row) => row.label),
    ["IF: X"],
  );

  const emptyFalse = flattenCommandNodes([
    { kind: "branch", condition: "Y", trueNodes: [], falseNodes: [] },
  ]);
  assert.deepEqual(
    emptyFalse.map((row) => row.label),
    ["IF: Y"],
  );
});

test("flattenCommandNodes：循环体缩进一级", () => {
  const loop = {
    kind: "loop",
    commandIndex: 9,
    bodyNodes: [
      { kind: "command", code: 401, label: "Repeat", commandIndex: 10 },
    ],
  };

  const rows = flattenCommandNodes([loop]);

  assert.equal(rows[0].icon, "mdi-repeat");
  assert.equal(rows[0].label, "LOOP");
  assert.equal(rows[0].depth, 0);
  assert.equal(rows[1].depth, 1);
  assert.equal(rows[1].label, "Repeat");
  assert.equal(rows[1].id, 2);
});

test("flattenCommandNodes：选择分支按 WHEN 缩进展开", () => {
  const node = {
    kind: "choices",
    choiceTexts: ["Yes", "No"],
    branches: [
      {
        label: "Yes",
        nodes: [{ kind: "command", code: 401, label: "Accepted" }],
      },
      { label: "No", nodes: [] },
    ],
  };

  const rows = flattenCommandNodes([node]);

  assert.equal(rows[0].icon, "mdi-format-list-bulleted");
  assert.equal(rows[0].label, "CHOICES: Yes / No");
  assert.deepEqual(
    rows.map((row) => [row.depth, row.label]),
    [
      [0, "CHOICES: Yes / No"],
      [1, "WHEN: Yes"],
      [2, "Accepted"],
      [1, "WHEN: No"],
    ],
  );
  assert.deepEqual(
    rows.map((row) => row.id),
    [1, 2, 3, 4],
  );

  const empty = flattenCommandNodes([{ kind: "choices" }]);
  assert.equal(empty.length, 1);
  assert.equal(empty[0].label, "CHOICES: ");
});

test("flattenCommandNodes：战斗与引用类节点展开分区和子节点", () => {
  const battle = {
    kind: "battle",
    label: "Boss",
    sections: [
      {
        label: "Phase 1",
        nodes: [{ kind: "command", code: 401, label: "Attack" }],
      },
      { label: "Phase 2", nodes: [] },
    ],
  };
  const battleFallback = {
    kind: "battle-ref",
    sections: [],
  };
  const eventRef = {
    kind: "event-ref",
    label: "Intro Event",
    nodes: [{ kind: "command", code: 401, label: "Line" }],
  };
  const eventRefFallback = { kind: "event-ref", nodes: [] };
  const cycleRef = { kind: "cycle-ref", nodes: [] };

  const rows = flattenCommandNodes([
    battle,
    battleFallback,
    eventRef,
    eventRefFallback,
    cycleRef,
  ]);

  assert.deepEqual(
    rows.map((row) => [row.depth, row.label]),
    [
      [0, "Boss"],
      [1, "Phase 1"],
      [2, "Attack"],
      [1, "Phase 2"],
      [0, "BATTLE"],
      [0, "Intro Event"],
      [1, "Line"],
      [0, "Common Event"],
      [0, "Common Event"],
    ],
  );
  assert.equal(rows[0].icon, "mdi-sword-cross");
  assert.equal(rows[1].icon, "mdi-chevron-right");
  assert.equal(rows[3].icon, "mdi-chevron-right");
  assert.equal(rows[4].icon, "mdi-sword-cross");
  assert.equal(rows[5].icon, "mdi-link-variant");
  assert.equal(rows[7].icon, "mdi-link-variant");
  assert.equal(rows[8].icon, "mdi-sync-alert");

  // 子命令图标来自指令表，这里只断言它仍是有效图标字符串。
  for (const row of [rows[2], rows[6]]) {
    assert.equal(typeof row.icon, "string");
    assert.ok(row.icon.length > 0);
  }
});

test("flattenCommandNodes：支持外部 nextId 并保持全局递增", () => {
  const nextId = { value: 10 };
  const rows = flattenCommandNodes(
    [
      { kind: "command", code: 401, label: "A" },
      { kind: "command", code: 401, label: "B" },
    ],
    0,
    nextId,
  );

  assert.deepEqual(
    rows.map((row) => row.id),
    [10, 11],
  );
  assert.equal(nextId.value, 12);

  const nested = flattenCommandNodes(
    [
      {
        kind: "branch",
        condition: "C",
        trueNodes: [{ kind: "command", code: 401, label: "D" }],
        falseNodes: [{ kind: "command", code: 401, label: "E" }],
      },
    ],
    3,
    { value: 1 },
  );
  assert.deepEqual(
    nested.map((row) => [row.id, row.depth]),
    [
      [1, 3],
      [2, 4],
      [3, 3],
      [4, 4],
    ],
  );
});

test("flattenCommandNodes：十万级子树不会因展开参数导致栈溢出", () => {
  const count = 120000;
  const trueNodes = Array.from({ length: count }, (_, index) => ({
    kind: "command",
    code: 401,
    label: `Line ${index}`,
  }));

  const rows = flattenCommandNodes([
    { kind: "branch", condition: "Large", trueNodes },
  ]);

  assert.equal(rows.length, count + 1);
  assert.equal(rows[0].label, "IF: Large");
  assert.equal(rows[rows.length - 1].id, count + 1);
  assert.equal(rows[rows.length - 1].label, `Line ${count - 1}`);
});
