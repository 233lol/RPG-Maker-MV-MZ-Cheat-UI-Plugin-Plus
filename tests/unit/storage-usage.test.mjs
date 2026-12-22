import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  STORAGE_CATEGORY_IDS,
  cleanupCorruptSettings,
  cleanupTemporaryFiles,
  collectStorageUsage,
  formatStorageBytes,
} from "../../cheat-engine/www/cheat/js/StorageUsage.js";

function makeStorage(entries) {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test("collectStorageUsage：按类别统计 cheat-settings 目录占用", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-storage-"));

  try {
    fs.mkdirSync(path.join(root, "save-backups", "sub"), { recursive: true });
    fs.writeFileSync(path.join(root, "save-backups", "index.json"), "12345");
    fs.writeFileSync(path.join(root, "save-backups", "sub", "a.json"), "123");
    fs.mkdirSync(path.join(root, "snapshots"));
    fs.writeFileSync(path.join(root, "snapshots", "one.json"), "1234567");
    fs.writeFileSync(path.join(root, "message-log.json"), "abc");
    fs.writeFileSync(path.join(root, "appearance.json.corrupt-100"), "1234");
    fs.writeFileSync(path.join(root, "appearance.json.123.tmp"), "12");
    fs.writeFileSync(path.join(root, "appearance.json"), "1");

    const usage = collectStorageUsage({
      settingsDir: root,
      fs,
      path,
    });

    assert.equal(usage.mode, "filesystem");
    assert.equal(usage.settingsDir, root);
    assert.deepEqual(
      usage.entries.map((entry) => entry.id),
      STORAGE_CATEGORY_IDS,
    );
    const byId = Object.fromEntries(
      usage.entries.map((entry) => [entry.id, entry]),
    );

    assert.deepEqual(byId.saveBackups, {
      id: "saveBackups",
      bytes: 8,
      files: 2,
    });
    assert.deepEqual(byId.snapshots, { id: "snapshots", bytes: 7, files: 1 });
    assert.deepEqual(byId.messageLog, { id: "messageLog", bytes: 3, files: 1 });
    assert.deepEqual(byId.corrupt, { id: "corrupt", bytes: 4, files: 1 });
    assert.deepEqual(byId.temporary, { id: "temporary", bytes: 2, files: 1 });
    assert.deepEqual(byId.other, { id: "other", bytes: 1, files: 1 });
    assert.equal(usage.totalBytes, 25);

    // 目录不存在 / 读取异常安全返回
    const missing = collectStorageUsage({
      settingsDir: path.join(root, "does-not-exist"),
      fs,
      path,
    });
    assert.equal(missing.mode, "filesystem");
    assert.equal(missing.totalBytes, 0);

    const brokenFs = {
      existsSync: () => {
        throw new Error("boom");
      },
    };
    const broken = collectStorageUsage({
      settingsDir: root,
      fs: brokenFs,
      path,
    });
    assert.equal(broken.mode, "unavailable");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("cleanupCorruptSettings / cleanupTemporaryFiles：删除匹配文件并返回释放字节", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-cleanup-"));

  try {
    fs.mkdirSync(path.join(root, "save-backups"), { recursive: true });
    fs.writeFileSync(path.join(root, "a.json.corrupt-1"), "12");
    fs.writeFileSync(
      path.join(root, "save-backups", "b.json.corrupt-2"),
      "345",
    );
    fs.writeFileSync(path.join(root, "x.json.1.tmp"), "1234");
    fs.writeFileSync(path.join(root, "save-backups", "y.tmp"), "5");
    fs.writeFileSync(path.join(root, "keep.json"), "1");

    const corrupt = cleanupCorruptSettings({ settingsDir: root, fs, path });
    assert.deepEqual(corrupt, { removed: 2, bytes: 5 });

    const temp = cleanupTemporaryFiles({ settingsDir: root, fs, path });
    assert.deepEqual(temp, { removed: 2, bytes: 5 });

    assert.equal(fs.existsSync(path.join(root, "keep.json")), true);
    assert.equal(fs.existsSync(path.join(root, "a.json.corrupt-1")), false);

    // 不存在目录 / 空 storage 安全返回
    assert.deepEqual(
      cleanupCorruptSettings({
        settingsDir: path.join(root, "missing"),
        fs,
        path,
      }),
      { removed: 0, bytes: 0 },
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("collectStorageUsage：浏览器 localStorage 估算与清理", () => {
  const storage = makeStorage({
    "./www/cheat-settings/appearance.json:data": "[]",
    "./www/cheat-settings/save-backups/index.json:data": "1234",
    "./www/cheat-settings/snapshots/list.json:data": "12",
    "./www/cheat-settings/message-log.json:data": "abc",
    "./www/cheat-settings/appearance.json.corrupt-9:data": "corrupt",
    "./www/cheat-settings/a.tmp:data": "tmp",
    "other-prefix:data": "ignored",
  });

  const usage = collectStorageUsage({ storage });

  assert.equal(usage.mode, "browser");
  const byId = Object.fromEntries(
    usage.entries.map((entry) => [entry.id, entry]),
  );

  assert.equal(byId.other.files, 1);
  assert.ok(byId.other.bytes > 0);
  assert.equal(
    usage.entries.reduce((sum, entry) => sum + entry.files, 0),
    6,
    "其他前缀的 localStorage key 不应计入",
  );
  assert.equal(byId.saveBackups.files, 1);
  assert.equal(byId.snapshots.files, 1);
  assert.equal(byId.messageLog.files, 1);
  assert.equal(byId.corrupt.files, 1);
  assert.equal(byId.temporary.files, 1);
  assert.ok(usage.totalBytes > 0);

  const corrupt = cleanupCorruptSettings({ storage });
  assert.equal(corrupt.removed, 1);
  assert.equal(
    storage.getItem("./www/cheat-settings/appearance.json.corrupt-9:data"),
    null,
  );

  const temp = cleanupTemporaryFiles({ storage });
  assert.equal(temp.removed, 1);
  assert.equal(storage.getItem("./www/cheat-settings/a.tmp:data"), null);
  // 未匹配的 key 不受影响
  assert.equal(storage.getItem("other-prefix:data"), "ignored");

  assert.deepEqual(collectStorageUsage({ storage: null }).mode, "unavailable");
  assert.deepEqual(cleanupCorruptSettings({ storage: null }), {
    removed: 0,
    bytes: 0,
  });
});

test("formatStorageBytes：B / KB / MB 与非法值", () => {
  assert.equal(formatStorageBytes(0), "0 B");
  assert.equal(formatStorageBytes("bad"), "0 B");
  assert.equal(formatStorageBytes(512), "512 B");
  assert.equal(formatStorageBytes(2048), "2.0 KB");
  assert.equal(formatStorageBytes(1024 * 1024 * 2), "2.00 MB");
});
