import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

const timers = new Map();
let nextTimerId = 1;
const cleared = [];

globalThis.window = {
  setInterval(fn, ms) {
    const id = nextTimerId++;
    timers.set(id, { fn, ms });
    return id;
  },
  clearInterval(id) {
    cleared.push(id);
    timers.delete(id);
  },
};

const { LockService } =
  await import("../../cheat-engine/www/cheat/js/LockService.js");

function resetLocks() {
  LockService.setSwitchLocks({});
  LockService.setVariableLocks({});
  LockService.setItemLocks({});
  LockService.setGoldLock(null);
  LockService.setActorStateLocks({});
  LockService.setEquipmentLocks({});
  delete globalThis.$gameSwitches;
  delete globalThis.$gameVariables;
  delete globalThis.$gameParty;
  delete globalThis.$dataItems;
  delete globalThis.$dataWeapons;
  delete globalThis.$dataArmors;
}

afterEach(() => {
  resetLocks();
});

test("LockService：加载时清理非法 / 未启用的锁定项", () => {
  const locks = LockService.setSwitchLocks({
    0: { lockEnabled: true, lockValue: true },
    1: { lockEnabled: true, lockValue: 1 },
    2: { lockEnabled: false, lockValue: true },
    3: { lockEnabled: true, lockValue: 0 },
    "-1": { lockEnabled: true, lockValue: true },
    abc: { lockEnabled: true, lockValue: true },
    4: null,
  });

  assert.deepEqual(locks, {
    1: { lockEnabled: true, lockValue: 1 },
    3: { lockEnabled: true, lockValue: 0 },
  });

  assert.equal(LockService.hasAnyLock(), true);

  LockService.setSwitchLocks(null);
  assert.deepEqual(LockService.getSwitchLocks(), {});
  assert.equal(LockService.hasAnyLock(), false);
});

test("LockService：变量锁定值会深拷贝，游戏原地修改不影响锁", () => {
  const source = { nested: [1, 2] };
  const locks = LockService.setVariableLocks({
    5: { lockEnabled: true, lockValue: source },
  });

  assert.notEqual(locks[5].lockValue, source);
  assert.notEqual(locks[5].lockValue.nested, source.nested);

  source.nested.push(3);
  assert.deepEqual(locks[5].lockValue, { nested: [1, 2] });
});

test("LockService：应用开关锁时归一化为布尔，重复应用不再改动", () => {
  const values = new Map([
    [1, false],
    [2, true],
  ]);
  const writes = [];

  globalThis.$gameSwitches = {
    value(id) {
      return values.get(id) ?? false;
    },
    setValue(id, value) {
      values.set(id, value);
      writes.push([id, value]);
    },
  };

  LockService.setSwitchLocks({
    1: { lockEnabled: true, lockValue: 1 },
    2: { lockEnabled: true, lockValue: 0 },
  });

  // setSwitchLocks 会立即应用一次
  assert.deepEqual(writes, [
    [1, true],
    [2, false],
  ]);
  assert.equal(LockService.applySwitchLocks(), false);
});

test("LockService：变量锁保留 Date / Map / Set / 嵌套对象类型", () => {
  const values = new Map([
    [1, new Date(0)],
    [2, new Map([["a", 1]])],
    [3, new Set([1, 2])],
    [4, { a: [1] }],
  ]);

  globalThis.$gameVariables = {
    value(id) {
      return values.get(id);
    },
    setValue(id, value) {
      values.set(id, value);
    },
  };

  LockService.setVariableLocks({
    1: { lockEnabled: true, lockValue: new Date(1234) },
    2: { lockEnabled: true, lockValue: new Map([["b", 2]]) },
    3: { lockEnabled: true, lockValue: new Set([3]) },
    4: { lockEnabled: true, lockValue: { a: [2] } },
  });

  // setVariableLocks 会立即应用一次
  assert.equal(values.get(1).getTime(), 1234);
  assert.ok(values.get(1) instanceof Date);
  assert.deepEqual([...values.get(2)], [["b", 2]]);
  assert.ok(values.get(2) instanceof Map);
  assert.deepEqual([...values.get(3)], [3]);
  assert.ok(values.get(3) instanceof Set);
  assert.deepEqual(values.get(4), { a: [2] });

  // 再次应用时值已相等，不应重复写
  assert.equal(LockService.applyVariableLocks(), false);
});

