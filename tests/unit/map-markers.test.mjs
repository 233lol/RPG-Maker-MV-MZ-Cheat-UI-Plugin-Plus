import test from "node:test";
import assert from "node:assert/strict";

import {
  MAP_MARKER_COLORS,
  classifyEvent,
  filterMarkers,
  markerVisible,
  parseSavedPoints,
  readMapMarkers,
  readPartyMarkers,
} from "../../cheat-engine/www/cheat/js/map/MapMarkers.js";

function makeEvent(overrides = {}) {
  const data = overrides.data || {
    name: "Event",
    pages: [{ image: {}, list: [] }],
  };
  const event = {
    _eventId: overrides.id || 1,
    _realX: overrides.x ?? 1,
    _realY: overrides.y ?? 2,
    _pageIndex: 0,
    _characterName: overrides.characterName || "",
    _transparent: false,
    _opacity: 255,
    event: () => data,
    page: () => overrides.page || data.pages[0],
    isTransparent: () => false,
    opacity: () => 255,
    ...overrides.event,
  };

  return event;
}

test("classifyEvent：宝箱 / 敌人 / NPC / 普通事件", () => {
  const chest = makeEvent({
    data: {
      name: "Chest",
      pages: [
        {
          image: { characterName: "Chest" },
          list: [{ code: 125, parameters: [0, 0] }],
        },
      ],
    },
  });
  const enemy = makeEvent({
    characterName: "Enemy1",
    page: { moveType: 1, list: [], image: { characterName: "Enemy1" } },
  });
  const npc = makeEvent({
    characterName: "Actor1",
    page: { moveType: 0, list: [], image: { characterName: "Actor1" } },
  });
  const event = makeEvent({
    characterName: "",
    page: { moveType: 0, list: [], image: {} },
  });

  assert.equal(
    classifyEvent(null, chest, chest.event(), chest.page()),
    "treasure",
  );
  assert.equal(
    classifyEvent(null, enemy, enemy.event(), enemy.page()),
    "enemy",
  );
  assert.equal(classifyEvent(null, npc, npc.event(), npc.page()), "npc");
  assert.equal(
    classifyEvent(null, event, event.event(), event.page()),
    "event",
  );
});

test("readMapMarkers：跳过擦除 / 隐藏事件并保留名字与坐标", () => {
  const events = [
    null,
    makeEvent({ id: 1, x: 3, y: 4, data: { name: "Chest", pages: [] } }),
    makeEvent({ id: 2, x: 5, y: 6, characterName: "Enemy1" }),
    null,
    { _eventId: 4, _erased: true, _pageIndex: 0 },
  ];
  const game = {
    $gameMap: { events: () => events },
    $dataMap: {
      events: {
        1: { name: "Chest", pages: [] },
        2: { name: "Slime", pages: [] },
      },
    },
  };

  const markers = readMapMarkers(game);

  assert.equal(markers.length, 2);
  assert.equal(markers[0].name, "Chest");
  assert.equal(markers[0].x, 3);
  assert.equal(markers[1].name, "Slime");
  assert.equal(markers[1].characterName, "Enemy1");
  assert.equal(MAP_MARKER_COLORS.enemy, "#fb7185");
  assert.equal(readMapMarkers(null).length, 0);
});

test("readPartyMarkers：队伍与跟随者", () => {
  const leader = {
    actorId: () => 1,
    name: () => "Harold",
    characterName: () => "Actor1",
    characterIndex: () => 0,
    characterHue: () => 0,
  };
  const followerActor = {
    actorId: () => 2,
    name: () => "Theresa",
    characterName: () => "Actor2",
    characterIndex: () => 1,
    characterHue: () => 2,
  };
  const player = {
    x: 1,
    y: 2,
    _realX: 1,
    _realY: 2,
    isVisible: () => true,
    followers: () => ({
      visibleFollowers: () => [
        {
          actor: () => followerActor,
          _realX: 3,
          _realY: 4,
          isVisible: () => true,
          _transparent: false,
        },
      ],
    }),
  };
  const game = {
    $gamePlayer: player,
    $gameParty: { leader: () => leader },
  };

  const markers = readPartyMarkers(game);

  assert.equal(markers.length, 2);
  assert.equal(markers[0].name, "Harold");
  assert.equal(markers[0].isPlayer, true);
  assert.equal(markers[0].characterName, "Actor1");
  assert.equal(markers[1].name, "Theresa");
  assert.equal(markers[1].x, 3);
  assert.equal(markers[1].characterName, "Actor2");
  assert.equal(markers[1].characterHue, 2);
  assert.equal(readPartyMarkers(null).length, 0);
});

test("parseSavedPoints：过滤地图与无效坐标", () => {
  const raw = JSON.stringify([
    { name: "A", mapId: 1, x: 2, y: 3, flags: ["shop", 1] },
    { name: "B", mapId: 2, x: 2, y: 3 },
    { name: "C", mapId: 1, x: "x", y: 3 },
    null,
  ]);

  const points = parseSavedPoints(raw, 1);

  assert.equal(points.length, 1);
  assert.equal(points[0].name, "A");
  assert.deepEqual(points[0].flags, ["shop"]);
  assert.equal(points[0].tag, "shop");
  assert.equal(points[0].glyph, "$");
  assert.equal(points[0].color, "#f59e0b");
  assert.deepEqual(parseSavedPoints("", 1), []);
  assert.deepEqual(parseSavedPoints("{bad", 1), []);
  assert.deepEqual(parseSavedPoints("{}", 1), []);
});

