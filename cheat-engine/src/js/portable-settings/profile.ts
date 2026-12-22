// 便携设置配置文件：只包含可以跨游戏迁移的偏好。
//
// 这里只做纯数据校验 / 归一化，不读游戏状态、不碰磁盘；实际收集与应用在
// js/PortableSettings.ts。把纯逻辑拆出来，单元测试不需要 window / 引擎。
export const PORTABLE_PROFILE_KIND = "rpg-maker-cheat-settings";
export const PORTABLE_PROFILE_VERSION = 1;

export type PortableOptionKind = "boolean" | "number" | "string";
export type PortableOptionValue = boolean | number | string;

export interface PortableAppearance {
  opacity: number;
  theme: "dark" | "light";
  accent: string;
  gameFont: boolean;
  sidebarVisible: boolean;
  themeStyle: "current" | "legacy";
  uiScale: number;
  highContrast: boolean;
}

export interface PortableShortcutBinding {
  shortcut: string;
  param?: Record<string, PortableOptionValue>;
}

export interface PortableGameOption {
  kind: PortableOptionKind;
  value: PortableOptionValue;
}

export interface PortableLockEntry {
  lockEnabled: boolean;
  lockValue: any;
}

export interface PortableWatchEntry {
  type: string;
  id?: number;
  field?: string;
  path?: string[];
  alias?: string;
}

export interface PortableSavedLocation {
  name: string;
  tags: string[];
  mapId: number;
  x: number;
  y: number;
}

export interface PortableData {
  favorites: string[];
  switchLocks: Record<string, PortableLockEntry>;
  variableLocks: Record<string, PortableLockEntry>;
  watchers: PortableWatchEntry[];
  savedLocations: PortableSavedLocation[];
}

export interface PortableProfile {
  kind: string;
  version: number;
  createdAt: string;
  appearance: PortableAppearance;
  shortcuts: Record<string, PortableShortcutBinding>;
  gameOptions: Record<string, PortableGameOption>;
  data: PortableData;
}

export interface PortableParseResult {
  ok: boolean;
  profile: PortableProfile | null;
  errors: string[];
  warnings: string[];
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const OPTION_KEY = /^[A-Za-z_$][\w$]*$/;
const MAX_SHORTCUTS = 100;
const MAX_GAME_OPTIONS = 200;
const MAX_SHORTCUT_LENGTH = 64;
const MAX_PARAM_KEYS = 16;
const STRING_LIMIT = 256;
const MAX_DATA_ITEMS = 5000;
const MAX_WATCHERS = 100;
const MAX_LOCATIONS = 1000;
const WATCH_TYPES = new Set([
  "switch",
  "variable",
  "item",
  "weapon",
  "armor",
  "actor",
  "global",
  "system",
]);
const FAVORITE_KEY = /^(?:switch|variable|item|weapon|armor):[1-9]\d*$/;
const LOCK_KEY = /^[1-9]\d*$/;

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function clampOpacity(value: unknown): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return 0.9;
  }

  return Math.min(1, Math.max(0.1, number));
}

function clampUiScale(value: unknown): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return 1;
  }

  return Math.round(Math.min(1.3, Math.max(0.85, number)) * 20) / 20;
}

function sanitizeAppearance(value: unknown): PortableAppearance {
  const source = isPlainObject(value) ? value : {};

  return {
    opacity: clampOpacity(source.opacity),
    theme: source.theme === "light" ? "light" : "dark",
    accent:
      typeof source.accent === "string" && HEX_COLOR.test(source.accent)
        ? source.accent.toLowerCase()
        : "#2196f3",
    gameFont: source.gameFont === true,
    sidebarVisible: source.sidebarVisible !== false,
    themeStyle: source.themeStyle === "legacy" ? "legacy" : "current",
    uiScale: clampUiScale(source.uiScale),
    highContrast: source.highContrast === true,
  };
}

function sanitizeParamValue(value: unknown): PortableOptionValue | null {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.length <= STRING_LIMIT) {
    return value;
  }

  return null;
}

function sanitizeParam(value: unknown): Record<string, PortableOptionValue> {
  const source = isPlainObject(value) ? value : {};
  const result: Record<string, PortableOptionValue> = {};
  let count = 0;

  for (const [key, raw] of Object.entries(source)) {
    if (count >= MAX_PARAM_KEYS) {
      break;
    }

    if (!OPTION_KEY.test(key)) {
      continue;
    }

    const sanitized = sanitizeParamValue(raw);

    if (sanitized === null) {
      continue;
    }

    result[key] = sanitized;
    count += 1;
  }

  return result;
}