test("LockService：按单个 ID 应用锁，并容忍游戏数据缺失", () => {
  const writes = [];
  globalThis.$gameSwitches = {
    value: () => false,
    setValue: (id) => writes.push(id),
  };
  globalThis.$gameVariables = {
    value: () => 0,
    setValue: (id) => writes.push(`v${id}`),
  };

  LockService.setSwitchLocks({
    1: { lockEnabled: true, lockValue: true },
    2: { lockEnabled: true, lockValue: true },
  });
  LockService.setVariableLocks({
    3: { lockEnabled: true, lockValue: 9 },
  });

  writes.length = 0;
  assert.equal(LockService.applySwitchLock(2), true);
  assert.deepEqual(writes, [2]);

  writes.length = 0;
  assert.equal(LockService.applySwitchLock(99), false);
  assert.deepEqual(writes, []);

  writes.length = 0;
  assert.equal(LockService.applyVariableLock(3), true);
  assert.deepEqual(writes, ["v3"]);

  delete globalThis.$gameSwitches;
  delete globalThis.$gameVariables;

  assert.equal(LockService.applySwitchLocks(), false);
  assert.equal(LockService.applyVariableLocks(), false);
  assert.equal(LockService.applySwitchLock(1), false);
  assert.equal(LockService.applyVariableLock(3), false);
});

test("LockService：有锁时启动定时器，清空后停止", () => {
  cleared.length = 0;
  timers.clear();

  LockService.setSwitchLocks({
    1: { lockEnabled: true, lockValue: true },
  });

  assert.equal(timers.size, 1);
  const [id, timer] = [...timers.entries()][0];
  assert.equal(timer.ms, 1000);

  LockService.setSwitchLocks({});
  assert.equal(timers.size, 0);
  assert.deepEqual(cleared, [id]);

  LockService.setVariableLocks({
    2: { lockEnabled: true, lockValue: 1 },
  });
  assert.equal(timers.size, 1);

  LockService.setVariableLocks({});
  assert.equal(timers.size, 0);
});

test("LockService.readStorage / writeStorage 损坏与写失败时降级", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  try {
    assert.deepEqual(
      LockService.readStorage({
        getItem() {
          return "{bad";
        },
      }),
      {},
    );
    assert.deepEqual(
      LockService.readStorage({
        getItem() {
          return JSON.stringify([1, 2]);
        },
      }),
      [1, 2],
    );
    assert.deepEqual(
      LockService.readStorage({
        getItem() {
          throw new Error("read failed");
        },
      }),
      {},
    );

    assert.doesNotThrow(() =>
      LockService.writeStorage(
        {
          setItem() {
            throw new Error("write failed");
          },
        },
        {},
      ),
    );
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 3);
});

test("LockService.applyAllLocks 无锁时停止，有锁时应用两类", () => {
  timers.clear();
  cleared.length = 0;

  const switched = [];
  globalThis.$gameSwitches = {
    value: () => false,
    setValue: (id, value) => switched.push(["s", id, value]),
  };
  const variables = [];
  globalThis.$gameVariables = {
    value: () => 0,
    setValue: (id, value) => variables.push(["v", id, value]),
  };

  LockService.setSwitchLocks({});
  LockService.setVariableLocks({});
  LockService.start();

  LockService.applyAllLocks();
  assert.equal(LockService.timer, null);
  assert.equal(timers.size, 0);

  LockService.setSwitchLocks({
    1: { lockEnabled: true, lockValue: true },
  });
  LockService.setVariableLocks({
    2: { lockEnabled: true, lockValue: 5 },
  });

  switched.length = 0;
  variables.length = 0;
  LockService.applyAllLocks();
  assert.deepEqual(switched, [["s", 1, true]]);
  assert.deepEqual(variables, [["v", 2, 5]]);
});

test("LockService.start 幂等，stop 无定时器时安全", () => {
  timers.clear();
  LockService.stop();

  LockService.start();
  assert.equal(timers.size, 1);
  const first = LockService.timer;

  LockService.start();
  assert.equal(timers.size, 1);
  assert.equal(LockService.timer, first);

  LockService.stop();
  assert.equal(timers.size, 0);
  assert.equal(LockService.timer, null);
  assert.doesNotThrow(() => LockService.stop());
});

