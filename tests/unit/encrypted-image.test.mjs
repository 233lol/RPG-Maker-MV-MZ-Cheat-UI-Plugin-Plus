import test from "node:test";
import assert from "node:assert/strict";

import {
  encryptedImageState,
  loadEncryptedBitmap,
} from "../../cheat-engine/www/cheat/js/assets/EncryptedImage.js";

function makeEncryptedGame({ mv = true } = {}) {
  const created = {
    xhrs: [],
    images: [],
    bitmaps: [],
    blobs: [],
    objectUrls: [],
    revoked: [],
    decrypted: [],
    draws: [],
  };

  class FakeXHR {
    constructor() {
      this.status = 200;
      this.response = new ArrayBuffer(8);
      created.xhrs.push(this);
    }

    open(method, url) {
      this.method = method;
      this.url = url;
    }

    send() {
      this.sent = true;
    }

    abort() {
      this.aborted = true;

      if (this.abortThrows) {
        throw new Error("abort failed");
      }
    }
  }

  class FakeImage {
    constructor() {
      this.naturalWidth = 64;
      this.naturalHeight = 48;
      created.images.push(this);
    }

    set src(value) {
      this._src = value;
    }

    get src() {
      return this._src;
    }
  }

  class FakeBitmap {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this._context = {
        drawImage: (...args) => created.draws.push(args),
      };
      created.bitmaps.push(this);
    }

    _setDirty() {
      this.dirty = true;
    }
  }

  class FakeBlob {
    constructor(parts, options) {
      this.parts = parts;
      this.options = options;
      created.blobs.push(this);
    }
  }

  const urls = {
    createObjectURL(blob) {
      created.objectUrls.push(blob);
      return "blob:encrypted-1";
    },
    revokeObjectURL(url) {
      created.revoked.push(url);
    },
  };

  const game = {
    URL: urls,
    XMLHttpRequest: FakeXHR,
    Blob: FakeBlob,
    Image: FakeImage,
    Bitmap: FakeBitmap,
    location: { href: "file:///game/www/index.html" },
  };

  if (mv) {
    game.Decrypter = {
      extToEncryptExt(url) {
        return url.replace(/\.png$/, ".rpgmvp");
      },
      decryptArrayBuffer(buffer) {
        created.decrypted.push(buffer);
        return "mv-decrypted";
      },
    };
  } else {
    game.Utils = {
      decryptArrayBuffer(buffer) {
        created.decrypted.push(buffer);
        return "mz-decrypted";
      },
    };
  }

  return { game, created };
}

test("loadEncryptedBitmap：MV 解密、解码并绘制到 Bitmap", async () => {
  const { game, created } = makeEncryptedGame();

  const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);
  const xhr = created.xhrs[0];

  assert.equal(xhr.method, "GET");
  assert.equal(xhr.url, "img/faces/Hero.rpgmvp");
  assert.equal(xhr.responseType, "arraybuffer");
  assert.equal(xhr.timeout, 8000);
  assert.equal(xhr.sent, true, "请求必须真正调用 XMLHttpRequest.send()");
  assert.equal(typeof xhr.onload, "function");
  assert.equal(typeof xhr.onerror, "function");
  assert.equal(typeof xhr.ontimeout, "function");

  xhr.onload();

  assert.equal(created.decrypted.length, 1);
  assert.equal(created.blobs.length, 1);
  assert.deepEqual(created.blobs[0].parts, ["mv-decrypted"]);
  assert.deepEqual(created.blobs[0].options, { type: "image/png" });
  assert.equal(created.images.length, 1);
  assert.equal(created.images[0].src, "blob:encrypted-1");

  created.images[0].onload();
  const bitmap = await pending;

  assert.equal(bitmap, created.bitmaps[0]);
  assert.equal(bitmap.width, 64);
  assert.equal(bitmap.height, 48);
  assert.equal(bitmap.dirty, true);
  assert.deepEqual(created.draws, [[created.images[0], 0, 0]]);
  assert.deepEqual(created.revoked, ["blob:encrypted-1"]);
  assert.equal(xhr.aborted, undefined);
  assert.equal(xhr.onload, null);
  assert.equal(xhr.onerror, null);
  assert.equal(xhr.ontimeout, null);
});

