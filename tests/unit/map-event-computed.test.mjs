import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import { mapEventComputed } from "../../cheat-engine/www/cheat/js/map-event/computed.js";

afterEach(() => {
  for (const name of [
    "$dataActors",
    "$gameParty",
    "$dataCommonEvents",
    "$dataTroops",
    "$dataSystem",
    "window",
  ]) {
    delete globalThis[name];
  }
});

test("computed：地图展示尺寸与画布样式分支", () => {
  assert.equal(mapEventComputed.displayMapWidth.call({ mapData: null }), 0);
  assert.equal(mapEventComputed.displayMapHeight.call({ mapData: null }), 0);
  assert.equal(
    mapEventComputed.displayMapWidth.call({
      mapData: { width: 50 },
      limitedView: true,
      maxViewSize: 20,
    }),
    20,
  );
  assert.equal(
    mapEventComputed.displayMapHeight.call({
      mapData: { height: 50 },
      limitedView: false,
      maxViewSize: 20,
    }),
    50,
  );

  const auto = mapEventComputed.canvasStyle.call({
    viewMode: "realistic",
    canvasSize: 0,
    canvasWidth: 0,
    mapDragging: false,
    clickToTeleportEnabled: false,
  });
  assert.equal(auto.width, "100%");
  assert.equal(auto.margin, "0");
  assert.equal(auto.cursor, "grab");

  const dragging = mapEventComputed.canvasStyle.call({
    viewMode: "realistic",
    canvasSize: 0,
    mapDragging: true,
    clickToTeleportEnabled: false,
  });
  assert.equal(dragging.cursor, "grabbing");

  const custom = mapEventComputed.canvasStyle.call({
    viewMode: "realistic",
    canvasSize: 500,
    canvasWidth: 320.4,
    limitedView: false,
    mapDragging: false,
  });
  assert.equal(custom.width, "320px");
  assert.equal(custom.margin, "0 auto");

  const radar = mapEventComputed.canvasStyle.call({
    viewMode: "radar",
    canvasSize: 0,
    canvasWidth: 250,
    clickToTeleportEnabled: true,
    limitedView: false,
  });
  assert.equal(radar.cursor, "pointer");
  assert.equal(radar.touchAction, "auto");

  const radarNoTeleport = mapEventComputed.canvasStyle.call({
    viewMode: "radar",
    canvasSize: 0,
    canvasWidth: 250,
    clickToTeleportEnabled: false,
  });
  assert.equal(radarNoTeleport.cursor, "default");
});

test("computed：realisticView 相机、单位与标记缩放", () => {
  assert.equal(mapEventComputed.realisticView.call({ mapData: null }), null);

  const view = mapEventComputed.realisticView.call({
    mapData: { width: 10, height: 10 },
    canvasWidth: 200,
    canvasHeight: 100,
    realisticUnit: Number.NaN,
    followPlayer: false,
    realisticCamera: { x: 5, y: 5 },
    mapLayers: { markerScale: 0 },
    playerPosition: { x: 9, y: 9 },
  });

  assert.equal(view.mapWidth, 10);
  assert.equal(view.mapHeight, 10);
  assert.ok(view.unit > 0);
  assert.equal(view.markerScale, 1);
  assert.ok(Number.isFinite(view.ox));
  assert.ok(Number.isFinite(view.oy));

  const follow = mapEventComputed.realisticView.call({
    mapData: { width: 4, height: 4 },
    canvasWidth: 0,
    canvasHeight: 0,
    realisticUnit: 25,
    followPlayer: true,
    realisticCamera: { x: 0, y: 0 },
    mapLayers: { markerScale: 1.5 },
    playerPosition: { x: 2, y: 3 },
  });

  assert.equal(follow.unit, 25);
  assert.equal(follow.markerScale, 1.5);
  assert.deepEqual(follow.camera, { x: 2.5, y: 3.5 });
});

