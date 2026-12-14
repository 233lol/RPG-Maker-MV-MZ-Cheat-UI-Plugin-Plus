import test from "node:test";
import assert from "node:assert/strict";

import { CommandParser } from "../../cheat-engine/www/cheat/js/event-analyzer/CommandParser.js";

const db = {
  getCommonEvent: () => null,
  getBattleTroop: () => null,
};
const system = { switches: {}, variables: {} };

function parse(list) {
  return new CommandParser(list, db, system).parse();
}

test("CommandParser：普通指令与文本续行", () => {
  const nodes = parse([
    { code: 101, indent: 0, parameters: [] },
    { code: 401, indent: 0, parameters: ["line 1"] },
    { code: 401, indent: 0, parameters: ["line 2"] },
    { code: 230, indent: 0, parameters: [60] },
    { code: 0, indent: 0 },
  ]);

  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].kind, "command");
  assert.equal(nodes[0].textLines.length, 2);
  assert.equal(nodes[0].label.includes("line 1"), true);
  assert.equal(nodes[1].code, 230);
});

test("CommandParser：结束码与无效行", () => {
  const nodes = parse([
    { code: 121, indent: 0, parameters: [1, 1, 0] },
    { code: 0, indent: 1 },
    { code: 401, indent: 0, parameters: ["ignored"] },
    { code: 0, indent: 0 },
    { code: 122, indent: 0, parameters: [1, 1, 0] },
  ]);

  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].code, 121);
});

test("CommandParser：条件分支 / Else / 结束", () => {
  const nodes = parse([
    { code: 111, indent: 0, parameters: [0, 1, 0] },
    { code: 121, indent: 1, parameters: [1, 1, 0] },
    { code: 411, indent: 0, parameters: [] },
    { code: 122, indent: 1, parameters: [2, 2, 0] },
    { code: 412, indent: 0, parameters: [] },
  ]);

  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, "branch");
  assert.equal(nodes[0].trueNodes.length, 1);
  assert.equal(nodes[0].falseNodes.length, 1);
  assert.equal(nodes[0].condition.includes("Switch"), true);
});

test("CommandParser：循环", () => {
  const nodes = parse([
    { code: 112, indent: 0, parameters: [] },
    { code: 121, indent: 1, parameters: [1, 1, 0] },
    { code: 413, indent: 0, parameters: [] },
  ]);

  assert.equal(nodes[0].kind, "loop");
  assert.equal(nodes[0].bodyNodes.length, 1);
});

test("CommandParser：选项 / 取消分支 / 结束", () => {
  const nodes = parse([
    { code: 102, indent: 0, parameters: [["Yes", "No"], -1] },
    { code: 402, indent: 0, parameters: [0] },
    { code: 121, indent: 1, parameters: [1, 1, 0] },
    { code: 402, indent: 0, parameters: [1] },
    { code: 122, indent: 1, parameters: [2, 2, 0] },
    { code: 403, indent: 0, parameters: [] },
    { code: 123, indent: 1, parameters: ["A", 0] },
    { code: 404, indent: 0, parameters: [] },
  ]);

  assert.equal(nodes[0].kind, "choices");
  assert.deepEqual(nodes[0].choiceTexts, ["Yes", "No"]);
  assert.equal(nodes[0].branches.length, 3);
  assert.equal(nodes[0].branches[0].label, "Yes");
  assert.equal(nodes[0].branches[1].label, "No");
  assert.equal(nodes[0].branches[2].label, "Cancel");
});

test("CommandParser：战斗处理结果分支", () => {
  const nodes = parse([
    { code: 301, indent: 0, parameters: [0, 3] },
    { code: 601, indent: 0, parameters: [] },
    { code: 121, indent: 1, parameters: [1, 1, 0] },
    { code: 0, indent: 1 },
    { code: 602, indent: 0, parameters: [] },
    { code: 122, indent: 1, parameters: [2, 2, 0] },
    { code: 0, indent: 1 },
    { code: 603, indent: 0, parameters: [] },
    { code: 123, indent: 1, parameters: ["A", 0] },
    { code: 0, indent: 1 },
    { code: 604, indent: 0, parameters: [] },
  ]);

  assert.equal(nodes[0].kind, "battle");
  assert.equal(nodes[0].sections.length, 3);
  assert.equal(nodes[0].sections[0].label, "Win");
  assert.equal(nodes[0].sections[1].label, "Escape");
  assert.equal(nodes[0].sections[2].label, "Lose");
});

