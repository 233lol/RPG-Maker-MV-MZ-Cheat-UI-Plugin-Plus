import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

const values = new Map();

globalThis.window = {
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() {},
  __CHEAT_PREVIEW__: true,
};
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

const {
  PORTABLE_PROFILE_FILE_NAME,
  applyPortableProfile,
  buildPortableProfile,
  exportPortableProfileFile,
  previewPortableProfile,
  readPortableProfileFile,
} = await import("../../cheat-engine/www/cheat/js/PortableSettings.js");
const { getAppearance, resetAppearance, setAppearance } =
  await import("../../cheat-engine/www/cheat/js/Appearance.js");
const { GLOBAL_SHORTCUT } =
  await import("../../cheat-engine/www/cheat/js/GlobalShortcut.js");
const { clearChangedGameOptions, writeGameOption } =
  await import("../../cheat-engine/www/cheat/js/GameOptions.js");
const { PORTABLE_PROFILE_KIND, PORTABLE_PROFILE_VERSION } =
  await import("../../cheat-engine/www/cheat/js/portable-settings/profile.js");
const { serializePortableProfile } =
  await import("../../cheat-engine/www/cheat/js/portable-settings/profile.js");
const { t } = await import("../../cheat-engine/www/cheat/js/strings.js");

function makeProfile(overrides = {}) {
  return {
    kind: PORTABLE_PROFILE_KIND,
    version: PORTABLE_PROFILE_VERSION,
    createdAt: "2026-01-01T00:00:00.000Z",
    appearance: {
      opacity: 0.9,
      theme: "dark",
      accent: "#2196f3",
      gameFont: false,
      sidebarVisible: true,
      themeStyle: "current",
      uiScale: 1,
      highContrast: false,
    },
    shortcuts: {},
    gameOptions: {},
    data: {
      favorites: [],
      switchLocks: {},
      variableLocks: {},
      watchers: [],
      savedLocations: [],
    },
    ...overrides,
  };
}

function makeConfigManager(extra = {}) {
  return {
    alwaysDash: false,
    commandRemember: false,
    bgmVolume: 100,
    bgsVolume: 100,
    meVolume: 100,
    seVolume: 100,
    save() {
      return Promise.resolve();
    },
    ...extra,
  };
}

beforeEach(() => {
  resetAppearance();
  clearChangedGameOptions();
  delete globalThis.ConfigManager;
  delete globalThis.FileReader;
});

afterEach(() => {
  delete globalThis.ConfigManager;
  delete globalThis.FileReader;
});

test("buildPortableProfile：收集外观 / 快捷键 / 显式改过的游戏选项", () => {
  setAppearance({
    opacity: 0.8,
    theme: "light",
    accent: "#4CAF50",
    gameFont: true,
    sidebarVisible: false,
    themeStyle: "legacy",
    uiScale: 1.15,
    highContrast: true,
  });
  globalThis.ConfigManager = makeConfigManager({ pluginFlag: true });
  writeGameOption("pluginFlag", false);

  const profile = buildPortableProfile();

  assert.equal(profile.kind, PORTABLE_PROFILE_KIND);
  assert.equal(profile.version, PORTABLE_PROFILE_VERSION);
  assert.equal(typeof profile.createdAt, "string");
  assert.deepEqual(profile.appearance, {
    opacity: 0.8,
    theme: "light",
    accent: "#4caf50",
    gameFont: true,
    sidebarVisible: false,
    themeStyle: "legacy",
    uiScale: 1.15,
    highContrast: true,
  });
  assert.equal(typeof profile.shortcuts, "object");
  assert.deepEqual(profile.gameOptions.pluginFlag, {
    kind: "boolean",
    value: false,
  });
  assert.equal(typeof profile.data, "object");
  assert.ok(Array.isArray(profile.data.favorites));
  assert.ok(Array.isArray(profile.data.watchers));
  assert.ok(Array.isArray(profile.data.savedLocations));
  assert.equal(typeof profile.data.switchLocks, "object");

  // Node 里没有 document，导出应安全返回 false
  assert.equal(exportPortableProfileFile(), false);
  assert.equal(PORTABLE_PROFILE_FILE_NAME, "cheat-settings-profile.json");
});

