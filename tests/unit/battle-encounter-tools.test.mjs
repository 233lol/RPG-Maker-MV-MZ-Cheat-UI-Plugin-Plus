import test from "node:test";
import assert from "node:assert/strict";

import {
  battleBlockReason,
  canReinforce,
  findMapBattleEvents,
  findTroopMapEvents,
  isInBattle,
  readEnemyOptions,
  readTroops,
  reinforceEnemy,
  runMapBattleEvent,
  startCustomBattle,
  startTroopBattle,
} from "../../cheat-engine/www/cheat/js/battle/EncounterTools.js";

class Scene_Map {}
class Scene_Battle {}

class Game_Enemy {
  constructor(enemyId, x, y) {
    this.enemyId = enemyId;
    this.x = x;
    this.y = y;
  }
}

function makeGame(overrides = {}) {
  const pushed = [];
  const setup = [];
  const troop = {
    _enemies: [],
    members() {
      return this._enemies;
    },
    makeUniqueNames() {},
  };
  const game = {
    Scene_Map,
    Scene_Battle,
    Game_Enemy,
    SceneManager: {
      _scene: new Scene_Map(),
      push: (scene) => pushed.push(scene),
    },
    BattleManager: {
      _phase: "input",
      setup: (...args) => setup.push(args),
    },
    $gameMap: {
      mapId: () => 1,
      events: () => [],
      isEventRunning: () => false,
    },
    $gamePlayer: {
      isTransferring: () => false,
      makeEncounterCount() {},
    },
    $gameMessage: { isBusy: () => false },
    $gameTroop: troop,
    $dataTroops: [
      null,
      {
        id: 1,
        name: "Slimes",
        members: [
          { enemyId: 1, x: 100, y: 200, hidden: false },
          { enemyId: 1, x: 200, y: 200, hidden: true },
        ],
      },
    ],
    $dataEnemies: [null, { id: 1, name: "Slime" }, { id: 2, name: "Bat" }],
    ...overrides,
  };

  return { game, pushed, setup };
}

test("readTroops / readEnemyOptions：过滤空记录并解析成员", () => {
  const { game } = makeGame();

  assert.deepEqual(readEnemyOptions(game.$dataEnemies), [
    { id: 1, name: "Slime" },
    { id: 2, name: "Bat" },
  ]);

  const troops = readTroops(game.$dataTroops, game.$dataEnemies);
  assert.equal(troops.length, 1);
  assert.equal(troops[0].name, "Slimes");
  assert.deepEqual(troops[0].members[0], {
    enemyId: 1,
    name: "Slime",
    hidden: false,
    x: 100,
    y: 200,
  });
  assert.equal(troops[0].members[1].hidden, true);
  assert.deepEqual(readTroops(null), []);
});

test("battleBlockReason / isInBattle：场景与输入状态检查", () => {
  const { game } = makeGame();
  assert.equal(battleBlockReason(null), "no-game");
  assert.equal(battleBlockReason(game), "");
  assert.equal(isInBattle(game), false);

  game.SceneManager._scene = new Scene_Battle();
  assert.equal(isInBattle(game), true);
  assert.equal(battleBlockReason(game), "in-battle");

  game.SceneManager._scene = {};
  assert.equal(battleBlockReason(game), "not-map");

  const running = makeGame().game;
  running.$gameMap.isEventRunning = () => true;
  assert.equal(battleBlockReason(running), "event-running");

  const message = makeGame().game;
  message.$gameMessage.isBusy = () => true;
  assert.equal(battleBlockReason(message), "message");

  const transferring = makeGame().game;
  transferring.$gamePlayer.isTransferring = () => true;
  assert.equal(battleBlockReason(transferring), "transferring");
});

