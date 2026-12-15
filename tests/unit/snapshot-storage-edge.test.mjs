import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import {
  canUseFileSystem,
  getBrowserStorage,
  getSnapshotDir,
  isSnapshotFileName,
  didSnapshotReadFail,
  normalizeSnapshot,
  readSnapshots,
  readSnapshotsFromBrowser,
  snapshotFileName,
  snapshotFilePath,
  updateSnapshotSummary,
  writeSnapshots,
  writeSnapshotsToBrowser,
  writeSnapshotsToFiles,
} from "../../cheat-engine/www/cheat/js/snapshot/storage.js";
import {
  MAX_SNAPSHOTS,
  STORAGE_KEY,
} from "../../cheat-engine/www/cheat/js/snapshot/types.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

const realRequire = createRequire(import.meta.url);
const realFs = realRequire("fs");

const originalWindow = globalThis.window;
const originalLocalStorage = globalThis.localStorage;
const originalRequire = globalThis.require;
const originalNw = globalThis.nw;

function makeSnapshot(overrides = {}) {
  return {
    version: 2,
    id: "snap-1",
    name: "Point",
    description: "",
    createdAt: 1000,
    mapId: 1,
    mapName: "Map",
    playtime: 10,
    steps: 2,
    gold: 3,
    currencyUnit: "G",
    variables: {},
    switches: {},
    actors: {},
    party: [],
    items: {},
    selfSwitches: {},
    mapEvents: {},
    location: undefined,
    screen: undefined,
    system: undefined,
    battle: undefined,
    enemies: undefined,
    plugins: {},
    ...overrides,
  };
}

function installBrowserStorage() {
  const values = new Map();

  globalThis.window = {};
  globalThis.localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
  delete globalThis.require;
  delete globalThis.nw;

  return values;
}

function installFileStorage(root, fsOverride) {
  globalThis.window = {};
  globalThis.nw = { App: { startPath: root } };
  globalThis.require = (name) => {
    if (name === "fs" && fsOverride) return fsOverride;
    if (name === "path") return path;
    return realRequire(name);
  };
}

function restoreGlobals() {
  globalThis.window = originalWindow;
  globalThis.localStorage = originalLocalStorage;

  if (originalRequire === undefined) {
    delete globalThis.require;
  } else {
    globalThis.require = originalRequire;
  }

  if (originalNw === undefined) {
    delete globalThis.nw;
  } else {
    globalThis.nw = originalNw;
  }
}

beforeEach(() => {
  restoreGlobals();
});

afterEach(() => {
  restoreGlobals();
});

test("快照存储辅助函数：文件名净化与识别", () => {
  assert.equal(isSnapshotFileName("snap-1.json"), true);
  assert.equal(isSnapshotFileName("snap-.json"), true);
  assert.equal(isSnapshotFileName("other.json"), false);
  assert.equal(isSnapshotFileName("snap-1.txt"), false);
  assert.equal(isSnapshotFileName("snap-1.json.bak"), false);

  assert.equal(snapshotFileName("snap-abc_1.2"), "snap-abc_1.2.json");
  assert.equal(snapshotFileName("a/b:c d"), "a_b_c_d.json");
  assert.equal(snapshotFileName("../../etc/passwd"), ".._.._etc_passwd.json");
});

