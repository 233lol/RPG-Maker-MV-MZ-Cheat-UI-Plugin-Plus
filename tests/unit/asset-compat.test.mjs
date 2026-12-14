import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  compositeSource,
  composeOptionalFace,
} from "../../cheat-engine/www/cheat/js/assets/CompositeAssets.js";
import { encryptedImageState } from "../../cheat-engine/www/cheat/js/assets/EncryptedImage.js";
import {
  clearOptionalAssetCache,
  loadOptionalAssetBitmap,
} from "../../cheat-engine/www/cheat/js/assets/OptionalBitmap.js";

function makeCanvas() {
  const calls = [];
  const canvas = {
    width: 0,
    height: 0,
    calls,
    getContext(type) {
      assert.equal(type, "2d");
      return {
        drawImage(...args) {
          calls.push(args);
        },
      };
    },
  };

  return canvas;
}

function makeKC(overrides = {}) {
  return {
    faceLayers: {},
    tvCharLayers: {},
    picLayers: {},
    FACE_PREFIX: "faces/",
    TOP_VIEW_PREFIX: "tv/",
    PICTURE_PREFIX: "pictures/",
    cache: new Map(),
    ...overrides,
  };
}

test("compositeSource：按素材类型读取 KCDev 图层与缓存", () => {
  const bitmap = { canvas: {} };
  const kc = makeKC({
    faceLayers: { Hero: [{ filename: "faces/Hero", index: 0 }] },
    tvCharLayers: { Hero: [{ filename: "tv/Hero", index: -1 }] },
    picLayers: { Hero: [{ filename: "pictures/Hero", index: -1 }] },
  });

  kc.cache.set("faces/Hero", { bitmap });

  const game = { KCDev: { CompositeBitmaps: kc } };

  assert.deepEqual(compositeSource(game, { type: "face", name: "Hero" }), {
    layers: [{ filename: "faces/Hero", index: 0 }],
    bitmap,
    type: "face",
  });

  assert.equal(
    compositeSource(game, { type: "character", name: "Hero" }).type,
    "character",
  );
  assert.equal(
    compositeSource(game, { type: "picture", name: "Hero" }).type,
    "picture",
  );
  assert.equal(compositeSource(game, { type: "face", name: "Missing" }), null);
  assert.equal(compositeSource({}, { type: "face", name: "Hero" }), null);
  assert.equal(compositeSource(game, { type: "enemy", name: "Hero" }), null);
});

test("composeOptionalFace：按脸图格绘制并支持整张底图", async () => {
  const canvas = makeCanvas();
  const game = {
    ImageManager: { faceWidth: 144, faceHeight: 144 },
    document: { createElement: () => canvas },
  };

  const faceBitmap = {
    canvas: { width: 576, height: 288 },
  };
  const baseBitmap = {
    canvas: { width: 800, height: 400 },
  };

  const result = await composeOptionalFace(
    game,
    {
      layers: [
        { filename: "Base", index: -1 },
        { filename: "Face", index: 1 },
      ],
      bitmap: null,
      type: "face",
    },
    async (name) => (name === "Base" ? baseBitmap : faceBitmap),
  );

  assert.equal(result.canvas, canvas);
  assert.equal(result.width, 800);
  assert.equal(result.height, 400);
  assert.equal(result.isReady(), true);
  // 800x400 的底图按 144px 格子铺满：6 列 x 3 行，加整张底图本身。
  assert.equal(canvas.calls.length, 1 + 6 * 3);
});

test("composeOptionalFace：没有可绘制图层时返回 null", async () => {
  const canvas = makeCanvas();
  const game = {
    ImageManager: {},
    document: { createElement: () => canvas },
  };

  const result = await composeOptionalFace(
    game,
    { layers: [{ filename: "Missing", index: 0 }], bitmap: null, type: "face" },
    async () => null,
  );

  assert.equal(result, null);
  assert.equal(canvas.calls.length, 0);
});

