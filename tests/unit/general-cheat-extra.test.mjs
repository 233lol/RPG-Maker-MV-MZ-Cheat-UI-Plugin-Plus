import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

class Game_Actor {
  constructor(actorId) {
    this._actorId = actorId;
    this.mhp = 100;
    this.mmp = 50;
    this.maxTp = () => 100;
    this.hp = 10;
    this.mp = 5;
    this.tp = 0;
    this.gainHp = (value) => {
      this.hp += value;
    };
    this.gainMp = (value) => {
      this.mp += value;
    };
    this.gainTp = (value) => {
      this.tp += value;
    };
    this.setHp = (value) => {
      this.hp = value;
    };
    this.setMp = (value) => {
      this.mp = value;
    };
    this.setTp = (value) => {
      this.tp = value;
    };
    this.paySkillCost = () => {
      this.paidSkillCost = true;
    };
  }
}

globalThis.Game_Actor = Game_Actor;

const hostWindow = {};
globalThis.window = hostWindow;

const { GeneralCheat } =
  await import("../../cheat-engine/www/cheat/js/cheat/general.js");
const { Alert } =
  await import("../../cheat-engine/www/cheat/js/AlertHelper.js");
const { hydrateEngineState } =
  await import("../../cheat-engine/www/cheat/js/EngineStateSync.js");

function makeReady(actorMap = {}) {
  globalThis.$gamePlayer = {};
  globalThis.$gameParty = {
    _members: [],
    members() {
      return this._members;
    },
  };
  globalThis.$gameMap = {};
  globalThis.$gameSystem = {};
  globalThis.$gameActors = {
    actor(id) {
      return actorMap[Number(id)] || null;
    },
  };
}

function clearGameGlobals() {
  for (const name of [
    "$gamePlayer",
    "$gameParty",
    "$gameMap",
    "$gameSystem",
    "$gameActors",
  ]) {
    delete globalThis[name];
  }
}

beforeEach(() => {
  GeneralCheat.godModeMap = undefined;
  GeneralCheat.godModeInterval = undefined;
  delete hostWindow.__CHEAT_STANDALONE__;
  delete hostWindow.__CHEAT_MAP_WINDOW__;
  delete hostWindow.opener;
  Alert.handler = null;
  Alert.pending = [];
  clearGameGlobals();
});

afterEach(() => {
  GeneralCheat.godModeMap = undefined;

  if (GeneralCheat.godModeInterval) {
    clearInterval(GeneralCheat.godModeInterval);
    GeneralCheat.godModeInterval = undefined;
  }

  delete hostWindow.__CHEAT_STANDALONE__;
  delete hostWindow.__CHEAT_MAP_WINDOW__;
  delete hostWindow.opener;
  clearGameGlobals();
  Alert.handler = null;
  Alert.pending = [];
});

test("GeneralCheat：空 UI 钩子可直接调用", () => {
  assert.doesNotThrow(() => {
    GeneralCheat.toggleCheatModal();
    GeneralCheat.openFeatureFinder();
    GeneralCheat.openCheatModal("panel", {});
    GeneralCheat.closeCheatModal();
  });
});

test("GeneralCheat：引擎桥注册的处理器与状态提供者工作正常", () => {
  const actor1 = new Game_Actor(1);
  const actor2 = new Game_Actor(2);
  makeReady({ 1: actor1, 2: actor2 });
  globalThis.$gameParty._members = [actor1, actor2];

  const bridge = hostWindow.__CHEAT_ENGINE_BRIDGE__;
  assert.equal(typeof bridge.call, "function");

  assert.deepEqual(bridge.call("getEngineState"), {
    godModeActorIds: [],
  });

  bridge.call("godModeOn", 1);
  assert.equal(GeneralCheat.isGodMode(actor1), true);
  assert.deepEqual(bridge.call("getEngineState").godModeActorIds, [1]);

  // 不存在的角色 ID 被忽略
  assert.doesNotThrow(() => bridge.call("godModeOn", 99));
  assert.doesNotThrow(() => bridge.call("godModeOff", 99));

  bridge.call("godModeOff", 1);
  assert.equal(GeneralCheat.isGodMode(actor1), false);

  bridge.call("setPartyGodMode", true);
  assert.equal(GeneralCheat.isGodMode(actor1), true);
  assert.equal(GeneralCheat.isGodMode(actor2), true);

  bridge.call("setPartyGodMode", false);
  assert.equal(GeneralCheat.isGodMode(actor1), false);
  assert.equal(GeneralCheat.isGodMode(actor2), false);
});

