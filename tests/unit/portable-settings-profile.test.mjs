import test from "node:test";
import assert from "node:assert/strict";

import {
  PORTABLE_PROFILE_KIND,
  PORTABLE_PROFILE_VERSION,
  countPortableProfile,
  normalizePortableProfile,
  parsePortableProfile,
  serializePortableProfile,
} from "../../cheat-engine/www/cheat/js/portable-settings/profile.js";

function validProfile(overrides = {}) {
  return {
    kind: PORTABLE_PROFILE_KIND,
    version: PORTABLE_PROFILE_VERSION,
    createdAt: "2026-01-02T03:04:05.000Z",
    appearance: {
      opacity: 0.75,
      theme: "light",
      accent: "#4CAF50",
      gameFont: true,
      sidebarVisible: false,
      themeStyle: "legacy",
      uiScale: 1.15,
      highContrast: true,
    },
    shortcuts: {
      toggleCheatModal: { shortcut: "ctrl c", param: {} },
      quickSave: { shortcut: "ctrl s", param: { slot: 2 } },
    },
    gameOptions: {
      alwaysDash: { kind: "boolean", value: true },
      bgmVolume: { kind: "number", value: 60 },
    },
    data: {
      favorites: ["switch:1", "item:2"],
      switchLocks: {
        1: { lockEnabled: true, lockValue: true },
      },
      variableLocks: {},
      watchers: [{ type: "switch", id: 2, alias: "Flag" }],
      savedLocations: [{ name: "Home", tags: ["shop"], mapId: 1, x: 2, y: 3 }],
    },
    ...overrides,
  };
}

test("normalizePortableProfile：接受完整文件并归一化外观", () => {
  const result = normalizePortableProfile(validProfile());

  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.equal(result.profile.appearance.opacity, 0.75);
  assert.equal(result.profile.appearance.accent, "#4caf50");
  assert.equal(result.profile.appearance.uiScale, 1.15);
  assert.equal(result.profile.appearance.highContrast, true);
  assert.equal(result.profile.shortcuts.quickSave.param.slot, 2);
  assert.equal(result.profile.gameOptions.bgmVolume.value, 60);
  assert.equal(result.profile.data.favorites.length, 2);
  assert.equal(result.profile.data.switchLocks["1"].lockValue, true);
  assert.deepEqual(countPortableProfile(result.profile), {
    appearance: 8,
    shortcuts: 2,
    gameOptions: 2,
    data: 5,
  });
});

test("normalizePortableProfile：拒绝错误类型 / 未来版本 / 非对象", () => {
  assert.equal(normalizePortableProfile(null).ok, false);
  assert.equal(
    normalizePortableProfile(validProfile({ kind: "something-else" })).ok,
    false,
  );
  assert.equal(
    normalizePortableProfile(validProfile({ version: 99 })).ok,
    false,
  );
  assert.equal(
    normalizePortableProfile(validProfile({ version: 0 })).ok,
    false,
  );
});

test("normalizePortableProfile：版本号必须是整数且不能高于当前版本", () => {
  const fractional = normalizePortableProfile(validProfile({ version: 0.5 }));

  assert.equal(fractional.ok, false);
  assert.equal(fractional.errors.length, 1);

  const current = normalizePortableProfile(validProfile({ version: 1 }));
  assert.equal(current.ok, true);
  assert.deepEqual(current.warnings, []);
});

