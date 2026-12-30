import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  buildSnapshot,
  compareSnapshots,
  deleteSnapshot,
  didSnapshotReadFail,
  isSnapshotAvailable,
  readSnapshots,
  saveSnapshot,
  updateSnapshotSummary,
  writeSnapshots,
} from "../../cheat-engine/www/cheat/js/snapshot/SnapshotService.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

const GLOBALS = [
  "$dataSystem",
  "$gameVariables",
  "$gameSwitches",
  "$dataActors",
  "$gameActors",
  "$dataClasses",
  "$dataSkills",
  "$dataStates",
  "$dataItems",
  "$dataWeapons",
  "$dataArmors",
  "$gameParty",
  "$gameMap",
  "$dataMap",
  "$dataMapInfos",
  "$gameSystem",
  "$gameSelfSwitches",
  "$gamePlayer",
  "$gameScreen",
  "$gameTimer",
  "$gameMyPlugin",
  "$gameTroop",
  "$dataEnemies",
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
    _nickname: "Brave",
    _buffs: [0, 0, 0, 0, 0, 0, 0, 0],
    _buffTurns: [0, 0, 0, 0, 0, 0, 0, 0],
    _faceName: "Actor1",
    _faceIndex: 0,
    _characterName: "Actor1",
    _characterIndex: 1,
    _battlerName: "HeroBattler",
    _pluginFlag: "actor",
    _skills: [10],
    _states: [1],
    name: () => "Hero",
    param: (index) => [100, 20, 10, 5, 4, 3, 2, 1][index],
    equips: () => [{ name: "Sword" }, null],
    equipSlots: () => [1, 2],
    ...overrides,
  };
}

function makeEvent(overrides = {}) {
  return {
    eventId: () => 1,
    _pageIndex: 0,
    x: () => 5,
    y: () => 6,
    _direction: 2,
    _erased: false,
    _tileId: 0,
    _characterName: "Actor1",
    _characterIndex: 0,
    _through: false,
    _transparent: false,
    _opacity: 255,
    _pluginFlag: "event",
    ...overrides,
  };
}

function makeEnemy(overrides = {}) {
  return {
    enemyId: () => 1,
    hp: 100,
    mp: 20,
    tp: 0,
    _states: [1],
    _buffs: [0, 0, 0, 0, 0, 0, 0, 0],
    _buffTurns: [0, 0, 0, 0, 0, 0, 0, 0],
    _hidden: false,
    _pluginFlag: "enemy",
    param: (index) => [200, 30, 20, 10, 8, 6, 4, 2][index],
    ...overrides,
  };
}

