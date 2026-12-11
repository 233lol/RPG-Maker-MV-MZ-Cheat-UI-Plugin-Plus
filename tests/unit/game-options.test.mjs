import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  discoverGameOptions,
  isGameOptionsAvailable,
  readGameOptions,
  saveGameOptions,
  writeDiscoveredGameOption,
  writeGameOption,
} from "../../cheat-engine/www/cheat/js/GameOptions.js";
import GameOptionsPanel from "../../cheat-engine/www/cheat/panels/GameOptionsPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";

beforeEach(() => {
  delete globalThis.ConfigManager;
  delete globalThis.AudioManager;
});

afterEach(() => {
  delete globalThis.ConfigManager;
  delete globalThis.AudioManager;
});

test("没有 ConfigManager 时返回默认值且写入失败", () => {
  assert.equal(isGameOptionsAvailable(), false);
  assert.deepEqual(readGameOptions(), {
    alwaysDash: false,
    commandRemember: false,
    bgmVolume: 100,
    bgsVolume: 100,
    meVolume: 100,
    seVolume: 100,
  });
  assert.equal(writeGameOption("alwaysDash", true), false);
  assert.equal(saveGameOptions(), false);
});

test("读取 / 写入开关与音量，并保存配置", () => {
  const saved = [];
  globalThis.ConfigManager = {
    alwaysDash: false,
    commandRemember: true,
    bgmVolume: 80,
    bgsVolume: 101,
    meVolume: -5,
    seVolume: "60",
    save() {
      saved.push(1);
      return Promise.resolve();
    },
  };

  assert.equal(isGameOptionsAvailable(), true);
  assert.deepEqual(readGameOptions(), {
    alwaysDash: false,
    commandRemember: true,
    bgmVolume: 80,
    bgsVolume: 100,
    meVolume: 0,
    seVolume: 60,
  });

  assert.equal(writeGameOption("alwaysDash", 1), true);
  assert.equal(globalThis.ConfigManager.alwaysDash, true);

  assert.equal(writeGameOption("commandRemember", 0), true);
  assert.equal(globalThis.ConfigManager.commandRemember, false);

  assert.equal(writeGameOption("bgmVolume", 42.6), true);
  assert.equal(globalThis.ConfigManager.bgmVolume, 43);

  assert.equal(writeGameOption("bgsVolume", 999), true);
  assert.equal(globalThis.ConfigManager.bgsVolume, 100);

  assert.equal(writeGameOption("meVolume", -1), true);
  assert.equal(globalThis.ConfigManager.meVolume, 0);

  assert.equal(writeGameOption("unknown", 1), false);

  assert.equal(saveGameOptions(), true);
  assert.equal(saved.length, 1);
});

test("save 抛错 / 返回 rejected Promise 时不影响调用方", async () => {
  globalThis.ConfigManager = {
    save() {
      throw new Error("boom");
    },
  };

  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    assert.equal(saveGameOptions(), false);
  } finally {
    console.warn = originalWarn;
  }

  const warnings = [];
  globalThis.ConfigManager = {
    save() {
      return Promise.reject(new Error("async boom"));
    },
  };

  const originalWarn2 = console.warn;
  console.warn = (...args) => warnings.push(args);

  try {
    assert.equal(saveGameOptions(), true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(warnings.length, 1);
  } finally {
    console.warn = originalWarn2;
  }
});

test("写入后 readGameOptions 反映新值", () => {
  globalThis.ConfigManager = {
    alwaysDash: false,
    commandRemember: false,
    bgmVolume: 100,
    bgsVolume: 100,
    meVolume: 100,
    seVolume: 100,
  };

  writeGameOption("alwaysDash", true);
  writeGameOption("seVolume", 10);

  assert.deepEqual(readGameOptions(), {
    alwaysDash: true,
    commandRemember: false,
    bgmVolume: 100,
    bgsVolume: 100,
    meVolume: 100,
    seVolume: 10,
  });
});

test("discoverGameOptions：只收集原始类型并跳过标准 / 内部字段", () => {
  globalThis.ConfigManager = {
    alwaysDash: false,
    bgmVolume: 100,
    pluginDash: true,
    pluginCount: 3,
    pluginLabel: "Fast",
    _private: 1,
    $internal: 2,
    pluginObject: {},
    pluginArray: [],
    pluginFunction() {},
    pluginNaN: Number.NaN,
  };

  const options = discoverGameOptions();

  assert.deepEqual(
    options.map((option) => [option.key, option.kind, option.value]),
    [
      ["pluginDash", "boolean", true],
      ["pluginCount", "number", 3],
      ["pluginLabel", "string", "Fast"],
    ],
  );

  assert.deepEqual(discoverGameOptions(null), []);
});

