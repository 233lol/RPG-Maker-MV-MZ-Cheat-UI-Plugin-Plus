import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  applyPinnedGameOptions,
  buildPortableGameOptions,
  clearChangedGameOptions,
  clearPinnedGameOptions,
  discoverGameOptions,
  hasTouchUiOption,
  installPinnedGameOptions,
  isGameOptionPinned,
  isGameOptionsAvailable,
  pinGameOption,
  readChangedGameOptions,
  readGameOptions,
  readPinnedGameOptions,
  readTouchUi,
  saveGameOptions,
  trackGameOptionChange,
  unpinGameOption,
  writeDiscoveredGameOption,
  writeGameOption,
} from "../../cheat-engine/www/cheat/js/GameOptions.js";
import GameOptionsPanel from "../../cheat-engine/www/cheat/panels/GameOptionsPanel.js";
import { Alert } from "../../cheat-engine/www/cheat/js/AlertHelper.js";
import { KeyValueStorage } from "../../cheat-engine/www/cheat/js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../../cheat-engine/www/cheat/js/SettingsPath.js";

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

  // 真实 RPG Maker 的 ConfigManager 是静态类函数对象，而不是普通 object。
  function StaticConfigManager() {}
  StaticConfigManager.alwaysDash = false;
  StaticConfigManager.pluginToggle = true;
  StaticConfigManager._private = 1;

  assert.deepEqual(discoverGameOptions(StaticConfigManager), [
    { key: "pluginToggle", value: true, kind: "boolean" },
  ]);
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

test("已修改选项：记录 / 重新读取 / 导出 / 清空", () => {
  const values = new Map();
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;

  globalThis.window = {};
  globalThis.localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };

  try {
    globalThis.ConfigManager = {
      alwaysDash: false,
      commandRemember: false,
      bgmVolume: 100,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
      pluginFlag: true,
      pluginCount: 7,
      pluginText: "hello",
      save() {},
    };

    // 写入成功的自定义选项会被记录
    assert.equal(writeGameOption("pluginFlag", false), true);
    assert.deepEqual(readChangedGameOptions().pluginFlag, {
      kind: "boolean",
      value: false,
    });

    assert.equal(writeGameOption("pluginCount", 8), true);
    assert.equal(writeGameOption("pluginText", "world"), true);

    assert.deepEqual(buildPortableGameOptions(), {
      pluginFlag: { kind: "boolean", value: false },
      pluginCount: { kind: "number", value: 8 },
      pluginText: { kind: "string", value: "world" },
    });

    // 标准选项同样会被记录
    assert.equal(writeGameOption("alwaysDash", true), true);
    assert.deepEqual(readChangedGameOptions().alwaysDash, {
      kind: "boolean",
      value: true,
    });

    // 非法 / 未知 key 不记录
    trackGameOptionChange("");
    trackGameOptionChange("_internal");
    trackGameOptionChange("$system");
    trackGameOptionChange("bad-name");
    trackGameOptionChange("missing");
    assert.equal(readChangedGameOptions().missing, undefined);

    // 导出时读取当前值：游戏里又改过的值以当前值为准
    globalThis.ConfigManager.pluginCount = 12;
    assert.deepEqual(buildPortableGameOptions().pluginCount, {
      kind: "number",
      value: 12,
    });

    clearChangedGameOptions();
    assert.deepEqual(readChangedGameOptions(), {});
    assert.deepEqual(buildPortableGameOptions(), {});
  } finally {
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }
});

