import test from "node:test";
import assert from "node:assert/strict";

import {
  bottomScrollTop,
  isNearBottom,
  readMessageLogViewState,
  recordMessageLogScroll,
  resetMessageLogViewState,
  resolveMessageLogScrollTop,
  writeMessageLogViewState,
} from "../../cheat-engine/www/cheat/js/message/MessageLogScroll.js";
import { parseMessageTextParts } from "../../cheat-engine/www/cheat/js/message/MessageParts.js";
import MessageIcon, {
  iconSourceRect,
} from "../../cheat-engine/www/cheat/components/MessageIcon.js";
import MessagePortrait, {
  containRect,
  faceSourceRect,
} from "../../cheat-engine/www/cheat/components/MessagePortrait.js";
import MessageTextContent from "../../cheat-engine/www/cheat/components/MessageTextContent.js";
import { clearOptionalAssetCache } from "../../cheat-engine/www/cheat/js/assets/OptionalBitmap.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

function createCanvas(width = 22, height = 22) {
  const calls = [];
  const ctx = {
    calls,
    imageSmoothingEnabled: true,
    clearRect(...args) {
      calls.push(["clearRect", ...args]);
    },
    drawImage(...args) {
      calls.push(["drawImage", ...args]);
    },
  };

  return {
    canvas: { width, height, getContext: () => ctx },
    ctx,
  };
}

function drawCalls(ctx) {
  return ctx.calls.filter(([name]) => name === "drawImage");
}

test("消息滚动：底部判定、恢复位置与状态重置", () => {
  resetMessageLogViewState();
  assert.deepEqual(readMessageLogViewState(), {
    scrollTop: 0,
    followLatest: true,
    known: false,
  });

  assert.equal(isNearBottom(null), true);
  assert.equal(
    isNearBottom({ scrollTop: 0, clientHeight: 100, scrollHeight: 100 }),
    true,
  );
  assert.equal(
    isNearBottom({ scrollTop: 10, clientHeight: 100, scrollHeight: 300 }),
    false,
  );
  assert.equal(
    isNearBottom({ scrollTop: 170, clientHeight: 100, scrollHeight: 300 }, 30),
    true,
  );

  assert.equal(bottomScrollTop(null), 0);
  assert.equal(
    bottomScrollTop({ scrollTop: 0, clientHeight: 100, scrollHeight: 300 }),
    200,
  );

  const recorded = recordMessageLogScroll({
    scrollTop: 120,
    clientHeight: 100,
    scrollHeight: 300,
  });

  assert.deepEqual(recorded, {
    scrollTop: 120,
    followLatest: false,
    known: true,
  });

  assert.equal(
    resolveMessageLogScrollTop(recorded, {
      scrollTop: 0,
      clientHeight: 100,
      scrollHeight: 300,
    }),
    120,
  );

  writeMessageLogViewState({ followLatest: true });
  assert.equal(
    resolveMessageLogScrollTop(readMessageLogViewState(), {
      scrollTop: 0,
      clientHeight: 100,
      scrollHeight: 300,
    }),
    200,
  );

  resetMessageLogViewState();
  assert.equal(readMessageLogViewState().known, false);
});

test("消息文本分段：文本与图标交替", () => {
  assert.deepEqual(parseMessageTextParts(""), []);
  assert.deepEqual(parseMessageTextParts("hello"), [{ text: "hello" }]);
  assert.deepEqual(parseMessageTextParts("[icon 3]Hi[icon 4]"), [
    { icon: 3 },
    { text: "Hi" },
    { icon: 4 },
  ]);
  assert.deepEqual(parseMessageTextParts(null), []);
});