function sanitizeShortcuts(
  value: unknown,
  warnings: string[],
): Record<string, PortableShortcutBinding> {
  const source = isPlainObject(value) ? value : {};
  const result: Record<string, PortableShortcutBinding> = {};
  let count = 0;

  for (const [id, raw] of Object.entries(source)) {
    if (count >= MAX_SHORTCUTS) {
      warnings.push(`快捷键条目超过 ${MAX_SHORTCUTS} 条，已忽略其余条目`);
      break;
    }

    if (!OPTION_KEY.test(id) || !isPlainObject(raw)) {
      warnings.push(`忽略无法识别的快捷键条目: ${id}`);
      continue;
    }

    const shortcut = typeof raw.shortcut === "string" ? raw.shortcut : "";

    if (shortcut.length > MAX_SHORTCUT_LENGTH) {
      warnings.push(`忽略过长的快捷键: ${id}`);
      continue;
    }

    result[id] = { shortcut };

    if (isPlainObject(raw.param)) {
      result[id].param = sanitizeParam(raw.param);
    }

    count += 1;
  }

  return result;
}

function sanitizeGameOptions(
  value: unknown,
  warnings: string[],
): Record<string, PortableGameOption> {
  const source = isPlainObject(value) ? value : {};
  const result: Record<string, PortableGameOption> = {};
  let count = 0;

  for (const [key, raw] of Object.entries(source)) {
    if (count >= MAX_GAME_OPTIONS) {
      warnings.push(`游戏选项超过 ${MAX_GAME_OPTIONS} 条，已忽略其余条目`);
      break;
    }

    if (!OPTION_KEY.test(key) || key.startsWith("_") || key.startsWith("$")) {
      continue;
    }

    const entry = isPlainObject(raw) ? raw : null;
    const value = entry ? sanitizeParamValue(entry.value) : null;

    if (!entry || value === null) {
      warnings.push(`忽略无法识别的游戏选项: ${key}`);
      continue;
    }

    const kind: PortableOptionKind =
      typeof value === "boolean"
        ? "boolean"
        : typeof value === "number"
          ? "number"
          : "string";

    if (entry.kind !== kind) {
      warnings.push(`游戏选项类型不匹配，已按当前值处理: ${key}`);
    }

    result[key] = { kind, value };
    count += 1;
  }

  return result;
}

function cloneJsonValue(value: any): any {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error: any) {
    return undefined;
  }
}

function sanitizeFavorites(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of value) {
    if (result.length >= MAX_DATA_ITEMS) {
      break;
    }

    if (typeof raw !== "string" || !FAVORITE_KEY.test(raw) || seen.has(raw)) {
      continue;
    }

    seen.add(raw);
    result.push(raw);
  }

  return result;
}

function sanitizeLockMap(
  value: unknown,
  warnings: string[],
  label: string,
): Record<string, PortableLockEntry> {
  const source = isPlainObject(value) ? value : {};
  const result: Record<string, PortableLockEntry> = {};
  let count = 0;

  for (const [key, raw] of Object.entries(source)) {
    if (count >= MAX_DATA_ITEMS) {
      warnings.push(`${label}超过 ${MAX_DATA_ITEMS} 条，已忽略其余条目`);
      break;
    }

    if (
      !LOCK_KEY.test(key) ||
      !isPlainObject(raw) ||
      raw.lockEnabled !== true
    ) {
      continue;
    }

    if (!Object.prototype.hasOwnProperty.call(raw, "lockValue")) {
      continue;
    }

    const lockValue = cloneJsonValue(raw.lockValue);

    if (lockValue === undefined) {
      continue;
    }

    result[key] = { lockEnabled: true, lockValue: lockValue };
    count += 1;
  }

  return result;
}

function sanitizeWatchers(value: unknown): PortableWatchEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const result: PortableWatchEntry[] = [];

  for (const raw of value) {
    if (result.length >= MAX_WATCHERS) {
      break;
    }

    if (!isPlainObject(raw) || typeof raw.type !== "string") {
      continue;
    }

    if (!WATCH_TYPES.has(raw.type)) {
      continue;
    }

    const entry: PortableWatchEntry = { type: raw.type };
    const id = Number(raw.id);

    if (raw.id !== undefined && raw.id !== null && raw.id !== "") {
      if (!Number.isInteger(id) || id <= 0) {
        continue;
      }

      entry.id = id;
    }

    if (typeof raw.field === "string" && raw.field.length <= 64) {
      entry.field = raw.field;
    }

    if (Array.isArray(raw.path)) {
      const path = raw.path
        .filter(
          (part): part is string =>
            typeof part === "string" && part.length <= STRING_LIMIT,
        )
        .slice(0, 64);

      if (path.length !== raw.path.length) {
        continue;
      }

      entry.path = path;
    }

    if (typeof raw.alias === "string" && raw.alias.length <= 64) {
      entry.alias = raw.alias;
    }

    result.push(entry);
  }

  return result;
}

