import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  isInValueInRange,
  shortcutConfig,
} from "../../cheat-engine/www/cheat/js/shortcut-config.js";
import {
  BattleCheat,
  GameSpeedCheat,
  GeneralCheat,
  MessageCheat,
  SceneCheat,
  SpeedCheat,
} from "../../cheat-engine/www/cheat/js/CheatHelper.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { KEY_VALUE_STORAGE } from "../../cheat-engine/www/cheat/js/KeyValueStorage.js";
import { setMouseTeleportEnabled } from "../../cheat-engine/www/cheat/js/MouseTeleport.js";

const GAME_GLOBALS = [
  "$gamePlayer",
  "$gameParty",
  "$gameMap",
  "$gameSystem",
  "$gameVariables",
  "$dataMapInfos",
  "$dataSystem",
  "document",
  "nw",
];

function stubCheatHelpers() {
  const calls = [];
  const originals = new Map();

  const stub = (target, name) => {
    originals.set(target, {
      ...(originals.get(target) || {}),
      [name]: target[name],
    });
    target[name] = (...args) => {
      calls.push([name, ...args]);
      return undefined;
    };
  };

  for (const name of [
    "toggleCheatModal",
    "openFeatureFinder",
    "closeCheatModal",
    "toggleNoClip",
    "togglePartyGodMode",
  ]) {
    stub(GeneralCheat, name);
  }

  for (const name of [
    "quickSave",
    "quickLoad",
    "toggleSaveScene",
    "toggleLoadScene",
    "gotoTitle",
  ]) {
    stub(SceneCheat, name);
  }

  for (const name of [
    "victory",
    "defeat",
    "escape",
    "abort",
    "clearAllPartyStates",
    "toggleDisableRandomEncounter",
    "encounterBattle",
    "changeAllEnemyHealth",
    "recoverAllEnemy",
    "changeAllPartyHealth",
    "recoverAllParty",
  ]) {
    stub(BattleCheat, name);
  }

  for (const name of [
    "removeFixSpeedInterval",
    "setSpeed",
    "__writeSettings",
    "isFixed",
  ]) {
    stub(SpeedCheat, name);
  }

  for (const name of ["startSkip", "stopSkip"]) {
    stub(MessageCheat, name);
  }

  for (const name of [
    "getRate",
    "getSceneOption",
    "setGameSpeed",
    "__writeSettings",
  ]) {
    stub(GameSpeedCheat, name);
  }

  return {
    calls,
    restore() {
      for (const [target, methods] of originals) {
        for (const [name, value] of Object.entries(methods)) {
          target[name] = value;
        }
      }
    },
  };
}

function captureAlerts() {
  const alerts = [];
  Alert.setHandler((level, msg) => alerts.push({ level, msg }));
  return alerts;
}

function makeGame() {
  const transfers = [];
  const positions = [];

  globalThis.$gameParty = { members: () => [] };
  globalThis.$gameSystem = {};
  globalThis.$gameMap = {
    mapId: () => 2,
    width: 20,
    height: 20,
    isValid: (x, y) => x >= 0 && y >= 0 && x < 20 && y < 20,
  };
  globalThis.$gamePlayer = {
    x: 3,
    y: 4,
    moveSpeed: () => 5,
    direction: () => 6,
    reserveTransfer: (...args) => transfers.push(args),
    setPosition: (...args) => positions.push(args),
  };
  globalThis.$dataMapInfos = [
    null,
    { name: "One" },
    { name: "Two" },
    { name: "Three" },
  ];
  return { transfers, positions };
}

function readSavedLocations() {
  const raw = KEY_VALUE_STORAGE.getItem("cheat.locations");
  return raw ? JSON.parse(raw) : [];
}

function writeSavedLocations(locations) {
  KEY_VALUE_STORAGE.setItem("cheat.locations", JSON.stringify(locations));
}

beforeEach(() => {
  globalThis.window = {};
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
});

afterEach(() => {
  for (const name of GAME_GLOBALS) {
    delete globalThis[name];
  }

  Alert.handler = null;
  Alert.pending = [];
  setMouseTeleportEnabled(false);
});

