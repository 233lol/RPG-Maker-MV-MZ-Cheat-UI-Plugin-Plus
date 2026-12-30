import test from "node:test";
import assert from "node:assert/strict";

import {
  assetSourceRect,
  describeGameAsset,
  loadGameAssetBitmap,
} from "../../cheat-engine/www/cheat/js/assets/GameAsset.js";

function makeGame(overrides = {}) {
  return {
    $dataActors: [
      null,
      {
        id: 1,
        faceName: "Actor1",
        faceIndex: 3,
        characterName: "Actor1",
        characterIndex: 5,
        battlerName: "Hero",
      },
      { id: 2, faceName: "", characterName: "", battlerName: "" },
    ],
    $gameActors: {
      _data: [
        null,
        {
          faceName: () => "Actor1",
          faceIndex: () => 2,
          characterName: () => "Actor1",
          characterIndex: () => 4,
          battlerName: () => "Hero",
        },
      ],
    },
    $gameSystem: { isSideView: () => true },
    $dataEnemies: [null, { battlerName: "Slime", battlerHue: 120 }],
    $dataItems: [null, { id: 1, iconIndex: 17 }],
    $dataWeapons: [null, { id: 1, iconIndex: 3 }],
    $dataArmors: [null, { id: 1, iconIndex: 4 }],
    $dataSkills: [null, { id: 1, iconIndex: 5 }],
    $dataStates: [null, { id: 1, iconIndex: 6 }],
    ...overrides,
  };
}

test("describeGameAsset：角色、敌人与数据库图标", () => {
  const game = makeGame();

  assert.deepEqual(describeGameAsset(game, "actor", 1), {
    type: "face",
    name: "Actor1",
    index: 2,
  });
  assert.deepEqual(describeGameAsset(game, "actorSprite", 1), {
    type: "character",
    name: "Actor1",
    index: 4,
  });
  assert.deepEqual(describeGameAsset(game, "battler", 1), {
    type: "battler",
    name: "Hero",
  });
  assert.deepEqual(describeGameAsset(game, "enemy", 1), {
    type: "enemy",
    name: "Slime",
    hue: 120,
    sideView: true,
  });
  assert.deepEqual(describeGameAsset(game, "item", 1), {
    type: "icon",
    name: "IconSet",
    index: 17,
  });

  assert.equal(describeGameAsset(game, "actor", 2), null);
  assert.equal(describeGameAsset(game, "battler", 2), null);
  assert.equal(describeGameAsset(game, "enemy", 2), null);
  assert.equal(describeGameAsset(game, "unknown", 1), null);
  assert.equal(describeGameAsset(game, "item", 0), null);
  assert.equal(describeGameAsset(game, "item", 1.5), null);
  assert.equal(describeGameAsset(null, "item", 1), null);
});

test("describeGameAsset：静态角色与非侧视战斗", () => {
  const game = makeGame({
    $gameActors: { _data: [] },
    $gameSystem: { isSideView: () => false },
  });

  assert.deepEqual(describeGameAsset(game, "actor", 1), {
    type: "face",
    name: "Actor1",
    index: 3,
  });
  assert.deepEqual(describeGameAsset(game, "actorSprite", 1), {
    type: "character",
    name: "Actor1",
    index: 5,
  });
  assert.equal(describeGameAsset(game, "enemy", 1).sideView, false);

  game.$gameSystem.isSideView = () => {
    throw new Error("boom");
  };
  assert.equal(describeGameAsset(game, "enemy", 1).sideView, false);
});

test("assetSourceRect：图标、脸图与合成脸图", () => {
  assert.deepEqual(
    assetSourceRect({ type: "icon", name: "IconSet", index: 17 }, 512, 512),
    { sx: 32, sy: 32, sw: 32, sh: 32 },
  );
  assert.deepEqual(
    assetSourceRect({ type: "icon", name: "IconSet", index: 17 }, 768, 768),
    { sx: 48, sy: 48, sw: 48, sh: 48 },
  );
  assert.deepEqual(
    assetSourceRect({ type: "icon", name: "IconSet", index: 1 }, 513, 512),
    { sx: 32, sy: 0, sw: 32, sh: 32 },
  );
  assert.deepEqual(
    assetSourceRect({ type: "face", name: "Actor1", index: 5 }, 576, 288),
    { sx: 144, sy: 144, sw: 144, sh: 144 },
  );
  assert.deepEqual(
    assetSourceRect({ type: "face", name: "Custom", index: 5 }, 800, 400),
    { sx: 200, sy: 200, sw: 200, sh: 200 },
  );
  assert.deepEqual(
    assetSourceRect({ type: "face", name: "Portrait", index: 3 }, 300, 300),
    { sx: 0, sy: 0, sw: 300, sh: 300 },
  );
  assert.deepEqual(
    assetSourceRect({ type: "face", name: "Actor1", index: 1 }, 0, 0),
    { sx: 144, sy: 0, sw: 144, sh: 144 },
  );
});

