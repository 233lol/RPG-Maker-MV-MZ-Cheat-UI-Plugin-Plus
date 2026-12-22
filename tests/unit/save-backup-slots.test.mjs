import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import { SaveBackupCheat } from "../../cheat-engine/www/cheat/js/SaveBackupHelper.js";

const api = SaveBackupCheat;
const SAVE_TEXT = JSON.stringify({
  system: { _savefileId: 1 },
  party: { _gold: 100 },
  actors: [],
  map: { _mapId: 1 },
});
const SAVE_TEXT_2 = JSON.stringify({
  system: { _savefileId: 2 },
  party: { _gold: 200 },
  actors: [],
  map: { _mapId: 2 },
});

const PATCHED = [
  "isLocalMode",
  "maxSavefiles",
  "isMZ",
  "hasSave",
  "readSaveText",
  "writeSaveText",
  "backupCurrentSave",
  "updateGlobalInfoAfterRestore",
  "getSaveFilePath",
  "requireFs",
  "parseSaveMeta",
  "readMZGlobalInfo",
  "removeGlobalInfoSlot",
];

const originals = new Map();
const originalDataManager = globalThis.DataManager;

function patch(overrides = {}) {
  for (const key of PATCHED) {
    if (!originals.has(key)) {
      originals.set(key, api[key]);
    }
  }

  const state = {
    slots: new Map(),
    backups: [],
    writes: [],
    globalUpdates: [],
    removedGlobal: [],
  };

  Object.assign(api, {
    isLocalMode: () => true,
    maxSavefiles: () => 5,
    isMZ: () => false,
    hasSave(slot) {
      return state.slots.has(Number(slot));
    },
    readSaveText(slot) {
      return state.slots.get(Number(slot)) ?? null;
    },
    writeSaveText(slot, text) {
      state.writes.push([Number(slot), text]);
      state.slots.set(Number(slot), text);
    },
    backupCurrentSave(slot) {
      state.backups.push(Number(slot));
      return { status: "created", snapshot: { slot: Number(slot) } };
    },
    updateGlobalInfoAfterRestore(target, source, text) {
      state.globalUpdates.push([Number(target), Number(source), text]);
    },
    getSaveFilePath(slot) {
      return `/tmp/cheat-slot-${Number(slot)}.rpgsave`;
    },
    requireFs() {
      return {
        existsSync: () => true,
        unlinkSync: (filePath) => {
          state.removedPath = filePath;
        },
      };
    },
    parseSaveMeta(slot) {
      return { slot: Number(slot), mapId: 3, mapName: "Cave" };
    },
    readMZGlobalInfo: () => [null],
    removeGlobalInfoSlot(slot) {
      state.removedGlobal.push(Number(slot));
    },
    ...overrides,
  });

  state.slots.set(1, SAVE_TEXT);
  return state;
}

afterEach(() => {
  for (const [key, original] of originals) {
    api[key] = original;
  }

  originals.clear();

  if (originalDataManager === undefined) {
    delete globalThis.DataManager;
  } else {
    globalThis.DataManager = originalDataManager;
  }
});

test("exportSlotText / parseSlotImport：导出包装格式与兼容纯存档 JSON", () => {
  patch();

  const exported = api.exportSlotText(1);
  const parsed = JSON.parse(exported);

  assert.equal(parsed.format, "cheat-save-slot");
  assert.equal(parsed.version, 1);
  assert.equal(parsed.slot, 1);
  assert.equal(parsed.meta.mapName, "Cave");
  assert.equal(parsed.data, SAVE_TEXT);

  const imported = api.parseSlotImport(exported);
  assert.equal(imported.jsonText, SAVE_TEXT);
  assert.equal(imported.sourceSlot, 1);
  assert.equal(imported.meta.mapName, "Cave");

  const raw = api.parseSlotImport(SAVE_TEXT_2);
  assert.equal(raw.jsonText, SAVE_TEXT_2);
  assert.equal(raw.sourceSlot, 0);
  assert.equal(raw.meta, null);

  // 非法输入
  assert.throws(() => api.parseSlotImport("  "), /JSON/);
  assert.throws(() => api.parseSlotImport("{bad"), /JSON/);
  assert.throws(
    () =>
      api.parseSlotImport(
        JSON.stringify({
          format: "cheat-save-slot",
          version: 99,
          data: SAVE_TEXT,
        }),
      ),
    /不支持的快照文件版本|unsupported/i,
  );
  assert.throws(
    () =>
      api.parseSlotImport(
        JSON.stringify({ format: "cheat-save-slot", version: 1, data: "{}" }),
      ),
    /存档数据/,
  );
  assert.throws(() => api.exportSlotText(2), /不存在|无法读取/);
  assert.throws(() => api.exportSlotText(0), /正整数/);
  assert.throws(() => api.exportSlotText(99), /上限/);

  api.isLocalMode = () => false;
  assert.throws(() => api.exportSlotText(1), /nw\.js|不可用|无法/, {});
});