test("GeneralCheat：子窗口通过 EngineBridge 委托开启 / 关闭无敌", () => {
  const actor = new Game_Actor(3);
  makeReady({ 3: actor });
  const calls = [];

  hostWindow.__CHEAT_STANDALONE__ = true;
  hostWindow.opener = {
    __CHEAT_ENGINE_BRIDGE__: {
      call(name, ...args) {
        calls.push([name, ...args]);
      },
    },
  };

  GeneralCheat.godModeOn(actor);
  assert.equal(GeneralCheat.isGodMode(actor), true);
  assert.equal(actor.gainHP_bkup, undefined, "子窗口不应直接修改角色方法");
  assert.equal(GeneralCheat.isPartyGodMode(), true);

  assert.equal(GeneralCheat.setPartyGodMode(false), false);
  assert.equal(GeneralCheat.setPartyGodMode(true), true);

  // 子窗口不启动本地回血定时器
  GeneralCheat.syncGodModeInterval();
  assert.equal(GeneralCheat.godModeInterval, undefined);

  GeneralCheat.godModeOff(actor);
  assert.equal(GeneralCheat.isGodMode(actor), false);
  assert.equal(GeneralCheat.isPartyGodMode(), false);

  assert.deepEqual(calls, [
    ["godModeOn", 3],
    ["setPartyGodMode", false],
    ["setPartyGodMode", true],
    ["godModeOff", 3],
  ]);
});

test("GeneralCheat：子窗口 hydrateEngineState 调用 applier 同步 UI 状态", () => {
  const actor = new Game_Actor(1);
  makeReady({ 1: actor });
  hostWindow.__CHEAT_STANDALONE__ = true;
  hostWindow.opener = {
    __CHEAT_ENGINE_BRIDGE__: {
      call(name) {
        assert.equal(name, "getEngineState");
        return { godModeActorIds: [1] };
      },
    },
  };

  hydrateEngineState();
  assert.equal(GeneralCheat.isGodMode(actor), true);
  assert.deepEqual(GeneralCheat.getGodModeOnActorIds(), [1]);
});

test("GeneralCheat：hydrate 与角色查询对无效 / 异常数据安全降级", () => {
  const actor = new Game_Actor(1);
  makeReady({ 1: actor });

  assert.doesNotThrow(() => GeneralCheat.hydrateGodModeState("invalid"));
  assert.deepEqual(GeneralCheat.getGodModeOnActorIds(), []);

  // 无 $gameActors.actor 方法
  globalThis.$gameActors = {};
  assert.doesNotThrow(() => GeneralCheat.hydrateGodModeState([1, 0, -1, "x"]));

  // actor 查询抛错
  globalThis.$gameActors = {
    actor() {
      throw new Error("lookup failed");
    },
  };
  assert.doesNotThrow(() => GeneralCheat.hydrateGodModeState([1]));

  // actor 返回 null
  globalThis.$gameActors = { actor: () => null };
  assert.doesNotThrow(() => GeneralCheat.hydrateGodModeState([2]));

  const map = GeneralCheat.getGodModeMap();
  map.set(1, { actor: null, actorId: 1, godMode: true });
  map.set(2, { actor, actorId: 2, godMode: false });
  assert.deepEqual(GeneralCheat.getGodModeActors(), []);
});

test("GeneralCheat.setPartyGodMode：未就绪 / 队员列表异常时提示并返回 false", (ctx) => {
  const alerts = [];
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  ctx.after(() => {
    console.warn = originalWarn;
  });
  Alert.setHandler((level, msg) => alerts.push({ level, msg }));

  assert.equal(GeneralCheat.setPartyGodMode(true), false);
  assert.equal(alerts.at(-1).level, "warn");

  makeReady();
  globalThis.$gameParty.members = () => {
    throw new Error("party broken");
  };

  assert.equal(GeneralCheat.setPartyGodMode(true), false);
  assert.equal(GeneralCheat.isPartyGodMode(), false);
  assert.equal(warnings.length, 1);
});