test("图标 / 头像：源矩形与等比缩放", () => {
  assert.deepEqual(iconSourceRect(0), { sx: 0, sy: 0, sw: 32, sh: 32 });
  assert.deepEqual(iconSourceRect(17), { sx: 32, sy: 32, sw: 32, sh: 32 });
  assert.deepEqual(iconSourceRect(-3), { sx: 0, sy: 0, sw: 32, sh: 32 });
  assert.deepEqual(iconSourceRect(17, 48), { sx: 48, sy: 48, sw: 48, sh: 48 });
  assert.deepEqual(iconSourceRect(0, 0), { sx: 0, sy: 0, sw: 32, sh: 32 });

  assert.deepEqual(faceSourceRect(0), { sx: 0, sy: 0, sw: 144, sh: 144 });
  assert.deepEqual(faceSourceRect(5), { sx: 144, sy: 144, sw: 144, sh: 144 });

  // 非标准尺寸的 4x2 合成脸图按实际格子切分
  assert.deepEqual(faceSourceRect(5, 800, 400), {
    sx: 200,
    sy: 200,
    sw: 200,
    sh: 200,
  });
  // 单张自定义立绘不再按 4x2 切
  assert.deepEqual(faceSourceRect(3, 300, 300), {
    sx: 0,
    sy: 0,
    sw: 300,
    sh: 300,
  });
  assert.deepEqual(faceSourceRect(1, 0, 0), {
    sx: 144,
    sy: 0,
    sw: 144,
    sh: 144,
  });

  assert.deepEqual(containRect(0, 0, 56), { dx: 0, dy: 0, dw: 56, dh: 56 });
  assert.deepEqual(containRect(100, 50, 50), {
    dx: 0,
    dy: 12.5,
    dw: 50,
    dh: 25,
  });
});

test("组件声明：默认值与文本分段 computed", () => {
  assert.equal(MessageIcon.props.size.default, 22);
  assert.equal(MessagePortrait.props.faceIndex.default, 0);
  assert.equal(MessageTextContent.props.text.default, "");

  const parts = MessageTextContent.computed.parts.call({ text: "[icon 1]a" });
  assert.deepEqual(parts, [{ icon: 1 }, { text: "a" }]);

  assert.equal(
    MessagePortrait.computed.label.call({ speaker: "Hero" }),
    t("messageLog.portraitAlt", { name: "Hero" }),
  );
  assert.equal(
    MessagePortrait.computed.label.call({ speaker: "" }),
    t("messageLog.portraitUnavailable"),
  );
});

test("MessageIcon.draw：缺少画布 / ImageManager 时安全返回", () => {
  const originalImageManager = globalThis.ImageManager;
  const { canvas } = createCanvas();

  try {
    const panel = { index: 0, $refs: {} };
    assert.doesNotThrow(() => MessageIcon.methods.draw.call(panel));

    delete globalThis.ImageManager;
    assert.doesNotThrow(() =>
      MessageIcon.methods.draw.call({ index: 0, $refs: { canvas } }),
    );
  } finally {
    globalThis.ImageManager = originalImageManager;
  }
});

test("MessageIcon.draw：图片就绪时按图标矩形绘制", () => {
  const originalImageManager = globalThis.ImageManager;
  const image = { tag: "bitmap" };
  const { canvas, ctx } = createCanvas(22, 22);

  globalThis.ImageManager = {
    loadSystem(name) {
      assert.equal(name, "IconSet");
      return { isReady: () => true, canvas: image };
    },
  };

  try {
    MessageIcon.methods.draw.call({ index: 17, size: 22, $refs: { canvas } });

    assert.equal(ctx.imageSmoothingEnabled, false);
    assert.deepEqual(drawCalls(ctx), [
      ["drawImage", image, 32, 32, 32, 32, 0, 0, 22, 22],
    ]);

    const customImage = { width: 768, height: 768 };
    globalThis.ImageManager.loadSystem = () => ({
      isReady: () => true,
      canvas: customImage,
    });
    MessageIcon.methods.draw.call({ index: 17, size: 22, $refs: { canvas } });

    assert.deepEqual(drawCalls(ctx).at(-1), [
      "drawImage",
      customImage,
      48,
      48,
      48,
      48,
      0,
      0,
      22,
      22,
    ]);
  } finally {
    globalThis.ImageManager = originalImageManager;
  }
});

