import test from "node:test";
import assert from "node:assert/strict";

import MapPreview from "../../cheat-engine/www/cheat/components/MapPreview.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

function makePreview(overrides = {}) {
  return {
    ...MapPreview.methods,
    ...MapPreview.data.call({}),
    mapId: 0,
    x: 0,
    y: 0,
    width: 360,
    height: 220,
    $refs: {},
    $nextTick(callback) {
      callback();
    },
    ...overrides,
  };
}

test("MapPreview.watch：地图变化重新加载，坐标变化重绘", () => {
  let loads = 0;
  let draws = 0;
  const panel = makePreview({
    load() {
      loads++;
    },
    draw() {
      draws++;
    },
  });

  MapPreview.watch.mapId.call(panel);
  MapPreview.watch.x.call(panel);
  MapPreview.watch.y.call(panel);

  assert.equal(loads, 1);
  assert.equal(draws, 2);
});

test("MapPreview.mounted：挂载后立即加载", () => {
  let loads = 0;
  MapPreview.mounted.call({
    load() {
      loads++;
    },
  });
  assert.equal(loads, 1);
});

test("MapPreview.load：首次加载时创建事件数据库", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = {
    $dataMap: { width: 1, height: 1, data: [0] },
    $dataMapInfos: [null, { name: "Map" }],
    $dataCommonEvents: [],
    $dataTroops: [],
  };

  try {
    const panel = makePreview({ mapId: 1, db: null });
    await panel.load();

    assert.ok(panel.db);
    assert.equal(typeof panel.db.loadMapData, "function");
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MapPreview.load：opener 访问失败时回退当前窗口", async () => {
  const originalWindow = globalThis.window;
  const target = { __CHEAT_STANDALONE__: true };

  Object.defineProperty(target, "opener", {
    get() {
      throw new Error("cross-origin");
    },
  });
  globalThis.window = target;

  try {
    const panel = makePreview({
      mapId: 1,
      db: {
        async loadMapData() {
          return { width: 1, height: 1, data: [0] };
        },
      },
    });

    await panel.load();
    assert.equal(panel.hint, "");
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MapPreview.load：无地图 / 无游戏 / 无地图数据时显示提示", async () => {
  const panel = makePreview({ mapId: 0 });
  await panel.load();
  assert.equal(panel.hint, t("mapPreview.unavailable"));

  const originalWindow = globalThis.window;
  try {
    delete globalThis.window;
    panel.mapId = 1;
    await panel.load();
    assert.equal(panel.hint, t("mapPreview.unavailable"));

    globalThis.window = {};
    panel.db = {
      async loadMapData() {
        return null;
      },
    };
    await panel.load();
    assert.equal(panel.hint, t("mapPreview.unavailable"));

    panel.db = {
      async loadMapData() {
        return { width: 10, height: 10, data: [] };
      },
    };
    await panel.load();
    assert.equal(panel.hint, "");

    panel.db = {
      async loadMapData() {
        return { width: 10, height: 10 };
      },
    };
    await panel.load();
    assert.equal(panel.hint, t("mapPreview.unavailable"));
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MapPreview.load：加载完成后广播地图尺寸", async () => {
  const originalWindow = globalThis.window;
  const emitted = [];

  globalThis.window = {};

  try {
    const panel = makePreview({
      mapId: 7,
      $emit(event, payload) {
        emitted.push([event, payload]);
      },
      db: {
        async loadMapData() {
          return { width: 20, height: 15, data: [] };
        },
      },
    });

    await panel.load();

    assert.deepEqual(emitted, [
      ["loaded", { mapId: 7, width: 20, height: 15 }],
    ]);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MapPreview.draw：没有画布 / 没有地图数据时安全返回", () => {
  const panel = makePreview();

  assert.doesNotThrow(() => panel.draw());

  panel.mapData = { width: 10, height: 10, data: [] };
  panel.$refs = { canvas: null };
  assert.doesNotThrow(() => panel.draw());

  panel.$refs = { canvas: { getContext: () => null } };
  assert.doesNotThrow(() => panel.draw());
});

test("MapPreview.draw：素材渲染抛错时回退到网格", () => {
  const originalWindow = globalThis.window;
  delete globalThis.window;

  try {
    const panel = makePreview({
      mapId: 1,
      hint: "",
      mapData: { width: 4, height: 4, data: new Array(64).fill(0) },
      $refs: {
        canvas: {
          width: 80,
          height: 80,
          getContext: () => ({
            clearRect() {},
            fillRect() {},
            strokeRect() {},
            save() {},
            restore() {},
            beginPath() {},
            arc() {},
            fill() {},
            stroke() {},
            moveTo() {},
            lineTo() {},
            quadraticCurveTo() {},
            closePath() {},
            fillText() {},
          }),
        },
      },
    });

    assert.doesNotThrow(() => panel.draw());
    assert.equal(panel.hint, t("mapPreview.fallback"));
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MapPreview.load：独立窗口通过 opener 读取游戏", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = {
    __CHEAT_STANDALONE__: true,
    opener: {},
  };

  try {
    const panel = makePreview({
      mapId: 1,
      db: {
        async loadMapData() {
          return { width: 2, height: 2, data: [0, 0, 0, 0] };
        },
      },
    });

    await panel.load();
    assert.equal(panel.hint, "");
    assert.equal(panel.mapData.width, 2);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MapPreview.load：读取异常时显示错误信息", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = {};

  try {
    const panel = makePreview({
      mapId: 1,
      db: {
        async loadMapData() {
          throw new Error("read failed");
        },
      },
    });

    await panel.load();
    assert.equal(panel.hint, "read failed");
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MapPreview.draw：素材不可用时绘制网格回退", () => {
  const calls = [];
  const ctx = {
    clearRect: (...args) => calls.push(["clearRect", ...args]),
    fillRect: (...args) => calls.push(["fillRect", ...args]),
    strokeRect() {},
    save() {},
    restore() {},
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    fillText() {},
    set fillStyle(value) {
      this._fillStyle = value;
    },
    get fillStyle() {
      return this._fillStyle;
    },
    set strokeStyle(value) {
      this._strokeStyle = value;
    },
    get strokeStyle() {
      return this._strokeStyle;
    },
    set lineWidth(value) {
      this._lineWidth = value;
    },
    set font(value) {
      this._font = value;
    },
    set textAlign(value) {
      this._textAlign = value;
    },
    set textBaseline(value) {
      this._textBaseline = value;
    },
    set imageSmoothingEnabled(value) {
      this._imageSmoothingEnabled = value;
    },
  };
  const canvas = { width: 120, height: 80, getContext: () => ctx };
  const panel = makePreview({
    mapId: 1,
    hint: "",
    mapData: { width: 10, height: 10, data: new Array(400).fill(0) },
    $refs: { canvas },
  });
  const originalWindow = globalThis.window;

  globalThis.window = {
    $dataTilesets: [],
    $dataSystem: { tileSize: 48 },
    ImageManager: { loadTileset: () => null },
    Graphics: { frameCount: 0 },
    document: { createElement: () => canvas },
  };

  try {
    panel.draw();
    assert.equal(panel.hint, t("mapPreview.fallback"));
    assert.ok(calls.length > 0);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("MapPreview.load：请求被后续调用取代时丢弃旧结果", async () => {
  const originalWindow = globalThis.window;
  globalThis.window = {};

  try {
    let resolveFirst;
    const panel = makePreview({
      mapId: 1,
      db: {
        loadMapData() {
          return new Promise((resolve) => {
            resolveFirst = resolve;
          });
        },
      },
    });

    const pending = panel.load();
    panel.requestId += 1;
    resolveFirst({ width: 1, height: 1, data: [0] });
    await pending;

    assert.equal(panel.mapData, null);
  } finally {
    globalThis.window = originalWindow;
  }
});