test("encryptedImageState：识别 MV / MZ 加密开关", () => {
  const mvGame = {
    Decrypter: {
      hasEncryptedImages: true,
      checkImgIgnore: () => false,
    },
  };
  assert.deepEqual(encryptedImageState(mvGame, "img/faces/Hero.png"), {
    mv: true,
    mz: false,
  });

  const ignored = {
    Decrypter: {
      hasEncryptedImages: true,
      checkImgIgnore: () => true,
    },
  };
  assert.equal(encryptedImageState(ignored, "img/faces/Hero.png"), null);

  const mzGame = {
    Utils: { hasEncryptedImages: () => true },
  };
  assert.deepEqual(encryptedImageState(mzGame, "img/faces/Hero.png"), {
    mv: false,
    mz: true,
  });

  assert.equal(encryptedImageState({}, "img/faces/Hero.png"), null);
  assert.equal(encryptedImageState(null, "img/faces/Hero.png"), null);
});

test("loadOptionalAssetBitmap：缓存普通素材加载结果", async () => {
  clearOptionalAssetCache();

  const bitmap = {
    isReady: () => true,
    canvas: { width: 576, height: 288 },
    width: 576,
    height: 288,
  };
  let calls = 0;
  const game = {
    ImageManager: {
      loadFace: () => {
        calls += 1;
        return bitmap;
      },
    },
  };

  const asset = { type: "face", name: "Actor1", index: 0 };

  assert.equal(await loadOptionalAssetBitmap(game, asset), bitmap);
  assert.equal(await loadOptionalAssetBitmap(game, asset), bitmap);
  assert.equal(calls, 1);
});

test("loadOptionalAssetBitmap：合成素材缓存位图优先", async () => {
  clearOptionalAssetCache();

  const bitmap = { isReady: () => true, canvas: { width: 576, height: 288 } };
  const kc = makeKC();
  kc.faceLayers.Hero = [{ filename: "faces/Hero", index: 0 }];
  kc.cache.set("faces/Hero", { bitmap });

  const game = {
    KCDev: { CompositeBitmaps: kc },
    ImageManager: {
      loadFace: () => {
        throw new Error("ImageManager should not be used for virtual faces");
      },
    },
  };

  assert.equal(
    await loadOptionalAssetBitmap(game, { type: "face", name: "Hero" }),
    bitmap,
  );
});

test("loadOptionalAssetBitmap：自引用合成脸不会无限递归", async () => {
  clearOptionalAssetCache();

  const kc = makeKC({
    faceLayers: { Loop: [{ filename: "Loop", index: 0 }] },
  });
  const game = {
    KCDev: { CompositeBitmaps: kc },
    ImageManager: { faceWidth: 144, faceHeight: 144 },
    document: { createElement: makeCanvas },
  };

  assert.equal(
    await loadOptionalAssetBitmap(game, { type: "face", name: "Loop" }),
    null,
  );
});

function makeDiskGame(dir, options = {}) {
  const modules = { fs, path, url: { fileURLToPath } };
  const requested = [];
  let calls = 0;

  class FakeImage {
    set src(value) {
      requested.push(value);

      if (options.failImages) {
        queueMicrotask(() => this.onerror && this.onerror());
        return;
      }

      this.naturalWidth = 96;
      this.naturalHeight = 48;
      queueMicrotask(() => this.onload && this.onload());
    }
  }

  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage() {} }),
  };

  return {
    game: {
      location: { href: pathToFileURL(path.join(dir, "index.html")).href },
      require: (name) => modules[name],
      Image: FakeImage,
      document: { createElement: () => canvas },
      ImageManager: {
        loadFace: () => {
          calls += 1;
          return null;
        },
      },
    },
    requested,
    canvas,
    calls: () => calls,
  };
}

function makeAssetDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-asset-"));
  fs.mkdirSync(path.join(dir, "img", "faces"), { recursive: true });
  return dir;
}

