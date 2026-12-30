// 游戏选项：Always Dash / Remember Commands 和四个音量。
//
// 这些值属于游戏自己的 ConfigManager / AudioManager，不是作弊插件设置。
// 修改后调用 ConfigManager.save()，让游戏下次启动也保留。
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";

const VOLUME_KEYS = ["bgmVolume", "bgsVolume", "meVolume", "seVolume"];

const STANDARD_KEYS = new Set([
  "alwaysDash",
  "commandRemember",
  ...VOLUME_KEYS,
]);

const OPTION_KEY_PATTERN = /^[A-Za-z_$][\w$]*$/;
const DISCOVERY_LIMIT = 100;
const STRING_LIMIT = 256;

export interface DiscoveredGameOption {
  key: string;
  value: boolean | number | string;
  kind: "boolean" | "number" | "string";
}

function getConfigManager(): any {
  return typeof ConfigManager !== "undefined" && ConfigManager
    ? ConfigManager
    : null;
}

function clampVolume(value: any, fallback = 100): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.min(100, Math.max(0, Math.round(number)));
}

export function isGameOptionsAvailable(): boolean {
  return !!getConfigManager();
}

export function readGameOptions() {
  const config = getConfigManager();

  if (!config) {
    return {
      alwaysDash: false,
      commandRemember: false,
      bgmVolume: 100,
      bgsVolume: 100,
      meVolume: 100,
      seVolume: 100,
    };
  }

  return {
    alwaysDash: !!config.alwaysDash,
    commandRemember: !!config.commandRemember,
    bgmVolume: clampVolume(config.bgmVolume),
    bgsVolume: clampVolume(config.bgsVolume),
    meVolume: clampVolume(config.meVolume),
    seVolume: clampVolume(config.seVolume),
  };
}

export function hasTouchUiOption(): boolean {
  const config = getConfigManager();

  return !!config && typeof config.touchUI === "boolean";
}

export function readTouchUi(): boolean {
  const config = getConfigManager();

  return !!config && config.touchUI === true;
}

export function writeGameOption(key: string, value: any): boolean {
  const config = getConfigManager();

  if (!config) {
    return false;
  }

  try {
    if (key === "alwaysDash") {
      config.alwaysDash = !!value;
    } else if (key === "commandRemember") {
      config.commandRemember = !!value;
    } else if (VOLUME_KEYS.includes(key)) {
      config[key] = clampVolume(value);
    } else if (writeDiscoveredGameOption(key, value)) {
      trackGameOptionChange(key);
      if (PINNED_KEYS.has(key)) {
        pinGameOption(key);
      }
      return true;
    } else {
      return false;
    }

    trackGameOptionChange(key);
    if (PINNED_KEYS.has(key)) {
      pinGameOption(key);
    }
    return true;
  } catch (error: any) {
    console.warn(`[cheat plugin] 修改游戏选项 ${key} 失败`, error);
    return false;
  }
}

/**
 * 扫描 ConfigManager 上插件 / 游戏自定义的原始类型选项。
 * 只接受布尔、数字和短字符串；对象、数组、函数和内部字段不进入界面。
 */
export function discoverGameOptions(
  config: any = getConfigManager(),
): DiscoveredGameOption[] {
  // 引擎的 ConfigManager 是静态类函数对象（typeof === "function"），
  // 不是普通对象；只判断 object 会导致真实 MV / MZ 游戏的插件选项全部漏掉。
  if (!config || (typeof config !== "object" && typeof config !== "function")) {
    return [];
  }

  const result: DiscoveredGameOption[] = [];

  for (const key of Object.keys(config)) {
    if (result.length >= DISCOVERY_LIMIT) {
      break;
    }

    if (!OPTION_KEY_PATTERN.test(key) || STANDARD_KEYS.has(key)) {
      continue;
    }

    if (key.startsWith("_") || key.startsWith("$")) {
      continue;
    }

    let value: any;

    try {
      value = config[key];
    } catch (error: any) {
      continue;
    }

    if (typeof value === "boolean") {
      result.push({ key, value, kind: "boolean" });
    } else if (typeof value === "number" && Number.isFinite(value)) {
      result.push({ key, value, kind: "number" });
    } else if (
      typeof value === "string" &&
      value.length <= STRING_LIMIT &&
      !/[\u0000-\u001f]/.test(value)
    ) {
      result.push({ key, value, kind: "string" });
    }
  }

  return result;
}

export function writeDiscoveredGameOption(key: string, value: any): boolean {
  const config = getConfigManager();

  if (
    !config ||
    typeof key !== "string" ||
    !OPTION_KEY_PATTERN.test(key) ||
    STANDARD_KEYS.has(key) ||
    key.startsWith("_") ||
    key.startsWith("$")
  ) {
    return false;
  }

  const current = config[key];

  if (!["boolean", "number", "string"].includes(typeof current)) {
    return false;
  }

  try {
    if (typeof current === "boolean") {
      config[key] = !!value;
    } else if (typeof current === "number") {
      const number = Number(value);
      config[key] = Number.isFinite(number) ? number : current;
    } else {
      config[key] = String(value ?? "").slice(0, STRING_LIMIT);
    }

    return true;
  } catch (error: any) {
    console.warn(`[cheat plugin] 修改游戏选项 ${key} 失败`, error);
    return false;
  }
}

