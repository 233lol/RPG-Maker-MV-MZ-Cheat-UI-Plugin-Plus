import test from "node:test";
import assert from "node:assert/strict";

import {
  createMapArtwork,
  getMapArtwork,
  mapArtworkScale,
} from "../../cheat-engine/www/cheat/js/map/MapArtwork.js";

test("mapArtworkScale：限制最大格子和画布内存", () => {
  assert.equal(mapArtworkScale(100, 100, 16), 16);
  assert.equal(mapArtworkScale(1000, 1000, 16), 2);
  assert.equal(mapArtworkScale(0, 0, 16), 16);
  assert.equal(mapArtworkScale(100, 100, 999), 28);
});

test("createMapArtwork：没有地图 / 没有 Tilemap 时安全回退", () => {
  const game = {
    $dataMap: null,
    $gameMap: null,
    $dataTilesets: [],
    $dataSystem: { tileSize: 48 },
    ImageManager: { loadTileset: () => null },
    document: null,
    Graphics: { frameCount: 0 },
  };
  const artwork = createMapArtwork(game);

  assert.equal(artwork.render(null, 0, {}), null);
  assert.equal(artwork.status().stage, "no-datamap");

  game.$dataMap = { width: 2, height: 2, data: [0, 0, 0, 0], tilesetId: 1 };
  game.$gameMap = { mapId: () => 1, tilesetId: () => 1 };
  game.$dataTilesets = [null, { tilesetNames: ["tiles"], flags: [] }];
  game.ImageManager = {
    loadTileset: () => ({
      isReady: () => true,
      canvas: {},
    }),
  };

  assert.equal(artwork.render(null, 0, {}), null);
  assert.equal(artwork.status().stage, "render-unavailable");

  artwork.clear();
  assert.equal(artwork.status().stage, "render-unavailable");
});

test("getMapArtwork：按游戏窗口缓存实例", () => {
  const game = { $dataMap: null, $gameMap: null };
  const first = getMapArtwork(game);
  const second = getMapArtwork(game);

  assert.equal(first, second);
  assert.equal(getMapArtwork(null), null);
});

test("createMapArtwork：用引擎 Tilemap 方法渲染并缓存", () => {
  const calls = [];
  const ctx = {
    clearRect: () => calls.push("clear"),
    fillRect: () => calls.push("fill"),
    drawImage: () => calls.push("image"),
    imageSmoothingEnabled: true,
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  };
  const flags = new Array(1000).fill(0);
  flags[200] = 0x80;
  flags[600] = 0x10;
  const width = 2;
  const height = 2;
  const data = new Array(width * height * 6).fill(0);
  const index = (z, x, y) => (z * height + y) * width + x;
  data[index(0, 0, 0)] = 100;
  data[index(1, 0, 0)] = 200;
  data[index(2, 0, 0)] = 300;
  data[index(3, 0, 0)] = 400;
  data[index(4, 0, 0)] = 500;
  data[index(0, 0, 1)] = 2048;
  data[index(3, 0, 1)] = 600;

  const game = {
    $dataSystem: { tileSize: 48 },
    $dataMap: {
      width,
      height,
      data,
      scrollType: 0,
      tilesetId: 1,
    },
    $dataTilesets: [null, { tilesetNames: ["A", "B"], flags }],
    $gameMap: {
      mapId: () => 1,
      tilesetId: () => 1,
      tileWidth: () => 48,
      tileHeight: () => 48,
    },
    ImageManager: {
      loadTileset: (name) => ({
        isReady: () => true,
        name,
        canvas: { name },
      }),
    },
    document: { createElement: () => canvas },
    Graphics: { frameCount: 60 },
    Tilemap: {
      prototype: {
        _drawTile(target, id, dx, dy) {
          target.addRect(id % 2, 0, 0, dx, dy, 48, 48);
        },
        _drawShadow() {},
        _drawTableEdge() {},
        _addTile() {},
        _addShadow() {},
        _addTableEdge() {},
      },
      isShadowingTile: () => false,
    },
  };
  const artwork = createMapArtwork(game);

  const first = artwork.render(null, 0, { shadows: true, upperTiles: true });
  assert.ok(first);
  assert.equal(calls.includes("image"), true);
  assert.equal(artwork.status().stage, "ok");

  // 第二次走缓存；同一张图再渲染不应重新创建画布
  const second = artwork.render(null, 0, { shadows: true, upperTiles: true });
  assert.equal(second, first);

  // detached mapData 路径
  const third = artwork.render({ ...game.$dataMap, tilesetId: 1 }, 9, {
    shadows: false,
    upperTiles: false,
  });
  assert.ok(third);

  // Graphics 帧数变化会重绘动画格
  game.Graphics.frameCount = 120;
  artwork.render(null, 0, { shadows: true, upperTiles: true });
  assert.equal(artwork.status().stage, "ok");

  // 部分素材缺失
  game.ImageManager.loadTileset = () => null;
  game.$dataMap = { ...game.$dataMap, tilesetId: 2 };
  game.$dataTilesets[2] = { tilesetNames: ["missing", "ok"], flags };
  game.$gameMap.tilesetId = () => 2;
  assert.equal(artwork.render(null, 0, {}), null);
  assert.equal(artwork.status().stage, "tiles-loading");
});
