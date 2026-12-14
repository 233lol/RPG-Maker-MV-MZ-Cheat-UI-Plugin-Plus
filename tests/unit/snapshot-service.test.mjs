import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  buildSnapshot,
  compareSnapshots,
  deleteSnapshot,
  isSnapshotAvailable,
  readSnapshots,
  saveSnapshot,
  writeSnapshots,
} from "../../cheat-engine/www/cheat/js/snapshot/SnapshotService.js";

const GLOBALS = [
  "$dataSystem",
  "$gameVariables",
  "$gameSwitches",
  "$dataActors",
  "$gameActors",
  "$dataSkills",
  "$dataStates",
  "$dataItems",
  "$dataWeapons",
  "$dataArmors",
  "$gameParty",
  "$gameMap",
  "$dataMapInfos",
  "$gameSystem",
];

const originalWindow = globalThis.window;
const originalLocalStorage = globalThis.localStorage;

function makeActor(overrides = {}) {
  return {
    _classId: 1,
    _level: 5,
    _exp: { 1: 100 },
    _hp: 50,
    _mp: 10,
    _tp: 0,
    _skills: [10],
    _states: [1],
    name: () => "Hero",
    param: (index) => [100, 20, 10, 5, 4, 3, 2, 1][index],
    equips: () => [{ name: "Sword" }, null],
    ...overrides,
  };
}

function installGame() {
  globalThis.$dataSystem = {
    variables: ["", "Quest", "Count"],
    switches: ["", "Door"],
  };
  globalThis.$gameVariables = {
    value: (id) => (id === 1 ? 3 : 0),
  };
  globalThis.$gameSwitches = {
    value: (id) => id === 1,
  };
  globalThis.$dataActors = [null, { id: 1, name: "Hero" }];
  globalThis.$gameActors = {
    actor: () => makeActor(),
  };
  globalThis.$dataSkills = [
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
    { name: "Fire" },
  ];
  globalThis.$dataStates = [null, { name: "Poison" }];
  globalThis.$dataItems = [null, { id: 1, name: "Potion" }];
  globalThis.$dataWeapons = [null, { id: 1, name: "Sword" }];
  globalThis.$dataArmors = [null, { id: 1, name: "Shield" }];
  globalThis.$gameParty = {
    _gold: 120,
    _actors: [1],
    numItems(item) {
      return item.id === 1 && item === globalThis.$dataItems[1] ? 2 : 0;
    },
  };
  globalThis.$gameMap = { mapId: () => 2 };
  globalThis.$dataMapInfos = [null, { name: "Town" }, { name: "Cave" }];
  globalThis.$gameSystem = { _frames: 600, _steps: 42 };
}

beforeEach(() => {
  const values = new Map();

  globalThis.window = {};
  globalThis.localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
  installGame();
});

afterEach(() => {
  for (const name of GLOBALS) {
    delete globalThis[name];
  }
  globalThis.window = originalWindow;
  globalThis.localStorage = originalLocalStorage;
});

test("buildSnapshot：记录变量 / 开关 / 角色 / 队伍 / 物品", () => {
  assert.equal(isSnapshotAvailable(), true);

  const snapshot = buildSnapshot("Start");

  assert.equal(snapshot.name, "Start");
  assert.equal(snapshot.mapId, 2);
  assert.equal(snapshot.mapName, "Cave");
  assert.equal(snapshot.playtime, 10);
  assert.equal(snapshot.steps, 42);
  assert.equal(snapshot.gold, 120);
  assert.deepEqual(snapshot.variables["1"], { name: "Quest", value: 3 });
  assert.deepEqual(snapshot.switches["1"], { name: "Door", value: true });
  assert.deepEqual(snapshot.actors["1"], {
    name: "Hero",
    classId: 1,
    level: 5,
    exp: 100,
    hp: 50,
    mp: 10,
    tp: 0,
    params: [100, 20, 10, 5, 4, 3, 2, 1],
    skills: ["Fire"],
    states: ["Poison"],
    equips: ["Sword", ""],
  });
  assert.deepEqual(snapshot.party, [1]);
  assert.deepEqual(snapshot.items, {
    "item:1": { kind: "item", id: 1, name: "Potion", amount: 2 },
  });
});

test("compareSnapshots：变量 / 开关 / 角色 / 队伍 / 物品的增删改", () => {
  const before = buildSnapshot("Before");

  globalThis.$gameVariables.value = (id) => (id === 1 ? 8 : 5);
  globalThis.$gameSwitches.value = () => false;
  globalThis.$gameActors.actor = () =>
    makeActor({ _level: 6, _hp: 10, _states: [] });
  globalThis.$gameParty._gold = 30;
  globalThis.$gameSystem._steps = 100;
  globalThis.$gameParty.numItems = (item) =>
    item === globalThis.$dataItems[1]
      ? 0
      : item === globalThis.$dataArmors[1]
        ? 1
        : 0;

  const after = buildSnapshot("After");
  const diff = compareSnapshots(before, after);

  assert.ok(diff.total > 0);
  assert.deepEqual(
    diff.variables.find((row) => row.key === "1"),
    {
      key: "1",
      label: "#1 Quest",
      before: "3",
      after: "8",
      kind: "changed",
    },
  );
  assert.equal(
    diff.variables.some((row) => row.key === "2"),
    true,
  );
  assert.deepEqual(diff.switches[0], {
    key: "1",
    label: "#1 Door",
    before: "true",
    after: "false",
    kind: "changed",
  });
  assert.ok(diff.actors.some((row) => row.key === "actor:1:level"));
  assert.ok(diff.actors.some((row) => row.key === "actor:1:states"));
  assert.ok(diff.party.some((row) => row.key === "party:gold"));
  assert.ok(diff.party.some((row) => row.key === "party:steps"));
  assert.ok(
    diff.items.some((row) => row.key === "item:1" && row.kind === "removed"),
  );
  assert.ok(
    diff.items.some((row) => row.key === "armor:1" && row.kind === "added"),
  );
  assert.equal(compareSnapshots(after, after).total, 0);
});

test("快照存储：保存 / 读取 / 删除，最多保留 30 份", () => {
  writeSnapshots([]);
  assert.deepEqual(readSnapshots(), []);

  const snapshot = buildSnapshot("One");
  const list = saveSnapshot(snapshot);

  assert.equal(list.length, 1);
  assert.deepEqual(
    readSnapshots().map((item) => item.id),
    [snapshot.id],
  );

  const updated = saveSnapshot({ ...snapshot, name: "Updated" });
  assert.equal(updated.length, 1, "同 ID 覆盖而不是重复插入");
  assert.equal(readSnapshots()[0].name, "Updated");

  for (let index = 0; index < 35; index += 1) {
    saveSnapshot({ ...buildSnapshot(`S${index}`), id: `snap-${index}` });
  }

  assert.equal(readSnapshots().length, 30);
  assert.deepEqual(
    deleteSnapshot("snap-34")
      .map((item) => item.id)
      .includes("snap-34"),
    false,
  );
});
