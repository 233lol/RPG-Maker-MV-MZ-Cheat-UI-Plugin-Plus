import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  clearEventTrace,
  getEventTraceEntries,
  installEventTrace,
  recordEventTrace,
  subscribeEventTrace,
} from "../../cheat-engine/www/cheat/js/event-analyzer/EventTrace.js";
import { readEventBlockedCells } from "../../cheat-engine/www/cheat/js/map/MapBlocked.js";

afterEach(() => {
  clearEventTrace();
});

test("recordEventTrace：校验 / 最新在前 / 限制 50 条 / 订阅通知", () => {
  let notifications = 0;
  const unsubscribe = subscribeEventTrace(() => {
    notifications += 1;
  });

  assert.equal(recordEventTrace(null), null);
  assert.equal(recordEventTrace({ kind: "bad", eventId: 1 }), null);
  assert.equal(recordEventTrace({ kind: "map", eventId: 0 }), null);
  assert.equal(recordEventTrace({ kind: "map", eventId: "bad" }), null);

  const first = recordEventTrace({
    kind: "map",
    mapId: 2,
    eventId: 3,
    name: "Chest",
    x: 4.4,
    y: 5.6,
    page: 2,
    timestamp: 123,
  });
  assert.equal(first.id, 1);
  assert.equal(first.timestamp, 123);
  assert.equal(first.x, 4);
  assert.equal(first.y, 6);
  assert.equal(first.page, 2);

  recordEventTrace({
    kind: "common",
    mapId: 0,
    eventId: 7,
    name: "",
  });

  const entries = getEventTraceEntries();
  assert.equal(entries.length, 2);
  assert.equal(entries[0].kind, "common");
  assert.equal(entries[0].name, "#7");
  assert.equal(entries[1].name, "Chest");
  assert.equal(notifications, 2);

  for (let index = 0; index < 60; index++) {
    recordEventTrace({ kind: "map", mapId: 1, eventId: index + 1 });
  }

  const limited = getEventTraceEntries();
  assert.equal(limited.length, 50);
  assert.equal(limited[0].eventId, 60);
  assert.equal(limited.at(-1).eventId, 11);

  // 返回的是副本，外部修改不影响内部记录
  limited[0].name = "changed";
  assert.notEqual(getEventTraceEntries()[0].name, "changed");

  unsubscribe();
  clearEventTrace();
  assert.deepEqual(getEventTraceEntries(), []);
  assert.doesNotThrow(() => subscribeEventTrace(null)());
});

test("installEventTrace：记录地图事件与公共事件且重复安装不重包", () => {
  class Game_Event {
    constructor() {
      this._eventId = 5;
      this._x = 3;
      this._y = 4;
      this._pageIndex = 1;
      this.started = 0;
    }
    eventId() {
      return this._eventId;
    }
    event() {
      return { name: "Merchant", x: 3, y: 4 };
    }
    start() {
      this.started += 1;
      return "started";
    }
  }
  class Game_Temp {
    reserveCommonEvent(id) {
      this.reserved = id;
      return "ok";
    }
  }
  const scope = {
    Game_Event,
    Game_Temp,
    $gameMap: { mapId: () => 2 },
    $dataMap: { events: { 5: { name: "Merchant" } } },
    $dataCommonEvents: [null, { name: "Heal Party" }],
  };

  assert.equal(installEventTrace(scope), true);
  assert.equal(installEventTrace(scope), false);

  const event = new Game_Event();
  assert.equal(event.start(), "started");
  assert.equal(event.started, 1);

  const temp = new Game_Temp();
  assert.equal(temp.reserveCommonEvent(1), "ok");
  assert.equal(temp.reserved, 1);

  const entries = getEventTraceEntries();
  assert.equal(entries.length, 2);
  assert.deepEqual(
    {
      kind: entries[0].kind,
      mapId: entries[0].mapId,
      eventId: entries[0].eventId,
      name: entries[0].name,
    },
    { kind: "common", mapId: 2, eventId: 1, name: "Heal Party" },
  );
  assert.equal(entries[1].kind, "map");
  assert.equal(entries[1].eventId, 5);
  assert.equal(entries[1].name, "Merchant");
  assert.equal(entries[1].x, 3);
  assert.equal(entries[1].page, 2);

  // 部分环境缺少原型方法或对象损坏时安全返回
  assert.equal(installEventTrace(null), false);
  assert.equal(installEventTrace({}), false);
});

test("readEventBlockedCells：忽略擦除 / 穿透事件并返回占位格", () => {
  const game = {
    $gameMap: {
      events: () => [
        { _x: 1, _y: 2 },
        { _x: 3, _y: 4, _erased: true },
        { _x: 5, _y: 6, _through: true },
        null,
      ],
    },
  };

  assert.deepEqual([...readEventBlockedCells(game)], ["1,2"]);
  assert.deepEqual([...readEventBlockedCells(null)], []);
  assert.deepEqual(
    [...readEventBlockedCells({ $gameMap: { events: () => null } })],
    [],
  );
});
