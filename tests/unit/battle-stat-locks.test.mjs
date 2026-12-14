import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

const timers = new Map();
let nextTimerId = 1;

globalThis.window = {
  setInterval(fn, ms) {
    const id = nextTimerId++;
    timers.set(id, { fn, ms });
    return id;
  },
  clearInterval(id) {
    timers.delete(id);
  },
};

const {
  applyBattleStatLocks,
  clearBattleStatLocks,
  getBattleStatLock,
  hasBattleStatLocks,
  isBattleStatLocked,
  toggleBattleStatLock,
} = await import("../../cheat-engine/www/cheat/js/battle/BattleStatLocks.js");

function makeMember(values) {
  return {
    ...values,
    setHp(value) {
      this.hp = value;
    },
    setMp(value) {
      this.mp = value;
    },
    setTp(value) {
      this.tp = value;
    },
  };
}

beforeEach(() => {
  class Scene_Battle {}
  globalThis.Scene_Battle = Scene_Battle;
  globalThis.SceneManager = { _scene: new Scene_Battle() };
  const actor = makeMember({ hp: 100, mp: 20, tp: 5 });
  const enemy = makeMember({ index: () => 0, hp: 50, mp: 10, tp: 0 });
  globalThis.$gameActors = { actor: () => actor };
  globalThis.$gameParty = {
    members: () => [makeMember({ actorId: () => 1, hp: 100, mp: 20, tp: 5 })],
  };
  globalThis.$gameTroop = { members: () => [enemy] };
});

afterEach(() => {
  clearBattleStatLocks();
  delete globalThis.Scene_Battle;
  delete globalThis.SceneManager;
  delete globalThis.$gameActors;
  delete globalThis.$gameParty;
  delete globalThis.$gameTroop;
});

test("BattleStatLocks：锁定后写回被改动的 HP / MP / TP", () => {
  const actor = globalThis.$gameActors.actor();

  assert.equal(hasBattleStatLocks(), false);
  assert.equal(toggleBattleStatLock("actor", 1), true);
  assert.equal(isBattleStatLocked("actor", 1), true);
  assert.deepEqual(getBattleStatLock("actor", 1), {
    hp: 100,
    mp: 20,
    tp: 5,
  });
  assert.equal(hasBattleStatLocks(), true);
  assert.equal(applyBattleStatLocks(), false);

  actor.hp = 10;
  actor.mp = 0;
  actor.tp = 0;
  assert.equal(applyBattleStatLocks(), true);
  assert.equal(actor.hp, 100);
  assert.equal(actor.mp, 20);
  assert.equal(actor.tp, 5);

  assert.equal(toggleBattleStatLock("actor", 1), false);
  assert.equal(isBattleStatLocked("actor", 1), false);
  assert.equal(hasBattleStatLocks(), false);
});

test("BattleStatLocks：敌方锁在离开战斗后自动清除", () => {
  const enemy = globalThis.$gameTroop.members()[0];

  assert.equal(toggleBattleStatLock("enemy", 0), true);
  enemy.hp = 1;
  assert.equal(applyBattleStatLocks(), true);
  assert.equal(enemy.hp, 50);

  globalThis.SceneManager._scene = {};
  applyBattleStatLocks();
  assert.equal(isBattleStatLocked("enemy", 0), false);

  // 非法 id 不会写入
  assert.equal(toggleBattleStatLock("enemy", -1), false);
  assert.equal(toggleBattleStatLock("actor", "x"), false);
});
