import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import GameOptionsPanel from "../../cheat-engine/www/cheat/panels/GameOptionsPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";

function makePanel(overrides = {}) {
  const panel = {
    ...GameOptionsPanel.methods,
    ...GameOptionsPanel.data.call({}),
    $refs: {},
    ...overrides,
  };

  for (const [name, fn] of Object.entries(GameOptionsPanel.computed)) {
    Object.defineProperty(panel, name, {
      configurable: true,
      get: () => fn.call(panel),
    });
  }

  return panel;
}

function installConfig(overrides = {}) {
  const config = {
    alwaysDash: true,
    commandRemember: false,
    bgmVolume: 80,
    bgsVolume: 50,
    meVolume: 20,
    seVolume: 100,
    customSwitch: false,
    customNumber: 3,
    customText: "hello",
    _internal: "hidden",
    saveCalls: 0,
    save() {
      this.saveCalls++;
    },
    ...overrides,
  };

  globalThis.ConfigManager = config;
  return config;
}

function captureAlerts(t) {
  const alerts = [];

  t.after(() => {
    Alert.handler = null;
    Alert.pending = [];
  });
  Alert.setHandler((level, msg) => alerts.push({ level, msg }));

  return alerts;
}

beforeEach(() => {
  delete globalThis.ConfigManager;
});

afterEach(() => {
  delete globalThis.ConfigManager;
});

test("GameOptionsPanel：初始化读取配置与发现的插件选项", () => {
  installConfig();
  const panel = makePanel();

  GameOptionsPanel.created.call(panel);

  assert.equal(panel.available, true);
  assert.equal(panel.alwaysDash, true);
  assert.equal(panel.commandRemember, false);
  assert.deepEqual(panel.volumes, {
    bgmVolume: 80,
    bgsVolume: 50,
    meVolume: 20,
    seVolume: 100,
  });
  assert.deepEqual(
    panel.discoveredOptions
      .filter((option) => option.key.startsWith("custom"))
      .map((option) => [option.key, option.kind]),
    [
      ["customSwitch", "boolean"],
      ["customNumber", "number"],
      ["customText", "string"],
    ],
  );
  assert.deepEqual(
    panel.volumeRows.map((row) => row.key),
    ["bgmVolume", "bgsVolume", "meVolume", "seVolume"],
  );
});

test("GameOptionsPanel：activated 时重新读取配置与插件选项", () => {
  const panel = makePanel();
  let calls = 0;

  panel.initializeVariables = () => {
    calls += 1;
  };

  GameOptionsPanel.activated.call(panel);
  assert.equal(calls, 1);
});

test("GameOptionsPanel：没有 ConfigManager 时显示不可用并使用默认音量", () => {
  const panel = makePanel();

  panel.initializeVariables();

  assert.equal(panel.available, false);
  assert.equal(panel.alwaysDash, false);
  assert.deepEqual(panel.volumes, {
    bgmVolume: 100,
    bgsVolume: 100,
    meVolume: 100,
    seVolume: 100,
  });
  assert.deepEqual(panel.discoveredOptions, []);
});

test("GameOptionsPanel：布尔选项写入后保存", () => {
  const config = installConfig();
  const panel = makePanel();

  panel.onBooleanChange("alwaysDash", false);
  panel.onBooleanChange("commandRemember", true);

  assert.equal(config.alwaysDash, false);
  assert.equal(config.commandRemember, true);
  assert.equal(config.saveCalls, 2);

  delete globalThis.ConfigManager;
  panel.onBooleanChange("alwaysDash", true);
  assert.equal(config.saveCalls, 2, "配置不可用时不保存");
});

test("GameOptionsPanel：拖动音量结束后写回并向引擎取回实际值", () => {
  const config = installConfig();
  const panel = makePanel();

  panel.volumes.bgmVolume = 150;
  panel.onVolumeEnd("bgmVolume");

  assert.equal(config.bgmVolume, 100);
  assert.equal(panel.volumes.bgmVolume, 100);
  assert.equal(config.saveCalls, 1);

  delete globalThis.ConfigManager;
  panel.volumes.seVolume = 30;
  panel.onVolumeEnd("seVolume");
  assert.equal(config.saveCalls, 1);
});

test("GameOptionsPanel：修改发现的选项会重新扫描", (t) => {
  const config = installConfig();
  const alerts = captureAlerts(t);
  const panel = makePanel();
  let initialized = 0;

  panel.initializeVariables = () => {
    initialized++;
  };

  panel.onDiscoveredChange(null, true);
  assert.equal(initialized, 1, "空选项只刷新");

  panel.onDiscoveredChange({ key: "customSwitch" }, true);
  assert.equal(config.customSwitch, true);
  assert.equal(config.saveCalls, 1);
  assert.equal(initialized, 2);

  delete globalThis.ConfigManager;
  panel.onDiscoveredChange({ key: "customSwitch" }, false);
  assert.equal(initialized, 3);
  assert.deepEqual(alerts, []);
});

