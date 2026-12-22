// 便携设置：从当前游戏收集外观 / 快捷键 / 显式改过的游戏选项，导出成
// 一个 JSON 文件，并支持在另一个游戏里预览后导入。
//
// 不包含存档、锁 / 收藏、监视列表、地图保存点等游戏相关数据。
import { getAppearance, setAppearance } from "./Appearance.js";
import { GLOBAL_SHORTCUT } from "./GlobalShortcut.js";
import {
  buildPortableGameOptions,
  discoverGameOptions,
  readGameOptions,
  saveGameOptions,
  writeGameOption,
} from "./GameOptions.js";
import { downloadText } from "./FileTransfer.js";
import { Key } from "./KeyCodes.js";
import { t } from "./strings.js";
import {
  PORTABLE_PROFILE_KIND,
  PORTABLE_PROFILE_VERSION,
  countPortableProfile,
  normalizePortableProfile,
  parsePortableProfile,
  serializePortableProfile,
} from "./portable-settings/profile.js";
import type {
  PortableProfile,
  PortableParseResult,
  PortableShortcutBinding,
} from "./portable-settings/profile.js";

export const PORTABLE_PROFILE_FILE_NAME = "cheat-settings-profile.json";

export interface PortableChangeRow {
  key: string;
  label: string;
  before: string;
  after: string;
}

export interface PortablePreview {
  appearance: PortableChangeRow[];
  shortcuts: PortableChangeRow[];
  gameOptions: PortableChangeRow[];
  counts: { appearance: number; shortcuts: number; gameOptions: number };
}

export interface PortableApplyResult {
  appearance: boolean;
  shortcuts: { applied: number; skipped: number; invalid: string[] };
  gameOptions: number;
  saved: boolean;
}

export interface PortableApplySelection {
  appearance: boolean;
  shortcuts: boolean;
  gameOptions: boolean;
}

function displayBoolean(value: unknown): string {
  return value ? t("portableSettings.valueOn") : t("portableSettings.valueOff");
}

function displayTheme(value: unknown): string {
  return value === "light"
    ? t("portableSettings.themeLight")
    : t("portableSettings.themeDark");
}

function displayThemeStyle(value: unknown): string {
  return value === "legacy"
    ? t("portableSettings.styleLegacy")
    : t("portableSettings.styleCurrent");
}

function displayPercent(value: unknown): string {
  return `${Math.round(Number(value) * 100)}%`;
}

function currentOptionMap(): Record<string, any> {
  const result: Record<string, any> = { ...readGameOptions() };

  for (const option of discoverGameOptions()) {
    result[option.key] = option.value;
  }

  return result;
}

function displayValue(value: unknown): string {
  if (typeof value === "boolean") {
    return displayBoolean(value);
  }

  if (typeof value === "number") {
    return String(value);
  }

  return String(value ?? "");
}

export function buildPortableProfile(): PortableProfile {
  const appearance = getAppearance();

  return {
    kind: PORTABLE_PROFILE_KIND,
    version: PORTABLE_PROFILE_VERSION,
    createdAt: new Date().toISOString(),
    appearance: {
      opacity: appearance.opacity,
      theme: appearance.theme === "light" ? "light" : "dark",
      accent: appearance.accent,
      gameFont: appearance.gameFont,
      sidebarVisible: appearance.sidebarVisible,
      themeStyle: appearance.themeStyle === "legacy" ? "legacy" : "current",
      uiScale: appearance.uiScale,
      highContrast: appearance.highContrast,
    },
    shortcuts: GLOBAL_SHORTCUT.exportPortableBindings() as Record<
      string,
      PortableShortcutBinding
    >,
    gameOptions: buildPortableGameOptions(),
  };
}

export function exportPortableProfileFile(): boolean {
  const profile = buildPortableProfile();

  return downloadText(
    PORTABLE_PROFILE_FILE_NAME,
    serializePortableProfile(profile),
    "application/json;charset=utf-8",
  );
}

