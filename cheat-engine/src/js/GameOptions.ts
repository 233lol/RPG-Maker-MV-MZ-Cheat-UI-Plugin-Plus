// 游戏选项：Always Dash / Remember Commands 和四个音量。
//
// 这些值属于游戏自己的 ConfigManager / AudioManager，不是作弊插件设置。
// 修改后调用 ConfigManager.save()，让游戏下次启动也保留。
const VOLUME_KEYS = ["bgmVolume", "bgsVolume", "meVolume", "seVolume"];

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
    } else {
      return false;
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