test("markerVisible / filterMarkers：图层开关与搜索", () => {
  assert.equal(markerVisible({ kind: "actor" }, { player: false }), false);
  assert.equal(
    markerVisible({ kind: "enemy" }, { enemies: false }, true),
    false,
  );
  assert.equal(
    markerVisible({ kind: "event", opacity: 0 }, { events: true }, true),
    false,
  );
  assert.equal(markerVisible({ kind: "saved" }, { events: false }, true), true);
  assert.equal(
    markerVisible({ kind: "saved" }, { savedPoints: false }, true),
    false,
  );

  const rows = [
    { name: "Slime", id: "event-1", kind: "enemy", eventId: 1 },
    { name: "Chest", id: "event-2", kind: "treasure", eventId: 2 },
  ];

  assert.deepEqual(filterMarkers(rows, ""), rows);
  assert.deepEqual(filterMarkers(rows, "slime"), [rows[0]]);
  assert.deepEqual(filterMarkers(rows, "treasure 2"), [rows[1]]);
  // 中文界面下也能按本地化的类型名搜索
  assert.deepEqual(filterMarkers(rows, "敌人"), [rows[0]]);
  assert.deepEqual(filterMarkers(rows, "宝箱"), [rows[1]]);
  assert.deepEqual(filterMarkers(rows, "missing"), []);
});

test("标记读取：坐标 / 角色名回退与隐藏跟随者", () => {
  const dataEvent = {
    name: "Fallback",
    pages: [{ image: { characterName: "NPC" } }],
  };
  const event = {
    _eventId: 7,
    x: 4,
    y: 5,
    _pageIndex: 0,
    event: () => dataEvent,
    page: () => null,
    isTransparent: () => true,
    opacity: () => 0,
  };
  const game = {
    $gameMap: { events: () => [event] },
    $dataMap: { events: { 7: dataEvent } },
  };

  assert.equal(readMapMarkers(game).length, 1);

  const hiddenFollower = {
    actor: () => ({ actorId: () => 3, name: () => "Hidden" }),
    _realX: 9,
    _realY: 9,
    isVisible: () => false,
  };
  const player = {
    _realX: 1,
    _realY: 2,
    isVisible: () => true,
    followers: () => ({ _data: [hiddenFollower] }),
  };
  const partyGame = {
    $gamePlayer: player,
    $gameParty: { leader: () => ({ actorId: () => 1, name: () => "Hero" }) },
  };

  const rows = readPartyMarkers(partyGame);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, "Hero");
});

test("标记读取：角色方法 / 坐标缺失 / 页面异常时降级", () => {
  const named = makeEvent({
    id: 10,
    characterName: "Actor9",
    event: {
      characterName: () => "Actor9",
      characterIndex: () => 2,
      page: () => ({ image: {}, list: [] }),
      _characterName: undefined,
    },
  });
  const indexThrows = makeEvent({
    id: 11,
    event: {
      _characterName: undefined,
      characterIndex() {
        throw new Error("index unavailable");
      },
      page: () => ({ image: { characterName: "Actor2" }, list: [] }),
    },
  });
  const noPosition = {
    _eventId: 12,
    _pageIndex: 0,
    event: () => ({ name: "NoPosition", pages: [] }),
    page: () => null,
  };
  const pageThrows = makeEvent({
    id: 13,
    event: {
      page() {
        throw new Error("page unavailable");
      },
    },
  });

  const game = {
    $gameMap: { events: () => [named, indexThrows, noPosition, pageThrows] },
    $dataMap: {
      events: {
        10: { name: "Actor", pages: [] },
        11: { name: "Actor2", pages: [] },
        13: { name: "Broken", pages: [] },
      },
    },
  };

  const markers = readMapMarkers(game);
  assert.deepEqual(
    markers.map((marker) => marker.eventId),
    [10, 11],
  );
  assert.equal(markers[0].characterName, "Actor9");
  assert.equal(markers[0].characterIndex, 2);
  assert.equal(markers[1].characterIndex, 0, "读取失败回退到 0");

  const partyGame = {
    $gamePlayer: {
      _realX: 0,
      _realY: 0,
      followers: () => ({
        _data: [
          { _realX: 1, _realY: 1, actor: () => ({}) },
          { _realX: 2, _realY: 2 },
          { _realX: 3, _realY: 3, actor: () => ({ actorId: () => 0 }) },
        ],
      }),
    },
    $gameParty: { leader: () => ({ actorId: () => 0 }) },
  };
  assert.deepEqual(readPartyMarkers(partyGame), []);

  assert.equal(markerVisible(null, {}, true), false);
  assert.equal(markerVisible({ kind: "event" }, {}, false), false);
});

test("标记读取：缺少 $dataMap / $gameParty 时安全返回", () => {
  assert.deepEqual(readMapMarkers({ $gameMap: { events: () => [] } }), []);
  assert.deepEqual(readPartyMarkers({ $gamePlayer: {} }), []);
  assert.deepEqual(
    parseSavedPoints(
      JSON.stringify([{ name: "x", mapId: 1, x: 1, y: 1, flags: "no" }]),
      1,
    )[0].flags,
    [],
  );
});
