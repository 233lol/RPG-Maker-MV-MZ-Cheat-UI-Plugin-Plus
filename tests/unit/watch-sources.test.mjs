import test from "node:test";
import assert from "node:assert/strict";

import {
  ACTOR_WATCH_FIELDS,
  SYSTEM_WATCH_FIELDS,
  actorFieldLabel,
  actorWatchName,
  formatSystemPlaytime,
  formatWatchPath,
  gameStatsEnv,
  globalWatchName,
  itemWatchName,
  normalizeActorField,
  normalizeSystemField,
  normalizeWatchPath,
  normalizeWatchType,
  parseGlobalPathText,
  readActorWatchValue,
  readGlobalWatchValue,
  readItemWatchValue,
  readSystemWatchValue,
  systemFieldLabel,
  systemWatchName,
  watchSourceFor,
  watchTypeLabel,
} from "../../cheat-engine/www/cheat/js/watch/WatchSources.js";

function makeGame() {
  const actor = {
    name: () => "Harold",
    level: 10,
    hp: 100,
    mp: 50,
    tp: 25,
    mhp: 200,
    mmp: 100,
    currentExp: () => 123,
    _buffs: [2, -1, 0, 1, 0, 0, 0, 0],
    _buffTurns: [3, 5, 0, 2, 0, 0, 0, 0],
    _classId: 1,
    _exp: { 1: [0, 10, 20] },
    param: (index) => [200, 100, 30, 20, 10, 5, 8, 6][index],
  };

  const game = {
    $dataActors: [null, { name: "Harold" }],
    $dataItems: [null, { name: "Potion" }],
    $dataWeapons: [null, { name: "Sword" }],
    $dataArmors: [null, { name: "Shield" }],
    $gameActors: {
      actor(id) {
        return id === 1 ? actor : null;
      },
    },
    $gameParty: {
      numItems(item) {
        return item && item.name === "Potion" ? 3 : 0;
      },
      _items: { 1: 4 },
      _weapons: { 1: 2 },
      _armors: { 1: 1 },
      _steps: 42,
      _gold: 99,
      members: () => [1, 2],
    },
    $gameSystem: {
      playtime: () => 125,
      _saveCount: 2,
      _battleCount: 3,
      _winCount: 4,
      _escapeCount: 5,
    },
    $gameMap: { mapId: () => 7, displayName: () => "Map" },
    $gamePlayer: { x: 1, y: 2 },
    Graphics: { frameCount: 125 * 60 },
    Utils: { RPGMAKER_NAME: "MV" },
  };

  return { game, actor };
}

test("normalizeWatchType / 字段 / 路径：只接受白名单", () => {
  assert.equal(normalizeWatchType("SWITCH"), "switch");
  assert.equal(normalizeWatchType("actor"), "actor");
  assert.equal(normalizeWatchType("bad"), "");
  assert.equal(normalizeWatchType(null), "");

  assert.equal(normalizeActorField("HP"), "hp");
  assert.equal(normalizeActorField("bad"), "");
  assert.equal(ACTOR_WATCH_FIELDS.includes("hp"), true);

  assert.equal(normalizeSystemField("GOLD"), "gold");
  assert.equal(normalizeSystemField("bad"), "");
  assert.equal(SYSTEM_WATCH_FIELDS.includes("gold"), true);

  assert.deepEqual(normalizeWatchPath(["$gameParty", "_gold"]), [
    "$gameParty",
    "_gold",
  ]);
  assert.deepEqual(normalizeWatchPath(["__proto__"]), []);
  assert.deepEqual(normalizeWatchPath(["a", null]), []);
  assert.deepEqual(normalizeWatchPath("bad"), []);
  assert.deepEqual(
    normalizeWatchPath(Array.from({ length: 40 }, (_, index) => `key${index}`)),
    [],
  );
});

test("parseGlobalPathText / formatWatchPath：点号与方括号写法", () => {
  assert.deepEqual(parseGlobalPathText("$gameParty._gold"), [
    "$gameParty",
    "_gold",
  ]);
  assert.deepEqual(parseGlobalPathText("a.b[0].c"), ["a", "b", "0", "c"]);
  assert.deepEqual(parseGlobalPathText('a["b"].c'), ["a", "b", "c"]);
  assert.deepEqual(parseGlobalPathText("a['b'].c"), ["a", "b", "c"]);
  assert.deepEqual(parseGlobalPathText("  "), []);
  assert.deepEqual(parseGlobalPathText("a.__proto__"), []);
  assert.equal(formatWatchPath(["a", "b", "0"]), "a.b[0]");
});

