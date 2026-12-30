import test from "node:test";
import assert from "node:assert/strict";

import {
  characterSprite,
  drawCharacterSprite,
} from "../../cheat-engine/www/cheat/js/map/MapCharacters.js";

function makeGame(bitmap) {
  return {
    ImageManager: {
      loadCharacter(name, hue) {
        assert.equal(name, "People1");
        assert.equal(hue, 3);
        return bitmap;
      },
    },
  };
}

test("characterSprite：按角色图 12x8 网格计算方向 / 步帧", () => {
  const canvas = { width: 144, height: 192 };
  const bitmap = { canvas, isReady: () => true };
  const sprite = characterSprite(makeGame(bitmap), {
    characterName: "People1",
    characterHue: 3,
    characterIndex: 1,
    direction: 4,
    pattern: 2,
  });

  assert.deepEqual(sprite, {
    image: canvas,
    sx: 60,
    sy: 24,
    sw: 12,
    sh: 24,
  });

  assert.equal(characterSprite(makeGame(bitmap), { characterName: "" }), null);
  assert.equal(characterSprite(null, { characterName: "People1" }), null);
  assert.equal(
    characterSprite(makeGame({ canvas, isReady: () => false }), {
      characterName: "People1",
    }),
    null,
  );
});

test("characterSprite：方向 / 步帧 / 角色索引边界收敛", () => {
  const canvas = { width: 120, height: 160 };
  const bitmap = { canvas, isReady: () => true };
  const sprite = characterSprite(makeGame(bitmap), {
    characterName: "People1",
    characterHue: 3,
    characterIndex: 99,
    direction: 99,
    pattern: -5,
  });

  assert.equal(sprite.sx, 90);
  assert.equal(sprite.sy, 80);
});

test("characterSprite：$ 单角色图按 3x4 网格计算，忽略角色索引", () => {
  const image = { width: 72, height: 96 };
  const loaded = [];
  const game = {
    ImageManager: {
      loadCharacter(name, hue) {
        loaded.push([name, hue]);
        return { canvas: image, isReady: () => true };
      },
    },
  };

  const sprite = characterSprite(game, {
    characterName: "$Hero",
    characterHue: 2,
    characterIndex: 7,
    direction: 4,
    pattern: 2,
  });

  assert.deepEqual(sprite, {
    image,
    sx: 48,
    sy: 24,
    sw: 24,
    sh: 24,
  });

  const objectSprite = characterSprite(game, {
    characterName: "!$Window",
    characterIndex: 5,
    direction: 8,
    pattern: 0,
  });

  assert.deepEqual(objectSprite, {
    image,
    sx: 0,
    sy: 72,
    sw: 24,
    sh: 24,
  });

  // 只有 ! 前缀的对象图块仍是 12x8 网格。
  const normal = characterSprite(game, {
    characterName: "!Object",
    characterIndex: 1,
    direction: 4,
    pattern: 1,
  });

  assert.equal(normal.sw, 6);
  assert.equal(normal.sh, 12);
  assert.equal(normal.sx, 24);
  assert.equal(normal.sy, 12);
  assert.deepEqual(loaded, [
    ["$Hero", 2],
    ["!$Window", 0],
    ["!Object", 0],
  ]);
});

test("drawCharacterSprite：按格子大小居中绘制", () => {
  const calls = [];
  const ctx = {
    drawImage: (...args) => calls.push(args),
  };
  const sprite = {
    image: { id: 1 },
    sx: 1,
    sy: 2,
    sw: 3,
    sh: 4,
  };

  drawCharacterSprite(ctx, sprite, { x: 50, y: 60 }, 20);

  assert.deepEqual(calls[0], [sprite.image, 1, 2, 3, 4, 40, 50, 20, 20]);
});

test("characterSprite：图片缓存字段与空位图", () => {
  assert.equal(
    characterSprite(makeGame(null), {
      characterName: "People1",
      characterHue: 3,
    }),
    null,
  );

  const legacyCanvas = { width: 144, height: 192 };
  assert.equal(
    characterSprite(makeGame({ _canvas: legacyCanvas }), {
      characterName: "People1",
      characterHue: 3,
    }).image,
    legacyCanvas,
  );

  const image = { width: 144, height: 192 };
  assert.equal(
    characterSprite(makeGame({ _image: image }), {
      characterName: "People1",
      characterHue: 3,
    }).image,
    image,
  );

  const throwingReady = {
    canvas: { width: 144, height: 192 },
    isReady() {
      throw new Error("ready check failed");
    },
  };
  assert.equal(
    characterSprite(makeGame(throwingReady), {
      characterName: "People1",
      characterHue: 3,
    }),
    null,
  );
});

test("characterSprite：加载器缺失 / 图片尺寸非法 / 读取抛错都返回 null", () => {
  assert.equal(
    characterSprite({ ImageManager: {} }, { characterName: "People1" }),
    null,
  );

  const zero = {
    canvas: { width: 0, height: 100 },
    isReady: () => true,
  };
  assert.equal(
    characterSprite(makeGame(zero), {
      characterName: "People1",
      characterHue: 3,
    }),
    null,
  );

  const throwing = {
    isReady: () => true,
    get canvas() {
      throw new Error("canvas unavailable");
    },
  };
  assert.equal(
    characterSprite(makeGame(throwing), {
      characterName: "People1",
      characterHue: 3,
    }),
    null,
  );
});
