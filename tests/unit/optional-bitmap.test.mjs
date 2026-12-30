import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  compositeSource,
  composeOptionalFace,
} from "../../cheat-engine/www/cheat/js/assets/CompositeAssets.js";
import {
  clearOptionalAssetCache,
  loadOptionalAssetBitmap,
} from "../../cheat-engine/www/cheat/js/assets/OptionalBitmap.js";

const originalImageManager = globalThis.ImageManager;

function readyBitmap(extra = {}) {
  return {
    isReady: () => true,
    canvas: { width: 96, height: 48 },
    ...extra,
  };
}

function makeCanvas() {
  const drawCalls = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage: (...args) => drawCalls.push(args),
    }),
  };

  return { canvas, drawCalls };
}

function makeFakeImageCtor(result = { width: 96, height: 48 }) {
  return class FakeImage {
    constructor() {
      this.naturalWidth = result.width;
      this.naturalHeight = result.height;
    }

    set src(value) {
      this._src = value;

      if (result.fail) {
        queueMicrotask(() => this.onerror && this.onerror());
        return;
      }

      if (result.throwOnLoad) {
        queueMicrotask(() => {
          Object.defineProperty(this, "naturalWidth", {
            configurable: true,
            get() {
              throw new Error("width failed");
            },
          });
          if (this.onload) this.onload();
        });
        return;
      }

      queueMicrotask(() => this.onload && this.onload());
    }

    get src() {
      return this._src;
    }
  };
}

beforeEach(() => {
  clearOptionalAssetCache();
  delete globalThis.ImageManager;
});

afterEach(() => {
  clearOptionalAssetCache();

  if (originalImageManager === undefined) {
    delete globalThis.ImageManager;
  } else {
    globalThis.ImageManager = originalImageManager;
  }
});

test("loadOptionalAssetBitmap：空输入、未知类型与无效名称安全返回", async () => {
  assert.equal(
    await loadOptionalAssetBitmap(null, { type: "face", name: "A" }),
    null,
  );
  assert.equal(await loadOptionalAssetBitmap({}, null), null);
  assert.equal(
    await loadOptionalAssetBitmap({}, { type: "face", name: "" }),
    null,
  );
  assert.equal(
    await loadOptionalAssetBitmap({}, { type: "unknown", name: "A" }),
    null,
  );
  assert.equal(
    await loadOptionalAssetBitmap({}, { type: "face", name: "../Secret" }),
    null,
  );
  assert.equal(
    await loadOptionalAssetBitmap({}, { type: "face", name: "C:\\Secret" }),
    null,
  );
  assert.equal(
    await loadOptionalAssetBitmap({}, { type: "picture", name: "a:b" }),
    null,
  );
});

test("loadOptionalAssetBitmap：相同素材复用缓存，超过上限淘汰最旧条目", async () => {
  let calls = 0;
  const bitmap = readyBitmap();
  const game = {
    ImageManager: {
      loadFace() {
        calls += 1;
        return bitmap;
      },
    },
  };

  assert.equal(
    await loadOptionalAssetBitmap(game, { type: "face", name: "Hero" }),
    bitmap,
  );
  assert.equal(
    await loadOptionalAssetBitmap(game, { type: "face", name: "Hero" }),
    bitmap,
  );
  assert.equal(calls, 1);

  for (let index = 0; index < 64; index += 1) {
    await loadOptionalAssetBitmap(game, {
      type: "face",
      name: `Cached${index}`,
    });
  }

  const before = calls;
  await loadOptionalAssetBitmap(game, { type: "face", name: "Hero" });
  assert.equal(calls, before + 1, "被淘汰后的素材应重新加载");
});

test("loadOptionalAssetBitmap：合成素材缺失位图时按类型降级", async () => {
  const kc = {
    faceLayers: { Hero: [{ filename: "Face", index: 0 }] },
    tvCharLayers: { Hero: [{ filename: "Char", index: 0 }] },
    picLayers: {},
    FACE_PREFIX: "faces/",
    TOP_VIEW_PREFIX: "tv/",
    PICTURE_PREFIX: "pictures/",
    cache: new Map(),
  };
  const game = {
    KCDev: { CompositeBitmaps: kc },
    ImageManager: {
      loadFace() {
        throw new Error("普通 ImageManager 不应被合成素材调用");
      },
      loadCharacter() {
        throw new Error("普通 ImageManager 不应被合成素材调用");
      },
    },
    document: { createElement: () => makeCanvas().canvas },
  };

  assert.equal(
    await loadOptionalAssetBitmap(game, { type: "character", name: "Hero" }),
    null,
  );
  assert.equal(
    await loadOptionalAssetBitmap(game, { type: "face", name: "Hero" }),
    null,
  );
});