test("assetSourceRect：普通 / 大尺寸行走图与战斗图", () => {
  assert.deepEqual(
    assetSourceRect({ type: "character", name: "Actor1", index: 5 }, 144, 192),
    { sx: 48, sy: 96, sw: 12, sh: 24 },
  );
  assert.deepEqual(
    assetSourceRect({ type: "character", name: "$Big", index: 5 }, 96, 128),
    { sx: 32, sy: 0, sw: 32, sh: 32 },
  );
  assert.deepEqual(
    assetSourceRect({ type: "character", name: "Actor1", index: 0 }, 0, 0),
    { sx: 0, sy: 0, sw: 48, sh: 48 },
  );
  assert.deepEqual(
    assetSourceRect({ type: "battler", name: "Hero" }, 200, 100),
    { sx: 0, sy: 0, sw: 200, sh: 100 },
  );
  assert.deepEqual(assetSourceRect({ type: "enemy", name: "Slime" }, 0, 0), {
    sx: 0,
    sy: 0,
    sw: 1,
    sh: 1,
  });
});

test("loadGameAssetBitmap：按类型选择 ImageManager 方法", () => {
  const calls = [];
  const manager = {
    loadSystem: (name) => (calls.push(["system", name]), "icon"),
    loadFace: (name) => (calls.push(["face", name]), "face"),
    loadCharacter: (name) => (calls.push(["character", name]), "char"),
    loadSvActor: (name) => (calls.push(["svActor", name]), "battler"),
    loadSvEnemy: (name, hue) => (calls.push(["svEnemy", name, hue]), "enemy"),
    loadEnemy: (name, hue) => (calls.push(["enemy", name, hue]), "enemy2"),
  };

  assert.equal(
    loadGameAssetBitmap(manager, { type: "icon", name: "IconSet" }),
    "icon",
  );
  assert.equal(
    loadGameAssetBitmap(manager, { type: "face", name: "Actor1" }),
    "face",
  );
  assert.equal(
    loadGameAssetBitmap(manager, { type: "character", name: "Actor1" }),
    "char",
  );
  assert.equal(
    loadGameAssetBitmap(manager, { type: "battler", name: "Hero" }),
    "battler",
  );
  assert.equal(
    loadGameAssetBitmap(manager, {
      type: "enemy",
      name: "Slime",
      hue: 10,
      sideView: true,
    }),
    "enemy",
  );
  assert.equal(
    loadGameAssetBitmap(manager, {
      type: "enemy",
      name: "Slime",
      hue: 10,
      sideView: false,
    }),
    "enemy2",
  );

  assert.deepEqual(calls, [
    ["system", "IconSet"],
    ["face", "Actor1"],
    ["character", "Actor1"],
    ["svActor", "Hero"],
    ["svEnemy", "Slime", 10],
    ["enemy", "Slime", 10],
  ]);
});

test("loadGameAssetBitmap：缺失方法、空管理器与异常", () => {
  assert.equal(
    loadGameAssetBitmap(null, { type: "icon", name: "IconSet" }),
    null,
  );
  assert.equal(
    loadGameAssetBitmap({}, { type: "icon", name: "IconSet" }),
    null,
  );
  assert.equal(loadGameAssetBitmap({}, { type: "face", name: "Actor1" }), null);
  assert.equal(
    loadGameAssetBitmap({}, { type: "character", name: "Actor1" }),
    null,
  );
  assert.equal(
    loadGameAssetBitmap({}, { type: "battler", name: "Hero" }),
    null,
  );
  assert.equal(loadGameAssetBitmap({}, { type: "enemy", name: "Slime" }), null);
  assert.equal(
    loadGameAssetBitmap(
      {
        loadSystem() {
          throw new Error("boom");
        },
      },
      { type: "icon", name: "IconSet" },
    ),
    null,
  );
});
