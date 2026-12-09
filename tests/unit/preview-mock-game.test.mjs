import test from "node:test";
import assert from "node:assert/strict";

import { createMockGame, installMockGame } from "../../preview/mock-game.js";

test("createMockGame：数据库列表 id 连续且覆盖类型筛选需要的字段", () => {
  const game = createMockGame();

  for (const key of [
    "$dataItems",
    "$dataWeapons",
    "$dataArmors",
    "$dataSkills",
    "$dataStates",
    "$dataClasses",
    "$dataActors",
    "$dataEnemies",
    "$dataTroops",
    "$dataCommonEvents",
    "$dataTilesets",
    "$dataMapInfos",
  ]) {
    const list = game[key];

    assert.ok(Array.isArray(list), key);
    assert.equal(list[0], null, `${key}[0] 应为空`);
    list.slice(1).forEach((entry, index) => {
      assert.equal(entry.id, index + 1, `${key} 的 id 应连续`);
      assert.equal(typeof entry.name, "string");
    });
  }

  assert.deepEqual(
    new Set(game.$dataItems.slice(1).map((item) => item.itypeId)),
    new Set([1, 2, 3, 4]),
  );
  assert.ok(game.$dataWeapons.slice(1).every((item) => item.wtypeId > 0));
  assert.ok(game.$dataArmors.slice(1).some((item) => item.etypeId === 5));
});

test("createMockGame：地图 / 系统 / 变量开关数据可直接渲染", () => {
  const game = createMockGame();

  assert.equal(game.$gameMap.mapId(), 1);
  assert.equal(game.$gameMap.width(), 20);
  assert.equal(game.$gameMap.height(), 15);
  assert.equal(game.$gameMap.isPassable(1, 1), true);
  assert.equal(game.$gameMap.isPassable(0, 0), false);
  assert.equal(game.$gameMap.eventIdXy(4, 5), 1);
  assert.equal(game.$gameMap.events().length, 5);

  game.$gameSwitches.setValue(2, true);
  assert.equal(game.$gameSwitches.value(2), true);
  game.$gameVariables.setValue(3, "abc");
  assert.equal(game.$gameVariables.value(3), "abc");

  assert.equal(game.$gameSystem.saveCount(), 7);
  assert.equal(game.$gameSystem.playtimeText(), "02:16:40");
  assert.ok(game.$gameScreen.picture(1));
  assert.equal(game.$gameTimer.seconds(), 62);
});

test("MockGameActor：角色编辑面板需要的方法与字段", () => {
  const game = createMockGame();
  const actor = game.$gameActors.actor(1);

  assert.equal(actor.actorId(), 1);
  assert.equal(actor.name(), "亚伦");
  assert.equal(actor.classId(), 1);
  assert.equal(actor.currentClass().name, "战士");
  assert.equal(actor.level, 8);
  assert.ok(actor.param(2) > 0);
  assert.ok(actor.mhp > actor.hp);

  actor.setName("新名字");
  actor.setNickname("昵称");
  actor.setProfile("简介");
  assert.equal(actor.name(), "新名字");
  assert.equal(actor.nickname(), "昵称");
  assert.equal(actor.profile(), "简介");

  actor.changeLevel(12);
  assert.equal(actor.level, 12);
  actor.changeExp(3456);
  assert.equal(actor.currentExp(), 3456);

  actor.addState(2);
  assert.equal(actor.isStateAffected(2), true);
  assert.ok(actor.states().some((state) => state.id === 2));
  actor.removeState(2);
  assert.equal(actor.isStateAffected(2), false);

  actor.learnSkill(8);
  assert.ok(actor.hasSkill(8));
  actor.forgetSkill(8);
  assert.equal(actor.hasSkill(8), false);

  const weapon = game.$dataWeapons[2];
  actor.forceChangeEquip(0, weapon);
  assert.equal(actor.equips()[0].id, 2);
  assert.equal(actor.canEquip(weapon), true);

  actor.setHp(12);
  actor.gainHp(8);
  assert.equal(actor.hp, 20);
  actor.setMp("30");
  actor.setTp(70);
  assert.equal(actor.mp, 30);
  assert.equal(actor.tp, 70);
});

test("MockGameParty：队伍 / 金币 / 物品数量与排序", () => {
  const game = createMockGame();
  const party = game.$gameParty;

  assert.equal(party.members().length, 4);
  assert.equal(party.maxBattleMembers(), 4);
  assert.equal(party.battleMembers().length, 4);
  assert.equal(party.gold(), 12450);
  party.gainGold(550);
  assert.equal(party.gold(), 13000);
  party.loseGold(1000);
  assert.equal(party.gold(), 12000);

  const item = game.$dataItems[1];
  const before = party.numItems(item);
  party.gainItem(item, 3);
  assert.equal(party.numItems(item), before + 3);
  party.gainItem(item, -999);
  assert.equal(party.numItems(item), 0);

  const order = party._actors.slice();
  party.swapOrder(0, 1);
  assert.deepEqual(party._actors, [order[1], order[0], ...order.slice(2)]);
  assert.equal(party.swapOrder(-1, 9), false);

  party.removeActor(4);
  assert.equal(party.members().length, 3);
  party.addActor(4);
  assert.equal(party.members().length, 4);
});

test("ImageManager：没有 document 时返回 null，不抛错", () => {
  const game = createMockGame();

  assert.equal(game.ImageManager.loadFace("Actor1"), null);
  assert.equal(game.ImageManager.loadPicture("Town"), null);
  assert.equal(game.ImageManager.loadSystem("IconSet"), null);
  assert.equal(game.ImageManager.loadTileset("Preview"), null);
});

test("installMockGame：挂载全局并能在清理时还原", () => {
  const target = { Utils: undefined };

  const restore = installMockGame(target);

  assert.equal(target.Utils.RPGMAKER_NAME, "MZ");
  assert.ok(target.$dataItems.length > 1);
  assert.ok(target.$gameParty.members().length > 0);
  assert.equal(typeof target.Game_Actor, "function");

  restore();

  assert.equal(target.Utils, undefined);
  assert.equal(Object.hasOwn(target, "$dataItems"), false);
  assert.equal(Object.hasOwn(target, "$gameParty"), false);

  // 目标为空时安全返回
  assert.equal(typeof installMockGame(null), "function");
});