test("MessageIcon.draw：图片未就绪时等加载完成再绘制，过期请求不再绘制", () => {
  const originalImageManager = globalThis.ImageManager;
  const image = { tag: "bitmap" };
  const { canvas, ctx } = createCanvas(22, 22);
  const listeners = [];
  let ready = false;

  globalThis.ImageManager = {
    loadSystem() {
      return {
        isReady: () => ready,
        canvas: image,
        addLoadListener(callback) {
          listeners.push(callback);
        },
      };
    },
  };

  try {
    const panel = { index: 0, size: 22, $refs: { canvas } };

    MessageIcon.methods.draw.call(panel);
    MessageIcon.methods.draw.call(panel);
    assert.equal(listeners.length, 2);
    assert.deepEqual(drawCalls(ctx), []);

    // 第一次请求已经过期：即使图片加载完成也不应覆盖当前图标。
    ready = true;
    listeners[0]();
    assert.deepEqual(drawCalls(ctx), []);

    listeners[1]();
    assert.equal(drawCalls(ctx).length, 1);

    // beforeUnmount 会让未完成的请求失效。
    MessageIcon.beforeUnmount.call(panel);
    assert.equal(panel._request, null);
  } finally {
    globalThis.ImageManager = originalImageManager;
  }
});

test("MessageIcon.draw：画布上下文缺失或绘制抛错时不崩溃", () => {
  const originalImageManager = globalThis.ImageManager;
  const image = { tag: "bitmap" };
  const listeners = [];
  const brokenContext = {
    width: 22,
    height: 22,
    getContext: () => null,
  };

  globalThis.ImageManager = {
    loadSystem() {
      return {
        isReady: () => true,
        canvas: image,
        addLoadListener(callback) {
          listeners.push(callback);
        },
      };
    },
  };

  try {
    MessageIcon.methods.draw.call({
      index: 0,
      size: 22,
      $refs: { canvas: brokenContext },
    });
    assert.equal(listeners.length, 1);
    assert.doesNotThrow(() => listeners[0]());

    const throwingCanvas = {
      width: 22,
      height: 22,
      getContext: () => ({
        clearRect() {},
        drawImage() {
          throw new Error("draw failed");
        },
      }),
    };

    assert.doesNotThrow(() =>
      MessageIcon.methods.draw.call({
        index: 0,
        size: 22,
        $refs: { canvas: throwingCanvas },
      }),
    );
  } finally {
    globalThis.ImageManager = originalImageManager;
  }
});

test("MessagePortrait.draw：头像按脸部矩形绘制并标记 ready", async () => {
  const originalImageManager = globalThis.ImageManager;
  const originalWindow = globalThis.window;
  const image = { tag: "face" };
  const { canvas, ctx } = createCanvas(56, 56);

  globalThis.window = globalThis;
  globalThis.ImageManager = {
    loadFace(name) {
      assert.equal(name, "Actor1");
      return { isReady: () => true, canvas: image };
    },
  };

  clearOptionalAssetCache();

  try {
    const panel = {
      faceName: "Actor1",
      faceIndex: 5,
      pictureName: "",
      speaker: "Hero",
      ready: false,
      size: 56,
      $refs: { canvas },
    };

    await MessagePortrait.methods.draw.call(panel);

    assert.equal(panel.ready, true);
    assert.deepEqual(drawCalls(ctx), [
      ["drawImage", image, 144, 144, 144, 144, 0, 0, 56, 56],
    ]);

    MessagePortrait.beforeUnmount.call(panel);
    assert.equal(panel._request, null);
  } finally {
    globalThis.ImageManager = originalImageManager;
    globalThis.window = originalWindow;
  }
});

test("MessagePortrait.draw：自定义 4x2 合成脸图按实际格子绘制", async () => {
  const originalImageManager = globalThis.ImageManager;
  const originalWindow = globalThis.window;
  const image = { tag: "composite" };
  const { canvas, ctx } = createCanvas(56, 56);

  globalThis.window = globalThis;
  globalThis.ImageManager = {
    loadFace() {
      return {
        isReady: () => true,
        canvas: image,
        width: 800,
        height: 400,
      };
    },
  };

  clearOptionalAssetCache();

  try {
    const panel = {
      faceName: "Composite",
      faceIndex: 5,
      pictureName: "",
      ready: false,
      size: 56,
      $refs: { canvas },
    };

    await MessagePortrait.methods.draw.call(panel);

    assert.equal(panel.ready, true);
    assert.deepEqual(drawCalls(ctx), [
      ["drawImage", image, 200, 200, 200, 200, 0, 0, 56, 56],
    ]);
  } finally {
    globalThis.ImageManager = originalImageManager;
    globalThis.window = originalWindow;
  }
});

