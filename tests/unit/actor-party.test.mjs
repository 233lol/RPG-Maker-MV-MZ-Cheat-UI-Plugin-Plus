import test from "node:test";
import assert from "node:assert/strict";

import {
  canRemovePartyActor,
  canRemovePartyMember,
  isPartyInBattle,
} from "../../cheat-engine/www/cheat/js/actor/party.js";

function actor(id, hp = 100) {
  return {
    _actorId: id,
    _hp: hp,
    hp,
    isAlive: () => hp > 0,
  };
}

function makeParty(members, inBattle = false) {
  return {
    inBattle: () => inBattle,
    members: () => members,
  };
}

test("canRemovePartyActor：战斗中 / 最后一名 / 最后存活成员", () => {
  const members = [actor(1, 100), actor(2, 0)];
  const party = makeParty(members);

  assert.equal(canRemovePartyMember(party), true);
  assert.equal(canRemovePartyActor(party, 1), false);
  assert.equal(canRemovePartyActor(party, 2), true);
  assert.equal(canRemovePartyActor(party, 99), false);

  assert.equal(isPartyInBattle(makeParty(members, true)), true);
  assert.equal(canRemovePartyActor(makeParty(members, true), 2), false);
});

test("canRemovePartyActor：异常 / 缺失数据安全降级", () => {
  assert.equal(canRemovePartyActor(null, 1), false);
  assert.equal(canRemovePartyActor(makeParty([actor(1)]), 1), false);
  assert.equal(canRemovePartyActor(makeParty([actor(1), actor(2)]), 0), false);
  assert.equal(
    isPartyInBattle({
      inBattle() {
        throw new Error("broken");
      },
    }),
    false,
  );
});