test("已修改选项：损坏数据 / 读写失败 / 数量上限", () => {
  const values = new Map();
  let failSet = false;
  let failRemove = false;
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;

  globalThis.window = {};
  globalThis.localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      if (failSet) {
        throw new Error("set failed");
      }
      values.set(key, String(value));
    },
    removeItem(key) {
      if (failRemove) {
        throw new Error("remove failed");
      }
      values.delete(key);
    },
  };

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  try {
    const storage = new KeyValueStorage(
      getCheatSettingsPath("game-options-meta.json"),
    );
    const metaKey = storage.__browserStorageKey("changed");

    // 损坏 JSON / 非对象数据回退为空
    values.set(metaKey, "{bad");
    assert.deepEqual(readChangedGameOptions(), {});
    values.set(metaKey, JSON.stringify(["bad"]));
    assert.deepEqual(readChangedGameOptions(), {});

    // 非有限音量回退默认值
    globalThis.ConfigManager = { bgmVolume: 100 };
    assert.equal(writeGameOption("bgmVolume", "abc"), true);
    assert.equal(globalThis.ConfigManager.bgmVolume, 100);

    // 读取属性抛错时跳过该选项
    globalThis.ConfigManager = {
      get broken() {
        throw new Error("getter failed");
      },
      pluginFlag: true,
    };
    assert.deepEqual(
      discoverGameOptions().map((option) => option.key),
      ["pluginFlag"],
    );

    // 写入失败只警告
    failSet = true;
    assert.doesNotThrow(() => trackGameOptionChange("pluginFlag"));
    failSet = false;

    // 达到数量上限后不再追加新 key
    const full = {};
    for (let i = 0; i < 200; i += 1) {
      full[`option${i}`] = { kind: "boolean", value: true };
    }
    values.set(metaKey, JSON.stringify(full));
    globalThis.ConfigManager = { pluginFlag: true };
    trackGameOptionChange("pluginFlag");
    assert.equal(Object.keys(readChangedGameOptions()).length, 200);

    // 删除失败只警告
    failRemove = true;
    assert.doesNotThrow(() => clearChangedGameOptions());
  } finally {
    failSet = false;
    failRemove = false;
    console.warn = originalWarn;
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }

  assert.ok(warnings.length >= 3);
});

test("GameOptions：发现数量上限与写入异常", () => {
  const config = {};
  for (let i = 0; i < 120; i += 1) {
    config[`option${i}`] = true;
  }
  assert.equal(discoverGameOptions(config).length, 100);

  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    const throwing = {};
    Object.defineProperty(throwing, "alwaysDash", {
      get() {
        return false;
      },
      set() {
        throw new Error("write failed");
      },
    });
    globalThis.ConfigManager = throwing;
    assert.equal(writeGameOption("alwaysDash", true), false);
  } finally {
    console.warn = originalWarn;
  }
});

test("固定游戏选项：写入时自动固定 / 取消固定 / 启动时应用", () => {
  const values = new Map();
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;
  const originalWarn = console.warn;

  globalThis.window = {};
  globalThis.localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };

  let loadCalls = 0;

  console.warn = () => {};

  try {
    clearPinnedGameOptions();

    globalThis.ConfigManager = {
      alwaysDash: false,
      commandRemember: false,
      bgmVolume: 100,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
      touchUI: true,
      load() {
        loadCalls += 1;
        this.alwaysDash = false;
        this.touchUI = true;
      },
      save() {},
    };
    globalThis.AudioManager = {
      bgmVolume: 100,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
    };

    assert.equal(hasTouchUiOption(), true);
    assert.equal(readTouchUi(), true);

    // 在本面板改过的标准选项会自动固定。
    assert.equal(writeGameOption("alwaysDash", true), true);
    assert.equal(writeGameOption("bgmVolume", 30), true);
    assert.equal(writeGameOption("touchUI", false), true);

    assert.equal(isGameOptionPinned("alwaysDash"), true);
    assert.deepEqual(readPinnedGameOptions(), {
      alwaysDash: { kind: "boolean", value: true },
      bgmVolume: { kind: "number", value: 30 },
      touchUI: { kind: "boolean", value: false },
    });

    // 游戏里改掉这些值，启动时固定值会写回。
    globalThis.ConfigManager.alwaysDash = false;
    globalThis.ConfigManager.bgmVolume = 90;
    globalThis.ConfigManager.touchUI = true;
    globalThis.AudioManager.bgmVolume = 90;

    assert.deepEqual(
      applyPinnedGameOptions().sort(),
      ["alwaysDash", "bgmVolume", "touchUI"].sort(),
    );
    assert.equal(globalThis.ConfigManager.alwaysDash, true);
    assert.equal(globalThis.ConfigManager.bgmVolume, 30);
    assert.equal(globalThis.ConfigManager.touchUI, false);
    assert.equal(globalThis.AudioManager.bgmVolume, 30);

    // 取消固定后不会再写回。
    assert.equal(unpinGameOption("alwaysDash"), true);
    assert.equal(isGameOptionPinned("alwaysDash"), false);
    globalThis.ConfigManager.alwaysDash = false;
    applyPinnedGameOptions();
    assert.equal(globalThis.ConfigManager.alwaysDash, false);

    // 重复安装只包装一次 load；每次 load 后重新应用剩余固定值。
    installPinnedGameOptions();
    const wrapped = globalThis.ConfigManager.load;
    installPinnedGameOptions();
    assert.equal(globalThis.ConfigManager.load, wrapped);

    globalThis.ConfigManager.bgmVolume = 70;
    globalThis.ConfigManager.load();
    assert.equal(loadCalls, 1);
    assert.equal(globalThis.ConfigManager.bgmVolume, 30);

    // 不支持的 key 不会被固定。
    assert.equal(pinGameOption("missing"), false);
    assert.equal(isGameOptionPinned("missing"), false);
  } finally {
    clearPinnedGameOptions();
    console.warn = originalWarn;
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }
});