function sanitizeSavedLocations(value: unknown): PortableSavedLocation[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const result: PortableSavedLocation[] = [];

  for (const raw of value) {
    if (result.length >= MAX_LOCATIONS) {
      break;
    }

    if (
      !isPlainObject(raw) ||
      typeof raw.name !== "string" ||
      raw.name.length > STRING_LIMIT * 2
    ) {
      continue;
    }

    const mapId = Number(raw.mapId);
    const x = Number(raw.x);
    const y = Number(raw.y);

    if (
      !Number.isFinite(mapId) ||
      mapId < 0 ||
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      continue;
    }

    const tags = Array.isArray(raw.tags)
      ? [
          ...new Set(
            raw.tags
              .filter(
                (tag): tag is string =>
                  typeof tag === "string" && tag.length <= 64,
              )
              .map((tag) => tag.trim())
              .filter(Boolean),
          ),
        ].slice(0, 32)
      : [];

    result.push({
      name: raw.name,
      tags: tags,
      mapId: mapId,
      x: x,
      y: y,
    });
  }

  return result;
}

function sanitizeData(value: unknown, warnings: string[]): PortableData {
  const source = isPlainObject(value) ? value : {};

  return {
    favorites: sanitizeFavorites(source.favorites),
    switchLocks: sanitizeLockMap(source.switchLocks, warnings, "开关锁定"),
    variableLocks: sanitizeLockMap(source.variableLocks, warnings, "变量锁定"),
    watchers: sanitizeWatchers(source.watchers),
    savedLocations: sanitizeSavedLocations(source.savedLocations),
  };
}

export function normalizePortableProfile(value: unknown): PortableParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isPlainObject(value)) {
    return {
      ok: false,
      profile: null,
      errors: ["配置文件不是有效的 JSON 对象"],
      warnings,
    };
  }

  if (value.kind !== PORTABLE_PROFILE_KIND) {
    errors.push("这不是作弊面板的设置配置文件");
  }

  const version = Number(value.version);

  if (!Number.isInteger(version) || version < 1) {
    errors.push("配置文件缺少有效的版本号");
  } else if (version > PORTABLE_PROFILE_VERSION) {
    errors.push(
      `配置文件版本 ${version} 高于当前支持的版本 ${PORTABLE_PROFILE_VERSION}`,
    );
  } else if (version < PORTABLE_PROFILE_VERSION) {
    warnings.push(`配置文件版本较旧 (${version})，将按兼容模式导入`);
  }

  if (errors.length > 0) {
    return { ok: false, profile: null, errors, warnings };
  }

  const profile: PortableProfile = {
    kind: PORTABLE_PROFILE_KIND,
    version: PORTABLE_PROFILE_VERSION,
    createdAt:
      typeof value.createdAt === "string"
        ? value.createdAt
        : new Date().toISOString(),
    appearance: sanitizeAppearance(value.appearance),
    shortcuts: sanitizeShortcuts(value.shortcuts, warnings),
    gameOptions: sanitizeGameOptions(value.gameOptions, warnings),
    data: sanitizeData(value.data, warnings),
  };

  return { ok: true, profile, errors, warnings };
}

export function parsePortableProfile(text: unknown): PortableParseResult {
  const raw = String(text ?? "").trim();

  if (!raw) {
    return {
      ok: false,
      profile: null,
      errors: ["配置文件为空"],
      warnings: [],
    };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (error: any) {
    return {
      ok: false,
      profile: null,
      errors: ["配置文件不是有效的 JSON"],
      warnings: [],
    };
  }

  return normalizePortableProfile(parsed);
}

export function serializePortableProfile(profile: PortableProfile): string {
  return JSON.stringify(profile, null, 2) + "\n";
}

export function countPortableProfile(profile: PortableProfile | null): {
  appearance: number;
  shortcuts: number;
  gameOptions: number;
  data: number;
} {
  const data = profile && profile.data ? profile.data : null;

  return {
    appearance: profile ? Object.keys(profile.appearance).length : 0,
    shortcuts: profile ? Object.keys(profile.shortcuts).length : 0,
    gameOptions: profile ? Object.keys(profile.gameOptions).length : 0,
    data: data
      ? data.favorites.length +
        Object.keys(data.switchLocks).length +
        Object.keys(data.variableLocks).length +
        data.watchers.length +
        data.savedLocations.length
      : 0,
  };
}