test("loadOptionalAssetBitmap：缺失的头像文件不发请求", async () => {
  clearOptionalAssetCache();

  const dir = makeAssetDir();

  try {
    const faces = path.join(dir, "img", "faces");
    fs.writeFileSync(path.join(faces, "Actor1.png"), "");
    fs.writeFileSync(path.join(faces, "Encrypted.rpgmvp"), "");
    fs.writeFileSync(path.join(faces, "Actor face.png"), "");

    const { game, requested, calls } = makeDiskGame(dir);

    for (const name of ["Actor1", "Encrypted", "Actor face"]) {
      const bitmap = await loadOptionalAssetBitmap(game, {
        type: "face",
        name,
      });

      assert.equal(bitmap.width, 96);
    }

    // 不走游戏 ImageManager / Bitmap.load，避免失败时触发 Loading Error。
    assert.equal(calls(), 0);
    assert.equal(requested.length, 3);

    // 同一张缺失头像被多个格子引用时只探测一次，也不发请求。
    for (const index of [0, 1, 2, 3]) {
      assert.equal(
        await loadOptionalAssetBitmap(game, {
          type: "face",
          name: "Actor-face01",
          index,
        }),
        null,
      );
    }

    assert.equal(calls(), 0);
    assert.equal(requested.length, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：chrome-extension 等自定义协议也走独立加载", async () => {
  clearOptionalAssetCache();

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-asset-"));

  try {
    const { game, requested, calls } = makeDiskGame(dir);

    // Chrome 扩展里运行的游戏，图片地址是 chrome-extension://…
    game.location = { href: "chrome-extension://abc/www/index.html" };

    const bitmap = await loadOptionalAssetBitmap(game, {
      type: "face",
      name: "Actor-face01",
    });

    assert.equal(bitmap.width, 96);
    assert.equal(calls(), 0);
    assert.deepEqual(requested, [
      "chrome-extension://abc/www/img/faces/Actor-face01.png",
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function makeExtensionGame(game, { dirs = [], files = [] } = {}) {
  const dirSet = new Set(dirs);
  const fileSet = new Set(files);
  let directoryReads = 0;

  game.chrome = {
    runtime: {
      getPackageDirectoryEntry(callback) {
        callback({
          getDirectory(dirPath, _options, onDir, onError) {
            if (!dirSet.has(dirPath)) {
              onError();
              return;
            }

            directoryReads += 1;
            const names = [...fileSet]
              .filter((name) => name.startsWith(dirPath + "/"))
              .map((name) => name.slice(dirPath.length + 1));

            onDir({
              createReader() {
                let used = false;

                return {
                  readEntries(onEntries) {
                    if (used) {
                      onEntries([]);
                      return;
                    }

                    used = true;
                    onEntries(names.map((name) => ({ name })));
                  },
                };
              },
            });
          },
        });
      },
    },
  };

  game.__directoryReads = () => directoryReads;

  return game;
}

test("loadOptionalAssetBitmap：扩展包内缺失的头像不发请求", async () => {
  clearOptionalAssetCache();

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-asset-"));

  try {
    const { game, requested, calls } = makeDiskGame(dir);

    game.location = { href: "chrome-extension://abc/www/index.html" };
    makeExtensionGame(game, { dirs: ["www/img/faces"], files: [] });

    assert.equal(
      await loadOptionalAssetBitmap(game, {
        type: "face",
        name: "Actor-face01",
      }),
      null,
    );
    assert.equal(calls(), 0);
    assert.deepEqual(requested, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：扩展包内存在的头像正常加载", async () => {
  clearOptionalAssetCache();

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-asset-"));

  try {
    const { game, requested, calls } = makeDiskGame(dir);

    game.location = { href: "chrome-extension://abc/www/index.html" };
    makeExtensionGame(game, {
      dirs: ["www/img/faces"],
      files: [
        "www/img/faces/Actor-face01.png",
        "www/img/faces/Actor-face02.png",
      ],
    });

    const bitmap = await loadOptionalAssetBitmap(game, {
      type: "face",
      name: "Actor-face01",
    });

    assert.equal(bitmap.width, 96);
    assert.equal(calls(), 0);
    assert.deepEqual(requested, [
      "chrome-extension://abc/www/img/faces/Actor-face01.png",
    ]);

    // 同一目录的第二个素材复用目录列表，不重复读扩展包。
    await loadOptionalAssetBitmap(game, {
      type: "face",
      name: "Actor-face02",
    });
    assert.equal(game.__directoryReads(), 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：扩展目录不可见时回退到普通加载", async () => {
  clearOptionalAssetCache();

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-asset-"));

  try {
    const { game, requested } = makeDiskGame(dir);

    game.location = { href: "chrome-extension://abc/www/index.html" };
    makeExtensionGame(game, { dirs: [], files: [] });

    const bitmap = await loadOptionalAssetBitmap(game, {
      type: "face",
      name: "Actor-face01",
    });

    assert.equal(bitmap.width, 96);
    assert.deepEqual(requested, [
      "chrome-extension://abc/www/img/faces/Actor-face01.png",
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：目录不可读时不触发引擎的加载错误", async () => {
  clearOptionalAssetCache();

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-asset-"));

  try {
    const { game, calls } = makeDiskGame(dir);

    // 目录读不到 → 无法判断文件是否存在，改用独立加载器（这里假 Image 成功），
    // 但绝不调用 ImageManager / Bitmap.load。
    const bitmap = await loadOptionalAssetBitmap(game, {
      type: "face",
      name: "Ghost",
    });

    assert.equal(bitmap.width, 96);
    assert.equal(calls(), 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：直接加载时使用游戏 Bitmap 并保留 Hue", async () => {
  clearOptionalAssetCache();

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-asset-"));

  try {
    const { game, calls } = makeDiskGame(dir);
    let rotated = null;

    class FakeImage {
      set src(value) {
        this.naturalWidth = 96;
        this.naturalHeight = 48;
        queueMicrotask(() => this.onload && this.onload());
      }
    }

    class FakeBitmap {
      constructor(width, height) {
        this.width = width;
        this.height = height;
        this._context = { drawImage() {} };
      }

      isReady() {
        return true;
      }

      rotateHue(hue) {
        rotated = hue;
      }
    }

    game.Image = FakeImage;
    game.Bitmap = FakeBitmap;
    game.document = { createElement: () => ({ getContext: () => null }) };

    const bitmap = await loadOptionalAssetBitmap(game, {
      type: "enemy",
      name: "Boss",
      hue: 180,
    });

    assert.equal(bitmap instanceof FakeBitmap, true);
    assert.equal(rotated, 180);
    assert.equal(calls(), 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：无法探测文件时用独立加载器", async () => {
  clearOptionalAssetCache();

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-asset-"));

  try {
    const { game, calls } = makeDiskGame(dir);
    const drawCalls = [];
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage: (...args) => drawCalls.push(args),
      }),
    };

    class FakeImage {
      set src(value) {
        this.naturalWidth = 96;
        this.naturalHeight = 48;
        queueMicrotask(() => this.onload && this.onload());
      }
    }

    game.Image = FakeImage;
    game.document = { createElement: () => canvas };

    const bitmap = await loadOptionalAssetBitmap(game, {
      type: "face",
      name: "Ghost",
    });

    assert.equal(calls(), 0);
    assert.equal(bitmap.canvas, canvas);
    assert.equal(bitmap.width, 96);
    assert.equal(bitmap.height, 48);
    assert.equal(bitmap.isReady(), true);
    assert.equal(drawCalls.length, 1);

    // 加载失败时同样不回到 ImageManager。
    clearOptionalAssetCache();
    class FailingImage {
      set src(value) {
        queueMicrotask(() => this.onerror && this.onerror());
      }
    }

    game.Image = FailingImage;

    assert.equal(
      await loadOptionalAssetBitmap(game, { type: "face", name: "Ghost2" }),
      null,
    );
    assert.equal(calls(), 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