test("GameOptions：损坏的修改 / 固定记录被过滤，读写异常降级", () => {
  const values = new Map();
  let failSet = false;
  let failRemove = false;
  let failGet = false;
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  globalThis.window = {};
  globalThis.localStorage = {
    getItem(key) {
      if (failGet) throw new Error("get failed");
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      if (failSet) throw new Error("set failed");
      values.set(key, String(value));
    },
    removeItem(key) {
      if (failRemove) throw new Error("remove failed");
      values.delete(key);
    },
  };

  const metaKey = new KeyValueStorage(
    getCheatSettingsPath("game-options-meta.json"),
  ).__browserStorageKey("changed");
  const pinnedKey = new KeyValueStorage(
    getCheatSettingsPath("game-options-pinned.json"),
  ).__browserStorageKey("pinned");

  try {
    values.set(
      metaKey,
      JSON.stringify({
        valid: { value: true },
        "bad-key": { value: true },
        nullEntry: null,
        arrEntry: [],
        badValue: { value: { nested: true } },
        long: { value: "x".repeat(300) },
        ctrl: { value: "a\u0000b" },
        nan: { value: Number.NaN },
      }),
    );
    assert.deepEqual(readChangedGameOptions(), {
      valid: { kind: "boolean", value: true },
      ctrl: { kind: "string", value: "a\u0000b" },
    });

    values.set(
      pinnedKey,
      JSON.stringify({
        alwaysDash: { value: true },
        badKey: { value: true },
        commandRemember: null,
        bgsVolume: [],
        meVolume: { value: { nested: true } },
        seVolume: { value: true },
      }),
    );
    assert.deepEqual(readPinnedGameOptions(), {
      alwaysDash: { kind: "boolean", value: true },
      seVolume: { kind: "boolean", value: true },
    });

    values.set(metaKey, "{bad");
    values.set(pinnedKey, "{bad");
    const beforeWarnings = warnings.length;
    assert.deepEqual(readChangedGameOptions(), {});
    assert.deepEqual(readPinnedGameOptions(), {});
    assert.ok(warnings.length > beforeWarnings);

    values.set(metaKey, JSON.stringify(["bad"]));
    values.set(pinnedKey, JSON.stringify(["bad"]));
    assert.deepEqual(readChangedGameOptions(), {});
    assert.deepEqual(readPinnedGameOptions(), {});

    failGet = true;
    assert.deepEqual(readChangedGameOptions(), {});
    assert.deepEqual(readPinnedGameOptions(), {});

    failGet = false;
    globalThis.ConfigManager = { valid: true };
    failSet = true;
    assert.doesNotThrow(() => trackGameOptionChange("valid"));

    globalThis.ConfigManager = { touchUI: true };
    assert.equal(pinGameOption("touchUI"), true);
    assert.equal(pinGameOption("unknown-key"), false);

    failSet = false;
    values.delete(pinnedKey);
    assert.equal(pinGameOption("touchUI"), true);
    assert.equal(unpinGameOption("missing"), false);
    failSet = true;
    assert.doesNotThrow(() => pinGameOption("touchUI"));
    failSet = false;

    failRemove = true;
    assert.doesNotThrow(() => clearPinnedGameOptions());
  } finally {
    failGet = false;
    failSet = false;
    failRemove = false;
    console.warn = originalWarn;
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }

  assert.ok(warnings.length >= 4);
});