test("writeDiscoveredGameOption：按当前类型写回，拒绝危险 / 标准字段", () => {
  globalThis.ConfigManager = {
    alwaysDash: false,
    pluginDash: false,
    pluginCount: 3,
    pluginLabel: "Fast",
    pluginObject: {},
  };

  assert.equal(writeDiscoveredGameOption("pluginDash", 1), true);
  assert.equal(globalThis.ConfigManager.pluginDash, true);

  assert.equal(writeDiscoveredGameOption("pluginCount", "12.5"), true);
  assert.equal(globalThis.ConfigManager.pluginCount, 12.5);
  assert.equal(writeDiscoveredGameOption("pluginCount", "bad"), true);
  assert.equal(globalThis.ConfigManager.pluginCount, 12.5);

  assert.equal(writeDiscoveredGameOption("pluginLabel", 42), true);
  assert.equal(globalThis.ConfigManager.pluginLabel, "42");

  assert.equal(writeDiscoveredGameOption("alwaysDash", true), false);
  assert.equal(writeDiscoveredGameOption("_private", 1), false);
  assert.equal(writeDiscoveredGameOption("pluginObject", {}), false);
  assert.equal(writeDiscoveredGameOption("missing", 1), false);
});

test("GameOptionsPanel：初始化 / 开关 / 音量 / 恢复默认", () => {
  const saved = [];
  const messages = [];
  const makePanel = () => ({
    ...GameOptionsPanel.methods,
    alwaysDash: false,
    commandRemember: false,
    volumes: {
      bgmVolume: 100,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
    },
    volumeRows: GameOptionsPanel.computed.volumeRows.call({}),
  });

  const originalHandler = Alert.handler;
  Alert.handler = (level, msg) => messages.push([level, msg]);

  try {
    // 没有 ConfigManager 时面板显示不可用，并使用默认值。
    const unavailable = makePanel();
    unavailable.initializeVariables();
    assert.equal(unavailable.available, false);
    assert.equal(unavailable.alwaysDash, false);
    assert.deepEqual(unavailable.volumes, {
      bgmVolume: 100,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
    });

    globalThis.ConfigManager = {
      alwaysDash: false,
      commandRemember: true,
      bgmVolume: 80,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
      save() {
        saved.push(1);
      },
    };

    const panel = makePanel();
    panel.initializeVariables();

    assert.equal(panel.available, true);
    assert.equal(panel.alwaysDash, false);
    assert.equal(panel.commandRemember, true);
    assert.deepEqual(panel.volumes, {
      bgmVolume: 80,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
    });

    panel.onBooleanChange("alwaysDash", true);
    assert.equal(globalThis.ConfigManager.alwaysDash, true);
    assert.equal(saved.length, 1);

    // 写入失败时不保存配置。
    delete globalThis.ConfigManager;
    panel.onBooleanChange("commandRemember", false);
    panel.onVolumeEnd("bgmVolume");
    assert.equal(saved.length, 1);

    globalThis.ConfigManager = {
      alwaysDash: true,
      commandRemember: false,
      bgmVolume: 100,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
      save() {
        saved.push(1);
      },
    };

    panel.volumes.bgmVolume = 42.6;
    panel.onVolumeEnd("bgmVolume");
    assert.equal(globalThis.ConfigManager.bgmVolume, 43);
    assert.equal(panel.volumes.bgmVolume, 43);
    assert.equal(saved.length, 2);

    panel.alwaysDash = true;
    panel.commandRemember = true;
    panel.volumes = {
      bgmVolume: 30,
      bgsVolume: 40,
      meVolume: 50,
      seVolume: 60,
    };
    panel.resetToDefaults();

    assert.equal(panel.alwaysDash, false);
    assert.equal(panel.commandRemember, false);
    assert.deepEqual(panel.volumes, {
      bgmVolume: 100,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
    });
    assert.equal(globalThis.ConfigManager.alwaysDash, false);
    assert.equal(globalThis.ConfigManager.commandRemember, false);
    assert.equal(globalThis.ConfigManager.bgmVolume, 100);
    assert.equal(globalThis.ConfigManager.bgsVolume, 100);
    assert.equal(globalThis.ConfigManager.meVolume, 100);
    assert.equal(globalThis.ConfigManager.seVolume, 100);
    assert.equal(saved.length, 3);
    assert.equal(messages.length, 1);
    assert.equal(messages[0][0], "success");
  } finally {
    Alert.handler = originalHandler;
  }
});