test("findMapBattleEvents：实时事件 / 数据库页面回退", () => {
  const live = {
    _eventId: 3,
    _pageIndex: 0,
    page: () => ({ list: [{ code: 301, parameters: [1, true, false] }] }),
  };
  const { game } = makeGame({
    $gameMap: {
      mapId: () => 1,
      events: () => [live],
      isEventRunning: () => false,
    },
    $dataMap: {
      events: {
        3: { id: 3, name: "Boss", pages: [{ list: [] }] },
      },
    },
  });

  assert.deepEqual(findMapBattleEvents(game), [
    { eventId: 3, name: "Boss", troopId: 1, pageIndex: 0 },
  ]);
  assert.deepEqual(findTroopMapEvents(game, 1), findMapBattleEvents(game));
  assert.deepEqual(findTroopMapEvents(game, 2), []);

  const fallback = makeGame({
    $gameMap: { mapId: () => 1 },
    $dataMap: {
      events: {
        4: {
          id: 4,
          name: "Ambush",
          pages: [{ list: [{ code: 301, parameters: [1] }] }],
        },
      },
    },
  }).game;

  assert.deepEqual(findMapBattleEvents(fallback), [
    { eventId: 4, name: "Ambush", troopId: 1, pageIndex: 0 },
  ]);
});

test("startTroopBattle：正常发起 / 阻止 / 非法 ID", () => {
  const { game, pushed, setup } = makeGame();

  assert.deepEqual(startTroopBattle(game, 0), {
    ok: false,
    reason: "invalid-troop",
  });

  assert.deepEqual(startTroopBattle(game, 1), { ok: true, reason: "ok" });
  assert.deepEqual(setup[0], [1, true, false]);
  assert.equal(pushed.length, 1);
  assert.equal(pushed[0], Scene_Battle);

  game.SceneManager._scene = new Scene_Battle();
  assert.deepEqual(startTroopBattle(game, 1), {
    ok: false,
    reason: "in-battle",
  });
});

test("startCustomBattle：注入临时敌群并在失败时清理", () => {
  const { game, setup } = makeGame();

  assert.deepEqual(startCustomBattle(game, []), {
    ok: false,
    reason: "empty-roster",
  });

  const result = startCustomBattle(game, [1, 2]);
  assert.deepEqual(result, { ok: true, reason: "ok" });
  assert.equal(setup[0][0], -1);
  assert.equal(game.$dataTroops[-1].members.length, 2);

  const blocked = makeGame();
  blocked.game.SceneManager._scene = new Scene_Battle();
  const blockedResult = startCustomBattle(blocked.game, [1]);
  assert.deepEqual(blockedResult, { ok: false, reason: "in-battle" });
  assert.equal(blocked.game.$dataTroops[-1], undefined);
});

test("reinforceEnemy：只允许安全阶段并加入新的 Game_Enemy", () => {
  const { game } = makeGame();

  assert.equal(canReinforce(game), false);
  assert.deepEqual(reinforceEnemy(game, 1), {
    ok: false,
    reason: "not-in-battle",
  });

  game.SceneManager._scene = new Scene_Battle();
  game.BattleManager._phase = "action";
  assert.equal(canReinforce(game), false);
  assert.deepEqual(reinforceEnemy(game, 1), {
    ok: false,
    reason: "unsafe-phase",
  });

  game.BattleManager._phase = "input";
  assert.equal(canReinforce(game), true);
  assert.deepEqual(reinforceEnemy(game, 2), { ok: true, reason: "ok" });
  assert.equal(game.$gameTroop.members().length, 1);
  assert.deepEqual(
    {
      enemyId: game.$gameTroop.members()[0].enemyId,
      x: game.$gameTroop.members()[0].x,
      y: game.$gameTroop.members()[0].y,
    },
    { enemyId: 2, x: 260, y: 300 },
  );
});

test("runMapBattleEvent：运行匹配的原版战斗事件", () => {
  const setup = [];
  const list = [{ code: 301, parameters: [1, true, false] }];
  const live = {
    _eventId: 5,
    page: () => ({ list }),
  };
  const { game } = makeGame({
    $gameMap: {
      mapId: () => 1,
      events: () => [live],
      isEventRunning: () => false,
      _interpreter: {
        isRunning: () => false,
        setup: (...args) => setup.push(args),
      },
    },
    $dataMap: {
      events: {
        5: { id: 5, name: "Boss", pages: [{ list }] },
      },
    },
  });

  assert.deepEqual(runMapBattleEvent(game, 5, 1), { ok: true, reason: "ok" });
  assert.deepEqual(setup[0], [list, 5]);

  assert.deepEqual(runMapBattleEvent(game, 5, 2), {
    ok: false,
    reason: "no-event",
  });
  assert.deepEqual(runMapBattleEvent(game, 99, 1), {
    ok: false,
    reason: "no-event",
  });
});

