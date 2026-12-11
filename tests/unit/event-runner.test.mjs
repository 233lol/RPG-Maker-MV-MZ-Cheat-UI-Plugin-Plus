import test from "node:test";
import assert from "node:assert/strict";

import {
  canRunEventKind,
  runEventCommands,
} from "../../cheat-engine/www/cheat/js/event-analyzer/EventRunner.js";

function makeGame(overrides = {}) {
  const setups = [];
  const interpreter = {
    running: false,
    isRunning() {
      return this.running;
    },
    setup(list, eventId) {
      setups.push({ list, eventId });
    },
  };

  return {
    setups,
    interpreter,
    game: {
      $gameMap: {
        mapId: () => 2,
        _interpreter: interpreter,
      },
      ...overrides,
    },
  };
}

test("canRunEventKind：只允许地图 / 公共事件", () => {
  assert.equal(canRunEventKind("map"), true);
  assert.equal(canRunEventKind("common"), true);
  assert.equal(canRunEventKind("battle"), false);
  assert.equal(canRunEventKind("unknown"), false);
});

test("runEventCommands：地图事件交给当前地图解释器", () => {
  const { game, setups } = makeGame();
  const list = [{ code: 101, parameters: [] }];

  const result = runEventCommands(game, "map", list, {
    mapId: 2,
    eventId: 7,
  });

  assert.deepEqual(result, { ok: true, reason: "ok" });
  assert.equal(setups.length, 1);
  assert.equal(setups[0].list, list);
  assert.equal(setups[0].eventId, 7);
});

test("runEventCommands：公共事件不带事件 ID", () => {
  const { game, setups } = makeGame();
  const list = [{ code: 101, parameters: [] }];

  assert.equal(runEventCommands(game, "common", list).ok, true);
  assert.equal(setups[0].eventId, undefined);

  assert.equal(runEventCommands(game, "map", list).ok, true);
  assert.equal(setups[1].eventId, 0);

  assert.equal(
    runEventCommands(game, "map", list, { mapId: "bad", eventId: 2 }).ok,
    true,
  );
  assert.equal(setups[2].eventId, 2);
});

test("runEventCommands：其他地图 / 战斗 / 忙碌 / 空列表都拒绝", () => {
  const { game, interpreter } = makeGame();
  const list = [{ code: 101, parameters: [] }];

  assert.deepEqual(
    runEventCommands(game, "map", list, { mapId: 3, eventId: 1 }),
    { ok: false, reason: "other-map" },
  );
  assert.deepEqual(runEventCommands(game, "battle", list), {
    ok: false,
    reason: "battle",
  });
  assert.deepEqual(runEventCommands(game, "map", [], { mapId: 2 }), {
    ok: false,
    reason: "empty",
  });

  interpreter.running = true;
  assert.deepEqual(runEventCommands(game, "map", list, { mapId: 2 }), {
    ok: false,
    reason: "busy",
  });
});

test("runEventCommands：缺少游戏 / 解释器时安全返回", () => {
  assert.deepEqual(runEventCommands(null, "map", [{}]), {
    ok: false,
    reason: "no-game",
  });
  assert.deepEqual(
    runEventCommands({ $gameMap: { mapId: () => 1 } }, "map", [{}]),
    { ok: false, reason: "no-interpreter" },
  );
  assert.deepEqual(runEventCommands({}, "common", [{}]), {
    ok: false,
    reason: "no-interpreter",
  });
});
