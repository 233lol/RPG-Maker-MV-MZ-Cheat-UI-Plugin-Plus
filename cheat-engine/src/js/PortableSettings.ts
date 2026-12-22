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
import { notifySettingsChanged } from "./CrossWindowState.js";
import { FavoriteService } from "./FavoriteService.js";
import { KEY_VALUE_STORAGE } from "./KeyValueStorage.js";
import { LockService } from "./LockService.js";
import { WatchService } from "./WatchService.js";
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
  PortableData,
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
  data: PortableChangeRow[];
  counts: {
    appearance: number;
    shortcuts: number;
    gameOptions: number;
    data: number;
  };
}

export interface PortableApplyResult {
  appearance: boolean;
  shortcuts: { applied: number; skipped: number; invalid: string[] };
  gameOptions: number;
  data: number;
  saved: boolean;
}

export interface PortableApplySelection {
  appearance: boolean;
  shortcuts: boolean;
  gameOptions: boolean;
  data: boolean;
}

function emptyPortableData(): PortableData {
  return {
    favorites: [],
    switchLocks: {},
    variableLocks: {},
    watchers: [],
    savedLocations: [],
  };
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function readSavedLocations(): PortableData["savedLocations"] {
  try {
    const raw = KEY_VALUE_STORAGE.getItem("cheat.locations");

    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(
        (item: any) =>
          item &&
          typeof item === "object" &&
          typeof item.name === "string" &&
          Number.isFinite(Number(item.mapId)) &&
          Number.isFinite(Number(item.x)) &&
          Number.isFinite(Number(item.y)),
      )
      .map((item: any) => ({
        name: item.name,
        tags: Array.isArray(item.tags)
          ? item.tags.filter((tag: any) => typeof tag === "string")
          : [],
        mapId: Number(item.mapId),
        x: Number(item.x),
        y: Number(item.y),
      }));
  } catch (error: any) {
    return [];
  }
}

function toPortableLocks(locks: any): PortableData["switchLocks"] {
  const result: PortableData["switchLocks"] = {};

  for (const [key, lock] of Object.entries(locks || {})) {
    if (!lock || typeof lock !== "object" || !(lock as any).lockEnabled) {
      continue;
    }

    result[key] = {
      lockEnabled: true,
      lockValue: cloneJson((lock as any).lockValue),
    };
  }

  return result;
}

function collectPortableData(): PortableData {
  try {
    return {
      favorites: FavoriteService.getKeys(),
      switchLocks: toPortableLocks(LockService.getSwitchLocks()),
      variableLocks: toPortableLocks(LockService.getVariableLocks()),
      watchers: WatchService.getEntries(),
      savedLocations: readSavedLocations(),
    };
  } catch (error: any) {
    return emptyPortableData();
  }
}

function countDataGroup(data: PortableData): {
  favorites: number;
  switchLocks: number;
  variableLocks: number;
  watchers: number;
  savedLocations: number;
} {
  return {
    favorites: data.favorites.length,
    switchLocks: Object.keys(data.switchLocks).length,
    variableLocks: Object.keys(data.variableLocks).length,
    watchers: data.watchers.length,
    savedLocations: data.savedLocations.length,
  };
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

export function buildPortableProfile(
  options: { includeData?: boolean } = {},
): PortableProfile {
  const appearance = getAppearance();
  const includeData = options.includeData !== false;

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
    data: includeData ? collectPortableData() : emptyPortableData(),
  };
}

export function exportPortableProfileFile(includeData = true): boolean {
  const profile = buildPortableProfile({ includeData });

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
  const dataRows: PortableChangeRow[] = [];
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

  const currentDataRaw = collectPortableData();
  const incomingDataRaw =
    profile.data && typeof profile.data === "object"
      ? profile.data
      : emptyPortableData();
  const currentData = countDataGroup(currentDataRaw);
  const incomingData = countDataGroup(incomingDataRaw);
  const dataFields: Array<{
    key: keyof PortableData;
    label: string;
  }> = [
    { key: "favorites", label: t("portableSettings.dataFavorites") },
    { key: "switchLocks", label: t("portableSettings.dataSwitchLocks") },
    { key: "variableLocks", label: t("portableSettings.dataVariableLocks") },
    { key: "watchers", label: t("portableSettings.dataWatchers") },
    { key: "savedLocations", label: t("portableSettings.dataSavedLocations") },
  ];

  for (const field of dataFields) {
    const beforeRaw = JSON.stringify(currentDataRaw[field.key]);
    const afterRaw = JSON.stringify(incomingDataRaw[field.key]);

    if (beforeRaw === afterRaw) {
      continue;
    }

    const before = currentData[field.key as keyof typeof currentData];
    const after = incomingData[field.key as keyof typeof incomingData];
    const sameCount = before === after;
    const format = (count: number) =>
      sameCount
        ? t("portableSettings.dataCountChanged", { count })
        : String(count);

    dataRows.push({
      key: field.key,
      label: field.label,
      before: format(before),
      after: format(after),
    });
  }

  return {
    appearance: appearanceRows,
    shortcuts: shortcutRows,
    gameOptions: gameOptionRows,
    data: dataRows,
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
    data: 0,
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

  if (selection.data && profile.data && typeof profile.data === "object") {
    const data = profile.data;

    FavoriteService.setKeys(data.favorites);
    LockService.setSwitchLocks(data.switchLocks);
    LockService.setVariableLocks(data.variableLocks);
    WatchService.replaceEntries(data.watchers);

    try {
      KEY_VALUE_STORAGE.setItem(
        "cheat.locations",
        JSON.stringify(data.savedLocations),
      );
      notifySettingsChanged("locations");
    } catch (error: any) {
      console.warn("[cheat plugin] 写入保存位置失败", error);
    }

    const counts = countDataGroup(data);
    result.data =
      counts.favorites +
      counts.switchLocks +
      counts.variableLocks +
      counts.watchers +
      counts.savedLocations;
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
