import test from "node:test";
import assert from "node:assert/strict";

import {
  ABOUT_UNKNOWN,
  collectAboutInfo,
  formatDiagnostics,
  formatMapLabel,
  formatSummary,
  formatVersion,
  readAboutEnv,
  readRuntime,
} from "../../cheat-engine/www/cheat/js/about/AboutInfo.js";

function fakeWindow(overrides = {}) {
  return {
    Utils: {
      RPGMAKER_NAME: "MZ",
      isOptionValid: (name) => name === "test",
    },
    $dataSystem: { gameTitle: "Demo Game" },
    SceneManager: { _scene: { constructor: { name: "Scene_Map" } } },
    $gameMap: { mapId: () => 12 },
    $dataMap: { name: "Harbor" },
    ...overrides,
  };
}

test("readRuntime：读取 NW.js / Chromium / Node 版本，缺字段返回空串", () => {
  assert.deepEqual(
    readRuntime({
      versions: {
        "node-webkit": "0.90.0",
        chrome: "120.0.0.0",
        node: "20.0.0",
      },
      platform: "win32",
    }),
    {
      nwjs: "0.90.0",
      chromium: "120.0.0.0",
      node: "20.0.0",
      platform: "win32",
    },
  );

  // 新版 NW.js 可能只暴露 nw
  assert.equal(readRuntime({ versions: { nw: "0.91.0" } }).nwjs, "0.91.0");
  assert.deepEqual(readRuntime(null), {
    nwjs: "",
    chromium: "",
    node: "",
    platform: "",
  });
  assert.deepEqual(readRuntime({ versions: "bad" }), {
    nwjs: "",
    chromium: "",
    node: "",
    platform: "",
  });
});

test("readAboutEnv：读取引擎 / 场景 / 地图 / 试玩标记", () => {
  const env = readAboutEnv(fakeWindow());

  assert.deepEqual(env, {
    engine: "MZ",
    gameTitle: "Demo Game",
    sceneName: "Scene_Map",
    mapId: 12,
    mapName: "Harbor",
    playtest: true,
  });
});

test("readAboutEnv：displayName 方法优先于 name", () => {
  const env = readAboutEnv(
    fakeWindow({
      $dataMap: {
        name: "Map012",
        displayName: () => "Harbor Docks",
      },
    }),
  );

  assert.equal(env.mapName, "Harbor Docks");
  assert.equal(
    readAboutEnv(fakeWindow({ $dataMap: { displayName: "Inline" } })).mapName,
    "Inline",
  );
});

test("readAboutEnv：标题画面 / 缺全局 / 抛错时安全回退", () => {
  assert.deepEqual(readAboutEnv(null), {
    engine: "",
    gameTitle: "",
    sceneName: "",
    mapId: 0,
    mapName: "",
    playtest: false,
  });

  assert.deepEqual(readAboutEnv({}), {
    engine: "",
    gameTitle: "",
    sceneName: "",
    mapId: 0,
    mapName: "",
    playtest: false,
  });

  const throwing = {
    get Utils() {
      throw new Error("blocked");
    },
    get SceneManager() {
      throw new Error("blocked");
    },
    get $dataMap() {
      throw new Error("blocked");
    },
    get $gameMap() {
      throw new Error("blocked");
    },
    get $dataSystem() {
      throw new Error("blocked");
    },
  };

  assert.deepEqual(readAboutEnv(throwing), {
    engine: "",
    gameTitle: "",
    sceneName: "",
    mapId: 0,
    mapName: "",
    playtest: false,
  });

  // mapId 非整数 / 0 时按「无地图」处理
  assert.equal(
    readAboutEnv(fakeWindow({ $gameMap: { mapId: () => 0 } })).mapId,
    0,
  );
  assert.equal(
    readAboutEnv(fakeWindow({ $gameMap: { mapId: () => "abc" } })).mapId,
    0,
  );
  assert.equal(
    readAboutEnv(fakeWindow({ Utils: { isOptionValid: () => false } }))
      .playtest,
    false,
  );
  assert.equal(readAboutEnv(fakeWindow({ Utils: {} })).playtest, false);
});

