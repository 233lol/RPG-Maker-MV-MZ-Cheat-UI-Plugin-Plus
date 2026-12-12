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