test("shortcutConfig：isInValueInRange 处理非法值与不可转换的输入", () => {
  assert.equal(isInValueInRange(5, 1, 10), false);
  assert.equal(typeof isInValueInRange("abc", 1, 10), "string");
  assert.equal(typeof isInValueInRange(1.5, 1, 10), "string");
  assert.equal(typeof isInValueInRange(0, 1, 10), "string");
  assert.equal(typeof isInValueInRange(11, 1, 10), "string");
  assert.equal(typeof isInValueInRange(Symbol("x"), 1, 10), "string");

  assert.equal(shortcutConfig.quickSave.param.slot.convertValue("3"), 3);
  assert.equal(
    shortcutConfig.teleportToSavedLocation.param.location.convertValue("2"),
    2,
  );
  assert.equal(shortcutConfig.setSpeed.param.speed.convertValue("7"), 7);
  assert.equal(
    shortcutConfig.skipMessage.param.accelerate.convertValue("9"),
    9,
  );
});

test("shortcutConfig：参数名称 / 描述 / 范围校验", () => {
  globalThis.DataManager = { maxSavefiles: () => 20 };

  try {
    const contexts = [
      [shortcutConfig.quickSave.param.slot, 1, 20],
      [shortcutConfig.quickLoad.param.slot, 1, 20],
      [shortcutConfig.teleportToSavedLocation.param.location, 1, 99],
      [shortcutConfig.setSpeed.param.speed, 1, 10],
      [shortcutConfig.skipMessage.param.accelerate, 1, 50],
    ];

    for (const [param, min, max] of contexts) {
      assert.equal(typeof param.name, "string");
      assert.notEqual(param.name, "");
      assert.equal(typeof param.desc, "string");
      assert.notEqual(param.desc, "");
      assert.equal(param.isInvalidValue(min), false);
      assert.equal(param.isInvalidValue(max), false);
      assert.equal(typeof param.isInvalidValue(min - 1), "string");
      assert.equal(typeof param.isInvalidValue(max + 1), "string");
    }

    delete globalThis.DataManager;
    assert.equal(
      typeof shortcutConfig.teleportToSavedLocation.param.location.isInvalidValue(
        1,
      ),
      "boolean",
    );
  } finally {
    delete globalThis.DataManager;
  }
});

test("shortcutConfig：全部 enterAction 都派发到对应动作", () => {
  const stubs = stubCheatHelpers();
  const alerts = captureAlerts();
  makeGame();

  globalThis.document = {
    querySelector: () => ({
      focus() {},
      select() {},
    }),
  };

  const devTools = [];
  globalThis.nw = {
    Window: { get: () => ({ showDevTools: () => devTools.push(true) }) },
  };

  const params = {
    quickSave: { slot: 1 },
    quickLoad: { slot: 1 },
    teleportToSavedLocation: { location: 1 },
    setSpeed: { speed: 5 },
    skipMessage: { accelerate: 2 },
  };

  try {
    for (const [id, config] of Object.entries(shortcutConfig)) {
      config.enterAction?.(params[id] || {});
      config.repeatAction?.(params[id] || {});
      config.leaveAction?.(params[id] || {});
    }

    const names = stubs.calls.map(([name]) => name);
    for (const expected of [
      "toggleCheatModal",
      "openFeatureFinder",
      "closeCheatModal",
      "toggleNoClip",
      "togglePartyGodMode",
      "quickSave",
      "quickLoad",
      "toggleSaveScene",
      "toggleLoadScene",
      "gotoTitle",
      "victory",
      "defeat",
      "escape",
      "abort",
      "clearAllPartyStates",
      "toggleDisableRandomEncounter",
      "encounterBattle",
      "changeAllEnemyHealth",
      "recoverAllEnemy",
      "changeAllPartyHealth",
      "recoverAllParty",
      "removeFixSpeedInterval",
      "setSpeed",
      "startSkip",
      "stopSkip",
      "getRate",
      "getSceneOption",
      "setGameSpeed",
      "__writeSettings",
    ]) {
      assert.ok(names.includes(expected), `${expected} 未被调用`);
    }

    assert.equal(
      stubs.calls.some(
        ([name, component]) =>
          name === "toggleCheatModal" && component === "teleport-panel",
      ),
      true,
    );
    assert.deepEqual(devTools, [true], "F12 快捷键打开开发者工具");
    assert.ok(
      alerts.some((item) => item.level === "success"),
      "快照快捷键给出成功提示",
    );
  } finally {
    stubs.restore();
  }
});