test("previewPortableProfile：逐项列出差异并格式化显示值", () => {
  resetAppearance();
  globalThis.ConfigManager = makeConfigManager({
    pluginFlag: true,
    pluginNum: 3,
  });
  writeGameOption("pluginFlag", true);
  const currentBindings = GLOBAL_SHORTCUT.exportPortableBindings();
  const shortcutIds = Object.keys(currentBindings);
  const sameId = shortcutIds[0];
  const changeId = shortcutIds[1];
  const invalidId = shortcutIds[2];

  const differentAppearance = {
    opacity: 0.5,
    theme: "light",
    accent: "#9c27b0",
    gameFont: true,
    sidebarVisible: false,
    themeStyle: "legacy",
    uiScale: 1.15,
    highContrast: true,
  };
  const profile = makeProfile({
    appearance: differentAppearance,
    shortcuts: {
      [sameId]: { shortcut: currentBindings[sameId].shortcut },
      [changeId]: { shortcut: "ctrl u" },
      [invalidId]: { shortcut: "definitely not a key" },
      unknown: { shortcut: "ctrl q" },
    },
    gameOptions: {
      alwaysDash: { kind: "boolean", value: true },
      pluginFlag: { kind: "boolean", value: true },
      pluginNum: { kind: "number", value: 5 },
      pluginText: { kind: "string", value: "hello" },
    },
  });

  const preview = previewPortableProfile(profile);
  const appearance = new Map(preview.appearance.map((row) => [row.key, row]));

  assert.equal(appearance.get("opacity").before, "90%");
  assert.equal(appearance.get("opacity").after, "50%");
  assert.equal(appearance.get("theme").after, t("portableSettings.themeLight"));
  assert.equal(appearance.get("accent").before, "#2196f3");
  assert.equal(appearance.get("accent").after, "#9c27b0");
  assert.equal(appearance.get("gameFont").after, t("portableSettings.valueOn"));
  assert.equal(
    appearance.get("sidebarVisible").after,
    t("portableSettings.valueOff"),
  );
  assert.equal(
    appearance.get("themeStyle").after,
    t("portableSettings.styleLegacy"),
  );
  assert.equal(appearance.get("uiScale").before, "100%");
  assert.equal(appearance.get("uiScale").after, "115%");
  assert.equal(
    appearance.get("highContrast").after,
    t("portableSettings.valueOn"),
  );

  const shortcutRows = new Map(preview.shortcuts.map((row) => [row.key, row]));

  assert.equal(shortcutRows.has(sameId), false, "相同绑定不应出现在预览里");
  assert.equal(shortcutRows.has("unknown"), false, "未知快捷键应跳过");
  assert.equal(shortcutRows.get(invalidId).after, "definitely not a key");
  assert.ok(shortcutRows.has(changeId));

  const optionRows = new Map(preview.gameOptions.map((row) => [row.key, row]));

  assert.equal(
    optionRows.get("alwaysDash").before,
    t("portableSettings.valueOff"),
  );
  assert.equal(
    optionRows.get("alwaysDash").after,
    t("portableSettings.valueOn"),
  );
  assert.equal(optionRows.has("pluginFlag"), false, "相同值不应出现在预览里");
  assert.equal(optionRows.get("pluginNum").before, "3");
  assert.equal(optionRows.get("pluginNum").after, "5");
  assert.equal(optionRows.get("pluginText").before, "");
  assert.equal(optionRows.get("pluginText").after, "hello");
  assert.deepEqual(preview.counts, {
    appearance: profile.appearance ? 8 : 0,
    shortcuts: Object.keys(profile.shortcuts).length,
    gameOptions: Object.keys(profile.gameOptions).length,
    data: 0,
  });
  assert.deepEqual(preview.data, []);
});