function installGame() {
  globalThis.$dataSystem = {
    variables: ["", "Quest", "Count"],
    switches: ["", "Door"],
    equipTypes: [null, "Weapon", "Shield", "Head"],
    currencyUnit: "G",
  };
  globalThis.$gameVariables = {
    value: (id) => (id === 1 ? 3 : 0),
  };
  globalThis.$gameSwitches = {
    value: (id) => id === 1,
  };
  globalThis.$dataActors = [null, { id: 1, name: "Hero" }];
  globalThis.$dataClasses = [null, { id: 1, name: "Warrior" }];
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
  globalThis.$dataEnemies = [null, { id: 1, name: "Slime" }];
  globalThis.$gameParty = {
    _gold: 120,
    _steps: 42,
    _actors: [1],
    inBattle: () => true,
    numItems(item) {
      return item.id === 1 && item === globalThis.$dataItems[1] ? 2 : 0;
    },
  };
  globalThis.$gameMap = {
    mapId: () => 2,
    events: () => [makeEvent()],
    _vehicles: [{ _type: "boat", _mapId: 2, _x: 3, _y: 4 }],
  };
  globalThis.$dataMap = { events: [null, { name: "Chest" }] };
  globalThis.$dataMapInfos = [null, { name: "Town" }, { name: "Cave" }];
  globalThis.$gameSystem = {
    _frames: 600,
    _battleCount: 3,
    _winCount: 2,
    _escapeCount: 1,
    _saveCount: 4,
    _saveEnabled: true,
    _menuEnabled: true,
    _encounterEnabled: true,
    _formationEnabled: true,
    _questFlag: "start",
  };
  globalThis.$gameSelfSwitches = {
    _data: { "2,1,A": true },
  };
  globalThis.$gamePlayer = {
    x: () => 5,
    y: () => 6,
    _direction: 2,
    _vehicleType: "",
  };
  globalThis.$gameScreen = {
    _weatherType: 1,
    _weatherPowerTarget: 5,
    _tone: [0, 0, 0, 0],
    _brightness: 255,
    _pictures: [
      {
        _name: "Fog",
        _x: 10,
        _y: 20,
        _scaleX: 1,
        _scaleY: 1,
        _opacity: 255,
        _blendMode: 0,
        _angle: 0,
      },
    ],
  };
  globalThis.$gameTimer = { _working: true, _frames: 120 };
  globalThis.$gameMyPlugin = { quest: "ready" };
  globalThis.$gameTroop = {
    _troopId: 7,
    _inBattle: true,
    members: () => [makeEnemy()],
  };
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

test("buildSnapshot：记录变量 / 开关 / 角色 / 队伍 / 事件 / 画面 / 插件", () => {
  assert.equal(isSnapshotAvailable(), true);

  const snapshot = buildSnapshot("Start");

  assert.equal(snapshot.name, "Start");
  assert.equal(snapshot.description, "");
  assert.equal(snapshot.version, 2);
  assert.equal(snapshot.mapId, 2);
  assert.equal(snapshot.mapName, "Cave");
  assert.equal(snapshot.playtime, 10);
  assert.equal(snapshot.steps, 42);
  assert.equal(snapshot.gold, 120);
  assert.equal(snapshot.currencyUnit, "G");
  assert.deepEqual(snapshot.variables["1"], { name: "Quest", value: 3 });
  assert.deepEqual(snapshot.switches["1"], { name: "Door", value: true });
  assert.deepEqual(snapshot.actors["1"], {
    name: "Hero",
    nickname: "Brave",
    className: "Warrior",
    classId: 1,
    level: 5,
    exp: 100,
    hp: 50,
    mp: 10,
    tp: 0,
    params: [100, 20, 10, 5, 4, 3, 2, 1],
    buffs: [0, 0, 0, 0, 0, 0, 0, 0],
    buffTurns: [0, 0, 0, 0, 0, 0, 0, 0],
    skills: ["Fire"],
    states: ["Poison"],
    equips: ["Sword", ""],
    equipSlots: ["Weapon", "Shield"],
    faceName: "Actor1",
    faceIndex: 0,
    characterName: "Actor1",
    characterIndex: 1,
    battlerName: "HeroBattler",
    plugin: { _pluginFlag: "actor" },
  });
  assert.deepEqual(snapshot.party, [1]);
  assert.deepEqual(snapshot.items, {
    "item:1": { kind: "item", id: 1, name: "Potion", amount: 2 },
  });
  assert.deepEqual(snapshot.selfSwitches["2,1,A"], {
    name: "Chest · A",
    value: true,
  });
  assert.deepEqual(snapshot.mapEvents["1"], {
    name: "Chest",
    page: 1,
    x: 5,
    y: 6,
    direction: 2,
    erased: false,
    image: "Actor1 [0]",
    through: false,
    transparent: false,
    opacity: 255,
    plugin: { _pluginFlag: "event" },
  });
  assert.deepEqual(snapshot.location, {
    player: {
      mapId: 2,
      mapName: "Cave",
      x: 5,
      y: 6,
      direction: 2,
      vehicle: "",
    },
    vehicles: {
      boat: { mapId: 2, mapName: "Cave", x: 3, y: 4 },
    },
  });
  assert.deepEqual(snapshot.screen, {
    timer: { working: true, seconds: 2 },
    weather: { type: 1, power: 5 },
    tone: [0, 0, 0, 0],
    brightness: 255,
    pictures: {
      0: {
        name: "Fog",
        x: 10,
        y: 20,
        scaleX: 1,
        scaleY: 1,
        opacity: 255,
        blendMode: 0,
        angle: 0,
      },
    },
  });
  assert.deepEqual(snapshot.system, {
    battleCount: 3,
    winCount: 2,
    escapeCount: 1,
    saveCount: 4,
    saveEnabled: true,
    menuEnabled: true,
    encounterEnabled: true,
    formationEnabled: true,
  });
  assert.deepEqual(snapshot.battle, { inBattle: true, troopId: 7 });
  assert.deepEqual(snapshot.enemies["0"], {
    name: "Slime",
    enemyId: 1,
    hp: 100,
    mp: 20,
    tp: 0,
    params: [200, 30, 20, 10, 8, 6, 4, 2],
    states: ["Poison"],
    buffs: [0, 0, 0, 0, 0, 0, 0, 0],
    buffTurns: [0, 0, 0, 0, 0, 0, 0, 0],
    hidden: false,
    plugin: { _pluginFlag: "enemy" },
  });
  assert.deepEqual(snapshot.plugins["$gameSystem._questFlag"], {
    name: "$gameSystem._questFlag",
    value: "start",
  });
  assert.deepEqual(snapshot.plugins["$gameMyPlugin"], {
    name: "$gameMyPlugin",
    value: { quest: "ready" },
  });
});

test("compareSnapshots：变量 / 开关 / 角色 / 队伍 / 事件 / 画面 / 插件的增删改", () => {
  const before = buildSnapshot("Before");

  globalThis.$gameVariables.value = (id) => (id === 1 ? 8 : 5);
  globalThis.$gameSwitches.value = () => false;
  globalThis.$gameActors.actor = () =>
    makeActor({
      _level: 6,
      _hp: 10,
      _states: [],
      _nickname: "Veteran",
      _buffs: [0, 1, 0, 0, 0, 0, 0, 0],
      _buffTurns: [0, 3, 0, 0, 0, 0, 0, 0],
      _faceIndex: 2,
      _pluginFlag: "actor2",
    });
  globalThis.$gameParty._gold = 30;
  globalThis.$gameParty._steps = 100;
  globalThis.$gameParty.numItems = (item) =>
    item === globalThis.$dataItems[1]
      ? 0
      : item === globalThis.$dataArmors[1]
        ? 1
        : 0;
  globalThis.$gameSelfSwitches._data = {};
  globalThis.$gamePlayer.x = () => 8;
  globalThis.$gameMap.events = () => [
    makeEvent({ x: () => 9, _pluginFlag: "event2" }),
  ];
  globalThis.$gameScreen._weatherType = 3;
  globalThis.$gameScreen._weatherPowerTarget = 7;
  globalThis.$gameScreen._pictures[0]._x = 30;
  globalThis.$gameTimer._frames = 300;
  globalThis.$gameSystem._battleCount = 4;
  globalThis.$gameSystem._saveEnabled = false;
  globalThis.$gameSystem._questFlag = "done";
  globalThis.$gameTroop.members = () => [
    makeEnemy({
      hp: 40,
      mp: 5,
      tp: 10,
      _states: [],
      _buffTurns: [0, 0, 4, 0, 0, 0, 0, 0],
      _hidden: true,
      _pluginFlag: "enemy2",
    }),
  ];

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
    before: t("snapshot.valueOn"),
    after: t("snapshot.valueOff"),
    kind: "changed",
  });
  assert.ok(diff.actors.some((row) => row.key === "actor:1:level"));
  assert.ok(diff.actors.some((row) => row.key === "actor:1:states"));
  assert.ok(diff.actors.some((row) => row.key === "actor:1:nickname"));
  assert.ok(diff.actors.some((row) => row.key === "actor:1:buffs"));
  assert.ok(diff.actors.some((row) => row.key === "actor:1:buffTurns"));
  assert.ok(diff.actors.some((row) => row.key === "actor:1:face"));
  assert.ok(
    diff.actors.some((row) => row.key === "actor:1:plugin:_pluginFlag"),
  );
  assert.ok(diff.enemies.some((row) => row.key === "enemy:0:hp"));
  assert.ok(diff.enemies.some((row) => row.key === "enemy:0:states"));
  assert.ok(diff.enemies.some((row) => row.key === "enemy:0:buffTurns"));
  assert.ok(diff.enemies.some((row) => row.key === "enemy:0:hidden"));
  assert.ok(
    diff.enemies.some((row) => row.key === "enemy:0:plugin:_pluginFlag"),
  );
  assert.ok(diff.party.some((row) => row.key === "party:gold"));
  assert.equal(
    diff.party.find((row) => row.key === "party:gold")?.before,
    "120 G",
  );
  assert.equal(
    diff.party.find((row) => row.key === "party:gold")?.after,
    "30 G",
  );
  assert.ok(diff.party.some((row) => row.key === "party:steps"));
  assert.ok(diff.party.some((row) => row.key === "party:system:battleCount"));
  assert.equal(
    diff.party.find((row) => row.key === "party:system:saveEnabled")?.before,
    t("snapshot.valueOn"),
  );
  assert.equal(
    diff.party.find((row) => row.key === "party:system:saveEnabled")?.after,
    t("snapshot.valueOff"),
  );
  assert.ok(
    diff.events.some((row) => row.key === "2,1,A" && row.kind === "removed"),
  );
  assert.ok(diff.events.some((row) => row.key === "event:1:position"));
  assert.ok(
    diff.events.some((row) => row.key === "event:1:plugin:_pluginFlag"),
  );
  assert.ok(diff.location.some((row) => row.key === "location:position"));
  assert.ok(diff.screen.some((row) => row.key === "screen:timer:seconds"));
  assert.ok(diff.screen.some((row) => row.key === "screen:weather:type"));
  assert.ok(diff.screen.some((row) => row.key === "screen:picture:0:position"));
  assert.ok(diff.plugins.some((row) => row.key === "$gameSystem._questFlag"));
  assert.ok(
    diff.items.some((row) => row.key === "item:1" && row.kind === "removed"),
  );
  assert.ok(
    diff.items.some((row) => row.key === "armor:1" && row.kind === "added"),
  );
  assert.equal(compareSnapshots(after, after).total, 0);
});