test("findMapBattleEvents：重复事件 / 擦除 / 页面异常与第二参数", () => {
  const live = {
    _eventId: 3,
    _pageIndex: 0,
    page: () => ({ list: [{ code: 301, parameters: [0, 2] }] }),
  };
  const duplicate = {
    _eventId: 3,
    _pageIndex: 0,
    page: () => ({ list: [{ code: 301, parameters: [2] }] }),
  };
  const erased = { _eventId: 4, _erased: true, page: () => null };
  const pageThrows = {
    _eventId: 5,
    _pageIndex: 1,
    page() {
      throw new Error("page unavailable");
    },
  };
  const { game } = makeGame({
    $gameMap: {
      mapId: () => 1,
      events: () => [null, erased, live, duplicate, pageThrows],
      isEventRunning: () => false,
    },
    $dataMap: {
      events: {
        3: { id: 3, name: "Boss", pages: [] },
        5: { id: 5, name: "Broken", pages: [] },
      },
    },
  });

  assert.deepEqual(findMapBattleEvents(game), [
    { eventId: 3, name: "Boss", troopId: 2, pageIndex: 0 },
  ]);

  const eventListThrows = makeGame({
    $gameMap: {
      mapId: () => 1,
      events() {
        throw new Error("events unavailable");
      },
    },
    $dataMap: {
      events: {
        6: null,
        7: {
          id: 7,
          name: "Fallback",
          pages: [
            { list: [{ code: 999 }] },
            { list: [{ code: 301, parameters: [3] }] },
          ],
        },
      },
    },
  }).game;

  assert.deepEqual(findMapBattleEvents(eventListThrows), [
    { eventId: 7, name: "Fallback", troopId: 3, pageIndex: 1 },
  ]);
  assert.deepEqual(findMapBattleEvents({}), []);
});

test("reinforceEnemy：补战斗精灵 / 状态刷新失败仍保留增援", () => {
  const { game } = makeGame();
  game.SceneManager._scene = new Scene_Battle();
  game.BattleManager._phase = "input";

  const sprites = [];
  const added = [];
  let refreshed = 0;
  game.Sprite_Enemy = class {
    constructor(enemy) {
      this.enemy = enemy;
    }
  };
  game.BattleManager._spriteset = {
    _enemySprites: sprites,
    addChild(sprite) {
      added.push(sprite);
    },
  };
  game.SceneManager._scene.refreshStatus = () => {
    refreshed++;
  };

  assert.deepEqual(reinforceEnemy(game, 1), { ok: true, reason: "ok" });
  assert.equal(sprites.length, 1);
  assert.equal(added.length, 1);
  assert.equal(refreshed, 1);

  delete game.BattleManager._spriteset.addChild;
  assert.deepEqual(reinforceEnemy(game, 2), { ok: true, reason: "ok" });
  assert.equal(sprites.length, 2);

  const failingRefresh = makeGame().game;
  failingRefresh.SceneManager._scene = new Scene_Battle();
  failingRefresh.BattleManager._phase = "input";
  failingRefresh.Sprite_Enemy = class {};
  failingRefresh.BattleManager._spriteset = {
    _enemySprites: [],
    addChild() {
      throw new Error("sprite failed");
    },
  };
  assert.deepEqual(reinforceEnemy(failingRefresh, 1), {
    ok: true,
    reason: "ok",
  });

  const failingTroop = makeGame().game;
  failingTroop.SceneManager._scene = new Scene_Battle();
  failingTroop.BattleManager._phase = "input";
  failingTroop.$gameTroop._enemies.push = () => {
    throw new Error("troop failed");
  };
  assert.deepEqual(reinforceEnemy(failingTroop, 1), {
    ok: false,
    reason: "failed",
  });
});