test("LockService 复杂值不相等时重新写入", () => {
  const values = new Map([
    [1, { a: 1 }],
    [2, new Map([["a", 1]])],
    [3, new Set([1, 2])],
    [4, [1, 2]],
    [5, { a: 1 }],
  ]);
  const writes = [];

  globalThis.$gameVariables = {
    value(id) {
      return values.get(id);
    },
    setValue(id, value) {
      values.set(id, value);
      writes.push(id);
    },
  };

  LockService.setVariableLocks({
    1: { lockEnabled: true, lockValue: { a: 1, b: 2 } },
    2: { lockEnabled: true, lockValue: new Map([["b", 2]]) },
    3: { lockEnabled: true, lockValue: new Set([3]) },
    4: { lockEnabled: true, lockValue: [1, 2, 3] },
    5: { lockEnabled: true, lockValue: { a: 1, b: undefined } },
  });

  assert.deepEqual(writes.sort(), [1, 2, 3, 4, 5]);
});

test("LockService 克隆失败时回退并保留原值", () => {
  const originalClone = globalThis.structuredClone;
  globalThis.structuredClone = () => {
    throw new Error("cannot clone");
  };

  const circular = {};
  circular.self = circular;

  try {
    const locks = LockService.setVariableLocks({
      1: { lockEnabled: true, lockValue: circular },
    });

    assert.equal(locks[1].lockValue, circular);
  } finally {
    globalThis.structuredClone = originalClone;
  }
});

test("LockService 跳过非法 / 未启用的手动锁记录", () => {
  const writes = [];
  globalThis.$gameSwitches = {
    value: () => false,
    setValue: (id) => writes.push(`s${id}`),
  };
  globalThis.$gameVariables = {
    value: () => 0,
    setValue: (id) => writes.push(`v${id}`),
  };

  LockService.switchLocks = {
    0: { lockEnabled: true, lockValue: true },
    abc: { lockEnabled: true, lockValue: true },
    2: { lockEnabled: false, lockValue: true },
    3: { lockEnabled: true, lockValue: true },
  };
  LockService.variableLocks = {
    0: { lockEnabled: true, lockValue: 1 },
    abc: { lockEnabled: true, lockValue: 1 },
    2: { lockEnabled: false, lockValue: 1 },
    3: { lockEnabled: true, lockValue: 1 },
  };

  LockService.applySwitchLocks();
  LockService.applyVariableLocks();
  assert.deepEqual(writes, ["s3", "v3"]);

  writes.length = 0;
  assert.equal(LockService.applyVariableLock(2), false, "未启用的锁跳过");
  assert.equal(LockService.applyVariableLock(999), false, "不存在的锁跳过");
  assert.deepEqual(writes, []);

  // 手动注入的记录不经过 sanitize，会直接按下标查找
  assert.equal(LockService.applyVariableLock(0), true);
  assert.deepEqual(writes, ["v0"]);
});

function installItemEnvironment(amounts, max = 99) {
  const gained = [];
  const item1 = { id: 1, name: "Potion", kind: "item" };
  const item2 = { id: 1, name: "Sword", kind: "weapon" };
  const item3 = { id: 1, name: "Shield", kind: "armor" };

  globalThis.$dataItems = [null, item1];
  globalThis.$dataWeapons = [null, item2];
  globalThis.$dataArmors = [null, item3];
  globalThis.$gameParty = {
    numItems(item) {
      return amounts[item.kind] || 0;
    },
    gainItem(item, diff) {
      gained.push([item.kind, diff]);
      amounts[item.kind] = (amounts[item.kind] || 0) + diff;
    },
    maxItems() {
      return max;
    },
  };

  return { gained, items: { item1, item2, item3 } };
}