test("GameOptionsPanel：恢复默认值写入全部音量并提示", (t) => {
  const config = installConfig();
  const alerts = captureAlerts(t);
  const panel = makePanel();

  panel.volumes = {
    bgmVolume: 10,
    bgsVolume: 20,
    meVolume: 30,
    seVolume: 40,
  };
  panel.alwaysDash = true;
  panel.commandRemember = true;

  panel.resetToDefaults();

  assert.equal(panel.alwaysDash, false);
  assert.equal(panel.commandRemember, false);
  assert.deepEqual(panel.volumes, {
    bgmVolume: 100,
    bgsVolume: 100,
    meVolume: 100,
    seVolume: 100,
  });
  assert.equal(config.bgmVolume, 100);
  assert.equal(config.saveCalls, 1);
  assert.equal(alerts.at(-1).level, "success");
});

test("GameOptionsPanel：导出便携设置成功 / 失败都提示", (t) => {
  const alerts = captureAlerts(t);
  const panel = makePanel();

  panel.exportPortableSettings();
  assert.equal(alerts.at(-1).level, "warn", "无浏览器下载环境时提示失败");
});

test("GameOptionsPanel：选择文件输入", () => {
  const clicks = [];
  const panel = makePanel({
    $refs: {
      portableFileInput: {
        click() {
          clicks.push("click");
        },
      },
    },
  });

  panel.pickPortableSettings();
  assert.deepEqual(clicks, ["click"]);

  panel.$refs = {};
  panel.pickPortableSettings();
  assert.deepEqual(clicks, ["click"], "没有输入框时忽略");
});

test("GameOptionsPanel：读取便携设置文件后打开预览并重置选择", async () => {
  const panel = makePanel();
  const input = { files: [], value: "chosen.json" };

  await panel.onPortableFileChange({ target: input });

  assert.equal(input.value, "");
  assert.equal(panel.portableDialog, true);
  assert.ok(panel.portableErrors.length > 0);
  assert.deepEqual(panel.portableWarnings, []);
  assert.equal(panel.portableProfile, null);
  assert.equal(panel.portablePreview, null);
  assert.deepEqual(panel.portableApply, {
    appearance: true,
    shortcuts: true,
    gameOptions: true,
    data: true,
  });

  await panel.onPortableFileChange(null);
  assert.equal(panel.portableDialog, true);
});

test("GameOptionsPanel：便携设置预览分组与应用条件", () => {
  const panel = makePanel();

  assert.equal(panel.portablePreviewEmpty, true);
  assert.equal(panel.canApplyPortable, false);
  assert.deepEqual(
    panel.portableGroups.map((group) => [group.id, group.rows.length]),
    [
      ["appearance", 0],
      ["shortcuts", 0],
      ["gameOptions", 0],
      ["data", 0],
    ],
  );

  panel.portableProfile = { appearance: {}, shortcuts: {}, gameOptions: {} };
  panel.portablePreview = {
    appearance: [{ key: "opacity", label: "Opacity", before: "1", after: "2" }],
    shortcuts: [],
    gameOptions: [],
    data: [],
    counts: { appearance: 1, shortcuts: 0, gameOptions: 0, data: 0 },
  };
  assert.equal(panel.portablePreviewEmpty, false);
  assert.deepEqual(
    panel.portableGroups.map((group) => group.rows.length),
    [1, 0, 0, 0],
  );
  assert.equal(panel.canApplyPortable, true);

  panel.portableApply.appearance = false;
  assert.equal(panel.canApplyPortable, false, "未勾选任何有变化的组不能应用");
});

test("GameOptionsPanel：应用便携设置后关闭对话框并刷新", (t) => {
  const config = installConfig();
  const alerts = captureAlerts(t);
  let initialized = 0;
  const panel = makePanel({
    initializeVariables() {
      initialized++;
    },
  });

  panel.applyPortableSettings();
  assert.equal(initialized, 0);

  panel.portableProfile = {
    appearance: {},
    shortcuts: {},
    gameOptions: { alwaysDash: { kind: "boolean", value: false } },
  };
  panel.portablePreview = {
    appearance: [],
    shortcuts: [],
    gameOptions: [
      { key: "alwaysDash", label: "Always Dash", before: "1", after: "0" },
    ],
    data: [],
    counts: { appearance: 0, shortcuts: 0, gameOptions: 1, data: 0 },
  };
  panel.portableDialog = true;
  panel.portableApply = {
    appearance: false,
    shortcuts: false,
    gameOptions: true,
    data: false,
  };

  panel.applyPortableSettings();

  assert.equal(config.alwaysDash, false);
  assert.equal(config.saveCalls, 1);
  assert.equal(panel.portableDialog, false);
  assert.equal(panel.portableProfile, null);
  assert.equal(panel.portablePreview, null);
  assert.equal(initialized, 1);
  assert.equal(alerts.at(-1).level, "success");
});
