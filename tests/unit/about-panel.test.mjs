import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import AboutPanel from "../../cheat-engine/www/cheat/panels/AboutPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { collectAboutInfo } from "../../cheat-engine/www/cheat/js/about/AboutInfo.js";
import { ConfirmDialog } from "../../cheat-engine/www/cheat/js/DialogHelper.js";
import { SaveBackupCheat } from "../../cheat-engine/www/cheat/js/SaveBackupHelper.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";
import * as BuildVersion from "../../cheat-engine/www/cheat/version.js";

const ABOUT_TEMPLATE = readFileSync(
  new URL("../../cheat-engine/src/panels/AboutPanel.vue", import.meta.url),
  "utf8",
);

const originalAlertHandler = Alert.handler;
const alerts = [];

function defineComputed(target, name, getter) {
  Object.defineProperty(target, name, {
    configurable: true,
    get() {
      return getter.call(this);
    },
  });
}

function makeAboutPanel(overrides = {}) {
  const panel = {
    ...AboutPanel.data(),
    ...AboutPanel.methods,
    ...overrides,
  };

  defineComputed(panel, "rows", AboutPanel.computed.rows);
  defineComputed(panel, "storageRows", AboutPanel.computed.storageRows);
  defineComputed(
    panel,
    "canClearAutoBackups",
    AboutPanel.computed.canClearAutoBackups,
  );
  return panel;
}

afterEach(() => {
  Alert.handler = originalAlertHandler;
  Alert.pending = [];
  alerts.length = 0;
  delete globalThis.window;
});

test("AboutPanel.rows：未初始化时用空信息兜底，仍显示全部字段", () => {
  const panel = makeAboutPanel();
  const rows = panel.rows;

  assert.equal(rows.length, 12);
  assert.deepEqual(
    rows.map((row) => row.label),
    [
      t("about.version"),
      t("about.view"),
      t("about.engine"),
      t("about.gameTitle"),
      t("about.scene"),
      t("about.map"),
      t("about.playtest"),
      t("about.language"),
      t("about.nwjs"),
      t("about.chromium"),
      t("about.node"),
      t("about.settingsDir"),
    ],
  );
  assert.equal(rows[0].value, "—");
  assert.equal(rows[1].value, t("about.viewOverlay"));
  assert.equal(rows[2].value, "—");
  assert.equal(rows[6].value, t("about.playtestOff"));
  assert.ok(rows[11].value.length > 0, "设置目录不应为空");
});

test("AboutPanel.rows：独立窗口与完整诊断信息", () => {
  const panel = makeAboutPanel({
    info: collectAboutInfo({
      version: { semver: "1.4.1", commit: "abc" },
      env: {
        engine: "MZ",
        gameTitle: "Demo",
        sceneName: "Scene_Map",
        mapId: 3,
        mapName: "Town",
        playtest: true,
      },
      runtime: { nwjs: "0.90", chromium: "120", node: "20", platform: "linux" },
      locale: "en",
      standalone: true,
      settingsDir: "/game/cheat-settings",
    }),
  });

  const values = panel.rows.map((row) => row.value);

  assert.equal(values[0], "v1.4.1 (abc)");
  assert.equal(values[1], t("about.viewWindow"));
  assert.equal(values[2], "MZ");
  assert.equal(values[5], "3 - Town");
  assert.equal(values[6], t("about.playtestOn"));
  assert.equal(values[11], "/game/cheat-settings");
});

test("AboutPanel.initializeVariables：采集版本 / 运行时 / 语言", () => {
  const panel = makeAboutPanel();

  panel.initializeVariables();

  assert.equal(panel.info.semver, BuildVersion.RPGSEMVER);
  assert.equal(panel.info.commit, BuildVersion.RPGVERSION);
  assert.equal(panel.info.standalone, false);
  assert.equal(panel.info.engine, "");
  assert.equal(panel.info.mapId, 0);
  assert.equal(typeof panel.info.locale, "string");
  assert.equal(typeof panel.info.nwjs, "string");
});