test("LockService：物品锁按 kind:id 写回持有数量", () => {
  const amounts = { item: 0, weapon: 2, armor: 5 };
  const { gained } = installItemEnvironment(amounts);

  const locks = LockService.setItemLocks({
    "item:1": { lockEnabled: true, lockValue: 9 },
    "weapon:1": { lockEnabled: true, lockValue: 1 },
    "armor:1": { lockEnabled: true, lockValue: 5 },
  });

  assert.deepEqual(locks, {
    "item:1": { lockEnabled: true, lockValue: 9 },
    "weapon:1": { lockEnabled: true, lockValue: 1 },
    "armor:1": { lockEnabled: true, lockValue: 5 },
  });

  assert.deepEqual(gained, [
    ["item", 9],
    ["weapon", -1],
  ]);
  assert.equal(LockService.applyItemLocks(), false);
});

test("LockService：物品锁超过背包上限时按上限收敛", () => {
  const amounts = { item: 0 };
  const { gained } = installItemEnvironment(amounts, 99);

  LockService.setItemLocks({
    "item:1": { lockEnabled: true, lockValue: 500 },
  });

  assert.deepEqual(gained, [["item", 99]]);
  assert.equal(amounts.item, 99);
  assert.equal(LockService.applyItemLocks(), false, "不会每秒重复写 500");
});

test("LockService：已有数量超过背包上限时锁定不会扣掉物品", () => {
  const amounts = { item: 500 };
  const { gained } = installItemEnvironment(amounts, 99);

  // 勾选锁定会把当前数量存成 lockValue：500 已经超过上限，应保持现状。
  LockService.setItemLocks({
    "item:1": { lockEnabled: true, lockValue: 500 },
  });

  assert.deepEqual(gained, []);
  assert.equal(amounts.item, 500);
  assert.equal(LockService.applyItemLocks(), false);

  // 把锁定值调得更高同样不能反向扣数量。
  LockService.setItemLocks({
    "item:1": { lockEnabled: true, lockValue: 600 },
  });

  assert.deepEqual(gained, []);
  assert.equal(amounts.item, 500);

  // 明确降低锁定值时才允许减少。
  LockService.setItemLocks({
    "item:1": { lockEnabled: true, lockValue: 40 },
  });

  assert.deepEqual(gained, [["item", -460]]);
  assert.equal(amounts.item, 40);
});

test("LockService：按单个物品应用锁 / 游戏数据缺失时安全返回", () => {
  const amounts = { item: 0, weapon: 0 };
  const { gained } = installItemEnvironment(amounts);

  LockService.setItemLocks({
    "item:1": { lockEnabled: true, lockValue: 3 },
    "weapon:1": { lockEnabled: true, lockValue: 4 },
  });

  // setItemLocks 已经应用过一次，先把数量改回 0 再验证单条应用
  amounts.item = 0;
  gained.length = 0;
  assert.equal(LockService.applyItemLock("item", 1), true);
  assert.deepEqual(gained, [["item", 3]]);

  gained.length = 0;
  assert.equal(LockService.applyItemLock("armor", 99), false);
  assert.deepEqual(gained, []);

  delete globalThis.$gameParty;
  assert.equal(LockService.applyItemLocks(), false);
  assert.equal(LockService.applyItemLock("item", 1), false);
});

test("LockService：物品数据库缺失 / 损坏时跳过", () => {
  const amounts = { item: 0 };
  installItemEnvironment(amounts);
  globalThis.$dataItems = [null, null];

  LockService.setItemLocks({
    "item:1": { lockEnabled: true, lockValue: 3 },
    "item:2": { lockEnabled: true, lockValue: 4 },
  });

  assert.equal(amounts.item, 0);

  globalThis.$dataItems = null;
  assert.equal(LockService.applyItemLocks(), false);
});

test("LockService：物品锁也计入 hasAnyLock / 定时器", () => {
  timers.clear();
  cleared.length = 0;

  LockService.setSwitchLocks({});
  LockService.setVariableLocks({});
  LockService.setItemLocks({
    "item:1": { lockEnabled: true, lockValue: 1 },
  });

  assert.equal(LockService.hasAnyLock(), true);
  assert.equal(LockService.hasItemLocks(), true);
  assert.equal(timers.size, 1);

  LockService.setItemLocks({});
  assert.equal(LockService.hasAnyLock(), false);
  assert.equal(LockService.hasItemLocks(), false);
  assert.equal(timers.size, 0);
});