test("normalizeSnapshot：拒绝无效结构并归一化类型", () => {
  assert.equal(normalizeSnapshot(null), null);
  assert.equal(normalizeSnapshot("snap"), null);
  assert.equal(normalizeSnapshot([]), null);
  assert.equal(normalizeSnapshot({ version: 3, id: "snap-1" }), null);
  assert.equal(normalizeSnapshot({ version: 2, id: "" }), null);
  assert.equal(normalizeSnapshot({ version: 2, id: 123 }), null);
  assert.equal(normalizeSnapshot({ version: 1, id: "snap-1" }).id, "snap-1");
  assert.equal(normalizeSnapshot({ version: "2", id: "snap-1" }).version, 2);

  const minimal = normalizeSnapshot({
    version: 2,
    id: "snap-min",
    name: "",
    description: 0,
    createdAt: "bad",
    mapId: "bad",
    playtime: "bad",
    steps: "bad",
    gold: "bad",
    variables: "bad",
    switches: "bad",
    actors: null,
    party: "not-array",
    items: "bad",
    selfSwitches: null,
    mapEvents: "bad",
    location: "bad",
    screen: null,
    system: 1,
    battle: "bad",
    enemies: null,
    plugins: "bad",
  });

  assert.equal(minimal.name, t("snapshot.defaultName"));
  assert.equal(minimal.description, "");
  assert.equal(minimal.createdAt, 0);
  assert.equal(minimal.mapId, 0);
  assert.equal(minimal.currencyUnit, "");
  assert.equal(minimal.playtime, 0);
  assert.equal(minimal.steps, 0);
  assert.equal(minimal.gold, 0);
  assert.deepEqual(minimal.variables, {});
  assert.deepEqual(minimal.switches, {});
  assert.deepEqual(minimal.actors, {});
  assert.deepEqual(minimal.party, []);
  assert.deepEqual(minimal.items, {});
  assert.deepEqual(minimal.selfSwitches, {});
  assert.deepEqual(minimal.mapEvents, {});
  assert.equal(minimal.location, undefined);
  assert.equal(minimal.screen, undefined);
  assert.equal(minimal.system, undefined);
  assert.equal(minimal.battle, undefined);
  assert.equal(minimal.enemies, undefined);
  assert.deepEqual(minimal.plugins, {});

  const legacy = normalizeSnapshot({ version: 1, id: "snap-old" });
  assert.equal(legacy.selfSwitches, undefined);
  assert.equal(legacy.location, undefined);
  assert.equal(legacy.plugins, undefined);

  const fullV2 = normalizeSnapshot({
    version: 2,
    id: "snap-full",
    name: "Full",
    description: "Desc",
    createdAt: 10,
    mapId: 2,
    mapName: "Cave",
    playtime: 3,
    steps: 4,
    gold: 5,
    currencyUnit: "G",
    variables: { 1: { name: "V", value: 1 } },
    switches: { 2: { name: "S", value: true } },
    actors: { 1: { name: "Hero" } },
    party: [1],
    items: { "item:1": { id: 1 } },
    selfSwitches: { "2,1,A": { name: "A", value: true } },
    mapEvents: { 1: { name: "Event" } },
    location: { player: { x: 1 } },
    screen: { brightness: 255 },
    system: { battleCount: 1 },
    battle: { inBattle: false },
    enemies: {},
    plugins: { p: { name: "p", value: 1 } },
  });

  assert.equal(fullV2.name, "Full");
  assert.equal(fullV2.mapName, "Cave");
  assert.deepEqual(fullV2.location, { player: { x: 1 } });
  assert.deepEqual(fullV2.screen, { brightness: 255 });
  assert.deepEqual(fullV2.system, { battleCount: 1 });
  assert.deepEqual(fullV2.battle, { inBattle: false });
  assert.deepEqual(fullV2.enemies, {});
  assert.deepEqual(fullV2.plugins, { p: { name: "p", value: 1 } });
});

test("浏览器存储：读取、过滤、排序与损坏数据标记", () => {
  assert.equal(canUseFileSystem(), false);
  const values = installBrowserStorage();
  const storage = getBrowserStorage();
  const key = storage.__browserStorageKey(STORAGE_KEY);

  assert.equal(getBrowserStorage(), storage);
  assert.equal(getSnapshotDir().endsWith("cheat-settings/snapshots"), true);

  assert.deepEqual(readSnapshotsFromBrowser(), []);
  assert.deepEqual(readSnapshots(), []);

  values.set(key, "not json");
  assert.deepEqual(readSnapshots(), []);
  assert.equal(didSnapshotReadFail(), true);

  values.set(key, JSON.stringify({ not: "array" }));
  assert.deepEqual(readSnapshots(), []);
  assert.equal(didSnapshotReadFail(), true);

  values.set(
    key,
    JSON.stringify([
      makeSnapshot({ id: "snap-old", createdAt: 10, name: undefined }),
      { version: 2 },
      makeSnapshot({ id: "snap-new", createdAt: 30 }),
      { version: 99, id: "snap-bad-version" },
      makeSnapshot({ id: "snap-mid", createdAt: 20 }),
    ]),
  );

  const list = readSnapshots();
  assert.deepEqual(
    list.map((item) => item.id),
    ["snap-new", "snap-mid", "snap-old"],
  );
  assert.equal(list[2].name, t("snapshot.defaultName"));
});

test("浏览器存储：写入异常只记录警告，写入会被截断", (ctx) => {
  installBrowserStorage();
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  ctx.after(() => {
    console.warn = originalWarn;
  });

  const storage = getBrowserStorage();
  const originalSetItem = storage.setItem;
  storage.setItem = () => {
    throw new Error("quota full");
  };

  try {
    assert.doesNotThrow(() => writeSnapshotsToBrowser([makeSnapshot()]));
  } finally {
    storage.setItem = originalSetItem;
  }
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /写入快照失败/);

  const many = Array.from({ length: MAX_SNAPSHOTS + 5 }, (_, index) =>
    makeSnapshot({ id: `snap-${index}`, createdAt: index }),
  );
  const written = writeSnapshots(many);
  assert.equal(written.length, MAX_SNAPSHOTS);
  assert.equal(writeSnapshots("not-array").length, 0);
});

