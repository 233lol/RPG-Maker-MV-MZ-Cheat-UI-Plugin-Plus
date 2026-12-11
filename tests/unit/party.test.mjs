import test from "node:test";
import assert from "node:assert/strict";

import {
  canRemovePartyMember,
  getActorId,
  getAvailableActors,
  getMaxBattleMembers,
  getPartyMemberIds,
  getPartyRows,
  getSwapTargetIndex,
} from "../../cheat-engine/www/cheat/js/actor/party.js";

test("getActorId / getPartyMemberIds / 战斗成员上限的降级分支", () => {
  assert.equal(getActorId(null), 0);
  assert.equal(getActorId({ _actorId: 3 }), 3);

  assert.equal(
    getActorId({
      actorId() {
        throw new Error("broken");
      },
      _actorId: 4,
    }),
    4,
  );

  assert.equal(
    getActorId({
      actorId() {
        return "bad";
      },
    }),
    0,
  );

  assert.deepEqual(getPartyMemberIds(null), []);
  assert.deepEqual(getPartyMemberIds({ members: () => "bad" }), []);
  assert.deepEqual(
    getPartyMemberIds({
      members() {
        throw new Error("broken");
      },
    }),
    [],
  );
  assert.deepEqual(
    getPartyMemberIds({
      members: () => [{ actorId: () => 1 }, null, { actorId: () => 0 }],
    }),
    [1],
  );

  assert.equal(getMaxBattleMembers(null), 0);
  assert.equal(getMaxBattleMembers({}), 0);
  assert.equal(
    getMaxBattleMembers({
      maxBattleMembers() {
        throw new Error("broken");
      },
    }),
    0,
  );
  assert.equal(getMaxBattleMembers({ maxBattleMembers: () => 3 }), 3);
  assert.equal(getMaxBattleMembers({ maxBattleMembers: () => 0 }), 0);
});

test("getPartyRows：职业回退 / 名字回退 / 上下移动与战斗成员标记", () => {
  const dataActors = [null, { id: 1, name: "数据库名字" }];
  const dataClasses = [null, { id: 1, name: "战士" }];

  const party = {
    maxBattleMembers: () => 1,
    members: () => [
      {
        _actorId: 1,
        _classId: 1,
        level: 7,
        currentClass() {
          throw new Error("broken");
        },
      },
      {
        actorId: () => 2,
        name: () => "第二人",
        currentClass: { name: "法师" },
        level: 2,
      },
      {
        actorId: () => 0,
        name: () => "",
        _classId: 99,
        level: 0,
      },
    ],
  };

  const rows = getPartyRows(party, dataActors, dataClasses);

  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], {
    index: 0,
    id: 1,
    name: "数据库名字",
    className: "战士",
    level: 7,
    battleMember: true,
    canMoveUp: false,
    canMoveDown: true,
  });
  assert.equal(rows[1].name, "第二人");
  assert.equal(rows[1].className, "法师");
  assert.equal(rows[1].battleMember, false);
  assert.equal(rows[2].id, 0);
  assert.equal(rows[2].name, "");
  assert.equal(rows[2].className, "");
  assert.equal(rows[2].canMoveDown, false);

  // 没有数据库表 / 上限为 0 时也安全。
  assert.equal(
    getPartyRows({ members: () => [{ name: "x" }] }, null, null)[0].className,
    "",
  );
  assert.equal(
    getPartyRows(
      { members: () => [{ name: "x" }], maxBattleMembers: () => 0 },
      [],
      [],
    )[0].battleMember,
    false,
  );
});

test("getAvailableActors：过滤非法记录与已加入成员", () => {
  const party = { members: () => [{ actorId: () => 1 }] };
  const dataActors = [
    null,
    { id: 1, name: "已加入" },
    { id: 2, name: "" },
    { id: 3 },
    { id: 0, name: "无效" },
    { id: "4", name: "字符串 ID" },
    "bad",
  ];

  assert.deepEqual(getAvailableActors(party, dataActors), [
    { id: 2, name: "#2" },
    { id: 3, name: "#3" },
    { id: 4, name: "字符串 ID" },
  ]);
  assert.deepEqual(getAvailableActors(party, null), []);
});

test("canRemovePartyMember / getSwapTargetIndex 边界", () => {
  assert.equal(canRemovePartyMember(null), false);
  assert.equal(
    canRemovePartyMember({ members: () => [{ actorId: () => 1 }] }),
    false,
  );
  assert.equal(
    canRemovePartyMember({
      members: () => [{ actorId: () => 1 }, { actorId: () => 2 }],
    }),
    true,
  );

  assert.equal(getSwapTargetIndex(3, 0, 1), 1);
  assert.equal(getSwapTargetIndex(3, 2, -1), 1);
  assert.equal(getSwapTargetIndex(3, 0, -1), null);
  assert.equal(getSwapTargetIndex(3, 2, 1), null);
  assert.equal(getSwapTargetIndex(3, 1, 0.5), null);
  assert.equal(getSwapTargetIndex(0, 0, 0), null);
});