test("shortcutConfig：没有 nw / 搜索框时动作静默降级", () => {
  const stubs = stubCheatHelpers();

  try {
    shortcutConfig.openDevTool.enterAction({});
    shortcutConfig.focusPanelSearch.enterAction({});
    assert.equal(
      stubs.calls.some(([name]) => name === "openDevTool"),
      false,
    );
  } finally {
    stubs.restore();
  }
});

test("shortcutConfig：切换游戏速度与移动速度锁定", () => {
  const stubs = stubCheatHelpers();
  const alerts = captureAlerts();
  let rate = 1;
  let fixed = false;

  GameSpeedCheat.getRate = () => rate;
  GameSpeedCheat.getSceneOption = () => "map";
  GameSpeedCheat.setGameSpeed = (next, option) => {
    stubs.calls.push(["setGameSpeed", next, option]);
  };
  GameSpeedCheat.__writeSettings = (next, option) => {
    stubs.calls.push(["gameWrite", next, option]);
  };

  SpeedCheat.isFixed = () => fixed;
  SpeedCheat.setSpeed = (speed, lock) => {
    stubs.calls.push(["setSpeed", speed, lock]);
  };
  SpeedCheat.__writeSettings = (speed, lock) => {
    stubs.calls.push(["speedWrite", speed, lock]);
  };

  try {
    shortcutConfig.toggleGameSpeed.enterAction({});
    assert.deepEqual(
      stubs.calls.filter(([name]) => name === "setGameSpeed"),
      [["setGameSpeed", 2, "map"]],
    );

    rate = 2;
    shortcutConfig.toggleGameSpeed.enterAction({});
    assert.deepEqual(
      stubs.calls.filter(([name]) => name === "setGameSpeed"),
      [
        ["setGameSpeed", 2, "map"],
        ["setGameSpeed", 1, "map"],
      ],
    );

    makeGame();
    fixed = false;
    shortcutConfig.toggleMoveSpeed.enterAction({});
    assert.deepEqual(stubs.calls.at(-2), ["setSpeed", 5, true]);
    assert.deepEqual(stubs.calls.at(-1), ["speedWrite", 5, true]);
    assert.ok(alerts.some((item) => item.level === "success"));

    fixed = true;
    shortcutConfig.toggleMoveSpeed.enterAction({});
    assert.deepEqual(stubs.calls.at(-2), ["setSpeed", 5, false]);
    assert.ok(alerts.some((item) => item.level === "info"));

    globalThis.$gamePlayer = null;
    shortcutConfig.toggleMoveSpeed.enterAction({});
    assert.deepEqual(stubs.calls.at(-2), ["setSpeed", 4, false]);
  } finally {
    stubs.restore();
  }
});

test("shortcutConfig：消息跳过开关在开 / 关之间切换", () => {
  const stubs = stubCheatHelpers();
  const alerts = captureAlerts();

  MessageCheat.skip = false;
  shortcutConfig.keepMessageSkip.enterAction({});
  assert.deepEqual(stubs.calls.at(-1), ["startSkip", 1]);
  assert.ok(alerts.some((item) => item.level === "success"));

  MessageCheat.skip = true;
  shortcutConfig.keepMessageSkip.enterAction({});
  assert.deepEqual(stubs.calls.at(-1), ["stopSkip"]);
  assert.ok(alerts.some((item) => item.level === "info"));
  MessageCheat.skip = false;

  stubs.restore();
});

test("shortcutConfig：保存当前位置并追加到列表", () => {
  const alerts = captureAlerts();
  makeGame();
  writeSavedLocations([]);

  shortcutConfig.saveCurrentLocation.enterAction({});

  const locations = readSavedLocations();
  assert.equal(locations.length, 1);
  assert.deepEqual(
    { mapId: locations[0].mapId, x: locations[0].x, y: locations[0].y },
    { mapId: 2, x: 3, y: 4 },
  );
  assert.match(locations[0].name, /Two/);
  assert.ok(alerts.some((item) => item.level === "success"));
});