test("LockService：applyAllLocks 同时应用开关 / 变量 / 物品", () => {
  const calls = [];
  globalThis.$gameSwitches = {
    value: () => false,
    setValue: (id) => calls.push(`s${id}`),
  };
  globalThis.$gameVariables = {
    value: () => 0,
    setValue: (id) => calls.push(`v${id}`),
  };
  const amounts = { item: 0 };
  installItemEnvironment(amounts);

  LockService.setSwitchLocks({
    1: { lockEnabled: true, lockValue: true },
  });
  LockService.setVariableLocks({
    2: { lockEnabled: true, lockValue: 5 },
  });
  LockService.setItemLocks({
    "item:1": { lockEnabled: true, lockValue: 2 },
  });

  calls.length = 0;
  LockService.applyAllLocks();

  assert.deepEqual(calls, ["s1", "v2"]);
  assert.equal(amounts.item, 2);
});

test("LockService：金币锁定写入当前 / 目标值，并参与定时器调度", () => {
  globalThis.$gameParty = { _gold: 10 };

  LockService.setGoldLock({ lockEnabled: true, lockValue: 500.8 });

  assert.deepEqual(LockService.getGoldLock(), {
    lockEnabled: true,
    lockValue: 500,
  });
  assert.equal(globalThis.$gameParty._gold, 500);
  assert.equal(LockService.hasAnyLock(), true);
  assert.equal(timers.size, 1);

  globalThis.$gameParty._gold = 20;
  assert.equal(LockService.applyGoldLock(), true);
  assert.equal(globalThis.$gameParty._gold, 500);
  assert.equal(LockService.applyGoldLock(), false);

  LockService.setGoldLock({ lockEnabled: false, lockValue: 1 });
  assert.equal(LockService.getGoldLock(), null);
  assert.equal(LockService.hasAnyLock(), false);
  assert.equal(timers.size, 0);

  // 非法目标不会写入
  LockService.setGoldLock({ lockEnabled: true, lockValue: -1 });
  assert.equal(LockService.getGoldLock(), null);
});

test("LockService：没有 $gameParty 时金币锁定安全返回", () => {
  delete globalThis.$gameParty;
  LockService.setGoldLock({ lockEnabled: true, lockValue: 99 });
  assert.equal(LockService.applyGoldLock(), false);
});

test("LockService：角色状态锁定添加缺失状态并参与定时器", () => {
  const added = [];
  const actor = {
    state: 0,
    isStateAffected(id) {
      return this.state === id;
    },
    addState(id) {
      this.state = id;
      added.push(id);
    },
  };
  globalThis.$gameActors = { actor: () => actor };

  const locks = LockService.setActorStateLocks({
    "2:5": true,
    "0:5": true,
    "2:0": true,
    bad: true,
  });

  assert.deepEqual(locks, { "2:5": true });
  assert.equal(LockService.hasActorStateLock(2, 5), true);
  assert.equal(LockService.hasActorStateLock(2, 6), false);
  assert.equal(LockService.hasAnyLock(), true);
  assert.equal(timers.size, 1);
  assert.deepEqual(added, [5]);

  assert.equal(LockService.applyActorStateLocks(), false);

  actor.state = 0;
  assert.equal(LockService.applyActorStateLocks(), true);
  assert.deepEqual(added, [5, 5]);

  assert.equal(LockService.toggleActorStateLock(2, 5), false);
  assert.deepEqual(LockService.getActorStateLocks(), {});
  assert.equal(LockService.hasAnyLock(), false);

  assert.equal(LockService.toggleActorStateLock(2, 5), true);
  assert.deepEqual(LockService.getActorStateLocks(), { "2:5": true });

  delete globalThis.$gameActors;
  assert.equal(LockService.applyActorStateLocks(), false);

  globalThis.$gameActors = { actor: () => null };
  LockService.setActorStateLocks({ "3:4": true });
  assert.equal(LockService.applyActorStateLocks(), false);

  globalThis.$gameActors = { actor: () => ({}) };
  assert.equal(LockService.applyActorStateLocks(), false);

  assert.equal(LockService.toggleActorStateLock(0, 1), false);
  assert.equal(LockService.toggleActorStateLock(1, 0), false);
  delete globalThis.$gameActors;
});

