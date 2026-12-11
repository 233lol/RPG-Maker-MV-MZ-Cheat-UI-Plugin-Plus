// 游戏选项：Always Dash / Remember Commands 和四个音量。
//
// 这些值属于游戏自己的 ConfigManager / AudioManager，不是作弊插件设置。
// 修改后调用 ConfigManager.save()，让游戏下次启动也保留。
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
      return true;
    } else {
      return false;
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
  if (!config || typeof config !== "object") {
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
      result.catch((error) => {
        console.warn("[cheat plugin] 保存游戏选项失败", error);
      });
    }

    return true;
  } catch (error: any) {
    console.warn("[cheat plugin] 保存游戏选项失败", error);
    return false;
  }
}

export { VOLUME_KEYS };