test("loadOptionalAssetBitmap：合成脸图层级过深或循环时返回 null", async () => {
  const faceLayers = {};

  for (let index = 0; index < 12; index += 1) {
    faceLayers[`Layer${index}`] = [{ filename: `Layer${index + 1}`, index: 0 }];
  }

  faceLayers.Layer12 = [{ filename: "Layer12", index: 0 }];

  const game = {
    KCDev: {
      CompositeBitmaps: {
        faceLayers,
        FACE_PREFIX: "faces/",
        cache: new Map(),
      },
    },
    ImageManager: { faceWidth: 144, faceHeight: 144 },
    document: { createElement: () => makeCanvas().canvas },
  };

  assert.equal(
    await loadOptionalAssetBitmap(game, { type: "face", name: "Layer0" }),
    null,
  );
});

test("loadOptionalAssetBitmap：合成缓存位图未就绪 / 报错时返回 null，无 isReady 时直接可用", async () => {
  const makeKc = (bitmap) => ({
    faceLayers: { Hero: [{ filename: "faces/Hero", index: 0 }] },
    FACE_PREFIX: "faces/",
    cache: new Map([["faces/Hero", { bitmap }]]),
  });

  const gameWith = (bitmap) => ({
    KCDev: { CompositeBitmaps: makeKc(bitmap) },
  });

  assert.equal(
    await loadOptionalAssetBitmap(gameWith({ isError: () => true }), {
      type: "face",
      name: "Hero",
    }),
    null,
  );
  clearOptionalAssetCache();

  assert.equal(
    await loadOptionalAssetBitmap(
      gameWith({
        isReady() {
          throw new Error("broken bitmap");
        },
      }),
      { type: "face", name: "Hero" },
    ),
    null,
  );

  clearOptionalAssetCache();

  const plain = { canvas: { width: 576, height: 288 } };
  assert.equal(
    await loadOptionalAssetBitmap(gameWith(plain), {
      type: "face",
      name: "Hero",
    }),
    plain,
  );
});

test("loadOptionalAssetBitmap：ImageManager 失败后回退加密加载并应用 Hue", async () => {
  const rotated = [];
  const draws = [];
  const bitmaps = [];

  class FakeXHR {
    open(method, url) {
      this.method = method;
      this.url = url;
    }

    send() {
      this.sent = true;
      queueMicrotask(() => this.onload && this.onload());
    }

    abort() {
      this.aborted = true;
    }
  }

  class FakeImage {
    constructor() {
      this.naturalWidth = 32;
      this.naturalHeight = 32;
    }

    set src(value) {
      this._src = value;
      queueMicrotask(() => this.onload && this.onload());
    }
  }

  class FakeBitmap {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.canvas = { width, height };
      this._context = {
        drawImage: (...args) => draws.push(args),
      };
      bitmaps.push(this);
    }

    rotateHue(value) {
      rotated.push(value);
    }

    _setDirty() {}
  }

  const game = {
    ImageManager: {
      loadFace() {
        return {
          isError: () => true,
          isReady: () => false,
        };
      },
    },
    Decrypter: {
      hasEncryptedImages: true,
      checkImgIgnore: () => false,
      extToEncryptExt: (url) => url.replace(/\.png$/, ".rpgmvp"),
      decryptArrayBuffer: () => "decrypted",
    },
    XMLHttpRequest: FakeXHR,
    Image: FakeImage,
    Bitmap: FakeBitmap,
    Blob: class {},
    URL: {
      createObjectURL: () => "blob:face",
      revokeObjectURL: () => {},
    },
  };

  const bitmap = await loadOptionalAssetBitmap(game, {
    type: "face",
    name: "Hero",
    hue: 90,
  });

  assert.equal(bitmap, bitmaps[0]);
  assert.deepEqual(rotated, [90]);
  assert.equal(draws.length, 1);
});

test("loadOptionalAssetBitmap：ImageManager 缺失或未就绪且无加密支持时返回 null", async () => {
  assert.equal(
    await loadOptionalAssetBitmap({}, { type: "face", name: "Hero" }),
    null,
  );

  clearOptionalAssetCache();

  const game = {
    ImageManager: {
      loadFace: () => ({ isError: () => true, isReady: () => false }),
    },
  };

  assert.equal(
    await loadOptionalAssetBitmap(game, { type: "face", name: "Hero" }),
    null,
  );
});