test("updateSnapshotSummary：空名称回落默认值，说明去除首尾空白", () => {
  installBrowserStorage();
  const storage = getBrowserStorage();

  storage.setItem(
    STORAGE_KEY,
    JSON.stringify([
      makeSnapshot({ id: "snap-a", name: "Old", description: "D" }),
    ]),
  );

  const cleared = updateSnapshotSummary("snap-a", {
    name: "   ",
    description: "  New  ",
  });

  assert.equal(cleared[0].name, t("snapshot.defaultName"));
  assert.equal(cleared[0].description, "New");

  const untouched = updateSnapshotSummary("snap-a", {});
  assert.equal(untouched[0].name, t("snapshot.defaultName"));
  assert.equal(untouched[0].description, "New");

  const emptied = updateSnapshotSummary("snap-a", { description: "  " });
  assert.equal(emptied[0].description, "");

  const missing = updateSnapshotSummary("missing", { name: "X" });
  assert.equal(missing.length, 1);
  assert.equal(missing[0].name, t("snapshot.defaultName"));
});

test("文件存储：读取目录错误、损坏文件与别名过滤", (ctx) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-snap-edge-"));
  const dir = path.join(root, "www", "cheat-settings", "snapshots");
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  ctx.after(() => {
    console.warn = originalWarn;
    restoreGlobals();
    fs.rmSync(root, { recursive: true, force: true });
  });

  try {
    installFileStorage(root);
    assert.equal(canUseFileSystem(), true);
    assert.equal(snapshotFilePath("snap-a"), path.join(dir, "snap-a.json"));

    // 目录不存在（ENOENT）不算读取失败
    assert.deepEqual(readSnapshots(), []);
    assert.equal(didSnapshotReadFail(), false);

    installFileStorage(root, {
      ...realFs,
      readdirSync() {
        const error = new Error("denied");
        error.code = "EACCES";
        throw error;
      },
    });
    assert.deepEqual(readSnapshots(), []);
    assert.match(String(warnings.at(-1)[0]), /读取快照目录失败/);

    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "other.json"), "{}");
    fs.writeFileSync(path.join(dir, "snap-broken.json"), "{bad");
    fs.writeFileSync(
      path.join(dir, "snap-invalid.json"),
      JSON.stringify({ version: 99, id: "snap-invalid" }),
    );
    fs.writeFileSync(
      path.join(dir, "snap-legacy.json"),
      JSON.stringify({ version: 1, id: "snap-legacy", createdAt: 5 }),
    );

    installFileStorage(root);
    const loaded = readSnapshots();
    assert.deepEqual(
      loaded.map((item) => item.id),
      ["snap-legacy"],
    );
    assert.equal(loaded[0].name, t("snapshot.defaultName"));
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("读取快照文件失败")),
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("文件存储：写入时的目录、清理、删除与原子写失败都被隔离", (ctx) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-snap-write-"));
  const dir = path.join(root, "www", "cheat-settings", "snapshots");
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  ctx.after(() => {
    console.warn = originalWarn;
    restoreGlobals();
    fs.rmSync(root, { recursive: true, force: true });
  });

  try {
    // mkdir 失败时直接返回
    installFileStorage(root, {
      ...realFs,
      mkdirSync() {
        throw new Error("mkdir failed");
      },
    });
    writeSnapshotsToFiles([makeSnapshot({ id: "snap-mkdir" })]);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("创建快照目录失败")),
    );
    assert.equal(fs.existsSync(dir), false);

    // 清理旧快照时 readdir 失败，仍继续写入新快照
    fs.mkdirSync(dir, { recursive: true });
    installFileStorage(root, {
      ...realFs,
      readdirSync(target) {
        if (path.resolve(String(target)) === path.resolve(dir)) {
          throw new Error("readdir failed");
        }
        return realFs.readdirSync(target);
      },
    });
    writeSnapshotsToFiles([makeSnapshot({ id: "snap-after-readdir" })]);
    assert.equal(
      warnings.some((entry) => String(entry[0]).includes("清理旧快照失败")),
      true,
    );
    assert.equal(
      fs.existsSync(path.join(dir, "snap-after-readdir.json")),
      true,
    );

    // 删除旧文件失败时继续
    fs.writeFileSync(path.join(dir, "snap-stale.json"), "{}");
    installFileStorage(root, {
      ...realFs,
      unlinkSync(target) {
        if (String(target).endsWith("snap-stale.json")) {
          throw new Error("unlink failed");
        }
        return realFs.unlinkSync(target);
      },
    });
    writeSnapshotsToFiles([makeSnapshot({ id: "snap-after-unlink" })]);
    assert.equal(fs.existsSync(path.join(dir, "snap-stale.json")), true);
    assert.equal(fs.existsSync(path.join(dir, "snap-after-unlink.json")), true);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("删除旧快照文件失败")),
    );

    // 单个快照写入失败不影响其他快照
    installFileStorage(root, {
      ...realFs,
      openSync(target, ...args) {
        if (String(target).includes("snap-fail")) {
          throw new Error("disk full");
        }
        return realFs.openSync(target, ...args);
      },
    });
    writeSnapshotsToFiles([
      makeSnapshot({ id: "snap-good" }),
      makeSnapshot({ id: "snap-fail" }),
    ]);
    assert.equal(fs.existsSync(path.join(dir, "snap-good.json")), true);
    assert.equal(fs.existsSync(path.join(dir, "snap-fail.json")), false);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("写入快照失败")),
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
