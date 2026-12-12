import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const originalCwd = process.cwd();
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "cheat-shortcut-"));

globalThis.require = createRequire(import.meta.url);
globalThis.Utils = {
  isNwjs: () => true,
  RPGMAKER_NAME: "MV",
};
// 跳过 cheat/init 的 500ms 设置重试定时器，测试进程不会被挂住。
globalThis.window = { __CHEAT_PREVIEW__: true };

process.chdir(tempDir);

const settingsDir = path.join(tempDir, "www", "cheat-settings");
const settingsFile = path.join(settingsDir, "shortcuts.json");

fs.mkdirSync(settingsDir, { recursive: true });

const { GlobalShortcut } =
  await import("../../cheat-engine/www/cheat/js/GlobalShortcut.js");
const { defaultShortcutSettings } =
  await import("../../cheat-engine/www/cheat/js/shortcut-config.js");
const { Key } = await import("../../cheat-engine/www/cheat/js/KeyCodes.js");

after(() => {
  process.chdir(originalCwd);
  delete globalThis.Utils;
  delete globalThis.require;
  delete globalThis.window;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("单条快捷键损坏时只回退该条，保留其它自定义绑定", () => {
  fs.writeFileSync(
    settingsFile,
    JSON.stringify(
      {
        // 两条有效自定义绑定
        quickSave: { shortcut: "ctrl u", param: { slot: 3 } },
        quickLoad: { shortcut: "ctrl i", param: { slot: 2 } },
        // 一条无法解析的主键：只应回退这一条，不能清空上面两条
        toggleNoClip: { shortcut: "definitely not a key" },
      },
      null,
      2,
    ),
    "utf8",
  );

  const warnings = [];
  const originalWarn = console.warn;

  console.warn = (...args) => warnings.push(args);

  let shortcut;

  try {
    shortcut = new GlobalShortcut();
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(shortcut.getShortcut("quickSave").asString(), "ctrl u");
  assert.equal(shortcut.getParam("quickSave", "slot"), 3);
  assert.equal(shortcut.getShortcut("quickLoad").asString(), "ctrl i");

  // 损坏条目回退到默认值
  assert.equal(
    shortcut.getShortcut("toggleNoClip").asString(),
    Key.fromString(defaultShortcutSettings.toggleNoClip.shortcut).asString(),
  );

  assert.ok(
    warnings.some((args) => String(args[0]).includes("toggleNoClip")),
    "应记录损坏条目的警告",
  );

  // 修复后的条目和仍然有效的自定义绑定一起写回磁盘
  const written = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
  assert.equal(written.quickSave.shortcut, "ctrl u");
  assert.equal(written.quickLoad.shortcut, "ctrl i");
  assert.equal(written.toggleNoClip.shortcut, "alt w");

  // 首次发现坏条目时应把原文件留档
  const backups = fs
    .readdirSync(settingsDir)
    .filter((name) => name.startsWith("shortcuts.json.invalid-"));
  assert.equal(backups.length, 1);
  const original = JSON.parse(
    fs.readFileSync(path.join(settingsDir, backups[0]), "utf8"),
  );
  assert.equal(original.toggleNoClip.shortcut, "definitely not a key");
});

test("全部条目都无效时安全回退到默认配置", () => {
  fs.writeFileSync(
    settingsFile,
    JSON.stringify({ quickSave: "broken", quickLoad: null }),
    "utf8",
  );

  const originalWarn = console.warn;
  console.warn = () => {};

  let shortcut;

  try {
    shortcut = new GlobalShortcut();
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(
    shortcut.getShortcut("quickSave").asString(),
    Key.fromString(defaultShortcutSettings.quickSave.shortcut).asString(),
  );
  assert.equal(
    shortcut.getShortcut("quickLoad").asString(),
    Key.fromString(defaultShortcutSettings.quickLoad.shortcut).asString(),
  );
});
