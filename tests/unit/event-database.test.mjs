import test from "node:test";
import assert from "node:assert/strict";

import path from "node:path";

import { EventDatabase } from "../../cheat-engine/www/cheat/js/event-analyzer/EventDatabase.js";

function createGame() {
  return {
    $dataCommonEvents: [
      null,
      { id: 1, name: "Intro", list: [] },
      { id: 2, name: "", list: [] },
    ],
    $dataTroops: [
      null,
      { id: 1, name: "Slimes", pages: [] },
      { id: 2, name: "", pages: [] },
    ],
    $dataMapInfos: [null, { id: 1, name: "Town" }, { id: 2, name: "" }],
    $dataMap: {
      width: 10,
      height: 10,
      events: [
        null,
        { id: 1, name: "Chest", pages: [] },
        { id: 2, name: "NPC", pages: [] },
      ],
    },
    $gameMap: { mapId: () => 1 },
  };
}

test("EventDatabase：从全局数据建立索引", () => {
  const db = new EventDatabase(createGame());
  assert.equal(db.loadFromGlobals(), true);

  assert.equal(db.getCurrentMapId(), 1);
  assert.equal(db.isMapLoaded(1), true);
  assert.equal(db.isMapLoaded(2), false);
  assert.equal(db.getCommonEvent(1).name, "Intro");
  assert.equal(db.getCommonEvent(99), null);
  assert.equal(db.getBattleTroop(1).name, "Slimes");
  assert.equal(db.getBattleTroop(99), null);
  assert.equal(db.getMapEvent(1, 1).name, "Chest");
  assert.equal(db.getMapEvent(1, 99), null);
  assert.equal(db.getMapEvents(1).length, 2);

  assert.deepEqual(db.getAllCommonEvents(), [
    { id: 1, name: "Intro" },
    { id: 2, name: "Common Event 2" },
  ]);
  assert.deepEqual(db.getAllBattleTroops(), [
    { id: 1, name: "Slimes" },
    { id: 2, name: "Troop 2" },
  ]);
  assert.deepEqual(db.getAllMapInfos(), [
    { id: 1, name: "Town" },
    { id: 2, name: "Map 2" },
  ]);
  assert.deepEqual(db.getAllLoadedMaps(), [{ id: 1, name: "Town" }]);
});

test("EventDatabase：没有全局数据时安全返回", () => {
  const db = new EventDatabase({});
  assert.equal(db.loadFromGlobals(), true);
  assert.deepEqual(db.getAllCommonEvents(), []);
  assert.deepEqual(db.getAllBattleTroops(), []);
  assert.deepEqual(db.getAllMapInfos(), []);
  assert.equal(db.getCurrentMapId(), 0);

  const empty = new EventDatabase(null);
  assert.equal(empty.loadFromGlobals(), false);
});

test("EventDatabase：按需加载其他地图并跳过损坏数据", async () => {
  const db = new EventDatabase(createGame(), {
    readMapFile: (mapId) =>
      mapId === 2
        ? { events: [null, { id: 5, name: "Boss", pages: [] }] }
        : mapId === 3
          ? { events: null }
          : null,
  });

  db.loadFromGlobals();

  assert.equal(await db.loadMap(2), true);
  assert.equal(db.isMapLoaded(2), true);
  assert.equal(db.getMapEvent(2, 5).name, "Boss");

  // 已加载直接返回 true
  assert.equal(await db.loadMap(2), true);

  assert.equal(await db.loadMap(3), false);
  assert.equal(await db.loadMap(4), false);
});

test("EventDatabase：读取文件抛错时安全返回", async () => {
  const db = new EventDatabase(createGame(), {
    readMapFile: () => {
      throw new Error("boom");
    },
  });

  assert.equal(await db.loadMap(9), false);
});