test("loadOptionalAssetBitmap：无法判断文件时走独立图片加载，覆盖各种失败分支", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-optional-"));
  const originalSetTimeout = globalThis.setTimeout;

  try {
    const baseGame = {
      location: { href: pathToFileURL(path.join(dir, "index.html")).href },
      require: (name) => ({ fs, path, url: { fileURLToPath } })[name],
    };

    // 没有 Image 构造器
    assert.equal(
      await loadOptionalAssetBitmap(
        { ...baseGame },
        { type: "face", name: "Missing1" },
      ),
      null,
    );

    // Image 构造器抛错
    assert.equal(
      await loadOptionalAssetBitmap(
        {
          ...baseGame,
          Image: class {
            constructor() {
              throw new Error("no image");
            }
          },
        },
        { type: "face", name: "Missing2" },
      ),
      null,
    );

    // 宽高为 0
    assert.equal(
      await loadOptionalAssetBitmap(
        {
          ...baseGame,
          Image: makeFakeImageCtor({ width: 0, height: 0 }),
        },
        { type: "face", name: "Missing3" },
      ),
      null,
    );

    // 读取图片属性抛错
    assert.equal(
      await loadOptionalAssetBitmap(
        {
          ...baseGame,
          Image: makeFakeImageCtor({ throwOnLoad: true }),
        },
        { type: "face", name: "Missing4" },
      ),
      null,
    );

    // 没有 document 且没有 Bitmap 可用
    const { canvas } = makeCanvas();
    assert.equal(
      await loadOptionalAssetBitmap(
        {
          ...baseGame,
          Image: makeFakeImageCtor(),
          document: null,
        },
        { type: "face", name: "Missing5" },
      ),
      null,
    );

    // Canvas 上下文不可用
    assert.equal(
      await loadOptionalAssetBitmap(
        {
          ...baseGame,
          Image: makeFakeImageCtor(),
          document: {
            createElement: () => ({ getContext: () => null }),
          },
        },
        { type: "face", name: "Missing6" },
      ),
      null,
    );

    // 游戏 Bitmap 构造函数抛错时回退普通画布
    const bitmap = await loadOptionalAssetBitmap(
      {
        ...baseGame,
        Image: makeFakeImageCtor(),
        Bitmap: class {
          constructor() {
            throw new Error("bitmap failed");
          }
        },
        document: { createElement: () => canvas },
      },
      { type: "face", name: "Missing7" },
    );
    assert.equal(bitmap.canvas, canvas);
    assert.equal(bitmap.width, 96);
    assert.equal(bitmap.height, 48);

    // ImageManager 等待就绪超时
    let now = 0;
    const originalNow = Date.now;
    Date.now = () => {
      now += 100;
      return now;
    };
    globalThis.setTimeout = (callback) => {
      callback();
      return 1;
    };

    try {
      assert.equal(
        await loadOptionalAssetBitmap(
          {
            ImageManager: {
              loadFace: () => ({ isReady: () => false }),
            },
          },
          { type: "face", name: "Hero" },
        ),
        null,
      );
    } finally {
      Date.now = originalNow;
      globalThis.setTimeout = originalSetTimeout;
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：file 探测的 require / 路径回落分支", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-optional-file-"));
  const { canvas } = makeCanvas();

  try {
    fs.mkdirSync(path.join(dir, "img", "faces"), { recursive: true });
    fs.writeFileSync(path.join(dir, "img", "faces", "Hero.png"), "");

    const base = {
      location: { href: pathToFileURL(path.join(dir, "index.html")).href },
      Image: makeFakeImageCtor(),
      document: { createElement: () => canvas },
    };

    // 没有 require：无法探测文件，回退独立加载
    assert.equal(
      (await loadOptionalAssetBitmap(base, { type: "face", name: "Hero" }))
        .width,
      96,
    );
    clearOptionalAssetCache();

    // require 返回缺少方法的模块：同样无法探测
    assert.equal(
      (
        await loadOptionalAssetBitmap(
          {
            ...base,
            require: () => ({}),
          },
          { type: "face", name: "Hero" },
        )
      ).width,
      96,
    );
    clearOptionalAssetCache();

    // 缺少 url.fileURLToPath 时手工解码 file URL
    let readdirCalls = 0;
    const fakeFs = {
      readdirSync(target) {
        readdirCalls += 1;
        assert.equal(target, path.join(dir, "img", "faces"));
        return ["Hero.png", "Other.png"];
      },
    };
    const result = await loadOptionalAssetBitmap(
      {
        ...base,
        require(name) {
          if (name === "fs") return fakeFs;
          if (name === "path") return path;
          if (name === "url") return {};
          return undefined;
        },
      },
      { type: "face", name: "Hero" },
    );
    assert.equal(result.width, 96);
    assert.equal(readdirCalls, 1);

    // 同目录的第二次探测复用目录缓存
    await loadOptionalAssetBitmap(
      {
        ...base,
        require: (name) =>
          name === "fs"
            ? fakeFs
            : name === "path"
              ? path
              : name === "url"
                ? {}
                : undefined,
      },
      { type: "face", name: "Hero" },
    );
    clearOptionalAssetCache();
    assert.equal(readdirCalls, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：chrome-extension 探测的异常与缓存分支", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-optional-ext-"));
  const { canvas } = makeCanvas();
  const baseGame = {
    location: { href: "chrome-extension://abc/www/index.html" },
    Image: makeFakeImageCtor(),
    document: { createElement: () => canvas },
  };

  try {
    const made = await loadOptionalAssetBitmap(baseGame, {
      type: "face",
      name: "Hero",
    });
    assert.equal(made.width, 96);
    clearOptionalAssetCache();

    // 缺少 chrome.runtime
    await loadOptionalAssetBitmap(
      { ...baseGame, chrome: {} },
      { type: "face", name: "Hero2" },
    );
    clearOptionalAssetCache();

    // 缺少 getPackageDirectoryEntry
    await loadOptionalAssetBitmap(
      { ...baseGame, chrome: { runtime: {} } },
      { type: "face", name: "Hero3" },
    );
    clearOptionalAssetCache();

    // 回调 root 无效
    await loadOptionalAssetBitmap(
      {
        ...baseGame,
        chrome: {
          runtime: {
            getPackageDirectoryEntry(callback) {
              callback(null);
            },
          },
        },
      },
      { type: "face", name: "Hero4" },
    );
    clearOptionalAssetCache();

    // getDirectory 抛错
    await loadOptionalAssetBitmap(
      {
        ...baseGame,
        chrome: {
          runtime: {
            getPackageDirectoryEntry(callback) {
              callback({
                getDirectory() {
                  throw new Error("directory failed");
                },
              });
            },
          },
        },
      },
      { type: "face", name: "Hero5" },
    );
    clearOptionalAssetCache();

    // reader 抛错
    await loadOptionalAssetBitmap(
      {
        ...baseGame,
        chrome: {
          runtime: {
            getPackageDirectoryEntry(callback) {
              callback({
                getDirectory(_dir, _opts, onDir) {
                  onDir({
                    createReader() {
                      throw new Error("reader failed");
                    },
                  });
                },
              });
            },
          },
        },
      },
      { type: "face", name: "Hero6" },
    );
    clearOptionalAssetCache();

    // readEntries 报错时按空目录处理：文件缺失 => 不发请求
    let requests = 0;
    class CountingImage extends makeFakeImageCtor() {
      set src(value) {
        requests += 1;
        super.src = value;
      }
    }
    assert.equal(
      await loadOptionalAssetBitmap(
        {
          location: { href: "chrome-extension://abc/www/index.html" },
          Image: CountingImage,
          document: { createElement: () => canvas },
          chrome: {
            runtime: {
              getPackageDirectoryEntry(callback) {
                callback({
                  getDirectory(_dir, _opts, onDir) {
                    onDir({
                      createReader() {
                        return {
                          readEntries(_onEntries, onError) {
                            onError(new Error("read failed"));
                          },
                        };
                      },
                    });
                  },
                });
              },
            },
          },
        },
        { type: "face", name: "Hero7" },
      ),
      null,
    );
    assert.equal(requests, 0);
    clearOptionalAssetCache();

    // 多批读取超过上限会停止，并接受加密扩展名
    assert.equal(
      (
        await loadOptionalAssetBitmap(
          {
            location: { href: "chrome-extension://abc/www/index.html" },
            Image: makeFakeImageCtor(),
            document: { createElement: () => canvas },
            chrome: {
              runtime: {
                getPackageDirectoryEntry(callback) {
                  callback({
                    getDirectory(_dir, _opts, onDir) {
                      onDir({
                        createReader() {
                          return {
                            readEntries(onEntries) {
                              onEntries([
                                { name: "" },
                                { name: "Hero8.rpgmvp" },
                              ]);
                            },
                          };
                        },
                      });
                    },
                  });
                },
              },
            },
          },
          { type: "face", name: "Hero8" },
        )
      ).width,
      96,
    );
    clearOptionalAssetCache();

    // URL 解析异常 / pathname 不足目录时回退普通加载
    const noDir = await loadOptionalAssetBitmap(
      {
        ...baseGame,
        location: { href: "chrome-extension://abc/index.html" },
        chrome: {
          runtime: {
            getPackageDirectoryEntry(callback) {
              callback({
                getDirectory() {
                  throw new Error("should not read a root-file path");
                },
              });
            },
          },
        },
      },
      { type: "face", name: "Hero9" },
    );
    assert.equal(noDir.width, 96);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("CompositeAssets：更多降级路径", async () => {
  const game = {};

  assert.equal(compositeSource(null, { type: "face", name: "A" }), null);
  assert.equal(
    compositeSource({ KCDev: { CompositeBitmaps: {} } }, { type: "face" }),
    null,
  );

  const throwingCache = {
    faceLayers: { Hero: [{ filename: "Hero", index: 0 }] },
    FACE_PREFIX: "faces/",
    cache: {
      get() {
        throw new Error("cache failed");
      },
    },
  };

  assert.deepEqual(
    compositeSource(
      { KCDev: { CompositeBitmaps: throwingCache } },
      { type: "face", name: "Hero" },
    ),
    {
      layers: [{ filename: "Hero", index: 0 }],
      bitmap: null,
      type: "face",
    },
  );

  assert.equal(
    await composeOptionalFace(
      game,
      { layers: [], bitmap: null, type: "face" },
      async () => null,
    ),
    null,
  );
  assert.equal(await composeOptionalFace(game, null, async () => null), null);

  // 没有 document / 上下文不可用
  assert.equal(
    await composeOptionalFace(
      {},
      {
        layers: [{ filename: "Hero", index: 0 }],
        bitmap: null,
        type: "face",
      },
      async () => ({ canvas: { width: 576, height: 288 } }),
    ),
    null,
  );

  const { canvas } = makeCanvas();
  canvas.getContext = () => null;
  assert.equal(
    await composeOptionalFace(
      { document: { createElement: () => canvas } },
      {
        layers: [{ filename: "Hero", index: 0 }],
        bitmap: null,
        type: "face",
      },
      async () => ({ canvas: { width: 576, height: 288 } }),
    ),
    null,
  );

  // 支持 _canvas / _image 字段
  const { canvas: okCanvas, drawCalls } = makeCanvas();
  const result = await composeOptionalFace(
    { document: { createElement: () => okCanvas } },
    {
      layers: [
        { filename: "Whole", index: -1 },
        { filename: "Sheet", index: 1 },
        { filename: "Missing", index: 0 },
      ],
      bitmap: null,
      type: "face",
    },
    async (name) => {
      if (name === "Whole") return { _image: { width: 800, height: 400 } };
      if (name === "Sheet") return { _canvas: { width: 576, height: 288 } };
      return null;
    },
  );

  assert.equal(result.canvas, okCanvas);
  assert.equal(drawCalls.length, 1 + 6 * 3);
});

test("loadOptionalAssetBitmap：合成脸图层使用缓存位图，加密加载失败返回 null", async () => {
  const drawCalls = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage: (...args) => drawCalls.push(args),
    }),
  };
  const layerBitmap = {
    isReady: () => true,
    canvas: { width: 576, height: 288 },
  };
  const kc = {
    faceLayers: {
      Combined: [{ filename: "Layer", index: 0 }],
      Layer: [{ filename: "Layer", index: 0 }],
    },
    FACE_PREFIX: "faces/",
    cache: new Map([["faces/Layer", { bitmap: layerBitmap }]]),
  };
  const game = {
    KCDev: { CompositeBitmaps: kc },
    ImageManager: { faceWidth: 144, faceHeight: 144 },
    document: { createElement: () => canvas },
  };

  const result = await loadOptionalAssetBitmap(game, {
    type: "face",
    name: "Combined",
  });
  assert.equal(result.canvas, canvas);
  assert.ok(drawCalls.length > 0);

  clearOptionalAssetCache();

  class FailingXHR {
    open() {}

    send() {
      queueMicrotask(() => this.onerror && this.onerror());
    }

    abort() {}
  }

  const encryptedGame = {
    ImageManager: {
      loadFace: () => ({ isError: () => true }),
    },
    Decrypter: {
      hasEncryptedImages: true,
      checkImgIgnore: () => false,
      extToEncryptExt: (url) => url,
      decryptArrayBuffer: () => new ArrayBuffer(0),
    },
    XMLHttpRequest: FailingXHR,
  };

  assert.equal(
    await loadOptionalAssetBitmap(encryptedGame, {
      type: "face",
      name: "Result",
    }),
    null,
  );
});