test("shortcutConfig：保存位置在地图名缺失 / 存储损坏时仍可用", () => {
  const alerts = captureAlerts();
  makeGame();
  globalThis.$dataMapInfos = [];

  KEY_VALUE_STORAGE.setItem("cheat.locations", "{broken");
  shortcutConfig.saveCurrentLocation.enterAction({});
  assert.equal(readSavedLocations().length, 1);
  assert.match(readSavedLocations()[0].name, /#2/);

  KEY_VALUE_STORAGE.setItem(
    "cheat.locations",
    JSON.stringify({ not: "array" }),
  );
  shortcutConfig.saveCurrentLocation.enterAction({});
  assert.equal(readSavedLocations().length, 1);

  const originalSetItem = KEY_VALUE_STORAGE.setItem;
  KEY_VALUE_STORAGE.setItem = () => {
    throw new Error("disk full");
  };
  try {
    shortcutConfig.saveCurrentLocation.enterAction({});
  } finally {
    KEY_VALUE_STORAGE.setItem = originalSetItem;
  }

  globalThis.$gameMap.mapId = () => {
    throw new Error("map not ready");
  };
  shortcutConfig.saveCurrentLocation.enterAction({});

  assert.ok(alerts.some((item) => item.level === "warn"));
  assert.ok(alerts.some((item) => item.level === "error"));
});

test("shortcutConfig：保存位置在游戏未就绪时提示", () => {
  const alerts = captureAlerts();
  writeSavedLocations([]);

  shortcutConfig.saveCurrentLocation.enterAction({});
  shortcutConfig.teleportToSavedLocation.enterAction({ location: 1 });

  assert.equal(readSavedLocations().length, 0);
  assert.ok(alerts.every((item) => item.level === "warn"));
});

test("shortcutConfig：传送到保存位置覆盖成功与各类失败分支", () => {
  const alerts = captureAlerts();
  const { transfers, positions } = makeGame();

  writeSavedLocations([
    { name: "Good", mapId: 2, x: 5, y: 6 },
    { name: "Bad coord", mapId: 0, x: 5, y: 6 },
    { name: "No map", mapId: 99, x: 5, y: 6 },
    { name: "Out of range", mapId: 2, x: 99, y: 99 },
  ]);

  shortcutConfig.teleportToSavedLocation.enterAction({ location: 1 });
  assert.deepEqual(transfers, [[2, 5, 6, 6, 0]]);
  assert.deepEqual(positions, [[5, 6]]);
  assert.ok(alerts.some((item) => item.level === "success"));

  shortcutConfig.teleportToSavedLocation.enterAction({ location: 2 });
  shortcutConfig.teleportToSavedLocation.enterAction({ location: 3 });
  shortcutConfig.teleportToSavedLocation.enterAction({ location: 4 });
  shortcutConfig.teleportToSavedLocation.enterAction({ location: 0 });
  shortcutConfig.teleportToSavedLocation.enterAction({ location: 99 });

  assert.equal(transfers.length, 1);
  assert.equal(alerts.filter((item) => item.level === "warn").length, 5);
});

test("shortcutConfig：传送时地图数据缺失 / 索引非法", () => {
  const alerts = captureAlerts();
  makeGame();
  delete globalThis.$dataMapInfos;

  writeSavedLocations([{ name: "Any", mapId: 2, x: 1, y: 1 }]);

  shortcutConfig.teleportToSavedLocation.enterAction({ location: 1 });
  shortcutConfig.teleportToSavedLocation.enterAction({ location: "abc" });

  assert.ok(alerts.every((item) => item.level === "warn"));
});

test("shortcutConfig：快照快捷键在可用 / 不可用时分别处理", () => {
  const alerts = captureAlerts();
  makeGame();
  globalThis.$gameParty._actors = [];
  globalThis.$gameParty._steps = 0;
  globalThis.$gameParty._gold = 0;

  shortcutConfig.takeSnapshot.enterAction({});
  assert.ok(alerts.some((item) => item.level === "success"));

  delete globalThis.$gameParty;
  shortcutConfig.takeSnapshot.enterAction({});
  assert.ok(alerts.some((item) => item.level === "warn"));
});

test("shortcutConfig：切换小地图与鼠标传送使用真实实现", () => {
  makeGame();
  const alerts = captureAlerts();

  const first = shortcutConfig.toggleMinimap.enterAction({});
  const second = shortcutConfig.toggleMinimap.enterAction({});
  assert.equal(first, undefined);
  assert.equal(second, undefined);

  shortcutConfig.toggleMouseTeleport.enterAction({});
  assert.ok(alerts.some((item) => item.level === "success"));
});
