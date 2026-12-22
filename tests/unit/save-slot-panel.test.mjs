import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import SaveSlotPanel from "../../cheat-engine/www/cheat/panels/SaveSlotPanel.js";
import { SceneCheat } from "../../cheat-engine/www/cheat/js/CheatHelper.js";
import { SaveBackupCheat } from "../../cheat-engine/www/cheat/js/SaveBackupHelper.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { ConfirmDialog } from "../../cheat-engine/www/cheat/js/DialogHelper.js";
import {
  getLocale,
  setLocale,
} from "../../cheat-engine/www/cheat/js/strings.js";

/** @type {any} */
const BackupCheat = SaveBackupCheat;

const GLOBALS = ["$gamePlayer", "$gameParty", "$gameMap", "$gameSystem"];

const ORIGINAL_BACKUP = {
  isLocalMode: BackupCheat.isLocalMode,
  maxSavefiles: BackupCheat.maxSavefiles,
  getLoadedSlot: BackupCheat.getLoadedSlot,
  hasSave: BackupCheat.hasSave,
  parseSaveMeta: BackupCheat.parseSaveMeta,
  formatBytes: BackupCheat.formatBytes,
  copySaveSlot: BackupCheat.copySaveSlot,
  exportSlotText: BackupCheat.exportSlotText,
  formatFileTimestamp: BackupCheat.formatFileTimestamp,
  parseSlotImport: BackupCheat.parseSlotImport,
  importSaveSlot: BackupCheat.importSaveSlot,
  deleteSaveSlot: BackupCheat.deleteSaveSlot,
  getMaxImportBytes: BackupCheat.getMaxImportBytes,
};

const originalAlertHandler = Alert.handler;
const alerts = [];

const ORIGINAL_SCENE = {
  quickLoad: SceneCheat.quickLoad,
  quickSave: SceneCheat.quickSave,
};

function makePanel(overrides = {}) {
  const panel = {
    ...SaveSlotPanel.methods,
    ...SaveSlotPanel.data.call({}),
    ...overrides,
  };

  Object.defineProperty(panel, "tableHeaders", {
    configurable: true,
    get() {
      return SaveSlotPanel.computed.tableHeaders.call(this);
    },
  });

  return panel;
}

function setGameReady() {
  globalThis.$gamePlayer = {};
  globalThis.$gameParty = {};
  globalThis.$gameMap = {};
  globalThis.$gameSystem = {};
}

afterEach(() => {
  Object.assign(BackupCheat, ORIGINAL_BACKUP);
  Object.assign(SceneCheat, ORIGINAL_SCENE);
  Alert.handler = originalAlertHandler;
  Alert.pending = [];
  alerts.length = 0;

  for (const name of GLOBALS) {
    delete globalThis[name];
  }
});

test("SaveSlotPanel：游戏未就绪 / 非本地模式时给出提示状态", () => {
  const panel = makePanel();

  panel.initializeVariables();
  assert.equal(panel.ready, false);
  assert.equal(panel.available, false);
  assert.deepEqual(panel.slots, []);

  setGameReady();
  BackupCheat.isLocalMode = () => false;
  panel.initializeVariables();

  assert.equal(panel.ready, true);
  assert.equal(panel.available, false);
  assert.deepEqual(panel.slots, []);
});