test("LockService：装备槽锁定读取当前装备并在被改动后写回", () => {
  const weapon = { id: 5, wtypeId: 1, name: "Sword" };
  const equips = [weapon, null];
  const forced = [];
  const actor = {
    equips: () => equips,
    forceChangeEquip(slotId, item) {
      forced.push([slotId, item]);
      equips[slotId] = item;
    },
  };

  globalThis.$gameActors = { actor: () => actor };
  globalThis.$dataWeapons = [null, null, null, null, null, weapon];
  globalThis.$dataArmors = [];

  assert.equal(LockService.hasAnyLock(), false);
  assert.equal(LockService.toggleEquipmentLock(2, 0), true);
  assert.deepEqual(LockService.getEquipmentLocks(), {
    "2:0": { kind: "weapon", id: 5 },
  });
  assert.equal(LockService.hasEquipmentLock(2, 0), true);
  assert.equal(LockService.hasAnyLock(), true);
  assert.equal(LockService.applyEquipmentLocks(), false);

  equips[0] = { id: 9, wtypeId: 1, name: "Other" };
  assert.equal(LockService.applyEquipmentLocks(), true);
  assert.deepEqual(forced, [[0, weapon]]);

  assert.equal(LockService.toggleEquipmentLock(2, 0), false);
  assert.deepEqual(LockService.getEquipmentLocks(), {});

  // 非法槽位 / 不存在的角色不会写入
  assert.equal(LockService.toggleEquipmentLock(0, 0), false);
  assert.equal(LockService.toggleEquipmentLock(2, -1), false);
  globalThis.$gameActors = { actor: () => null };
  assert.equal(LockService.toggleEquipmentLock(3, 0), false);

  delete globalThis.$gameActors;
  delete globalThis.$dataWeapons;
});

test("LockService：清洗无效装备 / 状态 / 金币条目与写入异常", () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  const equipment = LockService.setEquipmentLocks({
    "1:0": { kind: "weapon", id: 3.9 },
    "1:1": { kind: "none", id: 5 },
    "1:2": { kind: "unknown", id: -1 },
    "0:1": { kind: "weapon", id: 1 },
    "1:-1": { kind: "weapon", id: 1 },
    bad: { kind: "weapon", id: 1 },
    "1:3": null,
  });
  assert.deepEqual(equipment, {
    "1:0": { kind: "weapon", id: 3 },
    "1:1": { kind: "none", id: 0 },
    "1:2": { kind: "none", id: 0 },
  });
  assert.deepEqual(LockService.setEquipmentLocks([]), {});

  const states = LockService.setActorStateLocks({
    "1:2": true,
    "0:1": true,
    "1:0": true,
    "x:y": true,
    "1:3": false,
  });
  assert.deepEqual(states, { "1:2": true });
  assert.deepEqual(LockService.setActorStateLocks("bad"), {});

  assert.deepEqual(
    LockService.setGoldLock({ lockEnabled: true, lockValue: 5.9 }),
    { lockEnabled: true, lockValue: 5 },
  );
  assert.equal(
    LockService.setGoldLock({ lockEnabled: true, lockValue: -1 }),
    null,
  );
  assert.equal(
    LockService.setGoldLock({ lockEnabled: true, lockValue: "bad" }),
    null,
  );
  assert.equal(LockService.setGoldLock(null), null);

  const originals = {
    actorState: LockService.actorStateStorage.setItem,
    equipment: LockService.equipmentStorage.setItem,
    gold: LockService.goldStorage.setItem,
  };

  try {
    const thrower = () => {
      throw new Error("disk full");
    };
    LockService.actorStateStorage.setItem = thrower;
    LockService.equipmentStorage.setItem = thrower;
    LockService.goldStorage.setItem = thrower;

    assert.doesNotThrow(() => LockService.setActorStateLocks({ "1:1": true }));
    assert.doesNotThrow(() =>
      LockService.setEquipmentLocks({ "1:0": { kind: "weapon", id: 1 } }),
    );
    assert.doesNotThrow(() =>
      LockService.setGoldLock({ lockEnabled: true, lockValue: 9 }),
    );
  } finally {
    LockService.actorStateStorage.setItem = originals.actorState;
    LockService.equipmentStorage.setItem = originals.equipment;
    LockService.goldStorage.setItem = originals.gold;
    console.warn = originalWarn;
  }

  assert.ok(
    warnings.some((entry) =>
      String(entry[0]).includes("写入角色状态锁定设置失败"),
    ),
  );
  assert.ok(
    warnings.some((entry) => String(entry[0]).includes("写入装备锁定设置失败")),
  );
  assert.ok(
    warnings.some((entry) => String(entry[0]).includes("写入金币锁定设置失败")),
  );
});

