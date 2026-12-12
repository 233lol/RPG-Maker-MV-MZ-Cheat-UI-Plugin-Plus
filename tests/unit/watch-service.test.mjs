import test from "node:test";
import assert from "node:assert/strict";

import {
  WatchService,
  WATCH_OVERLAY_DEFAULTS,
  normalizeWatchEntries,
  normalizeWatchOverlaySettings,
  readWatchRows,
  subscribeWatchOverlay,
  toggleWatchEntry,
  watchKey,
} from "../../cheat-engine/www/cheat/js/WatchService.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

test("watchKey：只接受开关 / 变量和正整数 ID", () => {
  assert.equal(watchKey("switch", 3), "switch:3");
  assert.equal(watchKey("VARIABLE", "12"), "variable:12");
  assert.equal(watchKey("switch", 0), "");
  assert.equal(watchKey("other", 1), "");
  assert.equal(watchKey("switch", "x"), "");
});

test("normalizeWatchEntries：去重 / 截断 / 过滤非法值", () => {
  assert.deepEqual(
    normalizeWatchEntries([
      { type: "switch", id: 1 },
      { type: "switch", id: 1 },
      { type: "variable", id: 2 },
      { type: "bad", id: 3 },
      { type: "switch", id: 0 },
      null,
    ]),
    [
      { type: "switch", id: 1 },
      { type: "variable", id: 2 },
    ],
  );
  assert.deepEqual(normalizeWatchEntries(null), []);
});

test("toggleWatchEntry：添加 / 移除且不修改原数组", () => {
  const original = [{ type: "switch", id: 1 }];

  assert.deepEqual(toggleWatchEntry(original, "variable", 2), [
    { type: "switch", id: 1 },
    { type: "variable", id: 2 },
  ]);
  assert.deepEqual(toggleWatchEntry(original, "switch", 1), []);
  assert.deepEqual(toggleWatchEntry(original, "switch", 0), original);
  assert.deepEqual(original, [{ type: "switch", id: 1 }]);
});

test("WatchService：设置 / 查询 / 移除 / 清空", () => {
  WatchService.clear();
  assert.equal(WatchService.has("switch", 1), false);

  assert.equal(WatchService.toggle("switch", 1), true);
  assert.equal(WatchService.toggle("variable", 2), true);
  assert.deepEqual(WatchService.getEntries(), [
    { type: "switch", id: 1 },
    { type: "variable", id: 2 },
  ]);

  assert.equal(WatchService.toggle("switch", 1), false);
  assert.deepEqual(WatchService.getEntries(), [{ type: "variable", id: 2 }]);

  WatchService.remove("variable", 2);
  assert.deepEqual(WatchService.getEntries(), []);

  WatchService.toggle("switch", 3);
  WatchService.clear();
  assert.deepEqual(WatchService.getEntries(), []);

  WatchService.remove("bad", 1);
  WatchService.remove("switch", 0);
  assert.deepEqual(WatchService.getEntries(), []);
});

test("normalizeWatchOverlaySettings：默认关闭并限制不透明度", () => {
  assert.deepEqual(normalizeWatchOverlaySettings(null), WATCH_OVERLAY_DEFAULTS);
  assert.deepEqual(normalizeWatchOverlaySettings({ enabled: true }), {
    enabled: true,
    opacity: 0.9,
  });
  assert.deepEqual(
    normalizeWatchOverlaySettings({ enabled: true, opacity: 0.1 }),
    { enabled: true, opacity: 0.2 },
  );
  assert.deepEqual(
    normalizeWatchOverlaySettings({ enabled: "yes", opacity: 5 }),
    { enabled: false, opacity: 1 },
  );
});

test("readWatchRows：名称 / 开关 / 变量 / 缺省值", () => {
  const game = {
    $dataSystem: {
      switches: [null, "Door"],
      variables: [null, "Unused", "Count"],
    },
    $gameSwitches: { value: (id) => id === 1 },
    $gameVariables: {
      value: (id) => (id === 2 ? { nested: true } : 0),
    },
  };

  const rows = readWatchRows(game, [
    { type: "switch", id: 1 },
    { type: "variable", id: 2 },
    { type: "switch", id: 5 },
  ]);

  assert.equal(rows.length, 3);
  assert.equal(rows[0].name, "Door");
  assert.equal(rows[0].value, true);
  assert.equal(rows[0].valueText, t("watch.on"));
  assert.equal(rows[1].name, "Count");
  assert.equal(rows[1].valueText, '{"nested":true}');
  assert.equal(rows[2].name, `${t("watch.typeSwitch")} 5`);
  assert.equal(rows[2].valueText, t("watch.off"));

  assert.deepEqual(readWatchRows(null), []);
});

test("WatchService：读取 / 写入失败时降级", () => {
  const originalStorage = WatchService.storage;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  try {
    WatchService.storage = {
      getItem() {
        throw new Error("read failed");
      },
    };
    assert.deepEqual(WatchService.readStorage(), []);

    WatchService.storage = {
      getItem() {
        return JSON.stringify([{ type: "switch", id: 9 }]);
      },
    };
    assert.deepEqual(WatchService.readStorage(), [{ type: "switch", id: 9 }]);

    WatchService.storage = {
      setItem() {
        throw new Error("write failed");
      },
    };
    assert.doesNotThrow(() => WatchService.writeStorage());
  } finally {
    WatchService.storage = originalStorage;
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 2);
});

test("WatchService：浮层监听器抛错 / 循环对象 / 损坏存储都安全降级", () => {
  WatchService.clear();
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  const unsubscribe = subscribeWatchOverlay(() => {
    throw new Error("overlay listener failed");
  });

  try {
    assert.doesNotThrow(() =>
      WatchService.writeOverlaySettings({ enabled: true }),
    );
    assert.ok(warnings.length >= 1);

    // 循环引用无法 JSON.stringify 时显示空值
    const circular = {};
    circular.self = circular;
    const rows = readWatchRows(
      {
        $dataSystem: { variables: ["", "Loop"] },
        $gameVariables: { value: () => circular },
        $gameSwitches: { value: () => false },
      },
      [{ type: "variable", id: 1 }],
    );
    assert.equal(rows[0].valueText, "");

    // 损坏的监视列表 / 浮层设置按空数据降级
    WatchService.storage.setItem("data", "{bad");
    WatchService.storage.setItem("overlay", "{bad");
    assert.deepEqual(WatchService.readStorage(), []);
    assert.deepEqual(WatchService.readStorageFresh(), []);
    assert.equal(WatchService.readOverlaySettings().enabled, false);
    assert.equal(WatchService.readOverlaySettingsFresh().enabled, false);
  } finally {
    unsubscribe();
    WatchService.clear();
    console.warn = originalWarn;
  }
});