test("GameOptions：固定选项类型不匹配、写入异常与 AudioManager 异常", () => {
  const values = new Map();
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  globalThis.window = {};
  globalThis.localStorage = {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };

  const pinnedKey = new KeyValueStorage(
    getCheatSettingsPath("game-options-pinned.json"),
  ).__browserStorageKey("pinned");

  try {
    values.set(
      pinnedKey,
      JSON.stringify({
        alwaysDash: { kind: "boolean", value: true },
        commandRemember: { kind: "boolean", value: true },
        bgmVolume: { kind: "number", value: 60 },
        bgsVolume: { kind: "number", value: 60 },
        unknown: { kind: "string", value: "x" },
      }),
    );
    const config = {
      alwaysDash: false,
      commandRemember: "wrong",
      bgmVolume: 100,
      bgsVolume: 50,
    };
    globalThis.ConfigManager = config;
    globalThis.AudioManager = {};
    Object.defineProperty(globalThis.AudioManager, "bgmVolume", {
      configurable: true,
      set() {
        throw new Error("audio set failed");
      },
    });

    assert.deepEqual(applyPinnedGameOptions(), [
      "alwaysDash",
      "bgmVolume",
      "bgsVolume",
    ]);
    assert.equal(config.alwaysDash, true);
    assert.equal(config.commandRemember, "wrong");
    assert.equal(config.bgmVolume, 60);
    assert.equal(config.bgsVolume, 60);

    // 写入固定项抛错时应用阶段捕获并记录警告
    values.set(
      pinnedKey,
      JSON.stringify({ commandRemember: { kind: "boolean", value: true } }),
    );
    const throwingConfig = {};
    Object.defineProperty(throwingConfig, "commandRemember", {
      configurable: true,
      get: () => false,
      set() {
        throw new Error("setter failed");
      },
    });
    globalThis.ConfigManager = throwingConfig;
    assert.deepEqual(applyPinnedGameOptions(), []);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("应用固定游戏选项")),
    );

    delete globalThis.ConfigManager;
    assert.deepEqual(applyPinnedGameOptions(), []);
    assert.doesNotThrow(() => installPinnedGameOptions());
    globalThis.ConfigManager = {};
    assert.doesNotThrow(() => installPinnedGameOptions());

    // 非标准选项写入失败
    const throwingDiscovered = { alwaysDash: false, pluginFlag: true };
    Object.defineProperty(throwingDiscovered, "pluginFlag", {
      configurable: true,
      get: () => true,
      set() {
        throw new Error("discovered set failed");
      },
    });
    globalThis.ConfigManager = throwingDiscovered;
    assert.equal(writeDiscoveredGameOption("pluginFlag", false), false);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("修改游戏选项")),
    );

    // discover 跳过超长字符串和控制字符
    globalThis.ConfigManager = {
      longText: "x".repeat(300),
      controlText: "a\u0000b",
      ok: true,
    };
    assert.deepEqual(
      discoverGameOptions().map((option) => option.key),
      ["ok"],
    );
  } finally {
    console.warn = originalWarn;
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }
});