test("applyPortableProfile：按选择应用外观 / 快捷键 / 游戏选项", () => {
  const saved = [];
  globalThis.ConfigManager = makeConfigManager({
    pluginFlag: true,
    save() {
      saved.push(1);
      return Promise.resolve();
    },
  });

  const profile = makeProfile({
    appearance: {
      opacity: 0.5,
      theme: "light",
      accent: "#4caf50",
      gameFont: true,
      sidebarVisible: false,
      themeStyle: "legacy",
    },
    shortcuts: {
      quickSave: { shortcut: "ctrl u" },
      notARealShortcut: { shortcut: "ctrl q" },
    },
    gameOptions: {
      alwaysDash: { kind: "boolean", value: true },
      pluginFlag: { kind: "boolean", value: false },
      unknownOption: { kind: "number", value: 1 },
    },
  });

  const result = applyPortableProfile(profile, {
    appearance: true,
    shortcuts: true,
    gameOptions: true,
    data: false,
  });

  assert.equal(result.appearance, true);
  assert.equal(getAppearance().theme, "light");
  assert.equal(getAppearance().opacity, 0.5);
  assert.ok(result.shortcuts.applied >= 1);
  assert.ok(result.shortcuts.invalid.includes("notARealShortcut"));
  assert.equal(globalThis.ConfigManager.alwaysDash, true);
  assert.equal(globalThis.ConfigManager.pluginFlag, false);
  assert.equal(result.gameOptions, 2);
  assert.equal(result.saved, true);
  assert.equal(result.data, 0);
  assert.equal(saved.length, 1);

  const none = applyPortableProfile(profile, {
    appearance: false,
    shortcuts: false,
    gameOptions: false,
    data: false,
  });

  assert.deepEqual(none, {
    appearance: false,
    shortcuts: { applied: 0, skipped: 0, invalid: [] },
    gameOptions: 0,
    data: 0,
    saved: false,
  });
});

test("applyPortableProfile：没有可写选项 / 只有非法快捷键时不保存", () => {
  globalThis.ConfigManager = makeConfigManager();

  const result = applyPortableProfile(
    makeProfile({
      shortcuts: {
        quickSave: { shortcut: "not a key" },
      },
      gameOptions: {
        unknownOption: { kind: "number", value: 1 },
      },
    }),
    {
      appearance: false,
      shortcuts: true,
      gameOptions: true,
      data: false,
    },
  );

  assert.equal(result.shortcuts.applied, 0);
  assert.ok(result.shortcuts.invalid.includes("quickSave"));
  assert.equal(result.gameOptions, 0);
  assert.equal(result.saved, false);
});

test("previewPortableProfile / applyPortableProfile：可选游戏数据组", async () => {
  const { FavoriteService } =
    await import("../../cheat-engine/www/cheat/js/FavoriteService.js");
  const { LockService } =
    await import("../../cheat-engine/www/cheat/js/LockService.js");
  const { WatchService } =
    await import("../../cheat-engine/www/cheat/js/WatchService.js");
  const { KEY_VALUE_STORAGE } =
    await import("../../cheat-engine/www/cheat/js/KeyValueStorage.js");

  FavoriteService.setKeys(["switch:9"]);
  LockService.setSwitchLocks({ 9: { lockEnabled: true, lockValue: true } });
  LockService.setVariableLocks({});
  WatchService.replaceEntries([{ type: "switch", id: 9 }]);
  KEY_VALUE_STORAGE.setItem(
    "cheat.locations",
    JSON.stringify([{ name: "Old", tags: [], mapId: 1, x: 0, y: 0 }]),
  );

  const profile = makeProfile({
    data: {
      favorites: ["switch:1", "item:2"],
      switchLocks: { 1: { lockEnabled: true, lockValue: true } },
      variableLocks: { 2: { lockEnabled: true, lockValue: 42 } },
      watchers: [{ type: "switch", id: 1, alias: "Flag" }],
      savedLocations: [{ name: "New", tags: ["boss"], mapId: 2, x: 3, y: 4 }],
    },
  });

  const preview = previewPortableProfile(profile);
  const rows = new Map(preview.data.map((row) => [row.key, row]));

  assert.equal(rows.get("favorites").before, "1");
  assert.equal(rows.get("favorites").after, "2");
  assert.match(rows.get("switchLocks").after, /^1/);
  assert.match(rows.get("variableLocks").after, /^1/);
  assert.match(rows.get("watchers").after, /^1/);
  assert.match(rows.get("savedLocations").after, /^1/);
  assert.equal(preview.counts.data, 6);

  const result = applyPortableProfile(profile, {
    appearance: false,
    shortcuts: false,
    gameOptions: false,
    data: true,
  });

  assert.equal(result.data, 6);
  assert.deepEqual(FavoriteService.getKeys(), ["switch:1", "item:2"]);
  assert.equal(LockService.getSwitchLocks()[1].lockValue, true);
  assert.equal(LockService.getVariableLocks()[2].lockValue, 42);
  assert.deepEqual(
    WatchService.getEntries().map((entry) => entry.alias),
    ["Flag"],
  );
  assert.deepEqual(JSON.parse(KEY_VALUE_STORAGE.getItem("cheat.locations")), [
    { name: "New", tags: ["boss"], mapId: 2, x: 3, y: 4 },
  ]);

  // 清空恢复，避免影响其它测试
  FavoriteService.setKeys([]);
  LockService.setSwitchLocks({});
  LockService.setVariableLocks({});
  WatchService.replaceEntries([]);
  KEY_VALUE_STORAGE.setItem("cheat.locations", "[]");
});