test("SaveSlotPanel：按槽位生成地图 / 时长 / 时间 / 大小", () => {
  setGameReady();
  BackupCheat.isLocalMode = () => true;
  BackupCheat.maxSavefiles = () => 3;
  BackupCheat.getLoadedSlot = () => 2;
  BackupCheat.hasSave = (slot) => slot === 1 || slot === 3;
  BackupCheat.parseSaveMeta = (slot) => ({
    slot,
    mapId: slot === 1 ? 12 : 0,
    mapName: slot === 1 ? "Forest" : "",
    playtime: slot === 1 ? "01:02:03" : "",
    savefileTimeText: slot === 1 ? "2026-11-09 10:00:00" : "",
    dataSize: slot === 1 ? 2048 : 0,
  });
  BackupCheat.formatBytes = (bytes) => `${bytes}B`;

  const panel = makePanel();

  panel.initializeVariables();

  assert.equal(panel.currentSlot, 2);
  assert.equal(panel.slots.length, 3);

  assert.deepEqual(panel.slots[0], {
    slot: 1,
    exists: true,
    isCurrent: false,
    mapText: "Forest (#12)",
    playtimeText: "01:02:03",
    savedAtText: "2026-11-09 10:00:00",
    sizeText: "2048B",
  });

  assert.equal(panel.slots[1].exists, false);
  assert.equal(panel.slots[1].isCurrent, true);
  assert.equal(panel.slots[1].mapText, "空槽位");

  assert.equal(panel.slots[2].exists, true);
  assert.equal(panel.slots[2].isCurrent, false);
  assert.equal(panel.slots[2].mapText, "无记录");
  assert.equal(panel.slots[2].playtimeText, "无时长记录");
});

test("SaveSlotPanel.formatMapText：空槽 / 无地图 / 有地图名", () => {
  const panel = makePanel();

  assert.equal(panel.formatMapText(null, false), "空槽位");
  assert.equal(panel.formatMapText({ mapId: 0 }, true), "无记录");
  assert.equal(panel.formatMapText({ mapId: 7, mapName: "" }, true), "地图 #7");
  assert.equal(
    panel.formatMapText({ mapId: 7, mapName: "Cave" }, true),
    "Cave (#7)",
  );
});

test("SaveSlotPanel.created：可见时语言变化后重建槽位文案", async () => {
  let rebuilt = 0;
  const panel = {
    initializeVariables() {
      rebuilt += 1;
    },
  };

  const originalLocale = getLocale();
  const nextLocale = originalLocale === "en" ? "ja" : "en";

  SaveSlotPanel.created.call(panel);
  // 模拟面板已经 activated（keep-alive 可见状态）
  panel.__panelActive = true;

  try {
    assert.equal(rebuilt, 1);

    assert.equal(await setLocale(nextLocale), true);
    assert.equal(rebuilt, 2, "槽位里的缓存文案应随语言重建");

    panel.__unsubscribeLocale();
    assert.equal(await setLocale(originalLocale), true);
    assert.equal(rebuilt, 2, "取消订阅后不应再重建");
  } finally {
    panel.__unsubscribeLocale();
    await setLocale(originalLocale);
  }
});

test("SaveSlotPanel：隐藏时语言变化只标脏，activated 后再重建", async () => {
  let rebuilt = 0;
  const panel = {
    initializeVariables() {
      rebuilt += 1;
    },
  };

  const originalLocale = getLocale();
  const nextLocale = originalLocale === "en" ? "ja" : "en";

  SaveSlotPanel.created.call(panel);

  try {
    assert.equal(rebuilt, 1);

    assert.equal(await setLocale(nextLocale), true);
    assert.equal(rebuilt, 1, "隐藏面板不应立即读盘");
    assert.equal(panel.__localeDirty, true);

    SaveSlotPanel.activated.call(panel);
    assert.equal(rebuilt, 2, "重新显示时补一次刷新");
    assert.equal(panel.__localeDirty, false);

    SaveSlotPanel.deactivated.call(panel);
    assert.equal(await setLocale(originalLocale), true);
    assert.equal(rebuilt, 2);
    assert.equal(panel.__localeDirty, true);
  } finally {
    panel.__unsubscribeLocale();
    await setLocale(originalLocale);
  }
});

test("SaveSlotPanel.loadSlot / saveSlot：空槽不能读取，覆盖前有确认", () => {
  const shown = [];
  const originalShow = ConfirmDialog.show;
  ConfirmDialog.show = (options) => shown.push(options);

  const panel = makePanel();

  try {
    panel.loadSlot({ slot: 1, exists: false });
    assert.equal(shown.length, 0);

    panel.loadSlot({ slot: 2, exists: true });
    panel.saveSlot({ slot: 2, exists: true });
    panel.saveSlot({ slot: 3, exists: false });
  } finally {
    ConfirmDialog.show = originalShow;
  }

  assert.equal(shown.length, 3);
  assert.match(shown[0].message, /存档 2/);
  assert.match(shown[1].message, /已存在/);
  assert.match(shown[2].message, /保存到存档 3/);

  // 确认按钮生成后，点击会关闭对话框并执行动作
  const actions = shown[0].actions;
  assert.equal(actions.length, 2);
  assert.equal(typeof actions[1].action, "function");
});