test("compareSnapshots：地图不同时跳过地图事件并给出提示", () => {
  const before = buildSnapshot("Before");

  globalThis.$gameMap.mapId = () => 1;
  const after = buildSnapshot("After");
  const diff = compareSnapshots(before, after);

  assert.equal(diff.notes.length, 1);
  assert.equal(
    diff.events.some((row) => row.key.startsWith("event:")),
    false,
  );
});

test("compareSnapshots：不在战斗或不同战斗时跳过敌人并提示", () => {
  const before = buildSnapshot("Before");

  globalThis.$gameParty.inBattle = () => false;
  const outside = buildSnapshot("Outside");
  const outsideDiff = compareSnapshots(before, outside);

  assert.equal(outsideDiff.enemies.length, 0);
  assert.equal(outsideDiff.notes.length, 1);

  globalThis.$gameParty.inBattle = () => true;
  globalThis.$gameTroop._troopId = 8;
  const other = buildSnapshot("Other");
  const otherDiff = compareSnapshots(before, other);

  assert.equal(otherDiff.enemies.length, 0);
  assert.equal(otherDiff.notes.length, 1);
});

test("compareSnapshots：缺少战斗数据时提示未记录", () => {
  const before = buildSnapshot("Before");
  const after = buildSnapshot("After");

  delete after.battle;
  delete after.enemies;

  const diff = compareSnapshots(before, after);

  assert.equal(diff.enemies.length, 0);
  assert.equal(diff.notes.length, 1);
});