test("copySaveSlot：覆盖目标前备份，目标为空不备份，失败时中止", () => {
  const state = patch();
  state.slots.set(2, SAVE_TEXT_2);

  const result = api.copySaveSlot(1, 3);
  assert.deepEqual(result, {
    sourceSlot: 1,
    targetSlot: 3,
    backup: { status: "skipped", reason: "no-save" },
  });
  assert.equal(state.writes.at(-1)[0], 3);
  assert.equal(state.writes.at(-1)[1], SAVE_TEXT);
  assert.deepEqual(state.globalUpdates.at(-1).slice(0, 2), [3, 1]);

  const overwrite = api.copySaveSlot(1, 2);
  assert.equal(overwrite.backup.status, "created");
  assert.deepEqual(state.backups, [2]);

  assert.throws(() => api.copySaveSlot(1, 1), /不能相同/);
  assert.throws(() => api.copySaveSlot(4, 5), /不存在|无法读取/);
  assert.throws(() => api.copySaveSlot("bad", 2), /正整数/);
  assert.throws(() => api.copySaveSlot(1, 99), /上限/);

  api.backupCurrentSave = () => ({
    status: "failed",
    error: new Error("no disk"),
  });
  const writesBefore = state.writes.length;
  assert.throws(() => api.copySaveSlot(1, 2), /快照失败|中止/);
  assert.equal(state.writes.length, writesBefore, "备份失败不能写入目标槽");

  api.isLocalMode = () => false;
  assert.throws(() => api.copySaveSlot(1, 2), /nw\.js|不可用|无法/);
});

test("importSaveSlot：导入到指定槽位并保留来源信息", () => {
  const state = patch();
  const payload = JSON.stringify({
    format: "cheat-save-slot",
    version: 1,
    slot: 4,
    meta: { mapId: 3, mapName: "Cave" },
    data: SAVE_TEXT_2,
  });

  const first = api.importSaveSlot(payload, 2);
  assert.equal(first.slot, 2);
  assert.equal(first.sourceSlot, 4);
  assert.equal(first.meta.mapName, "Cave");
  assert.equal(first.backup.status, "skipped");
  assert.equal(state.writes.at(-1)[1], SAVE_TEXT_2);
  assert.equal(state.globalUpdates.at(-1)[1], 4);

  // 目标已有存档时备份
  const second = api.importSaveSlot(SAVE_TEXT, 2);
  assert.equal(second.backup.status, "created");
  assert.equal(second.sourceSlot, 0);
  assert.equal(state.globalUpdates.at(-1)[1], 2);

  assert.throws(() => api.importSaveSlot(SAVE_TEXT, 0), /正整数/);

  api.backupCurrentSave = () => ({ status: "failed" });
  assert.throws(() => api.importSaveSlot(SAVE_TEXT, 2), /快照失败|中止/);

  api.isLocalMode = () => false;
  assert.throws(() => api.importSaveSlot(SAVE_TEXT, 2));
});

test("deleteSaveSlot：删除前备份、移除文件与 global 索引", () => {
  const state = patch();
  const result = api.deleteSaveSlot(1);

  assert.equal(result.slot, 1);
  assert.equal(result.backup.status, "created");
  assert.equal(result.filePath, "/tmp/cheat-slot-1.rpgsave");
  assert.equal(state.removedPath, "/tmp/cheat-slot-1.rpgsave");
  assert.deepEqual(state.removedGlobal, [1]);

  assert.throws(() => api.deleteSaveSlot(3), /不存在|无法读取/);

  api.backupCurrentSave = () => ({ status: "failed" });
  assert.throws(() => api.deleteSaveSlot(1), /失败|中止/);

  api.backupCurrentSave = () => ({ status: "created" });
  api.getSaveFilePath = () => null;
  assert.throws(() => api.deleteSaveSlot(1), /存档路径|unknown/i);

  api.getSaveFilePath = () => "/tmp/x";
  api.requireFs = () => ({
    existsSync: () => true,
    unlinkSync: () => {
      throw new Error("denied");
    },
  });
  assert.throws(() => api.deleteSaveSlot(1), /denied/);

  api.isLocalMode = () => false;
  assert.throws(() => api.deleteSaveSlot(1));
});

test("removeGlobalInfoSlot：兼容 MV / MZ 与异常 DataManager", () => {
  patch();
  api.removeGlobalInfoSlot = originals.get("removeGlobalInfoSlot");
  api.removeGlobalInfoSlot(0);
  api.isMZ = () => true;
  api.removeGlobalInfoSlot(1);

  const saved = [];
  globalThis.DataManager = {
    _globalInfo: [null, { title: "a" }],
    saveGlobalInfo() {
      saved.push(this._globalInfo.slice());
    },
    loadGlobalInfo() {
      return [{ title: "a" }, { title: "b" }];
    },
  };
  api.isMZ = () => true;
  api.removeGlobalInfoSlot(1);
  assert.equal(globalThis.DataManager._globalInfo[1], null);
  assert.equal(saved.length, 1);

  api.isMZ = () => false;
  api.removeGlobalInfoSlot(1);
  assert.equal(saved.length, 2);

  // 缺少方法 / 抛错时安全返回
  globalThis.DataManager = {};
  assert.doesNotThrow(() => api.removeGlobalInfoSlot(1));
  globalThis.DataManager = {
    loadGlobalInfo() {
      throw new Error("boom");
    },
  };
  assert.doesNotThrow(() => api.removeGlobalInfoSlot(1));
  globalThis.DataManager = undefined;
  assert.doesNotThrow(() => api.removeGlobalInfoSlot(1));
});