test("EncounterTools：缺少 BattleManager / 阶段读取异常与页面异常", () => {
  const noManager = makeGame().game;
  delete noManager.BattleManager;
  assert.deepEqual(startTroopBattle(noManager, 1), {
    ok: false,
    reason: "no-battle-manager",
  });

  const badPhase = makeGame().game;
  badPhase.SceneManager._scene = new Scene_Battle();
  Object.defineProperty(badPhase.BattleManager, "_phase", {
    configurable: true,
    get() {
      throw new Error("phase unavailable");
    },
  });
  assert.equal(canReinforce(badPhase), false);

  const livePageThrows = makeGame({
    $gameMap: {
      mapId: () => 1,
      events: () => [
        {
          _eventId: 5,
          page() {
            throw new Error("live page unavailable");
          },
        },
      ],
    },
    $dataMap: {
      events: {
        5: {
          id: 5,
          name: "Boss",
          pages: [{ list: [{ code: 301, parameters: [2] }] }],
        },
      },
    },
  }).game;

  assert.deepEqual(runMapBattleEvent(livePageThrows, 5, 1), {
    ok: false,
    reason: "no-event",
  });
});

test("EncounterTools：引擎对象抛错 / 非法参数时安全降级", () => {
  const throwingScene = {
    SceneManager: {
      get _scene() {
        throw new Error("scene unavailable");
      },
    },
    Scene_Battle: class {},
  };
  assert.equal(isInBattle(throwingScene), false);

  const { game } = makeGame();
  Object.defineProperty(game.SceneManager, "_scene", {
    configurable: true,
    get() {
      throw new Error("scene unavailable");
    },
  });
  assert.equal(battleBlockReason(game), "not-map");

  const eventThrows = makeGame().game;
  Object.defineProperty(eventThrows.$gameMap, "isEventRunning", {
    get() {
      throw new Error("event check failed");
    },
  });
  assert.equal(battleBlockReason(eventThrows), "");

  const messageThrows = makeGame().game;
  Object.defineProperty(messageThrows.$gameMessage, "isBusy", {
    get() {
      throw new Error("message check failed");
    },
  });
  assert.equal(battleBlockReason(messageThrows), "");

  const transferThrows = makeGame().game;
  Object.defineProperty(transferThrows.$gamePlayer, "isTransferring", {
    get() {
      throw new Error("transfer check failed");
    },
  });
  assert.equal(battleBlockReason(transferThrows), "");

  // 启动时引擎抛错
  const failing = makeGame().game;
  failing.SceneManager.push = () => {
    throw new Error("push failed");
  };
  assert.deepEqual(startTroopBattle(failing, 1), {
    ok: false,
    reason: "failed",
  });
  assert.deepEqual(startTroopBattle(failing, 0), {
    ok: false,
    reason: "invalid-troop",
  });

  assert.deepEqual(startCustomBattle(null, []), {
    ok: false,
    reason: "empty-roster",
  });
  assert.deepEqual(startCustomBattle({}, [1]), {
    ok: false,
    reason: "no-game",
  });

  // 增援的各个拒绝分支
  const reinforceGame = makeGame().game;
  assert.equal(reinforceEnemy(reinforceGame, 0).reason, "invalid-enemy");
  assert.equal(reinforceEnemy(reinforceGame, 1).reason, "not-in-battle");

  reinforceGame.SceneManager._scene = new Scene_Battle();
  reinforceGame.BattleManager._phase = "start";
  assert.equal(reinforceEnemy(reinforceGame, 1).reason, "unsafe-phase");

  reinforceGame.BattleManager._phase = "input";
  reinforceGame.$gameTroop = null;
  assert.equal(reinforceEnemy(reinforceGame, 1).reason, "no-troop");

  // 运行地图事件：非法 ID / 找不到事件
  assert.equal(runMapBattleEvent(reinforceGame, 0, 1).reason, "invalid-event");
  assert.equal(runMapBattleEvent(reinforceGame, 1, 1).reason, "no-event");
});