test("normalizePortableProfile：裁剪非法外观 / 快捷键 / 选项", () => {
  const result = normalizePortableProfile(
    validProfile({
      appearance: {
        opacity: 5,
        theme: "neon",
        accent: "red",
        gameFont: "yes",
        sidebarVisible: "no",
        themeStyle: "retro",
        uiScale: 99,
        highContrast: "yes",
      },
      shortcuts: {
        good: { shortcut: "ctrl g", param: { slot: 1, bad: {} } },
        "bad id": { shortcut: "ctrl b" },
        long: { shortcut: "x".repeat(100) },
        invalid: "not-an-object",
        toggleCheatModal: { shortcut: "ctrl c" },
      },
      gameOptions: {
        good: { kind: "string", value: "ok" },
        mismatch: { kind: "boolean", value: 3 },
        _private: { kind: "number", value: 1 },
        badValue: { kind: "string", value: {} },
      },
      data: {
        favorites: ["switch:1", "switch:1", "bad", 5],
        switchLocks: {
          1: { lockEnabled: true, lockValue: [1, 2] },
          0: { lockEnabled: true, lockValue: true },
          2: { lockEnabled: false, lockValue: true },
          3: { lockEnabled: true },
          bad: { lockEnabled: true, lockValue: 1 },
        },
        variableLocks: {
          4: { lockEnabled: true, lockValue: { a: 1 } },
        },
        watchers: [
          { type: "switch", id: 2, alias: "ok" },
          { type: "bad", id: 1 },
          { type: "variable", id: 0 },
          { type: "global", path: ["a", "b"], field: "x" },
          { type: "actor", id: 1, path: ["bad", 2] },
        ],
        savedLocations: [
          { name: "Home", tags: ["shop", "shop", "x"], mapId: 1, x: 2, y: 3 },
          { name: "Bad", tags: [], mapId: "x", x: 0, y: 0 },
          { name: 5, tags: [], mapId: 1, x: 0, y: 0 },
          { name: "NoTags", mapId: 2, x: 4, y: 5 },
        ],
      },
    }),
  );

  assert.equal(result.ok, true);
  assert.equal(result.profile.appearance.opacity, 1);
  assert.equal(result.profile.appearance.theme, "dark");
  assert.equal(result.profile.appearance.accent, "#2196f3");
  assert.equal(result.profile.appearance.gameFont, false);
  assert.equal(result.profile.appearance.sidebarVisible, true);
  assert.equal(result.profile.appearance.themeStyle, "current");
  assert.equal(result.profile.appearance.uiScale, 1.3);
  assert.equal(result.profile.appearance.highContrast, false);

  assert.deepEqual(Object.keys(result.profile.shortcuts).sort(), [
    "good",
    "toggleCheatModal",
  ]);
  assert.deepEqual(result.profile.shortcuts.good.param, { slot: 1 });
  assert.ok(result.warnings.length > 0);

  assert.deepEqual(Object.keys(result.profile.gameOptions).sort(), [
    "good",
    "mismatch",
  ]);
  assert.deepEqual(result.profile.gameOptions.mismatch, {
    kind: "number",
    value: 3,
  });

  assert.deepEqual(result.profile.data.favorites, ["switch:1"]);
  assert.deepEqual(Object.keys(result.profile.data.switchLocks), ["1"]);
  assert.deepEqual(result.profile.data.switchLocks["1"].lockValue, [1, 2]);
  assert.deepEqual(Object.keys(result.profile.data.variableLocks), ["4"]);
  assert.deepEqual(result.profile.data.variableLocks["4"].lockValue, {
    a: 1,
  });
  assert.deepEqual(
    result.profile.data.watchers.map((entry) => entry.type),
    ["switch", "global"],
  );
  assert.equal(result.profile.data.watchers[0].alias, "ok");
  assert.equal(result.profile.data.savedLocations.length, 2);
  assert.deepEqual(result.profile.data.savedLocations[0], {
    name: "Home",
    tags: ["shop", "x"],
    mapId: 1,
    x: 2,
    y: 3,
  });
  assert.deepEqual(result.profile.data.savedLocations[1].tags, []);
});

test("normalizePortableProfile：旧文件缺少 data 时补空数据组", () => {
  const profile = validProfile();
  delete profile.data;
  const result = normalizePortableProfile(profile);

  assert.equal(result.ok, true);
  assert.deepEqual(result.profile.data, {
    favorites: [],
    switchLocks: {},
    variableLocks: {},
    watchers: [],
    savedLocations: [],
  });
});

test("parsePortableProfile / serializePortableProfile：往返一致", () => {
  const profile = normalizePortableProfile(validProfile()).profile;
  const text = serializePortableProfile(profile);
  const parsed = parsePortableProfile(text);

  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.profile, profile);
  assert.equal(parsePortableProfile("").ok, false);
  assert.equal(parsePortableProfile("{bad").ok, false);
  assert.equal(parsePortableProfile("[]").ok, false);
});