test("SaveSlotPanel.performLoad / performSave：调用快速读档并刷新", async () => {
  const calls = [];
  const panel = makePanel({
    initializeVariables() {
      calls.push("refresh");
    },
  });

  SceneCheat.quickLoad = async (slot) => {
    calls.push(["load", slot]);
    return true;
  };
  SceneCheat.quickSave = async (slot) => {
    calls.push(["save", slot]);
    return true;
  };

  await panel.performLoad(2);
  await panel.performSave(3);

  assert.deepEqual(calls, [["load", 2], "refresh", ["save", 3], "refresh"]);
});

test("SaveSlotPanel：表头、槽位异常降级与生命周期清理", () => {
  const panel = makePanel();
  const headers = panel.tableHeaders;
  assert.deepEqual(
    headers.map((header) => header.key),
    ["slot", "map", "playtime", "savedAt", "size", "actions"],
  );
  assert.equal(headers[5].sortable, false);

  setGameReady();
  BackupCheat.isLocalMode = () => true;
  BackupCheat.maxSavefiles = () => 2;
  BackupCheat.getLoadedSlot = () => 0;
  BackupCheat.hasSave = (slot) => {
    if (slot === 1) throw new Error("hasSave failed");
    return true;
  };
  BackupCheat.parseSaveMeta = () => {
    throw new Error("parse failed");
  };

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  try {
    panel.initializeVariables();
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(panel.currentSlot, -1);
  assert.equal(panel.slots.length, 2);
  assert.equal(panel.slots[0].exists, false);
  assert.equal(panel.slots[1].exists, true);
  assert.equal(panel.slots[1].mapText, "无记录");
  assert.equal(panel.slots[1].playtimeText, "无时长记录");
  assert.equal(panel.slots[1].savedAtText, "无记录");
  assert.equal(panel.slots[1].sizeText, "-");
  assert.equal(warnings.length, 2);

  let rebuilt = 0;
  const lifecycle = {
    initializeVariables() {
      rebuilt += 1;
    },
  };
  SaveSlotPanel.created.call(lifecycle);
  SaveSlotPanel.activated.call(lifecycle);
  assert.equal(rebuilt, 1, "未标脏时 activated 不重建");
  SaveSlotPanel.beforeUnmount.call(lifecycle);
  assert.equal(lifecycle.__unsubscribeLocale, null);
  assert.doesNotThrow(() => SaveSlotPanel.beforeUnmount.call(lifecycle));
});

test("SaveSlotPanel.loadSlot / saveSlot：确认按钮执行读档 / 存档", async () => {
  const shown = [];
  const originalShow = ConfirmDialog.show;
  const originalClose = ConfirmDialog.close;
  ConfirmDialog.show = (options) => shown.push(options);
  ConfirmDialog.close = () => shown.push("closed");

  const calls = [];
  const panel = makePanel({
    performLoad(slot) {
      calls.push(["load", slot]);
    },
    performSave(slot) {
      calls.push(["save", slot]);
    },
  });

  try {
    panel.loadSlot({ slot: 2, exists: true });
    shown[0].actions[1].action();
    assert.deepEqual(calls.at(-1), ["load", 2]);
    assert.equal(shown.at(-1), "closed");

    panel.saveSlot(null);
    shown.length = 0;
    panel.saveSlot({ slot: 3, exists: false });
    shown[0].actions[1].action();
    assert.deepEqual(calls.at(-1), ["save", 3]);
    assert.equal(shown.at(-1), "closed");
  } finally {
    ConfirmDialog.show = originalShow;
    ConfirmDialog.close = originalClose;
  }
});

test("SaveSlotPanel：复制到其他槽位的目标选择与确认", () => {
  const shown = [];
  const originalShow = ConfirmDialog.show;
  ConfirmDialog.show = (options) => shown.push(options);

  const calls = [];
  let refreshed = 0;
  const panel = makePanel({
    slots: [
      { slot: 1, exists: true, mapText: "Forest (#1)" },
      { slot: 2, exists: false, mapText: "空槽位" },
      { slot: 3, exists: true, mapText: "Cave (#2)" },
    ],
    copyDialog: {
      show: false,
      sourceSlot: 0,
      sourceLabel: "",
      targetSlot: null,
    },
    initializeVariables() {
      refreshed += 1;
    },
  });
  Object.defineProperty(panel, "copyTargetOptions", {
    configurable: true,
    get() {
      return SaveSlotPanel.computed.copyTargetOptions.call(panel);
    },
  });

  panel.openCopyDialog(panel.slots[0]);
  assert.equal(panel.copyDialog.show, true);
  assert.equal(panel.copyDialog.sourceSlot, 1);
  assert.equal(panel.copyDialog.targetSlot, 2, "默认选第一个空槽位");
  assert.deepEqual(
    panel.copyTargetOptions.map((item) => item.value),
    [2, 3],
  );
  assert.match(panel.copyTargetOptions[0].title, /#2/);

  panel.copyDialog.targetSlot = 3;
  panel.confirmCopySlot();
  assert.equal(shown.length, 1);
  assert.match(shown[0].message, /覆盖/);

  BackupCheat.copySaveSlot = (source, target) => {
    calls.push([source, target]);
    return { sourceSlot: source, targetSlot: target, backup: {} };
  };

  try {
    shown[0].actions[1].action();
  } finally {
    ConfirmDialog.show = originalShow;
  }

  assert.deepEqual(calls, [[1, 3]]);
  assert.equal(panel.copyDialog.show, false);
  assert.equal(refreshed, 1);

  // 失败分支
  BackupCheat.copySaveSlot = () => {
    throw new Error("boom");
  };
  Alert.handler = (level, msg) => alerts.push([level, msg]);
  panel.performCopySlot(1, 2);
  assert.equal(alerts.at(-1)[0], "error");

  // 非空槽位 / 非法参数守卫
  panel.openCopyDialog({ slot: 1, exists: false });
  panel.confirmCopySlot.call({
    copyDialog: { sourceSlot: 1, targetSlot: null },
    slots: [],
  });
});

test("SaveSlotPanel：导出 / 导入单个存档槽", async () => {
  Alert.handler = (level, msg) => alerts.push([level, msg]);
  const events = [];
  const originalDocument = globalThis.document;
  const originalFileReader = globalThis.FileReader;
  const originalShow = ConfirmDialog.show;
  const shown = [];

  ConfirmDialog.show = (options) => shown.push(options);
  BackupCheat.formatFileTimestamp = () => "2026-01-02-03-04-05";
  BackupCheat.exportSlotText = (slot) => `{"slot":${slot}}`;
  BackupCheat.getMaxImportBytes = () => 1024;
  BackupCheat.parseSlotImport = (text) => ({
    jsonText: text,
    sourceSlot: 1,
    meta: { mapId: 3, mapName: "Cave" },
  });
  BackupCheat.importSaveSlot = (text, slot) => {
    events.push(["import", text, slot]);
    return { slot };
  };

  globalThis.document = {
    body: {
      appendChild() {},
      removeChild() {},
    },
    createElement() {
      return {
        href: "",
        download: "",
        click() {
          events.push("download");
        },
      };
    },
  };

  let refreshed = 0;
  const panel = makePanel({
    slots: [
      { slot: 1, exists: true, mapText: "Forest" },
      { slot: 2, exists: true, mapText: "Cave" },
    ],
    pendingImportSlot: 0,
    $refs: {
      slotImportInput: {
        value: "",
        click() {
          events.push("pick");
        },
      },
    },
    initializeVariables() {
      refreshed += 1;
    },
  });

  try {
    panel.exportSlot(panel.slots[0]);
    assert.equal(events.includes("download"), true);
    assert.equal(alerts.at(-1)[0], "success");
    assert.match(alerts.at(-1)[1], /cheat-save-slot-1/);

    // 导出失败
    BackupCheat.exportSlotText = () => {
      throw new Error("disk full");
    };
    panel.exportSlot(panel.slots[0]);
    assert.equal(alerts.at(-1)[0], "error");

    // 选择文件：点击隐藏 input 并记住目标槽
    panel.pickSlotImport(panel.slots[1]);
    assert.equal(panel.pendingImportSlot, 2);
    assert.equal(events.includes("pick"), true);

    globalThis.FileReader = class {
      readAsText() {
        this.result = '{"raw":true}';
        this.onload();
      }
    };

    panel.onSlotImportFileChange({
      target: { files: [{ size: 10 }] },
    });
    assert.equal(shown.length, 1);
    assert.match(shown[0].message, /Cave/);
    shown[0].actions[1].action();
    assert.deepEqual(events.at(-1), ["import", '{"raw":true}', 2]);
    assert.equal(refreshed, 1);

    // 文件过大 / 读取失败 / 解析失败
    panel.onSlotImportFileChange({
      target: { files: [{ size: 9999 }] },
    });
    assert.equal(alerts.at(-1)[0], "error");

    BackupCheat.parseSlotImport = () => {
      throw new Error("bad file");
    };
    globalThis.FileReader = class {
      readAsText() {
        this.result = "bad";
        this.onload();
      }
    };
    panel.onSlotImportFileChange({
      target: { files: [{ size: 10 }] },
    });
    assert.equal(alerts.at(-1)[0], "error");

    globalThis.FileReader = class {
      readAsText() {
        this.onerror();
      }
    };
    panel.onSlotImportFileChange({
      target: { files: [{ size: 10 }] },
    });
    assert.equal(alerts.at(-1)[0], "error");

    // 没有选中文件时直接返回
    panel.onSlotImportFileChange(null);

    // 导入失败分支
    BackupCheat.importSaveSlot = () => {
      throw new Error("write failed");
    };
    panel.performImportSlot("{}", 2);
    assert.equal(alerts.at(-1)[0], "error");
  } finally {
    ConfirmDialog.show = originalShow;
    globalThis.FileReader = originalFileReader;
    if (originalDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = originalDocument;
    }
  }
});

test("SaveSlotPanel：删除存档槽确认与当前槽提示", () => {
  Alert.handler = (level, msg) => alerts.push([level, msg]);
  const shown = [];
  const originalShow = ConfirmDialog.show;
  ConfirmDialog.show = (options) => shown.push(options);

  const removed = [];
  BackupCheat.deleteSaveSlot = (slot) => {
    removed.push(slot);
    return { slot };
  };
  BackupCheat.getLoadedSlot = () => 1;

  let refreshed = 0;
  const panel = makePanel({
    slots: [{ slot: 1, exists: true, mapText: "Forest" }],
    initializeVariables() {
      refreshed += 1;
    },
  });

  try {
    panel.deleteSlot(panel.slots[0]);
    assert.equal(shown.length, 1);
    shown[0].actions[1].action();
  } finally {
    ConfirmDialog.show = originalShow;
  }

  assert.deepEqual(removed, [1]);
  assert.equal(refreshed, 1);
  assert.equal(alerts.at(-1)[0], "warn");
  assert.match(alerts.at(-1)[1], /磁盘/);

  BackupCheat.getLoadedSlot = () => -1;
  panel.performDeleteSlot(1);
  assert.equal(alerts.at(-1)[0], "success");

  BackupCheat.deleteSaveSlot = () => {
    throw new Error("denied");
  };
  panel.performDeleteSlot(1);
  assert.equal(alerts.at(-1)[0], "error");

  panel.deleteSlot({ slot: 1, exists: false });
});