test("LockService：装备锁辅助方法与角色装备读取", () => {
  assert.equal(LockService.hasEquipmentLock(0, 0), false);
  assert.equal(LockService.getEquipmentLock("bad", -1), null);
  assert.equal(LockService.toggleEquipmentLock(0, 0), false);

  const equipment = LockService.setEquipmentLocks({
    "1:0": { kind: "weapon", id: 1 },
  });
  assert.equal(equipment["1:0"].kind, "weapon");
  assert.equal(LockService.hasEquipmentLock(1, 0), true);
  assert.deepEqual(LockService.getEquipmentLock(1, 0), {
    kind: "weapon",
    id: 1,
  });

  // 当前没有角色数据时无法新增装备锁
  assert.equal(LockService.toggleEquipmentLock(1, 1), false);

  delete globalThis.$gameActors;
  assert.equal(LockService.readActorEquipment(1, 0), null);

  globalThis.$gameActors = {};
  assert.equal(LockService.readActorEquipment(1, 0), null);

  globalThis.$gameActors = {
    actor() {
      throw new Error("actor failed");
    },
  };
  assert.equal(LockService.readActorEquipment(1, 0), null);

  globalThis.$gameActors = { actor: () => ({}) };
  assert.equal(LockService.readActorEquipment(1, 0), null);

  globalThis.$gameActors = { actor: () => ({ equips: () => [null] }) };
  assert.deepEqual(LockService.readActorEquipment(1, 0), {
    kind: "none",
    id: 0,
  });

  globalThis.$gameActors = {
    actor: () => ({
      equips: () => [{ wtypeId: 1, id: 5 }, { id: 7 }],
    }),
  };
  assert.deepEqual(LockService.readActorEquipment(1, 0), {
    kind: "weapon",
    id: 5,
  });
  assert.deepEqual(LockService.readActorEquipment(1, 1), {
    kind: "armor",
    id: 7,
  });

  // 通过 toggle 移除已有锁
  assert.equal(LockService.toggleEquipmentLock(1, 0), false);
  assert.equal(LockService.hasEquipmentLock(1, 0), false);

  // 通过 toggle 添加当前装备锁
  globalThis.$gameActors = {
    actor: () => ({
      equips: () => [{ wtypeId: 1, id: 5 }],
    }),
  };
  assert.equal(LockService.toggleEquipmentLock(1, 0), true);
  assert.deepEqual(LockService.getEquipmentLock(1, 0), {
    kind: "weapon",
    id: 5,
  });
});