test("CommandParser：未知代码与孤立块结束不会卡死", () => {
  const nodes = parse([
    { code: 411, indent: 0, parameters: [] },
    { code: 999, indent: 0, parameters: [] },
  ]);

  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].code, 999);
  assert.equal(nodes[0].label, "Command 999");
});

test("CommandParser：选项块中的空指令不会中断解析", () => {
  const nodes = parse([
    { code: 102, indent: 0, parameters: [["Yes", "No"], -1] },
    { code: 402, indent: 0, parameters: [0] },
    null,
    { code: 404, indent: 0, parameters: [] },
    { code: 101, indent: 0, parameters: [] },
  ]);

  assert.equal(nodes[0].kind, "choices");
  assert.equal(nodes[0].branches.length, 1);
  assert.equal(nodes.length, 1);
});

test("CommandParser：空字符串 / 选项缺失文本回退", () => {
  assert.deepEqual(parse([]), []);
  assert.deepEqual(parse(null), []);

  const nodes = parse([
    { code: 102, indent: 0, parameters: [[], -1] },
    { code: 402, indent: 0, parameters: [0] },
    { code: 404, indent: 0, parameters: [] },
  ]);

  assert.equal(nodes[0].branches[0].label, "Choice 1");
});

test("CommandParser：空行 / 父层级回退 / 滚动文本", () => {
  assert.deepEqual(parse([null, { code: 121, indent: 0, parameters: [] }]), []);

  const nodes = parse([
    { code: 105, indent: 0, parameters: [] },
    { code: 405, indent: 0, parameters: ["scroll"] },
    { code: 108, indent: 0, parameters: [] },
    { code: 408, indent: 0, parameters: ["comment"] },
  ]);

  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].textLines[0], "scroll");
  assert.equal(nodes[1].textLines[0], "comment");
});

test("CommandParser：父层级回退与空战斗段", () => {
  const nodes = parse([
    { code: 111, indent: 1, parameters: [0, 1, 0] },
    { code: 121, indent: 1, parameters: [1, 1, 0] },
    { code: 412, indent: 1, parameters: [] },
  ]);

  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].kind, "branch");
  assert.equal(nodes[0].trueNodes.length, 0);
  assert.equal(nodes[1].code, 121);

  const battle = parse([
    { code: 301, indent: 0, parameters: [1] },
    { code: 601, indent: 1, parameters: [] },
  ]);

  assert.equal(battle[0].kind, "battle");
  assert.equal(battle[0].sections.length, 0);
});

test("CommandParser：嵌套层数超过上限时平铺，不会栈溢出", () => {
  const list = [];

  for (let indent = 0; indent < 4000; indent++) {
    list.push({ code: 111, indent, parameters: [0, 1, 0] });
  }

  list.push({ code: 0, indent: 0, parameters: [] });

  const nodes = parse(list);

  assert.equal(nodes.length, 1);

  let deepest = nodes[0];
  let branchDepth = 1;

  while (
    deepest.trueNodes &&
    deepest.trueNodes.length === 1 &&
    deepest.trueNodes[0].kind === "branch"
  ) {
    deepest = deepest.trueNodes[0];
    branchDepth++;
  }

  // 递归在 MAX_PARSE_DEPTH 附近停止，剩下的 111 平铺成普通指令。
  assert.equal(branchDepth < 200, true);
  assert.equal(deepest.trueNodes[0].kind, "command");
  assert.equal(deepest.trueNodes[0].code, 111);
});

test("CommandParser：起始结束码 / 战斗段空行", () => {
  assert.deepEqual(parse([{ code: 0, indent: 0, parameters: [] }]), []);

  const battle = parse([{ code: 301, indent: 0, parameters: [0, 1] }, null]);
  assert.equal(battle[0].kind, "battle");
  assert.equal(battle[0].sections.length, 0);
});