test("MessagePortrait.draw：立绘按原始比例居中缩放", async () => {
  const originalImageManager = globalThis.ImageManager;
  const originalWindow = globalThis.window;
  const image = { tag: "picture" };
  const { canvas, ctx } = createCanvas(56, 56);

  globalThis.window = globalThis;
  globalThis.ImageManager = {
    loadPicture(name) {
      assert.equal(name, "Portrait");
      return {
        isReady: () => true,
        canvas: image,
        width: 112,
        height: 56,
      };
    },
  };

  clearOptionalAssetCache();

  try {
    const panel = {
      faceName: "",
      faceIndex: 0,
      pictureName: "Portrait",
      ready: false,
      size: 56,
      $refs: { canvas },
    };

    await MessagePortrait.methods.draw.call(panel);

    assert.equal(panel.ready, true);
    assert.deepEqual(drawCalls(ctx), [
      ["drawImage", image, 0, 0, 112, 56, 0, 14, 56, 28],
    ]);
  } finally {
    globalThis.ImageManager = originalImageManager;
    globalThis.window = originalWindow;
  }
});

test("MessagePortrait.draw：异步加载、缺少画布与异常都安全降级", async () => {
  const originalImageManager = globalThis.ImageManager;
  const originalWindow = globalThis.window;
  const image = { tag: "face" };
  const { canvas } = createCanvas(56, 56);
  let ready = false;

  globalThis.window = globalThis;
  globalThis.ImageManager = {
    loadFace() {
      return {
        isReady: () => ready,
        canvas: image,
      };
    },
    loadPicture() {
      throw new Error("load failed");
    },
  };

  clearOptionalAssetCache();

  try {
    const panel = {
      faceName: "Actor1",
      faceIndex: 0,
      pictureName: "",
      ready: false,
      size: 56,
      $refs: {},
    };

    assert.doesNotThrow(() => MessagePortrait.methods.draw.call(panel));
    assert.equal(panel.ready, false);

    panel.$refs = { canvas };
    const pending = MessagePortrait.methods.draw.call(panel);
    assert.equal(panel.ready, false);

    ready = true;
    await pending;
    assert.equal(panel.ready, true);

    const picturePanel = {
      ...panel,
      faceName: "",
      pictureName: "Portrait",
      ready: true,
    };

    await MessagePortrait.methods.draw.call(picturePanel);
    assert.equal(picturePanel.ready, false);

    // 既没有脸图也没有立绘时不加载图片，保持占位状态。
    const emptyPanel = {
      ...panel,
      faceName: "",
      pictureName: "",
      ready: true,
    };
    assert.doesNotThrow(() => MessagePortrait.methods.draw.call(emptyPanel));
    assert.equal(emptyPanel.ready, false);

    await MessagePortrait.methods.draw.call({
      ...panel,
      faceName: "Actor2",
      $refs: { canvas: { width: 56, height: 56, getContext: () => null } },
    });
  } finally {
    globalThis.ImageManager = originalImageManager;
    globalThis.window = originalWindow;
  }
});

test("MessageIcon / MessagePortrait：watch / mounted 触发重绘，卸载清理请求标记", () => {
  const calls = [];
  const icon = {
    index: 0,
    size: 22,
    draw() {
      calls.push("icon");
    },
  };

  MessageIcon.watch.index.call(icon);
  MessageIcon.watch.size.call(icon);
  MessageIcon.mounted.call(icon);
  assert.equal(calls.length, 3);
  icon._request = {};
  MessageIcon.beforeUnmount.call(icon);
  assert.equal(icon._request, null);

  const portrait = {
    draw() {
      calls.push("portrait");
    },
  };

  MessagePortrait.watch.faceName.call(portrait);
  MessagePortrait.watch.faceIndex.call(portrait);
  MessagePortrait.watch.pictureName.call(portrait);
  MessagePortrait.mounted.call(portrait);
  assert.equal(calls.filter((call) => call === "portrait").length, 4);
  portrait._request = {};
  MessagePortrait.beforeUnmount.call(portrait);
  assert.equal(portrait._request, null);

  assert.deepEqual(MessagePortrait.data.call({}), { ready: false, size: 56 });
});
