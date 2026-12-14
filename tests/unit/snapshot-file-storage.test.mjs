import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import {
  buildSnapshot,
  deleteSnapshot,
  didSnapshotReadFail,
  readSnapshots,
  saveSnapshot,
  updateSnapshotSummary,
  writeSnapshots,
} from "../../cheat-engine/www/cheat/js/snapshot/SnapshotService.js";

test("文件模式：每份快照独立文件，保存 / 编辑 / 删除 / 上限", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-snapshot-files-"));
  const originalRequire = globalThis.require;
  const originalNw = globalThis.nw;
  const originalWindow = globalThis.window;

  globalThis.require = createRequire(import.meta.url);
  globalThis.nw = { App: { startPath: root } };
  globalThis.window = {};

  const dir = path.join(root, "www", "cheat-settings", "snapshots");

  try {
    writeSnapshots([]);
    assert.equal(fs.existsSync(dir), true);

    const snapshot = buildSnapshot("File");

    saveSnapshot(snapshot);

    const files = fs.readdirSync(dir);

    assert.deepEqual(files, [`${snapshot.id}.json`]);
    assert.equal(readSnapshots()[0].name, "File");

    const updated = updateSnapshotSummary(snapshot.id, {
      name: "Renamed",
      description: "Note",
    });

    assert.equal(updated[0].name, "Renamed");
    assert.equal(updated[0].description, "Note");
    assert.equal(fs.readdirSync(dir).length, 1);

    fs.writeFileSync(path.join(dir, "snap-broken.json"), "{broken", "utf-8");
    assert.equal(readSnapshots().length, 1);
    assert.equal(didSnapshotReadFail(), true);
    fs.unlinkSync(path.join(dir, "snap-broken.json"));
    assert.equal(readSnapshots().length, 1);
    assert.equal(didSnapshotReadFail(), false);

    for (let index = 0; index < 35; index += 1) {
      saveSnapshot({ ...buildSnapshot(`S${index}`), id: `snap-test-${index}` });
    }

    assert.equal(fs.readdirSync(dir).length, 30);
    assert.equal(
      fs.existsSync(path.join(dir, "snap-test-34.json")),
      true,
      "最新的快照应保留",
    );

    deleteSnapshot("snap-test-34");
    assert.equal(fs.existsSync(path.join(dir, "snap-test-34.json")), false);
  } finally {
    globalThis.require = originalRequire;
    globalThis.nw = originalNw;
    globalThis.window = originalWindow;
    fs.rmSync(root, { recursive: true, force: true });
  }
});
