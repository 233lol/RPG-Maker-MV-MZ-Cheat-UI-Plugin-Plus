import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import AboutPanel from "../../cheat-engine/www/cheat/panels/AboutPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { collectAboutInfo } from "../../cheat-engine/www/cheat/js/about/AboutInfo.js";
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
});
