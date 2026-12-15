import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import {
  MessageLogStorage,
  createMessageLogStorage,
  normalizePersistedRow,
} from "../../cheat-engine/www/cheat/js/message/MessageLogStorage.js";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-message-log-"));

after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function storageFor(name) {
  return new MessageLogStorage(path.join(tempDir, name), {
    getFs: () => fs,
    getPath: () => path,
    now: () => 123,
  });
}

function row(id, text) {
  return {
    id,
    text,
    rawText: text,
    type: "message",
    speaker: "",
    speakerDisplay: "",
    textStyle: "",
    faceName: "",
    faceIndex: 0,
    actorId: 0,
    speakerIcon: 0,
    pictureName: "",
    mapId: 1,
    mapName: "Town",
    timestamp: "2020-01-01T00:00:00.000Z",
  };
}

test("normalizePersistedRow：拒绝缺字段并补齐默认值", () => {
  assert.equal(normalizePersistedRow(null), null);
  assert.equal(normalizePersistedRow({ text: 1 }), null);
  assert.equal(normalizePersistedRow({ id: "x", text: "hi" }), null);

  const normalized = normalizePersistedRow({ id: "2", text: "hi" });

  assert.equal(normalized.id, 2);
  assert.equal(normalized.type, "message");
  assert.equal(normalized.mapId, 0);
});

test("save / load：只保留最后 N 条", () => {
  const storage = storageFor("basic.json");

  assert.equal(storage.isAvailable(), true);
  assert.deepEqual(storage.load(10), []);

  storage.save([row(1, "a"), row(2, "b"), row(3, "c")], 2);
  assert.equal(
    fs.readFileSync(path.join(tempDir, "basic.json"), "utf-8").includes("\n"),
    false,
    "消息记录应以紧凑 JSON 写入",
  );
  const loaded = storage.load(10);

  assert.deepEqual(
    loaded.map((item) => item.text),
    ["b", "c"],
  );

  assert.deepEqual(
    storage.load(1).map((item) => item.text),
    ["c"],
  );
});

test("load：损坏文件会备份并返回空数组", () => {
  const storage = storageFor("corrupt.json");
  const filePath = path.join(tempDir, "corrupt.json");

  fs.writeFileSync(filePath, "{not json", "utf-8");

  assert.deepEqual(storage.load(10), []);
  assert.equal(
    fs.existsSync(path.join(tempDir, "corrupt.json.corrupt-123")),
    true,
  );
});

test("load：顶层不是数组同样按损坏处理", () => {
  const storage = storageFor("object.json");

  fs.writeFileSync(
    path.join(tempDir, "object.json"),
    JSON.stringify({ rows: [] }),
    "utf-8",
  );

  assert.deepEqual(storage.load(10), []);
});

test("clear：删除历史文件", () => {
  const storage = storageFor("clear.json");
  const filePath = path.join(tempDir, "clear.json");

  storage.save([row(1, "a")], 10);
  assert.equal(fs.existsSync(filePath), true);

  storage.clear();
  assert.equal(fs.existsSync(filePath), false);

  // 不存在时重复清空也不报错
  storage.clear();
});

test("写入失败不会抛出", () => {
  const broken = new MessageLogStorage(path.join(tempDir, "broken.json"), {
    getFs: () => ({
      mkdirSync() {
        throw new Error("disk full");
      },
    }),
    getPath: () => path,
  });

  assert.doesNotThrow(() => broken.save([row(1, "a")], 10));
});

test("save：目录已创建后不再重复 mkdir", () => {
  let mkdirCalls = 0;
  const storage = new MessageLogStorage(
    path.join(tempDir, "cached", "log.json"),
    {
      getFs: () => ({
        mkdirSync() {
          mkdirCalls++;
        },
        writeFileSync() {},
        renameSync() {},
        existsSync: () => false,
      }),
      getPath: () => path,
    },
  );

  storage.save([row(1, "a")], 10);
  storage.save([row(2, "b")], 10);

  assert.equal(mkdirCalls, 1);
});

test("save：目录创建失败后下次会重新尝试", () => {
  let mkdirCalls = 0;
  const storage = new MessageLogStorage(
    path.join(tempDir, "retry", "log.json"),
    {
      getFs: () => ({
        mkdirSync() {
          mkdirCalls++;

          if (mkdirCalls === 1) {
            throw new Error("temporary");
          }
        },
        writeFileSync() {},
        renameSync() {},
        existsSync: () => false,
      }),
      getPath: () => path,
    },
  );

  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    storage.save([row(1, "a")], 10);
    storage.save([row(2, "b")], 10);
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(mkdirCalls, 2);
});

test("async save：不阻塞写入，旧写入不会覆盖新快照", async () => {
  const storage = storageFor("async.json");

  await storage.save([row(1, "a"), row(2, "b")], 10, { async: true });
  assert.deepEqual(
    storage.load(10).map((item) => item.text),
    ["a", "b"],
  );

  const older = storage.save([row(1, "old")], 10, { async: true });
  const newer = storage.save([row(2, "new")], 10, { async: true });

  await Promise.all([older, newer]);

  assert.equal(storage.load(10)[0].text, "new");
});