test("collectAboutInfo：缺省来源得到空值，不抛错", () => {
  const info = collectAboutInfo();

  assert.equal(info.semver, "");
  assert.equal(info.commit, "");
  assert.equal(info.standalone, false);
  assert.equal(info.mapId, 0);
  assert.equal(info.playtest, false);
  assert.equal(typeof info.settingsDir, "string");
  assert.equal(collectAboutInfo(null).engine, "");
  assert.equal(collectAboutInfo({ version: "bad", env: "bad" }).engine, "");
});

test("collectAboutInfo：归一化版本 / 环境 / 运行时 / 设置目录", () => {
  const info = collectAboutInfo({
    version: { semver: "1.4.1", commit: "abc1234" },
    env: {
      engine: "MV",
      gameTitle: "Demo",
      sceneName: "Scene_Title",
      mapId: "3",
      mapName: "Town",
      playtest: true,
    },
    runtime: {
      nwjs: "0.90.0",
      chromium: "120",
      node: "20",
      platform: "linux",
    },
    locale: "ja",
    standalone: true,
    settingsDir: "/game/cheat-settings",
  });

  assert.deepEqual(info, {
    semver: "1.4.1",
    commit: "abc1234",
    standalone: true,
    engine: "MV",
    gameTitle: "Demo",
    sceneName: "Scene_Title",
    mapId: 3,
    mapName: "Town",
    playtest: true,
    locale: "ja",
    nwjs: "0.90.0",
    chromium: "120",
    node: "20",
    platform: "linux",
    settingsDir: "/game/cheat-settings",
  });
});

test("formatVersion / formatMapLabel：缺失值使用占位符", () => {
  const base = collectAboutInfo();

  assert.equal(formatVersion(base), ABOUT_UNKNOWN);
  assert.equal(
    formatVersion(collectAboutInfo({ version: { semver: "1.4.1" } })),
    "v1.4.1",
  );
  assert.equal(
    formatVersion(
      collectAboutInfo({ version: { semver: "1.4.1", commit: "abc" } }),
    ),
    "v1.4.1 (abc)",
  );

  assert.equal(formatMapLabel(base), ABOUT_UNKNOWN);
  assert.equal(
    formatMapLabel(collectAboutInfo({ env: { mapName: "Town" } })),
    "Town",
  );
  assert.equal(formatMapLabel(collectAboutInfo({ env: { mapId: 4 } })), "4");
  assert.equal(
    formatMapLabel(collectAboutInfo({ env: { mapId: 4, mapName: "Town" } })),
    "4 - Town",
  );
});

test("formatSummary / formatDiagnostics：包含关键字段并标注视图模式", () => {
  const info = collectAboutInfo({
    version: { semver: "1.4.1", commit: "abc" },
    env: {
      engine: "MZ",
      gameTitle: "Demo",
      sceneName: "Scene_Map",
      mapId: 2,
      mapName: "Town",
      playtest: false,
    },
    runtime: {
      nwjs: "0.90.0",
      chromium: "120",
      node: "20",
      platform: "win32",
    },
    locale: "zh-CN",
    standalone: false,
    settingsDir: "C:/game/cheat-settings",
  });

  const summary = formatSummary(info);

  assert.match(summary, /^RPG Maker MV\/MZ Cheat UI Plus/);
  assert.match(summary, /Version: v1\.4\.1 \(abc\)/);
  assert.match(summary, /View: In-game overlay/);
  assert.match(summary, /Engine: MZ/);
  assert.match(summary, /Map: 2 - Town/);
  assert.doesNotMatch(summary, /NW\.js/);

  const diagnostics = formatDiagnostics(info);

  assert.ok(diagnostics.startsWith(summary));
  assert.match(diagnostics, /Language: zh-CN/);
  assert.match(diagnostics, /Playtest: no/);
  assert.match(diagnostics, /NW\.js: 0\.90\.0/);
  assert.match(diagnostics, /Chromium: 120/);
  assert.match(diagnostics, /Node: 20/);
  assert.match(diagnostics, /Platform: win32/);
  assert.match(diagnostics, /Settings: C:\/game\/cheat-settings/);

  assert.match(
    formatSummary(collectAboutInfo({ standalone: true })),
    /View: Separate window/,
  );
  assert.match(
    formatDiagnostics(collectAboutInfo({ env: { playtest: true } })),
    /Playtest: yes/,
  );
  assert.match(
    formatSummary(collectAboutInfo()),
    /Game: —/,
    "缺失字段显示占位符",
  );
});