test("loadOptionalAssetBitmap：扩展包探测更多异常回调", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-optional-ext2-"));
  const { canvas } = makeCanvas();
  const baseGame = {
    location: { href: "chrome-extension://abc/www/index.html" },
    Image: makeFakeImageCtor(),
    document: { createElement: () => canvas },
  };

  try {
    // chrome getter 抛错
    const throwingChrome = {
      ...baseGame,
      get chrome() {
        throw new Error("chrome broken");
      },
    };
    assert.equal(
      (
        await loadOptionalAssetBitmap(throwingChrome, {
          type: "face",
          name: "GetChrome",
        })
      ).width,
      96,
    );
    clearOptionalAssetCache();

    // runtime 方法抛错
    assert.equal(
      (
        await loadOptionalAssetBitmap(
          {
            ...baseGame,
            chrome: {
              runtime: {
                getPackageDirectoryEntry() {
                  throw new Error("entry failed");
                },
              },
            },
          },
          { type: "face", name: "ThrowingEntry" },
        )
      ).width,
      96,
    );
    clearOptionalAssetCache();

    // onDir 回调参数无效 / readEntries 抛错
    for (const [name, makeDir] of [
      ["InvalidDir", () => null],
      [
        "ReaderThrows",
        () => ({
          createReader() {
            return {
              readEntries() {
                throw new Error("read failed");
              },
            };
          },
        }),
      ],
    ]) {
      const bitmap = await loadOptionalAssetBitmap(
        {
          ...baseGame,
          chrome: {
            runtime: {
              getPackageDirectoryEntry(callback) {
                callback({
                  getDirectory(_dir, _opts, onDir) {
                    onDir(makeDir());
                  },
                });
              },
            },
          },
        },
        { type: "face", name },
      );
      assert.equal(bitmap.width, 96);
      clearOptionalAssetCache();
    }

    // 回调被调用两次时忽略后续结果
    let callbacks = 0;
    const bitmap = await loadOptionalAssetBitmap(
      {
        ...baseGame,
        chrome: {
          runtime: {
            getPackageDirectoryEntry(callback) {
              callbacks += 1;
              callback(null);
              callback({
                getDirectory(_dir, _opts, onDir) {
                  onDir(null);
                },
              });
            },
          },
        },
      },
      { type: "face", name: "DoubleCallback" },
    );
    assert.equal(bitmap.width, 96);
    assert.equal(callbacks, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：文件探测的 require / URL 异常降级", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-optional-file2-"));
  const { canvas } = makeCanvas();
  const baseGame = {
    location: { href: pathToFileURL(path.join(dir, "index.html")).href },
    Image: makeFakeImageCtor(),
    document: { createElement: () => canvas },
  };

  try {
    fs.mkdirSync(path.join(dir, "img", "faces"), { recursive: true });
    fs.writeFileSync(path.join(dir, "img", "faces", "Hero.png"), "");

    // require('fs') 抛错
    const fsThrows = await loadOptionalAssetBitmap(
      {
        ...baseGame,
        require(name) {
          if (name === "fs") throw new Error("fs denied");
          return name === "path" ? path : {};
        },
      },
      { type: "face", name: "Hero" },
    );
    assert.equal(fsThrows.width, 96);
    clearOptionalAssetCache();

    // require('url') 抛错后回退手工解码
    let readdirCalls = 0;
    const withoutUrl = await loadOptionalAssetBitmap(
      {
        ...baseGame,
        require(name) {
          if (name === "fs") {
            return {
              readdirSync() {
                readdirCalls += 1;
                return ["Hero.png"];
              },
            };
          }
          if (name === "path") return path;
          throw new Error("url module unavailable");
        },
      },
      { type: "face", name: "Hero" },
    );
    assert.equal(withoutUrl.width, 96);
    assert.equal(readdirCalls, 1);
    clearOptionalAssetCache();

    // 缺少 path.basename 时放弃探测
    const invalidBase = await loadOptionalAssetBitmap(
      {
        ...baseGame,
        require(name) {
          if (name === "fs") return { readdirSync: () => [] };
          if (name === "path") return { dirname: path.dirname };
          return { fileURLToPath };
        },
      },
      { type: "face", name: "Hero" },
    );
    assert.equal(invalidBase.width, 96);
    clearOptionalAssetCache();

    // file URL 中百分号非法导致手工解码失败
    const malformed = await loadOptionalAssetBitmap(
      {
        ...baseGame,
        location: { href: "file:///tmp/%ZZ/index.html" },
        require(name) {
          if (name === "fs") return { readdirSync: () => ["Hero.png"] };
          if (name === "path") return path;
          return {};
        },
      },
      { type: "face", name: "Hero" },
    );
    assert.equal(malformed.width, 96);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：NW.js chrome-extension 页用 fs 探测缺失素材且不发请求", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-optional-nw-"));
  const originalNw = globalThis.nw;

  try {
    fs.mkdirSync(path.join(dir, "www", "img", "enemies"), {
      recursive: true,
    });
    fs.writeFileSync(path.join(dir, "www", "img", "enemies", "Exists.png"), "");
    fs.writeFileSync(
      path.join(dir, "www", "img", "enemies", "Encrypted.png_"),
      "",
    );

    const requests = [];
    class RecordingImage {
      constructor() {
        this.naturalWidth = 96;
        this.naturalHeight = 48;
      }
      set src(value) {
        requests.push(value);
        queueMicrotask(() => this.onload && this.onload());
      }
      get src() {
        return this._src;
      }
    }

    const { canvas } = makeCanvas();
    const makeExtGame = (overrides = {}) => ({
      location: {
        href: "chrome-extension://abcdef/www/index.html",
      },
      nw: { App: { startPath: dir } },
      Image: RecordingImage,
      document: { createElement: () => canvas },
      require(name) {
        if (name === "fs") return fs;
        if (name === "path") return path;
        if (name === "url") return { fileURLToPath };
        if (name === "process") return { cwd: () => "" };
        return null;
      },
      ...overrides,
    });

    const game = makeExtGame();

    assert.equal(
      await loadOptionalAssetBitmap(game, { type: "enemy", name: "Missing" }),
      null,
    );
    assert.equal(requests.length, 0, "缺失文件不应发起图片请求");

    // 加密扩展名也算存在（会走普通图片加载测试路径）。
    const existing = await loadOptionalAssetBitmap(game, {
      type: "enemy",
      name: "Exists",
    });
    assert.equal(existing.width, 96);
    assert.equal(requests.length, 1);
    assert.match(
      requests[0],
      /^chrome-extension:\/\/abcdef\/www\/img\/enemies\/Exists\.png$/,
    );
    clearOptionalAssetCache();

    // 只存在加密文件且游戏声明加密时，不请求不存在的 .png。
    clearOptionalAssetCache();
    const requestsBeforeEncrypted = requests.length;
    const encryptedGame = makeExtGame({
      Utils: { hasEncryptedImages: () => true },
      XMLHttpRequest: class {
        open(_method, url) {
          this.url = url;
        }
        send() {
          queueMicrotask(() => this.onerror && this.onerror());
        }
        abort() {}
      },
    });
    fs.writeFileSync(
      path.join(dir, "www", "img", "enemies", "OnlyEncrypted.png_"),
      "",
    );
    assert.equal(
      await loadOptionalAssetBitmap(encryptedGame, {
        type: "enemy",
        name: "OnlyEncrypted",
      }),
      null,
    );
    assert.equal(requests.length, requestsBeforeEncrypted);

    // startPath 指向 www 目录本身时去掉 URL 里的 /www/ 前缀。
    const wwwRootGame = makeExtGame({
      nw: { App: { startPath: path.join(dir, "www") } },
    });
    const fromWwwRoot = await loadOptionalAssetBitmap(wwwRootGame, {
      type: "enemy",
      name: "Exists",
    });
    assert.equal(fromWwwRoot.width, 96);
    clearOptionalAssetCache();

    // 没有 startPath 时回退 require('process').cwd()。
    const cwdGame = makeExtGame({
      nw: undefined,
      require(name) {
        if (name === "fs") return fs;
        if (name === "path") return path;
        if (name === "url") return { fileURLToPath };
        if (name === "process") return { cwd: () => path.join(dir, "www") };
        return null;
      },
    });
    assert.equal(
      await loadOptionalAssetBitmap(cwdGame, {
        type: "enemy",
        name: "Missing2",
      }),
      null,
    );
    clearOptionalAssetCache();

    // 全局 nw 的 startPath 也参与探测。
    globalThis.nw = { App: { startPath: dir } };
    const globalNwGame = makeExtGame({ nw: undefined });
    assert.equal(
      await loadOptionalAssetBitmap(globalNwGame, {
        type: "enemy",
        name: "Missing3",
      }),
      null,
    );
    delete globalThis.nw;
    clearOptionalAssetCache();

    // nw / require 异常、模块不完整、无效地址都安全退回原逻辑。
    const brokenNwGame = makeExtGame({
      Image: undefined,
      document: null,
      require(name) {
        if (name === "fs") return {};
        if (name === "path") return {};
        if (name === "process") {
          return {
            cwd() {
              throw new Error("cwd failed");
            },
          };
        }
        return null;
      },
    });
    Object.defineProperty(brokenNwGame, "nw", {
      get() {
        throw new Error("no nw");
      },
    });
    assert.equal(
      await loadOptionalAssetBitmap(brokenNwGame, {
        type: "enemy",
        name: "Missing4",
      }),
      null,
    );
    clearOptionalAssetCache();

    const throwingRequireGame = makeExtGame({
      Image: undefined,
      document: null,
      require() {
        throw new Error("require failed");
      },
    });
    assert.equal(
      await loadOptionalAssetBitmap(throwingRequireGame, {
        type: "enemy",
        name: "Missing5",
      }),
      null,
    );
    clearOptionalAssetCache();

    const emptyRootsGame = makeExtGame({
      Image: undefined,
      document: null,
      nw: { App: { startPath: "" } },
      require(name) {
        if (name === "fs") return fs;
        if (name === "path") return path;
        if (name === "process") return { cwd: () => "" };
        return null;
      },
    });
    assert.equal(
      await loadOptionalAssetBitmap(emptyRootsGame, {
        type: "enemy",
        name: "Missing6",
      }),
      null,
    );
    clearOptionalAssetCache();

    // URL 只含目录（没有文件名）时返回 null。
    const rootUrlGame = makeExtGame({
      location: { href: "chrome-extension://abcdef/" },
      Image: undefined,
      document: null,
    });
    assert.equal(
      await loadOptionalAssetBitmap(rootUrlGame, {
        type: "enemy",
        name: "",
      }),
      null,
    );
  } finally {
    if (originalNw === undefined) {
      delete globalThis.nw;
    } else {
      globalThis.nw = originalNw;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("loadOptionalAssetBitmap：敌人战斗图按侧视 / 正视选择 sv_enemies / enemies 目录", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-optional-side-"));

  try {
    fs.mkdirSync(path.join(dir, "www", "img", "sv_enemies"), {
      recursive: true,
    });
    fs.mkdirSync(path.join(dir, "www", "img", "enemies"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(dir, "www", "img", "sv_enemies", "Side.png"),
      "",
    );
    fs.writeFileSync(path.join(dir, "www", "img", "enemies", "Front.png"), "");

    const requests = [];
    class RecordingImage extends makeFakeImageCtor() {
      set src(value) {
        requests.push(value);
        super.src = value;
      }
    }

    const { canvas } = makeCanvas();
    const game = {
      location: { href: "chrome-extension://abcdef/www/index.html" },
      nw: { App: { startPath: dir } },
      Image: RecordingImage,
      document: { createElement: () => canvas },
      require(name) {
        if (name === "fs") return fs;
        if (name === "path") return path;
        if (name === "url") return { fileURLToPath };
        if (name === "process") return { cwd: () => "" };
        return null;
      },
    };

    const side = await loadOptionalAssetBitmap(game, {
      type: "enemy",
      name: "Side",
      sideView: true,
    });
    assert.ok(side, "侧视敌人战斗图应该加载成功");
    assert.equal(side.width, 96);
    assert.equal(requests.length, 1);
    assert.match(
      requests[0],
      /^chrome-extension:\/\/abcdef\/www\/img\/sv_enemies\/Side\.png$/,
    );

    clearOptionalAssetCache();

    const front = await loadOptionalAssetBitmap(game, {
      type: "enemy",
      name: "Front",
      sideView: false,
    });
    assert.ok(front, "正视敌人战斗图应该加载成功");
    assert.equal(requests.length, 2);
    assert.match(
      requests[1],
      /^chrome-extension:\/\/abcdef\/www\/img\/enemies\/Front\.png$/,
    );

    clearOptionalAssetCache();

    // 侧视游戏只有正视文件时不应跨目录回退，也不发错误请求。
    assert.equal(
      await loadOptionalAssetBitmap(game, {
        type: "enemy",
        name: "Front",
        sideView: true,
      }),
      null,
    );
    assert.equal(requests.length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