test("loadEncryptedBitmap：MZ 使用 url + _ 与 Utils 解密，支持 width 回退", async () => {
  const { game, created } = makeEncryptedGame({ mv: false });

  class MzBitmap {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.context = { drawImage: (...args) => created.draws.push(args) };
      created.bitmaps.push(this);
    }
  }

  class MzImage {
    constructor() {
      this.naturalWidth = 0;
      this.width = 20;
      this.naturalHeight = 0;
      this.height = 10;
      created.images.push(this);
    }

    set src(value) {
      this._src = value;
    }
  }

  game.Bitmap = MzBitmap;
  game.Image = MzImage;

  const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", false);
  const xhr = created.xhrs[0];

  assert.equal(xhr.url, "img/faces/Hero.png_");
  xhr.onload();
  assert.deepEqual(created.blobs[0].parts, ["mz-decrypted"]);
  created.images[0].onload();

  const bitmap = await pending;
  assert.equal(bitmap.width, 20);
  assert.equal(bitmap.height, 10);
  assert.equal(bitmap.dirty, undefined);
});

test("loadEncryptedBitmap：缺少参数或 http 错误时 reject 并中止请求", async () => {
  await assert.rejects(
    loadEncryptedBitmap(null, "img/faces/Hero.png", true),
    /Encrypted image unavailable/,
  );
  await assert.rejects(
    loadEncryptedBitmap({}, "", true),
    /Encrypted image unavailable/,
  );

  const { game, created } = makeEncryptedGame();
  const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);

  created.xhrs[0].status = 404;
  created.xhrs[0].onload();

  await assert.rejects(pending, /Encrypted image unavailable/);
  assert.equal(created.xhrs[0].aborted, true);
  assert.equal(created.images.length, 0);
});

test("loadEncryptedBitmap：网络错误、超时与 decode 失败都 reject", async () => {
  for (const handler of ["onerror", "ontimeout"]) {
    const { game, created } = makeEncryptedGame();
    const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);

    created.xhrs[0][handler]();
    await assert.rejects(pending, /Encrypted image unavailable/);
    assert.equal(created.xhrs[0].aborted, true);
  }

  {
    const { game, created } = makeEncryptedGame();
    const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);

    created.xhrs[0].onload();
    created.images[0].onerror();
    await assert.rejects(pending, /Image decode failed/);
    assert.deepEqual(created.revoked, ["blob:encrypted-1"]);
  }
});

test("loadEncryptedBitmap：解密 / 对象 URL / 绘制失败都会 reject", async () => {
  {
    const { game, created } = makeEncryptedGame();
    game.Decrypter.decryptArrayBuffer = () => {
      throw new Error("bad decrypt");
    };
    const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);
    created.xhrs[0].onload();
    await assert.rejects(pending, /bad decrypt/);
  }

  {
    const { game, created } = makeEncryptedGame();
    game.URL.createObjectURL = () => {
      throw new Error("no blob url");
    };
    const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);
    created.xhrs[0].onload();
    await assert.rejects(pending, /no blob url/);
  }

  {
    const { game, created } = makeEncryptedGame();
    class EmptyImage extends game.Image {
      constructor() {
        super();
        this.naturalWidth = 0;
        this.naturalHeight = 0;
        this.width = 0;
        this.height = 0;
      }
    }
    game.Image = EmptyImage;
    const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);
    created.xhrs[0].onload();
    created.images[0].onload();
    await assert.rejects(pending, /Empty image/);
  }

  {
    const { game, created } = makeEncryptedGame();
    class NoContextBitmap {
      constructor() {
        created.bitmaps.push(this);
      }
    }
    game.Bitmap = NoContextBitmap;
    const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);
    created.xhrs[0].onload();
    created.images[0].onload();
    await assert.rejects(pending, /Image context unavailable/);
  }

  {
    const { game, created } = makeEncryptedGame();
    class ThrowingBitmap extends game.Bitmap {
      constructor(width, height) {
        super(width, height);
        this._context.drawImage = () => {
          throw new Error("draw failed");
        };
      }
    }
    game.Bitmap = ThrowingBitmap;
    const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);
    created.xhrs[0].onload();
    created.images[0].onload();
    await assert.rejects(pending, /draw failed/);
  }
});

