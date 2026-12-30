import test from "node:test";
import assert from "node:assert/strict";

import {
  BLOCK_END_CODES,
  CONTINUATION_CODES,
  formatBranchCondition,
  formatCommandLabel,
  formatPageConditions,
  getCommandIcon,
  getCommandLabel,
} from "../../cheat-engine/www/cheat/js/event-analyzer/EventAnalyzerCommands.js";

test("指令名称 / 图标 / 结构代码集合", () => {
  assert.equal(getCommandLabel(101), "Show Text");
  assert.equal(getCommandLabel(9999), "Command 9999");
  assert.equal(getCommandIcon(101), "mdi-message-text-outline");
  assert.equal(getCommandIcon(9999), "mdi-chevron-right");
  assert.equal(CONTINUATION_CODES.has(401), true);
  assert.equal(BLOCK_END_CODES.has(412), true);
});

test("formatBranchCondition：常见条件类型", () => {
  const system = {
    switches: { 1: "Door" },
    variables: { 2: "Steps" },
  };

  assert.equal(
    formatBranchCondition([0, 1, 0], system),
    "Switch [1: Door] = ON",
  );
  assert.equal(
    formatBranchCondition([1, 2, 0, 0, 5], system),
    "Variable [2: Steps] == 5",
  );
  assert.equal(
    formatBranchCondition([1, 2, 5, 1, 2], system),
    "Variable [2: Steps] != Var[2: Steps]",
  );
  assert.equal(
    formatBranchCondition([2, "A", 0], system),
    "Self Switch [A] = ON",
  );
  assert.equal(formatBranchCondition([3, 60, 0], system), "Timer >= 60 sec");
  assert.equal(
    formatBranchCondition([4, 1, 0], system),
    "Actor [1]: condition 0",
  );
  assert.equal(
    formatBranchCondition([5, 2, 1], system),
    "Enemy [2]: condition 1",
  );
  assert.equal(
    formatBranchCondition([6, 3, 4], system),
    "Character [3] faces direction 4",
  );
  assert.equal(formatBranchCondition([7, 100, 0], system), "Gold >= 100");
  assert.equal(formatBranchCondition([8, 9], system), "Item [9] in inventory");
  assert.equal(formatBranchCondition([9, 9], system), "Weapon [9] equipped");
  assert.equal(formatBranchCondition([10, 9], system), "Armor [9] equipped");
  assert.equal(formatBranchCondition([11, 9], system), "Button [9] is pressed");
  assert.equal(
    formatBranchCondition([12, "console.log(1)"], system),
    "Script: console.log(1)",
  );
  assert.equal(formatBranchCondition([13, 1], system), "Vehicle [1]: driving");
  assert.equal(formatBranchCondition([99], system), "Condition type 99");
});

test("formatPageConditions：页面条件逐项输出", () => {
  const system = {
    switches: { 1: "Door", 2: "Quest" },
    variables: { 3: "Steps" },
  };
  const lines = formatPageConditions(
    {
      switch1Valid: true,
      switch1Id: 1,
      switch2Valid: true,
      switch2Id: 2,
      variableValid: true,
      variableId: 3,
      variableValue: 10,
      selfSwitchValid: true,
      selfSwitchCh: "A",
      itemValid: true,
      itemId: 5,
      actorValid: true,
      actorId: 7,
    },
    system,
  );

  assert.equal(lines.length, 6);
  assert.equal(lines[0], "Switch [1: Door] = ON");
  assert.equal(lines[5], "Actor [7] in party");
  assert.deepEqual(formatPageConditions(null, system), []);
});

test("formatCommandLabel：文本 / 选项 / 公共事件 / 战斗 / 脚本", () => {
  const db = {
    getCommonEvent: (id) => (id === 7 ? { name: "Intro" } : null),
    getBattleTroop: (id) => (id === 3 ? { name: "Slimes" } : null),
  };

  assert.equal(
    formatCommandLabel({
      code: 101,
      parameters: [],
      textLines: ["Hello"],
    }),
    'Show Text: "Hello"',
  );
  assert.equal(
    formatCommandLabel({
      code: 101,
      parameters: [0, 0, 0, 0, "Bob"],
      textLines: ["Hi"],
    }),
    'Show Text [Bob]: "Hi"',
  );
  assert.equal(
    formatCommandLabel({ code: 102, parameters: [["Yes", "No"], -1] }),
    "Show Choices: [Yes / No]",
  );
  assert.equal(
    formatCommandLabel({ code: 117, parameters: [7] }, db),
    "Call Common Event [7: Intro]",
  );
  assert.equal(
    formatCommandLabel({ code: 117, parameters: [8] }, db),
    "Call Common Event [8]",
  );
  assert.equal(
    formatCommandLabel({ code: 301, parameters: [0, 3] }, db),
    "Battle Processing → Troop [3: Slimes]",
  );
  assert.equal(
    formatCommandLabel({ code: 301, parameters: [0, 4] }, db),
    "Battle Processing → Troop [4]",
  );
  assert.equal(
    formatCommandLabel({ code: 301, parameters: [1] }, db),
    "Battle Processing (Random Encounter)",
  );
  assert.equal(
    formatCommandLabel({ code: 355, parameters: ["a = 1"] }),
    "Script: a = 1",
  );
  assert.equal(
    formatCommandLabel({ code: 356, parameters: ["Plugin"] }),
    "Plugin Command: Plugin",
  );
  assert.equal(
    formatCommandLabel({
      code: 357,
      parameters: ["MZPlugin", "healMZ", 3, { target: 1 }, true],
    }),
    'Plugin Command: MZPlugin.healMZ (3, {"target":1}, true)',
  );
  assert.equal(
    formatCommandLabel({ code: 357, parameters: ["MZPlugin"] }),
    "Plugin Command: MZPlugin",
  );
  assert.equal(formatCommandLabel({ code: 230, parameters: [1] }), "Wait");
});