test("默认依赖：从全局 require 获取 fs/path，环境不可用时返回 false", () => {
  const originalRequire = globalThis.require;
  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    delete globalThis.require;
    const missing = new MessageLogStorage(
      path.join(tempDir, "missing-env.json"),
    );
    assert.equal(missing.isAvailable(), false);
    assert.equal(missing.save([row(1, "a")], 10), null);

    globalThis.require = createRequire(import.meta.url);
    const storage = new MessageLogStorage(
      path.join(tempDir, "default-deps.json"),
    );
    assert.equal(storage.isAvailable(), true);
    storage.save([row(1, "ok")], 10);
    assert.equal(storage.load(10)[0].text, "ok");
    storage.clear();
    assert.equal(
      createMessageLogStorage().filePath.endsWith("message-log.json"),
      true,
    );
  } finally {
    if (originalRequire === undefined) {
      delete globalThis.require;
    } else {
      globalThis.require = originalRequire;
    }
    console.warn = originalWarn;
  }
});

test("__quarantine：文件已经消失或重命名失败时保持静默", () => {
  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    let existsCalls = 0;
    const disappearing = new MessageLogStorage(
      path.join(tempDir, "gone.json"),
      {
        getFs: () => ({
          existsSync() {
            existsCalls += 1;
            return existsCalls === 1;
          },
          readFileSync: () => "{}",
          renameSync() {
            throw new Error("should not rename");
          },
        }),
        getPath: () => path,
        now: () => 1,
      },
    );
    assert.deepEqual(disappearing.load(10), []);
    assert.equal(existsCalls, 2);

    const failing = new MessageLogStorage(path.join(tempDir, "rename.json"), {
      getFs: () => ({
        existsSync: () => true,
        readFileSync() {
          throw new Error("unreadable");
        },
        renameSync() {
          throw new Error("rename failed");
        },
      }),
      getPath: () => path,
      now: () => 1,
    });
    assert.deepEqual(failing.load(10), []);
  } finally {
    console.warn = originalWarn;
  }
});

test("async save：写入 / 重命名失败会回退目录缓存并可清理临时文件", async () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  try {
    let mkdirCalls = 0;
    const writeFail = new MessageLogStorage(
      path.join(tempDir, "async-write.json"),
      {
        getFs: () => ({
          mkdirSync() {
            mkdirCalls += 1;
          },
          writeFile(_tmp, _payload, _enc, callback) {
            callback(new Error("disk full"));
          },
          unlinkSync() {
            throw new Error("unlink failed");
          },
        }),
        getPath: () => path,
        now: () => 1,
      },
    );

    await writeFail.save([row(1, "a")], 10, { async: true });
    await writeFail.save([row(2, "b")], 10, { async: true });
    assert.equal(mkdirCalls, 2);
    assert.equal(
      warnings.filter((entry) =>
        String(entry[0]).includes("写入消息记录文件失败"),
      ).length,
      2,
    );

    let renameMkdirCalls = 0;
    const renameFail = new MessageLogStorage(
      path.join(tempDir, "async-rename.json"),
      {
        getFs: () => ({
          mkdirSync() {
            renameMkdirCalls += 1;
          },
          writeFile(_tmp, _payload, _enc, callback) {
            callback(null);
          },
          rename(_tmp, _dest, callback) {
            callback(new Error("rename failed"));
          },
          unlinkSync() {
            throw new Error("unlink failed");
          },
        }),
        getPath: () => path,
        now: () => 1,
      },
    );

    await renameFail.save([row(1, "a")], 10, { async: true });
    await renameFail.save([row(2, "b")], 10, { async: true });
    assert.equal(renameMkdirCalls, 2);
  } finally {
    console.warn = originalWarn;
  }
});

test("async save：过期写入被更新的写入覆盖时清理临时文件", async () => {
  const callbacks = [];
  let unlinkCalls = 0;
  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    const storage = new MessageLogStorage(
      path.join(tempDir, "async-stale.json"),
      {
        getFs: () => ({
          mkdirSync() {},
          writeFile(_tmp, _payload, _enc, callback) {
            callbacks.push(callback);
          },
          rename(_tmp, _dest, callback) {
            callback(null);
          },
          unlinkSync() {
            unlinkCalls += 1;
            throw new Error("unlink failed");
          },
        }),
        getPath: () => path,
        now: () => 1,
      },
    );

    const older = storage.save([row(1, "old")], 10, { async: true });
    const newer = storage.save([row(2, "new")], 10, { async: true });
    assert.equal(callbacks.length, 2);

    // 先完成较新的写入，再完成较旧的写入。
    callbacks[1](null);
    callbacks[0](null);
    await Promise.all([older, newer]);
    assert.equal(unlinkCalls, 1);
  } finally {
    console.warn = originalWarn;
  }
});