export function previewPortableProfile(
  profile: PortableProfile,
): PortablePreview {
  const appearanceRows: PortableChangeRow[] = [];
  const shortcutRows: PortableChangeRow[] = [];
  const gameOptionRows: PortableChangeRow[] = [];
  const currentAppearance = getAppearance();
  const appearanceFields: Array<{
    key: keyof PortableProfile["appearance"];
    label: string;
    format: (value: unknown) => string;
  }> = [
    {
      key: "opacity",
      label: t("portableSettings.opacity"),
      format: displayPercent,
    },
    {
      key: "theme",
      label: t("portableSettings.theme"),
      format: displayTheme,
    },
    {
      key: "accent",
      label: t("portableSettings.accent"),
      format: displayValue,
    },
    {
      key: "gameFont",
      label: t("appearance.gameFont"),
      format: displayBoolean,
    },
    {
      key: "sidebarVisible",
      label: t("portableSettings.sidebar"),
      format: displayBoolean,
    },
    {
      key: "themeStyle",
      label: t("appearance.themeStyle"),
      format: displayThemeStyle,
    },
    {
      key: "uiScale",
      label: t("portableSettings.uiScale"),
      format: displayPercent,
    },
    {
      key: "highContrast",
      label: t("portableSettings.highContrast"),
      format: displayBoolean,
    },
  ];

  for (const field of appearanceFields) {
    const before = currentAppearance[field.key];
    const after = profile.appearance[field.key];

    if (before === after) {
      continue;
    }

    appearanceRows.push({
      key: field.key,
      label: field.label,
      before: field.format(before),
      after: field.format(after),
    });
  }

  for (const [id, binding] of Object.entries(profile.shortcuts || {})) {
    const config = GLOBAL_SHORTCUT.getConfig(id);

    if (!config) {
      continue;
    }

    const current = GLOBAL_SHORTCUT.getShortcut(id);
    const before =
      current && typeof current.asDisplayString === "function"
        ? current.asDisplayString()
        : "";

    let after = "";

    try {
      after = Key.fromString(binding.shortcut).asDisplayString();
    } catch (error: any) {
      after = binding.shortcut;
    }

    if (before === after) {
      continue;
    }

    shortcutRows.push({
      key: id,
      label: config.name,
      before,
      after,
    });
  }

  const currentOptions = currentOptionMap();

  for (const [key, option] of Object.entries(profile.gameOptions || {})) {
    const before = currentOptions[key];
    const after = option.value;

    if (before === after) {
      continue;
    }

    gameOptionRows.push({
      key,
      label: key,
      before: displayValue(before),
      after: displayValue(after),
    });
  }

  return {
    appearance: appearanceRows,
    shortcuts: shortcutRows,
    gameOptions: gameOptionRows,
    counts: countPortableProfile(profile),
  };
}

export function applyPortableProfile(
  profile: PortableProfile,
  selection: PortableApplySelection,
): PortableApplyResult {
  const result: PortableApplyResult = {
    appearance: false,
    shortcuts: { applied: 0, skipped: 0, invalid: [] },
    gameOptions: 0,
    saved: false,
  };

  if (selection.appearance) {
    setAppearance(profile.appearance);
    result.appearance = true;
  }

  if (selection.shortcuts) {
    result.shortcuts = GLOBAL_SHORTCUT.applyPortableBindings(profile.shortcuts);
  }

  if (selection.gameOptions) {
    for (const [key, option] of Object.entries(profile.gameOptions || {})) {
      if (writeGameOption(key, option.value)) {
        result.gameOptions += 1;
      }
    }

    if (result.gameOptions > 0) {
      result.saved = saveGameOptions();
    }
  }

  return result;
}

export function readPortableProfileFile(
  file: any,
): Promise<PortableParseResult> {
  return new Promise((resolve) => {
    if (!file) {
      resolve({
        ok: false,
        profile: null,
        errors: ["没有选择文件"],
        warnings: [],
      });
      return;
    }

    const finish = (text: unknown) => resolve(parsePortableProfile(text));

    try {
      if (typeof FileReader !== "undefined") {
        const reader = new FileReader();
        reader.onload = () => finish(reader.result);
        reader.onerror = () =>
          resolve({
            ok: false,
            profile: null,
            errors: [t("portableSettings.readFailed")],
            warnings: [],
          });
        reader.readAsText(file);
        return;
      }
    } catch (error: any) {
      // 继续尝试 file.text()
    }

    if (typeof file.text === "function") {
      file
        .text()
        .then((text: string) => finish(text))
        .catch(() =>
          resolve({
            ok: false,
            profile: null,
            errors: [t("portableSettings.readFailed")],
            warnings: [],
          }),
        );
      return;
    }

    resolve({
      ok: false,
      profile: null,
      errors: [t("portableSettings.readFailed")],
      warnings: [],
    });
  });
}

export { normalizePortableProfile, parsePortableProfile };
