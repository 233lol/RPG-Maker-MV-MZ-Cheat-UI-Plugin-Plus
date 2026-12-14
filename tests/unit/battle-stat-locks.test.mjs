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

test("BattleStatLocks：显式数值 / 缺失成员 / 按类型清理", () => {
  assert.equal(
    toggleBattleStatLock("actor", 1, { hp: 7, mp: "bad", tp: 3 }),
    true,
  );
  assert.deepEqual(getBattleStatLock("actor", 1), { hp: 7, tp: 3 });
  assert.equal(getBattleStatLock("actor", 99), null);

  assert.equal(toggleBattleStatLock("enemy", 99, { hp: 1 }), true);
  assert.equal(isBattleStatLocked("enemy", 99), true);
  assert.equal(applyBattleStatLocks(), false, "锁定值已经写入，无需再次修改");
  assert.equal(applyBattleStatLocks(), false);

  toggleBattleStatLock("enemy", 0);
  clearBattleStatLocks("enemy");
  assert.equal(isBattleStatLocked("enemy", 0), false);
  assert.equal(isBattleStatLocked("actor", 1), true);

  clearBattleStatLocks("actor");
  assert.equal(hasBattleStatLocks(), false);

  toggleBattleStatLock("actor", 2);
  toggleBattleStatLock("enemy", 0);
  clearBattleStatLocks();
  assert.equal(hasBattleStatLocks(), false);
});

test("BattleStatLocks：成员缺失 / 写入抛错 / 窗口缺失时安全降级", () => {
  const originalActors = globalThis.$gameActors;
  const originalParty = globalThis.$gameParty;
  const originalWindow = globalThis.window;

  delete globalThis.$gameActors;
  delete globalThis.$gameParty;
  assert.equal(toggleBattleStatLock("actor", 5), true);
  assert.deepEqual(getBattleStatLock("actor", 5), {});
  assert.equal(applyBattleStatLocks(), false);
  clearBattleStatLocks();
  delete globalThis.$gameTroop;

  globalThis.$gameActors = {
    actor: () => {
      throw new Error("actors unavailable");
    },
  };
  assert.equal(toggleBattleStatLock("actor", 6), true);
  assert.deepEqual(getBattleStatLock("actor", 6), {});
  clearBattleStatLocks();

  globalThis.$gameActors = {
    actor: () => {
      const member = makeMember({ hp: 5, mp: 6, tp: 7 });
      member.setHp = () => {
        throw new Error("hp failed");
      };
      return member;
    },
  };
  globalThis.$gameParty = originalParty;
  assert.equal(toggleBattleStatLock("actor", 1), true);
  assert.equal(applyBattleStatLocks(), false);
  clearBattleStatLocks();

  delete globalThis.window;
  try {
    assert.equal(toggleBattleStatLock("actor", 1), true);
    assert.equal(hasBattleStatLocks(), true);
    clearBattleStatLocks();
    assert.equal(hasBattleStatLocks(), false);
  } finally {
    globalThis.window = originalWindow;
    globalThis.$gameActors = originalActors;
    globalThis.$gameParty = originalParty;
    globalThis.$gameTroop = { members: () => [] };
  }
});

test("BattleStatLocks：场景判断抛错时按非战斗处理", () => {
  const originalSceneManager = globalThis.SceneManager;

  toggleBattleStatLock("actor", 1);
  toggleBattleStatLock("enemy", 0);

  Object.defineProperty(globalThis, "SceneManager", {
    configurable: true,
    get() {
      throw new Error("scene unavailable");
    },
  });

  try {
    assert.equal(applyBattleStatLocks(), false);
    assert.equal(isBattleStatLocked("enemy", 0), false);
    assert.equal(isBattleStatLocked("actor", 1), true);
  } finally {
    Object.defineProperty(globalThis, "SceneManager", {
      configurable: true,
      writable: true,
      value: originalSceneManager,
    });
  }
});
