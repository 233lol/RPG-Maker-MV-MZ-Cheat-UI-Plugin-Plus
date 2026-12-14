import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  ensureActorSkillTypePatches,
  getActorSkillTypes,
  getClassLearnings,
  isActorSkillTypeUsable,
  setActorSkillTypeEnabled,
} from "../../cheat-engine/www/cheat/js/actor/SkillTypes.js";

function installActorClass() {
  globalThis.Game_Actor = class {
    addedSkillTypes() {
      return [1];
    }

    isSkillTypeSealed(id) {
      return Number(id) === 2;
    }
  };
}

function makeActor(id = 101) {
  const actor = new globalThis.Game_Actor();
  actor._actorId = id;
  actor._skills = [
    { id: 10, stypeId: 1 },
    { id: 11, stypeId: 2 },
  ];
  actor.skills = () => actor._skills;
  actor.isLearnedSkill = (skillId) =>
    actor._skills.some((skill) => skill.id === skillId);
  actor.currentClass = () => ({
    learnings: [
      { level: 3, skillId: 10 },
      { level: 1, skillId: 11 },
      { level: 5, skillId: 999 },
    ],
  });
  return actor;
}

afterEach(() => {
  delete globalThis.Game_Actor;
});

test("getActorSkillTypes：已开启 / 已封印 / 已学技能类型", () => {
  installActorClass();
  const actor = makeActor();

  assert.equal(ensureActorSkillTypePatches(), true);

  const rows = getActorSkillTypes(actor, {
    skillTypes: [null, "Magic", "Special", "Unused"],
  });

  assert.deepEqual(
    rows.map((row) => [row.id, row.added, row.sealed, row.usable]),
    [
      [1, true, false, true],
      [2, false, true, false],
    ],
  );
  assert.equal(isActorSkillTypeUsable(actor, 1), true);
  assert.equal(isActorSkillTypeUsable(actor, 2), false);
});

test("setActorSkillTypeEnabled：开启和封印都会立即生效", () => {
  installActorClass();
  const actor = makeActor(102);

  setActorSkillTypeEnabled(actor, 2, true);
  assert.equal(isActorSkillTypeUsable(actor, 2), true);

  setActorSkillTypeEnabled(actor, 1, false);
  assert.equal(isActorSkillTypeUsable(actor, 1), false);

  const rows = getActorSkillTypes(actor, {
    skillTypes: [null, "Magic", "Special"],
  });
  assert.equal(rows.find((row) => row.id === 1).sealed, true);
});

test("getClassLearnings：按等级排序并标记已学", () => {
  installActorClass();
  const actor = makeActor(103);
  const rows = getClassLearnings(actor, [
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    { id: 10, name: "Fire" },
    { id: 11, name: "Ice" },
  ]);

  assert.deepEqual(
    rows.map((row) => [row.level, row.name, row.learned]),
    [
      [1, "Ice", true],
      [3, "Fire", true],
    ],
  );
});