export function saveGameOptions(): boolean {
  const config = getConfigManager();

  if (!config || typeof config.save !== "function") {
    return false;
  }

  try {
    const result = config.save();

    if (result && typeof result.catch === "function") {
      result.catch((error: any) => {
        console.warn("[cheat plugin] 保存游戏选项失败", error);
      });
    }

    return true;
  } catch (error: any) {
    console.warn("[cheat plugin] 保存游戏选项失败", error);
    return false;
  }
}

// ---------------------------------------------------------------------------
// 便携设置：记录「用户在本面板显式改过」的游戏选项。
//
// 不能把 ConfigManager 上的全部字段都导出：不同游戏的插件选项数量和含义完全
// 不同，导到另一个游戏里只会覆盖无关设置。这里只记录写入成功的 key，导出时
// 再读取当前值，避免记录到过期数据。
// ---------------------------------------------------------------------------

export interface TrackedGameOption {
  kind: "boolean" | "number" | "string";
  value: boolean | number | string;
}

const META_STORAGE_KEY = "changed";
const TRACKED_LIMIT = 200;
let metaStorage: KeyValueStorage | null = null;

function getMetaStorage(): KeyValueStorage {
  if (!metaStorage) {
    metaStorage = new KeyValueStorage(
      getCheatSettingsPath("game-options-meta.json"),
    );
  }

  return metaStorage;
}

function normalizeTrackedValue(value: unknown): TrackedGameOption | null {
  if (typeof value === "boolean") {
    return { kind: "boolean", value };
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return { kind: "number", value };
  }

  if (typeof value === "string" && value.length <= STRING_LIMIT) {
    return { kind: "string", value };
  }

  return null;
}

export function readChangedGameOptions(): Record<string, TrackedGameOption> {
  const result: Record<string, TrackedGameOption> = {};

  try {
    const raw = getMetaStorage().getItem(META_STORAGE_KEY);

    if (!raw) {
      return result;
    }

    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return result;
    }

    for (const [key, entry] of Object.entries(parsed)) {
      if (
        !OPTION_KEY_PATTERN.test(key) ||
        !entry ||
        typeof entry !== "object" ||
        Array.isArray(entry)
      ) {
        continue;
      }

      const normalized = normalizeTrackedValue(
        (entry as Record<string, unknown>).value,
      );

      if (normalized) {
        result[key] = normalized;
      }
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 读取已修改游戏选项失败", error);
  }

  return result;
}

function writeChangedGameOptions(
  options: Record<string, TrackedGameOption>,
): void {
  try {
    getMetaStorage().setItem(META_STORAGE_KEY, JSON.stringify(options));
  } catch (error: any) {
    console.warn("[cheat plugin] 写入已修改游戏选项失败", error);
  }
}

function currentGameOption(key: string): TrackedGameOption | null {
  const standard = readGameOptions() as Record<string, unknown>;

  if (Object.prototype.hasOwnProperty.call(standard, key)) {
    return normalizeTrackedValue(standard[key]);
  }

  const discovered = discoverGameOptions().find((option) => option.key === key);

  return discovered ? normalizeTrackedValue(discovered.value) : null;
}

export function trackGameOptionChange(key: string): void {
  if (
    typeof key !== "string" ||
    !OPTION_KEY_PATTERN.test(key) ||
    key.startsWith("_") ||
    key.startsWith("$")
  ) {
    return;
  }

  const current = currentGameOption(key);

  if (!current) {
    return;
  }

  const options = readChangedGameOptions();
  const existingKeys = Object.keys(options);

  if (
    !Object.prototype.hasOwnProperty.call(options, key) &&
    existingKeys.length >= TRACKED_LIMIT
  ) {
    return;
  }

  options[key] = current;
  writeChangedGameOptions(options);
}

export function clearChangedGameOptions(): void {
  try {
    getMetaStorage().removeItem(META_STORAGE_KEY);
  } catch (error: any) {
    console.warn("[cheat plugin] 清空已修改游戏选项失败", error);
  }
}

// ---------------------------------------------------------------------------
// 游戏选项固定（Pin）：每次游戏启动时把固定值写回 ConfigManager。
//
// 单独存一份，和「便携备份改过哪些选项」分开：取消固定不应该丢掉备份信息，
// 备份也不应该因为重新导入就静默固定所有选项。
// ---------------------------------------------------------------------------

const PINNED_STORAGE_KEY = "pinned";
const PINNED_KEYS = new Set<string>([...STANDARD_KEYS, "touchUI"]);
let pinnedStorage: KeyValueStorage | null = null;