test("readPortableProfileFile：没有文件 / file.text 成功与失败", async () => {
  const empty = await readPortableProfileFile(null);

  assert.equal(empty.ok, false);
  assert.deepEqual(empty.errors, ["没有选择文件"]);

  const profile = makeProfile();
  const text = serializePortableProfile(profile);
  const ok = await readPortableProfileFile({
    text() {
      return Promise.resolve(text);
    },
  });

  assert.equal(ok.ok, true);
  assert.equal(ok.profile.kind, PORTABLE_PROFILE_KIND);

  const failed = await readPortableProfileFile({
    text() {
      return Promise.reject(new Error("read failed"));
    },
  });

  assert.equal(failed.ok, false);
  assert.deepEqual(failed.errors, [t("portableSettings.readFailed")]);

  const missing = await readPortableProfileFile({});

  assert.equal(missing.ok, false);
  assert.deepEqual(missing.errors, [t("portableSettings.readFailed")]);
});

test("readPortableProfileFile：FileReader 成功 / 失败 / 构造抛错回退 file.text", async () => {
  const profile = makeProfile();
  const text = serializePortableProfile(profile);

  globalThis.FileReader = class {
    readAsText() {
      this.result = text;
      this.onload();
    }
  };

  const viaReader = await readPortableProfileFile({});
  assert.equal(viaReader.ok, true);

  globalThis.FileReader = class {
    readAsText() {
      this.onerror();
    }
  };

  const readerError = await readPortableProfileFile({});
  assert.equal(readerError.ok, false);
  assert.deepEqual(readerError.errors, [t("portableSettings.readFailed")]);

  globalThis.FileReader = class {
    constructor() {
      throw new Error("no reader");
    }
  };

  const fallback = await readPortableProfileFile({
    text() {
      return Promise.resolve(text);
    },
  });
  assert.equal(fallback.ok, true);
});

test("applyPortableBindings：跳过未知 / 冲突与非法参数", () => {
  const original = GLOBAL_SHORTCUT.exportPortableBindings();
  globalThis.DataManager = { maxSavefiles: () => 20 };

  try {
    assert.deepEqual(GLOBAL_SHORTCUT.applyPortableBindings(null), {
      applied: 0,
      skipped: 0,
      invalid: [],
    });
    assert.deepEqual(GLOBAL_SHORTCUT.applyPortableBindings([]), {
      applied: 0,
      skipped: 0,
      invalid: [],
    });

    const result = GLOBAL_SHORTCUT.applyPortableBindings({
      unknown: { shortcut: "ctrl u" },
      badShape: 1,
      openFeatureFinder: { shortcut: "definitely not a key" },
      quickSave: { shortcut: "alt z" },
      quickLoad: { shortcut: "alt y", param: { slot: 3 } },
      teleportToSavedLocation: {
        shortcut: "alt x",
        param: { location: "not-a-number" },
      },
      abortBattle: { shortcut: "alt y" },
    });

    assert.equal(result.applied, 3);
    assert.equal(result.skipped, 4);
    assert.ok(result.invalid.includes("unknown"));
    assert.ok(result.invalid.includes("openFeatureFinder"));
    assert.ok(result.invalid.includes("abortBattle"));
    assert.equal(
      GLOBAL_SHORTCUT.getParam("quickLoad", "slot"),
      3,
      "合法参数会转换后写入",
    );

    delete GLOBAL_SHORTCUT.shortcutSettings.quickSave;
    assert.equal(
      Object.hasOwn(GLOBAL_SHORTCUT.exportPortableBindings(), "quickSave"),
      false,
      "缺少设置项时不导出",
    );
    assert.deepEqual(
      GLOBAL_SHORTCUT.applyPortableBindings({
        quickSave: { shortcut: "alt z" },
      }),
      { applied: 0, skipped: 0, invalid: [] },
    );
  } finally {
    GLOBAL_SHORTCUT.applyPortableBindings(original);
    GLOBAL_SHORTCUT.initialize();
    delete globalThis.DataManager;
  }
});