test("EventDatabase：NW.js 文件读取路径", async () => {
  const fs = {
    existsSync: (filePath) => filePath.endsWith("Map002.json"),
    readFileSync: () =>
      JSON.stringify({
        events: [null, { id: 8, name: "From disk", pages: [] }],
      }),
  };
  const game = createGame();
  game.Utils = { isNwjs: () => true };
  game.require = (name) => (name === "fs" ? fs : path);

  const db = new EventDatabase(game, { dataDir: "/game/data" });
  db.loadFromGlobals();

  assert.equal(await db.loadMap(2), true);
  assert.equal(db.getMapEvent(2, 8).name, "From disk");
  assert.equal(await db.loadMap(3), false);
});

test("EventDatabase：同一地图的并发加载只读一次文件", async () => {
  let calls = 0;
  const db = new EventDatabase(createGame(), {
    readMapFile: () => {
      calls++;
      return { events: [] };
    },
  });

  const first = db.loadMapData(2);
  const second = db.loadMapData(2);

  assert.equal(calls, 1, "并发请求应复用 in-flight Promise");

  await Promise.all([first, second]);
  assert.equal(calls, 1);

  // 完成后再次请求会重新读取
  await db.loadMapData(2);
  assert.equal(calls, 2);
});

test("EventDatabase：NW.js 下使用 fs.promises 异步读取", async () => {
  let syncReads = 0;

  const fs = {
    existsSync: () => true,
    readFileSync: () => {
      syncReads++;
      return "{}";
    },
    promises: {
      readFile(filePath) {
        assert.match(String(filePath), /Map002\.json$/);
        return Promise.resolve(
          JSON.stringify({ events: [{ id: 9, name: "Async", pages: [] }] }),
        );
      },
    },
  };
  const game = createGame();
  game.Utils = { isNwjs: () => true };
  game.require = (name) => (name === "fs" ? fs : path);

  const db = new EventDatabase(game, { dataDir: "/game/data" });
  const data = await db.loadMapData(2);

  assert.equal(data.events[0].name, "Async");
  assert.equal(syncReads, 0, "不应回退到 readFileSync");
});

test("EventDatabase：NW.js 读取异常时回退失败", async () => {
  const game = createGame();
  game.Utils = { isNwjs: () => true };
  game.require = () => {
    throw new Error("no fs");
  };

  const db = new EventDatabase(game, { dataDir: "/game/data" });
  assert.equal(await db.loadMap(2), false);
});

test("EventDatabase：XHR 回退路径", async () => {
  const originalXHR = globalThis.XMLHttpRequest;
  let mode = "ok";
  const instances = [];

  class FakeXHR {
    constructor() {
      instances.push(this);
      this.status = 200;
      this.responseText = JSON.stringify({
        events: [null, { id: 6, name: "XHR", pages: [] }],
      });
    }

    open() {}

    overrideMimeType() {}

    send() {
      if (mode === "error") {
        this.onerror();
      } else if (mode === "bad-status") {
        this.status = 500;
        this.onload();
      } else if (mode === "bad-json") {
        this.responseText = "{bad";
        this.onload();
      } else {
        this.onload();
      }
    }
  }

  globalThis.XMLHttpRequest = FakeXHR;

  try {
    const game = createGame();
    delete game.Utils;
    delete game.require;
    game.location = { pathname: "/cheat/index.html" };

    const db = new EventDatabase(game);
    db.loadFromGlobals();
    assert.equal(await db.loadMap(2), true);
    assert.equal(db.getMapEvent(2, 6).name, "XHR");

    mode = "error";
    assert.equal(await db.loadMap(3), false);

    mode = "bad-status";
    assert.equal(await db.loadMap(4), false);

    mode = "bad-json";
    assert.equal(await db.loadMap(5), false);

    globalThis.XMLHttpRequest = undefined;
    const noXhr = new EventDatabase(createGame());
    assert.equal(await noXhr.loadMap(6), false);

    assert.ok(instances.length >= 3);
  } finally {
    globalThis.XMLHttpRequest = originalXHR;
  }
});