test("类型 / 字段文案：覆盖全部类型和兜底", () => {
  for (const type of [
    "switch",
    "variable",
    "item",
    "weapon",
    "armor",
    "actor",
    "global",
    "system",
  ]) {
    assert.ok(watchTypeLabel(type).length > 0);
  }

  assert.ok(actorFieldLabel("hp").length > 0);
  for (const field of ["buffmhp", "buffturnsluk"]) {
    assert.ok(ACTOR_WATCH_FIELDS.includes(field));
    assert.equal(normalizeActorField(field), field);
    assert.ok(actorFieldLabel(field).length > 0);
  }
  assert.equal(actorFieldLabel("bad"), "bad");
  assert.ok(systemFieldLabel("gold").length > 0);
  assert.equal(systemFieldLabel("bad"), "bad");
  assert.ok(systemWatchName("gold").length > 0);
  assert.equal(formatSystemPlaytime(125), "00:02:05");
});

test("readActorWatchValue：HP / 经验 / 参数 / 缺少角色", () => {
  const { game, actor } = makeGame();

  assert.equal(readActorWatchValue(game, 1, "hp"), 100);
  assert.equal(readActorWatchValue(game, 1, "mhp"), 200);
  assert.equal(readActorWatchValue(game, 1, "exp"), 123);
  assert.equal(readActorWatchValue(game, 1, "atk"), 30);
  assert.equal(readActorWatchValue(game, 1, "luk"), 6);
  assert.equal(readActorWatchValue(game, 1, "buffmhp"), 2);
  assert.equal(readActorWatchValue(game, 1, "buffatk"), 0);
  assert.equal(readActorWatchValue(game, 1, "buffturnsmhp"), 3);
  assert.equal(readActorWatchValue(game, 1, "buffturnsdef"), 2);
  assert.equal(readActorWatchValue(game, 1, "buffluk"), 0);
  assert.equal(readActorWatchValue(game, 2, "hp"), 0);
  assert.equal(readActorWatchValue(game, 1, "bad"), 0);

  delete actor.currentExp;
  actor.level = 2;
  assert.equal(readActorWatchValue(game, 1, "exp"), 10);
  actor._exp = { 1: 20 };
  assert.equal(readActorWatchValue(game, 1, "exp"), 20);
  actor._exp = { 1: [0, 10, 20] };
  actor.level = 1;
  assert.equal(readActorWatchValue(game, 1, "exp"), 0);

  actor.param = () => {
    throw new Error("boom");
  };
  assert.equal(readActorWatchValue(game, 1, "atk"), 0);

  assert.equal(actorWatchName(game, 1), "Harold");
  assert.equal(actorWatchName(game, 9), "角色属性 9");
});

test("readItemWatchValue / itemWatchName：numItems 优先，缺失时读持有表", () => {
  const { game } = makeGame();

  assert.equal(readItemWatchValue(game, "item", 1), 3);
  assert.equal(readItemWatchValue(game, "item", 99), 0);
  assert.equal(itemWatchName(game, "item", 1), "Potion");
  assert.equal(itemWatchName(game, "item", 99), "道具 99");
  assert.equal(itemWatchName(game, "weapon", 1), "Sword");
  assert.equal(itemWatchName(game, "armor", 1), "Shield");

  const fallback = {
    $dataItems: [null, { name: "Potion" }],
    $dataWeapons: [null, { name: "Sword" }],
    $dataArmors: [null, { name: "Shield" }],
    $gameParty: { _items: { 1: 4 }, _weapons: { 1: 2 }, _armors: { 1: 1 } },
  };

  assert.equal(readItemWatchValue(fallback, "item", 1), 4);
  assert.equal(readItemWatchValue(fallback, "weapon", 1), 2);
  assert.equal(readItemWatchValue(fallback, "armor", 1), 1);

  fallback.$gameParty = null;
  assert.equal(readItemWatchValue(fallback, "item", 1), 0);
});

