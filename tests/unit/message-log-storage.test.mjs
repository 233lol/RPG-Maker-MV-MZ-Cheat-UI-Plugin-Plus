import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  MessageLogStorage,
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