test("LockService：应用状态 / 装备锁并容忍异常与缺失数据", () => {
  LockService.setActorStateLocks({ "1:2": true, "1:3": true });
  LockService.setEquipmentLocks({
    "1:0": { kind: "weapon", id: 1 },
    "1:1": { kind: "armor", id: 2 },
    "1:2": { kind: "none", id: 0 },
  });

  delete globalThis.$gameActors;
  assert.equal(LockService.applyActorStateLocks(), false);
  assert.equal(LockService.applyEquipmentLocks(), false);

  globalThis.$gameActors = {};
  assert.equal(LockService.applyActorStateLocks(), false);
  assert.equal(LockService.applyEquipmentLocks(), false);

  globalThis.$gameActors = { actor: () => null };
  assert.equal(LockService.applyActorStateLocks(), false);
  assert.equal(LockService.applyEquipmentLocks(), false);

  const added = [];
  let affected = false;
  globalThis.$gameActors = {
    actor: () => ({
      isStateAffected: () => affected,
      addState: (id) => {
        added.push(id);
        affected = true;
      },
    }),
  };
  assert.equal(LockService.applyActorStateLocks(), true);
  assert.equal(added.length, 1);
  assert.equal(LockService.applyActorStateLocks(), false);

  globalThis.$gameActors = {
    actor() {
      throw new Error("actor broken");
    },
  };
  assert.equal(LockService.applyActorStateLocks(), false);

  // 没有 equips / forceChangeEquip 方法时跳过
  globalThis.$gameActors = { actor: () => ({ equips: () => [] }) };
  assert.equal(LockService.applyEquipmentLocks(), false);

  globalThis.$gameActors = {
    actor: () => ({
      equips() {
        throw new Error("equips failed");
      },
    }),
  };
  assert.equal(LockService.applyEquipmentLocks(), false);

  const changes = [];
  const equips = [
    { id: 9, wtypeId: 1 },
    { id: 8, wtypeId: 1 },
    { id: 7, wtypeId: 1 },
  ];
  globalThis.$dataWeapons = [null, { id: 1, wtypeId: 1 }];
  globalThis.$dataArmors = [null, null, { id: 2 }];
  globalThis.$gameActors = {
    actor: () => ({
      equips: () => equips,
      forceChangeEquip: (slot, item) => {
        changes.push([slot, item]);
        equips[slot] = item;
      },
    }),
  };

  assert.equal(LockService.applyEquipmentLocks(), true);
  assert.equal(changes.length, 3);
  assert.deepEqual(changes[0], [0, { id: 1, wtypeId: 1 }]);
  assert.deepEqual(changes[1], [1, { id: 2 }]);
  assert.deepEqual(changes[2], [2, null]);
  assert.equal(LockService.applyEquipmentLocks(), false);

  // 缺少目标物品数据时仍会清空对应槽位
  LockService.setEquipmentLocks({
    "1:0": { kind: "weapon", id: 99 },
    "1:1": { kind: "armor", id: 99 },
  });
  globalThis.$dataWeapons = [];
  globalThis.$dataArmors = undefined;
  const cleared = [];
  globalThis.$gameActors = {
    actor: () => ({
      equips: () => [{ id: 1, wtypeId: 1 }, { id: 1 }],
      forceChangeEquip: (slot, item) => cleared.push([slot, item]),
    }),
  };
  assert.equal(LockService.applyEquipmentLocks(), true);
  assert.deepEqual(cleared, [
    [0, null],
    [1, null],
  ]);
});

test("LockService：金币 / 物品应用异常与无效锁定项", () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  try {
    LockService.setGoldLock({ lockEnabled: true, lockValue: 50 });

    delete globalThis.$gameParty;
    assert.equal(LockService.applyGoldLock(), false);

    globalThis.$gameParty = { _gold: 50 };
    assert.equal(LockService.applyGoldLock(), false);

    globalThis.$gameParty = { _gold: 10 };
    assert.equal(LockService.applyGoldLock(), true);
    assert.equal(globalThis.$gameParty._gold, 50);

    globalThis.$gameParty = {};
    Object.defineProperty(globalThis.$gameParty, "_gold", {
      configurable: true,
      get: () => 10,
      set() {
        throw new Error("gold readonly");
      },
    });
    assert.equal(LockService.applyGoldLock(), false);

    const item1 = { id: 1, kind: "item" };
    const item3 = { id: 3, kind: "item" };
    globalThis.$dataItems = [null, item1, null, item3];
    globalThis.$dataWeapons = [];
    globalThis.$dataArmors = [];
    globalThis.$gameParty = {
      numItems(item) {
        return item === item1 ? "bad" : 0;
      },
      maxItems: () => 5,
      gainItem() {
        throw new Error("gain failed");
      },
    };

    LockService.itemLocks = {
      bad: { lockEnabled: true, lockValue: 2 },
      "item:1": { lockEnabled: true, lockValue: 2 },
      "item:2": { lockEnabled: true, lockValue: 2 },
      "item:3": { lockEnabled: true, lockValue: 2 },
      "item:4": { lockEnabled: false, lockValue: 2 },
    };

    assert.equal(LockService.applyItemLocks(), false);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("应用物品锁定失败")),
    );

    // gainItem 缺失时直接返回 false
    delete globalThis.$gameParty.gainItem;
    assert.equal(LockService.applyItemLocks(), false);
  } finally {
    console.warn = originalWarn;
  }
});