test("全局路径取值：有效 / 无效 / 空路径", () => {
  const { game } = makeGame();

  assert.equal(readGlobalWatchValue(game, ["$gameParty", "_gold"]), 99);
  assert.equal(
    readGlobalWatchValue(game, ["$gameParty", "missing"]),
    undefined,
  );
  assert.equal(readGlobalWatchValue(game, []), undefined);
  assert.equal(readGlobalWatchValue(null, ["$gameParty"]), undefined);
  assert.equal(globalWatchName(["$gameParty", "_gold"]), "$gameParty._gold");
  assert.equal(formatWatchPath([]), "window");
});

test("WatchSources：异常分支与缺失数据降级", () => {
  const throwingItems = {
    $dataItems: [null, { name: "Potion" }],
    $gameParty: {
      numItems() {
        throw new Error("boom");
      },
    },
  };

  assert.equal(readItemWatchValue(throwingItems, "item", 1), 0);

  const throwingActor = {
    $gameActors: {
      actor() {
        return {
          name() {
            throw new Error("boom");
          },
        };
      },
    },
    $dataActors: [null, { name: "Harold" }],
  };

  assert.equal(actorWatchName(throwingActor, 1), "Harold");

  const throwingData = {
    $gameActors: {
      actor() {
        return {
          name() {
            throw new Error("boom");
          },
        };
      },
    },
  };

  Object.defineProperty(throwingData, "$dataActors", {
    get() {
      throw new Error("boom");
    },
  });

  assert.equal(actorWatchName(throwingData, 1), "角色属性 1");
  assert.equal(
    itemWatchName({ $dataItems: [null, { name: "" }] }, "item", 1),
    "道具 1",
  );
  assert.deepEqual(readSystemWatchValue(null, "gold"), { value: 0 });
});

test("readSystemWatchValue：游戏统计数据与 playtime 文本", () => {
  const { game } = makeGame();

  assert.deepEqual(readSystemWatchValue(game, "playtime"), {
    value: 125,
    text: "00:02:05",
  });
  assert.equal(readSystemWatchValue(game, "gold").value, 99);
  assert.equal(readSystemWatchValue(game, "steps").value, 42);
  assert.equal(readSystemWatchValue(game, "saveCount").value, 2);
  assert.equal(readSystemWatchValue(game, "battleCount").value, 3);
  assert.equal(readSystemWatchValue(game, "winCount").value, 4);
  assert.equal(readSystemWatchValue(game, "escapeCount").value, 5);
  assert.equal(readSystemWatchValue(game, "mapId").value, 7);
  assert.equal(readSystemWatchValue(game, "partySize").value, 2);
  assert.deepEqual(readSystemWatchValue(game, "bad"), { value: undefined });
  assert.ok(gameStatsEnv(game).gameParty);
});

test("watchSourceFor：每种监视类型都能跳回来源面板", () => {
  assert.deepEqual(watchSourceFor({ type: "switch", id: 1 }), {
    panel: "switch-setting-panel",
    props: { initialSwitchId: 1 },
  });
  assert.deepEqual(watchSourceFor({ type: "variable", id: 2 }), {
    panel: "variable-setting-panel",
    props: { initialVariableId: 2 },
  });
  assert.deepEqual(watchSourceFor({ type: "item", id: 3 }), {
    panel: "item-setting-panel",
    props: { initialItemId: 3 },
  });
  assert.deepEqual(watchSourceFor({ type: "weapon", id: 4 }), {
    panel: "weapon-setting-panel",
    props: { initialItemId: 4 },
  });
  assert.deepEqual(watchSourceFor({ type: "armor", id: 5 }), {
    panel: "armor-setting-panel",
    props: { initialItemId: 5 },
  });
  assert.deepEqual(watchSourceFor({ type: "actor", id: 6, field: "hp" }), {
    panel: "health-setting-panel",
    props: { initialActorId: 6, initialStat: "hp" },
  });
  assert.deepEqual(watchSourceFor({ type: "actor", id: 6, field: "level" }), {
    panel: "stats-setting-panel",
    props: { initialActorId: 6, initialStat: "level" },
  });
  assert.deepEqual(watchSourceFor({ type: "global", path: ["a", "b"] }), {
    panel: "global-variable-panel",
    props: { initialPath: ["a", "b"] },
  });
  assert.deepEqual(watchSourceFor({ type: "system", field: "gold" }), {
    panel: "game-system-panel",
    props: { initialField: "gold" },
  });
  assert.equal(watchSourceFor({ type: "bad" }), null);
});