test("computed：标记行、选项与选中标记信息", () => {
  const panel = {
    ...mapEventComputed,
    collectMarkerRows: () => [
      { id: "m1", name: "Chest", kind: "treasure", eventId: 3, x: 1, y: 2 },
      { id: "m2", name: "Hero", kind: "actor", actorId: 2, x: 3, y: 4 },
      { id: "m3", name: "Tile", kind: "tile", x: 5, y: 6 },
    ],
  };

  assert.equal(mapEventComputed.markerRows.call(panel).length, 3);
  const options = mapEventComputed.markerOptions.call(panel);
  assert.equal(options.length, 3);
  assert.match(options[0].title, /Chest/);
  assert.match(options[1].title, /Hero/);
  assert.match(options[2].title, /5,6/);
  assert.equal(options[0].value, "m1");

  assert.deepEqual(
    mapEventComputed.layerItems.call(panel).map((item) => item.key),
    [
      "background",
      "grid",
      "shadows",
      "upperTiles",
      "npcs",
      "enemies",
      "treasures",
      "events",
      "player",
      "labels",
      "sprites",
      "savedPoints",
      "blockedCells",
    ],
  );
  assert.equal(mapEventComputed.markerScaleItems.call(panel).length, 4);
  assert.ok(mapEventComputed.minimapCornerItems.call(panel).length > 0);
  assert.equal(mapEventComputed.viewModeItems.call(panel).length, 2);
  assert.equal(mapEventComputed.canvasSizeItems.call(panel).length, 7);
  assert.equal(mapEventComputed.minimapModeItems.call(panel).length, 2);

  assert.equal(
    mapEventComputed.selectedMarkerTitle.call({ selectedMarker: null }),
    "",
  );
  assert.equal(
    mapEventComputed.selectedMarkerTitle.call({
      selectedMarker: { name: "Chest" },
    }),
    "Chest",
  );
  const tileTitle = mapEventComputed.selectedMarkerTitle.call({
    selectedMarker: { name: "", x: 2, y: 3 },
  });
  assert.equal(typeof tileTitle, "string");
  assert.ok(tileTitle.length > 0);

  assert.equal(
    mapEventComputed.selectedMarkerKindLabel.call({ selectedMarker: null }),
    "",
  );
  assert.equal(
    typeof mapEventComputed.selectedMarkerKindLabel.call({
      selectedMarker: { kind: "npc" },
    }),
    "string",
  );
  assert.equal(
    mapEventComputed.selectedMarkerCoords.call({ selectedMarker: null }),
    "",
  );
  assert.equal(
    mapEventComputed.selectedMarkerCoords.call({
      selectedMarker: { x: 2.9, y: "bad" },
    }),
    "2, 0",
  );
  assert.equal(
    mapEventComputed.selectedMarkerActorId.call({
      selectedMarker: { actorId: "3" },
    }),
    3,
  );
  assert.equal(
    mapEventComputed.selectedMarkerActorId.call({
      selectedMarker: { actorId: 0 },
    }),
    0,
  );
  assert.equal(
    mapEventComputed.selectedMarkerActorId.call({ selectedMarker: null }),
    0,
  );

  for (const kind of ["npc", "enemy", "event"]) {
    assert.equal(
      mapEventComputed.markerCanPickActor.call({
        selectedMarker: { kind },
      }),
      true,
    );
  }
  assert.equal(
    mapEventComputed.markerCanPickActor.call({
      selectedMarker: { kind: "tile" },
    }),
    false,
  );
  assert.equal(
    mapEventComputed.markerCanPickActor.call({ selectedMarker: null }),
    false,
  );
});

test("computed：角色选择器覆盖队伍、搜索与异常降级", () => {
  globalThis.$dataActors = [
    null,
    { id: 1, name: "Hero" },
    { id: 2, name: "" },
    { id: 0, name: "Invalid" },
    null,
  ];
  globalThis.$gameParty = {
    members: () => [{ actorId: () => 2 }],
  };

  const rows = mapEventComputed.actorPickerRows.call({
    actorPickerSearch: "",
  });
  assert.deepEqual(rows, [
    { id: 1, name: "Hero", inParty: false },
    { id: 2, name: "#2", inParty: true },
  ]);

  const filtered = mapEventComputed.actorPickerRows.call({
    actorPickerSearch: "hero",
  });
  assert.deepEqual(
    filtered.map((row) => row.id),
    [1],
  );

  globalThis.$gameParty = {
    members() {
      throw new Error("party broken");
    },
  };
  const withoutParty = mapEventComputed.actorPickerRows.call({});
  assert.deepEqual(
    withoutParty.map((row) => row.id),
    [1, 2],
  );

  delete globalThis.$dataActors;
  assert.deepEqual(mapEventComputed.actorPickerRows.call({}), []);
});

