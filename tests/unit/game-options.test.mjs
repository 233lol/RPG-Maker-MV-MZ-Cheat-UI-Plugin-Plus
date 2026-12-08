import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  isGameOptionsAvailable,
  readGameOptions,
  saveGameOptions,
  writeGameOption,
} from "../../cheat-engine/www/cheat/js/GameOptions.js";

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