test("loadEncryptedBitmap：构造请求抛错与 abort 抛错都能安全处理", async () => {
  const { game } = makeEncryptedGame();
  game.XMLHttpRequest = class {
    open() {
      throw new Error("open failed");
    }

    abort() {
      throw new Error("abort failed");
    }
  };

  await assert.rejects(
    loadEncryptedBitmap(game, "img/faces/Hero.png", true),
    /open failed/,
  );

  const sendThrows = makeEncryptedGame();
  sendThrows.game.XMLHttpRequest = class {
    open() {}

    send() {
      throw new Error("send failed");
    }

    abort() {
      throw new Error("abort failed");
    }
  };
  await assert.rejects(
    loadEncryptedBitmap(sendThrows.game, "img/faces/Hero.png", true),
    /send failed/,
  );

  const second = makeEncryptedGame();
  const pending = loadEncryptedBitmap(second.game, "img/faces/Hero.png", true);
  second.created.xhrs[0].abortThrows = true;
  second.created.xhrs[0].onerror();

  await assert.rejects(pending, /Encrypted image unavailable/);
});

test("loadEncryptedBitmap：超时定时器触发后 reject 并撤销 URL", async () => {
  const { game, created } = makeEncryptedGame();
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let timerCallback = null;
  let timeoutMs = null;
  const cleared = [];

  globalThis.setTimeout = (callback, ms) => {
    timerCallback = callback;
    timeoutMs = ms;
    return 77;
  };
  globalThis.clearTimeout = (id) => cleared.push(id);

  try {
    const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);
    assert.equal(timeoutMs, 8000);
    assert.equal(typeof timerCallback, "function");

    timerCallback();
    await assert.rejects(pending, /timed out/);
    assert.equal(created.xhrs[0].aborted, true);
    assert.deepEqual(cleared, [77]);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test("loadEncryptedBitmap：缺少 revokeObjectURL 时也能正常完成", async () => {
  const { game, created } = makeEncryptedGame();
  game.URL.revokeObjectURL = null;

  const pending = loadEncryptedBitmap(game, "img/faces/Hero.png", true);
  created.xhrs[0].onload();
  created.images[0].onload();

  assert.equal((await pending).width, 64);
});

test("encryptedImageState：覆盖忽略接口、异常与布尔属性", () => {
  assert.deepEqual(
    encryptedImageState(
      {
        Decrypter: { hasEncryptedImages: true },
      },
      "img/faces/Hero.png",
    ),
    { mv: true, mz: false },
  );

  assert.deepEqual(
    encryptedImageState(
      {
        Decrypter: {
          hasEncryptedImages: true,
          checkImgIgnore() {
            throw new Error("ignore check failed");
          },
        },
      },
      "img/faces/Hero.png",
    ),
    { mv: true, mz: false },
  );

  assert.equal(
    encryptedImageState(
      { Decrypter: { hasEncryptedImages: false } },
      "img/faces/Hero.png",
    ),
    null,
  );

  assert.equal(
    encryptedImageState(
      {
        Decrypter: {
          hasEncryptedImages: true,
          checkImgIgnore: true,
        },
      },
      "img/faces/Hero.png",
    ).mv,
    true,
  );

  assert.deepEqual(
    encryptedImageState(
      { Utils: { hasEncryptedImages: true } },
      "img/faces/Hero.png",
    ),
    { mv: false, mz: true },
  );

  assert.equal(
    encryptedImageState(
      { Utils: { hasEncryptedImages: false } },
      "img/faces/Hero.png",
    ),
    null,
  );

  assert.equal(
    encryptedImageState(
      {
        Utils: {
          hasEncryptedImages() {
            throw new Error("mz probe failed");
          },
        },
      },
      "img/faces/Hero.png",
    ),
    null,
  );

  assert.deepEqual(
    encryptedImageState(
      {
        Decrypter: {
          hasEncryptedImages: true,
          checkImgIgnore: () => false,
        },
        Utils: { hasEncryptedImages: () => true },
      },
      "img/faces/Hero.png",
    ),
    { mv: true, mz: true },
  );
});