test("computed：事件选项 / 筛选 / 行缓存 / 页与命令树", () => {
  const eventTools = {
    selectedEventId: 2,
    rows: [
      { id: 1, name: "Door", kind: "event", state: "active", x: 1, y: 1 },
      { id: 2, name: "Bob", kind: "npc", state: "active", x: 2, y: 2 },
    ],
    search: "bob",
    kindFilter: "all",
    stateFilter: "all",
    sort: "id",
  };
  const panel = {
    ...mapEventComputed,
    mapEvents: [
      { id: 1, name: "Door", x: 1, y: 1 },
      { id: 2, name: "Bob", x: 2, y: 2 },
    ],
    eventTools,
    getSelectedDataPages: () => [{ list: [] }],
    getSelectedPageIndex: () => 0,
  };

  const eventOptions = mapEventComputed.eventOptions.call(panel);
  assert.equal(eventOptions.length, 2);
  panel.eventOptions = eventOptions;
  assert.equal(mapEventComputed.selectedEventOption.call(panel).id, 2);

  delete globalThis.$dataCommonEvents;
  assert.equal(
    mapEventComputed.commonEventOptions.call(panel).length >= 0,
    true,
  );
  globalThis.$dataCommonEvents = [null, { id: 1, name: "Intro" }];
  assert.equal(
    mapEventComputed.commonEventOptions.call(panel).some((row) => row.id === 1),
    true,
  );

  const filtered = mapEventComputed.filteredEventRows.call(panel);
  assert.deepEqual(
    filtered.map((row) => row.id),
    [2],
  );

  panel.eventTools = { selectedEventId: 0, rows: [] };
  assert.equal(mapEventComputed.selectedEventRow.call(panel), null);

  const byIdRow = { id: 2, name: "Cache" };
  panel.eventTools = {
    selectedEventId: 2,
    rows: [{ id: 1 }, byIdRow],
  };
  panel.__eventRowsById = new Map([
    [1, { id: 1 }],
    [2, byIdRow],
  ]);
  assert.equal(mapEventComputed.selectedEventRow.call(panel), byIdRow);

  panel.__eventRowsById = new Map([[99, { id: 99 }]]);
  assert.equal(
    mapEventComputed.selectedEventRow.call(panel),
    byIdRow,
    "缓存大小不一致时回退遍历",
  );

  panel.__eventRowsById = new Map([
    [1, { id: 1 }],
    [3, { id: 3 }],
  ]);
  panel.eventTools = {
    selectedEventId: 2,
    rows: [{ id: 1 }, byIdRow],
  };
  assert.equal(
    mapEventComputed.selectedEventRow.call(panel),
    byIdRow,
    "缓存缺少目标 ID 时回退遍历",
  );

  panel.eventTools = { selectedEventId: 3, rows: null };
  assert.equal(mapEventComputed.selectedEventRow.call(panel), null);

  assert.equal(mapEventComputed.selectedEventPages.call(panel).length, 1);
  assert.equal(mapEventComputed.selectedPageIndex.call(panel), 0);

  // 没有页面 / list 非数组
  assert.deepEqual(
    mapEventComputed.selectedPageCommandRows.call({
      ...panel,
      selectedEventPages: [],
      selectedPageIndex: 0,
    }),
    [],
  );
  assert.deepEqual(
    mapEventComputed.selectedPageCommandRows.call({
      ...panel,
      selectedEventPages: [{ list: "bad" }],
      selectedPageIndex: 0,
    }),
    [],
  );

  delete globalThis.$dataCommonEvents;
  delete globalThis.$dataTroops;
  delete globalThis.$dataSystem;
  const rows = mapEventComputed.selectedPageCommandRows.call({
    ...panel,
    selectedEventPages: [
      {
        list: [
          { code: 101, indent: 0, parameters: ["", 0, 0, 2, "Hero"] },
          { code: 401, indent: 0, parameters: ["Hello"] },
        ],
      },
    ],
    selectedPageIndex: 0,
  });
  assert.equal(rows.length, 1);
  assert.match(rows[0].label, /Show Text/);

  globalThis.$dataCommonEvents = [null, { id: 2, name: "Intro" }];
  globalThis.$dataTroops = [null, { id: 1, name: "Troop" }];
  globalThis.$dataSystem = { gameTitle: "Game" };
  const withGlobals = mapEventComputed.selectedPageCommandRows.call({
    ...panel,
    selectedEventPages: [
      {
        list: [{ code: 117, indent: 0, parameters: [2] }],
      },
    ],
    selectedPageIndex: 0,
  });
  assert.equal(withGlobals.length, 1);
  assert.match(withGlobals[0].label, /Common Event/);

  // 选项列表
  assert.equal(mapEventComputed.eventKindOptions.call(panel).length, 5);
  assert.equal(mapEventComputed.eventStateOptions.call(panel).length, 4);
  assert.equal(mapEventComputed.eventSortOptions.call(panel).length, 3);
});

test("computed：popoutSupported 在地图窗口中禁用", () => {
  delete globalThis.window;
  const withoutWindow = mapEventComputed.popoutSupported.call({});
  assert.equal(typeof withoutWindow, "boolean");

  globalThis.window = { __CHEAT_MAP_WINDOW__: true };
  assert.equal(mapEventComputed.popoutSupported.call({}), false);

  globalThis.window = {};
  assert.equal(typeof mapEventComputed.popoutSupported.call({}), "boolean");
});
