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
  assert.deepEqual(countPortableProfile(result.profile), {
    appearance: 8,
    shortcuts: 2,
    gameOptions: 2,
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