test("AboutPanel.currentInfo：info 为空时现场采集兜底对象", () => {
  const panel = makeAboutPanel({ info: null });

  assert.equal(panel.currentInfo().mapId, 0);
  assert.equal(typeof panel.currentInfo().settingsDir, "string");
});

test("AboutPanel.copySummary / copyDiagnostics：无剪贴板时提示失败", async () => {
  Alert.handler = (level, msg) => alerts.push([level, msg]);
  const panel = makeAboutPanel();

  await panel.copySummary();
  await panel.copyDiagnostics();

  assert.deepEqual(alerts, [
    ["warn", t("about.copyFailed")],
    ["warn", t("about.copyFailed")],
  ]);
});

test("AboutPanel.reportCopy：成功 / 失败分别提示", () => {
  Alert.handler = (level, msg) => alerts.push([level, msg]);
  const panel = makeAboutPanel();

  panel.reportCopy(true);
  panel.reportCopy(false);

  assert.deepEqual(alerts, [
    ["success", t("about.copied")],
    ["warn", t("about.copyFailed")],
  ]);
});

test("AboutPanel：组件声明包含刷新按钮与模板入口", () => {
  assert.ok(AboutPanel.components.RefreshButton);
  assert.ok(AboutPanel.components.PanelHeader);
  assert.match(ABOUT_TEMPLATE, /:title="t\('about\.title'\)"/);
  assert.match(ABOUT_TEMPLATE, /@click="copyDiagnostics"/);
  assert.match(ABOUT_TEMPLATE, /about\.storageTitle/);
});

test("AboutPanel：存储占用统计 / 清理损坏与临时文件 / 清理自动快照", () => {
  Alert.handler = (level, msg) => alerts.push([level, msg]);
  const originalLocal = SaveBackupCheat.isLocalMode;
  SaveBackupCheat.isLocalMode = () => true;
  const panel = makeAboutPanel();
  panel.storage = {
    mode: "filesystem",
    totalBytes: 2048,
    settingsDir: "/game/cheat-settings",
    entries: [
      { id: "saveBackups", bytes: 1024, files: 2 },
      { id: "corrupt", bytes: 512, files: 1 },
      { id: "temporary", bytes: 0, files: 0 },
    ],
  };

  assert.deepEqual(
    panel.storageRows.map((row) => [row.id, row.size, row.files]),
    [
      ["saveBackups", "1.0 KB", 2],
      ["corrupt", "512 B", 1],
    ],
  );
  assert.equal(panel.storageHas("corrupt"), true);
  assert.equal(panel.storageHas("temporary"), false);
  assert.equal(panel.canClearAutoBackups, true);

  panel.storage = { ...panel.storage, mode: "browser" };
  assert.equal(panel.canClearAutoBackups, false);
  panel.storage = null;
  assert.equal(panel.canClearAutoBackups, false);
  assert.deepEqual(panel.storageRows, []);

  panel.refreshStorage();
  assert.ok(panel.storage);

  panel.cleanStorageCorrupt();
  assert.equal(alerts.at(-1)[0], "success");

  panel.cleanStorageTemporary();
  assert.equal(alerts.at(-1)[0], "success");

  // 清空自动快照走二次确认
  const shown = [];
  const originalShow = ConfirmDialog.show;
  const originalClear = SaveBackupCheat.clearBackups;
  ConfirmDialog.show = (options) => shown.push(options);
  SaveBackupCheat.clearBackups = () => 3;

  try {
    panel.confirmClearAutoBackups();
    assert.equal(shown.length, 1);
    shown[0].actions[1].action();
    assert.equal(alerts.at(-1)[0], "success");
    assert.match(alerts.at(-1)[1], /3/);

    SaveBackupCheat.clearBackups = () => {
      throw new Error("boom");
    };
    panel.clearAutoBackups();
    assert.equal(alerts.at(-1)[0], "error");
  } finally {
    ConfirmDialog.show = originalShow;
    SaveBackupCheat.clearBackups = originalClear;
    SaveBackupCheat.isLocalMode = originalLocal;
  }
});