function getPinnedStorage(): KeyValueStorage {
  if (!pinnedStorage) {
    pinnedStorage = new KeyValueStorage(
      getCheatSettingsPath("game-options-pinned.json"),
    );
  }

  return pinnedStorage;
}

export function readPinnedGameOptions(): Record<string, TrackedGameOption> {
  const result: Record<string, TrackedGameOption> = {};

  try {
    const raw = getPinnedStorage().getItem(PINNED_STORAGE_KEY);

    if (!raw) {
      return result;
    }

    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return result;
    }

    for (const [key, entry] of Object.entries(parsed)) {
      if (
        !PINNED_KEYS.has(key) ||
        !entry ||
        typeof entry !== "object" ||
        Array.isArray(entry)
      ) {
        continue;
      }

      const normalized = normalizeTrackedValue(
        (entry as Record<string, unknown>).value,
      );

      if (normalized) {
        result[key] = normalized;
      }
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 读取固定游戏选项失败", error);
  }

  return result;
}

function writePinnedGameOptions(
  options: Record<string, TrackedGameOption>,
): void {
  try {
    getPinnedStorage().setItem(PINNED_STORAGE_KEY, JSON.stringify(options));
  } catch (error: any) {
    console.warn("[cheat plugin] 写入固定游戏选项失败", error);
  }
}

export function isGameOptionPinned(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    readPinnedGameOptions(),
    String(key),
  );
}

export function pinGameOption(key: string): boolean {
  const name = String(key);

  if (!PINNED_KEYS.has(name)) {
    return false;
  }

  const current = currentGameOption(name);

  if (!current) {
    return false;
  }

  const pinned = readPinnedGameOptions();
  pinned[name] = current;
  writePinnedGameOptions(pinned);

  return true;
}

export function unpinGameOption(key: string): boolean {
  const name = String(key);
  const pinned = readPinnedGameOptions();

  if (!Object.prototype.hasOwnProperty.call(pinned, name)) {
    return false;
  }

  delete pinned[name];
  writePinnedGameOptions(pinned);

  return true;
}

export function clearPinnedGameOptions(): void {
  try {
    getPinnedStorage().removeItem(PINNED_STORAGE_KEY);
  } catch (error: any) {
    console.warn("[cheat plugin] 清空固定游戏选项失败", error);
  }
}

function syncAudioVolume(key: string, value: number): void {
  try {
    if (typeof AudioManager !== "undefined" && AudioManager) {
      (AudioManager as Record<string, any>)[key] = value;
    }
  } catch {
    // AudioManager 在部分测试 / 独立窗口里不存在，忽略即可。
  }
}

export function applyPinnedGameOptions(): string[] {
  const config = getConfigManager();

  if (!config) {
    return [];
  }

  const pinned = readPinnedGameOptions();
  const applied: string[] = [];

  for (const [key, entry] of Object.entries(pinned)) {
    if (!PINNED_KEYS.has(key) || !entry) {
      continue;
    }

    const current = config[key];

    if (typeof current !== entry.kind) {
      continue;
    }

    try {
      if (entry.kind === "boolean") {
        config[key] = !!entry.value;
      } else if (entry.kind === "number") {
        config[key] = VOLUME_KEYS.includes(key)
          ? clampVolume(entry.value)
          : Number(entry.value);
        syncAudioVolume(key, Number(config[key]));
      } else {
        config[key] = String(entry.value).slice(0, STRING_LIMIT);
      }

      applied.push(key);
    } catch (error: any) {
      console.warn(`[cheat plugin] 应用固定游戏选项 ${key} 失败`, error);
    }
  }

  return applied;
}

// 启动时调用：ConfigManager.load() 会从存档目录读回游戏自己的设置，
// 因此既在加载后立即应用一次，也包一层 load，兼容本模块先于 Scene_Boot 执行的情况。
export function installPinnedGameOptions(): void {
  const config = getConfigManager();

  if (!config || typeof config.load !== "function") {
    return;
  }

  if (!config.load.__cheatPinnedOptions) {
    const original = config.load;

    function loadWithPinnedOptions(this: unknown, ...args: unknown[]) {
      const result = original.apply(this, args);
      applyPinnedGameOptions();
      return result;
    }

    (
      loadWithPinnedOptions as typeof loadWithPinnedOptions & {
        __cheatPinnedOptions?: boolean;
      }
    ).__cheatPinnedOptions = true;
    config.load = loadWithPinnedOptions;
  }

  applyPinnedGameOptions();
}

// 导出时读取当前值，而不是写入时的快照：用户可能又在游戏里改过同一项。
export function buildPortableGameOptions(): Record<string, TrackedGameOption> {
  const tracked = readChangedGameOptions();
  const result: Record<string, TrackedGameOption> = {};

  for (const key of Object.keys(tracked)) {
    const current = currentGameOption(key);

    if (current) {
      result[key] = current;
    }
  }

  return result;
}

export { VOLUME_KEYS };