test("旧版 v1 快照仍可读取，新增分组缺失时跳过对比", () => {
  const legacy = {
    version: 1,
    id: "legacy",
    name: "Legacy",
    createdAt: 1,
    mapId: 2,
    mapName: "Cave",
    playtime: 10,
    steps: 2,
    gold: 3,
    variables: {},
    switches: {},
    actors: {},
    party: [],
    items: {},
  };

  writeSnapshots([legacy]);

  const [snapshot] = readSnapshots();

  assert.equal(snapshot.version, 1);
  assert.equal(snapshot.selfSwitches, undefined);
  assert.equal(snapshot.location, undefined);
  assert.equal(compareSnapshots(snapshot, snapshot).total, 0);
});

test("compareSnapshots：装备按槽位名称显示", () => {
  const before = buildSnapshot("Before");

  globalThis.$gameActors.actor = () =>
    makeActor({
      equips: () => [{ name: "Axe" }, { name: "Buckler" }],
    });

  const after = buildSnapshot("After");
  const row = compareSnapshots(before, after).actors.find(
    (item) => item.key === "actor:1:equips",
  );

  assert.ok(row);
  assert.equal(row.before, "Weapon: Sword, Shield: —");
  assert.equal(row.after, "Weapon: Axe, Shield: Buckler");
});

test("compareSnapshots：每组最多显示 200 条并统计省略与新增/移除/修改", () => {
  const before = buildSnapshot("Before");
  const after = buildSnapshot("After");

  before.variables = {};
  after.variables = {};

  for (let index = 1; index <= 250; index += 1) {
    before.variables[String(index)] = { name: `V${index}`, value: 0 };
    after.variables[String(index)] = { name: `V${index}`, value: 1 };
  }

  after.switches = { ...after.switches, added: { name: "New", value: true } };
  delete after.switches["1"];

  const diff = compareSnapshots(before, after);

  assert.equal(diff.variables.length, 200);
  assert.equal(diff.omitted.variables, 50);
  assert.equal(diff.total, 252);
  assert.deepEqual(diff.breakdown, {
    added: 1,
    removed: 1,
    changed: 250,
  });
});

test("快照名称与说明可修改，内容与时间保持不变", () => {
  const snapshot = buildSnapshot("One");

  saveSnapshot(snapshot);

  const updated = updateSnapshotSummary(snapshot.id, {
    name: "Before boss",
    description: "Standing at the gate",
  });

  assert.equal(updated.length, 1);
  assert.equal(updated[0].name, "Before boss");
  assert.equal(updated[0].description, "Standing at the gate");
  assert.equal(updated[0].createdAt, snapshot.createdAt);
  assert.deepEqual(updated[0].enemies, snapshot.enemies);

  assert.equal(updateSnapshotSummary("missing", { name: "Nope" }).length, 1);
});

test("读取快照失败时返回空列表并标记失败状态", () => {
  const original = globalThis.localStorage.getItem;

  globalThis.localStorage.getItem = () => {
    throw new Error("broken storage");
  };

  assert.deepEqual(readSnapshots(), []);
  assert.equal(didSnapshotReadFail(), true);

  globalThis.localStorage.getItem = original;
  writeSnapshots([]);

  assert.deepEqual(readSnapshots(), []);
  assert.equal(didSnapshotReadFail(), false);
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
