// @ts-check
// 「关于 / 诊断」面板的数据采集与文本格式化。
//
// 这里不直接读 window 上的引擎全局，而是由调用方传入窗口对象 / 运行时对象，
// 便于用假对象做单测；任何全局缺失、插件替换或跨窗口访问失败都退回空值，
// 面板层再统一显示成「—」。
import { getCheatSettingsDir } from "../SettingsPath.js";

export const ABOUT_UNKNOWN = "—";

const PRODUCT_NAME = "RPG Maker MV/MZ Cheat UI Plus";

/**
 * @param {unknown} value
 * @returns {string}
 */
function textOf(value) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}

/**
 * @param {unknown} value
 * @returns {number}
 */
function mapIdOf(value) {
  const number = Number(value);

  return Number.isInteger(number) && number > 0 ? number : 0;
}

/**
 * @template T
 * @param {() => T} fn
 * @param {T} fallback
 * @returns {T}
 */
function callSafe(fn, fallback) {
  try {
    return fn();
  } catch (error) {
    return fallback;
  }
}

/**
 * 从 process 对象读取 NW.js / Chromium / Node 版本。独立窗口和游戏窗口在同一
 * 进程里，直接用当前窗口的 process 即可。
 *
 * @param {any} runtime
 * @returns {{ nwjs: string, chromium: string, node: string, platform: string }}
 */
export function readRuntime(runtime) {
  const source = runtime && typeof runtime === "object" ? runtime : {};
  const versions =
    source.versions && typeof source.versions === "object"
      ? source.versions
      : {};

  return {
    // 旧版 NW.js 用 node-webkit，新版也有只暴露 nw 的构建
    nwjs: textOf(versions["node-webkit"] || versions.nw),
    chromium: textOf(versions.chrome),
    node: textOf(versions.node),
    platform: textOf(source.platform),
  };
}

/**
 * 读取引擎侧的运行信息。`win` 可以是游戏窗口（独立窗口模式下传入 opener），
 * 所有字段都做了存在性判断，标题画面 / 未加载存档时也能正常返回。
 *
 * @param {any} win
 * @returns {{ engine: string, gameTitle: string, sceneName: string, mapId: number, mapName: string, playtest: boolean }}
 */
export function readAboutEnv(win) {
  const scope = win && typeof win === "object" ? win : {};
  const utils = callSafe(() => scope.Utils, null);

  return {
    engine: callSafe(() => textOf(utils && utils.RPGMAKER_NAME), ""),
    gameTitle: callSafe(
      () => textOf(scope.$dataSystem && scope.$dataSystem.gameTitle),
      "",
    ),
    sceneName: callSafe(() => {
      const scene = scope.SceneManager && scope.SceneManager._scene;
      return scene && scene.constructor ? textOf(scene.constructor.name) : "";
    }, ""),
    mapId: callSafe(() => {
      const map = scope.$gameMap;
      return typeof map.mapId === "function" ? mapIdOf(map.mapId()) : 0;
    }, 0),
    mapName: callSafe(() => {
      const map = scope.$dataMap;

      if (!map) {
        return "";
      }

      // MZ 的 displayName 可能是方法，MV 只有 name
      const displayName =
        typeof map.displayName === "function"
          ? map.displayName()
          : map.displayName;

      return textOf(displayName || map.name);
    }, ""),
    playtest: callSafe(
      () =>
        !!(utils && typeof utils.isOptionValid === "function") &&
        !!utils.isOptionValid("test"),
      false,
    ),
  };
}

/**
 * 归一化所有来源，得到面板直接展示的扁平对象。
 *
 * @param {{
 *   version?: { semver?: unknown, commit?: unknown },
 *   env?: Partial<ReturnType<typeof readAboutEnv>>,
 *   runtime?: Partial<ReturnType<typeof readRuntime>>,
 *   locale?: unknown,
 *   standalone?: unknown,
 *   settingsDir?: unknown,
 * }} [source]
 * @returns {{
 *   semver: string, commit: string, standalone: boolean,
 *   engine: string, gameTitle: string, sceneName: string,
 *   mapId: number, mapName: string, playtest: boolean, locale: string,
 *   nwjs: string, chromium: string, node: string, platform: string,
 *   settingsDir: string,
 * }}
 */
export function collectAboutInfo(source = {}) {
  const input = source && typeof source === "object" ? source : {};
  const version =
    input.version && typeof input.version === "object" ? input.version : {};
  const env = input.env && typeof input.env === "object" ? input.env : {};
  const runtime =
    input.runtime && typeof input.runtime === "object" ? input.runtime : {};

  return {
    semver: textOf(version.semver),
    commit: textOf(version.commit),
    standalone: input.standalone === true,
    engine: textOf(env.engine),
    gameTitle: textOf(env.gameTitle),
    sceneName: textOf(env.sceneName),
    mapId: mapIdOf(env.mapId),
    mapName: textOf(env.mapName),
    playtest: env.playtest === true,
    locale: textOf(input.locale),
    nwjs: textOf(runtime.nwjs),
    chromium: textOf(runtime.chromium),
    node: textOf(runtime.node),
    platform: textOf(runtime.platform),
    settingsDir: textOf(input.settingsDir ?? callSafe(getCheatSettingsDir, "")),
  };
}

/**
 * @param {ReturnType<typeof collectAboutInfo>} info
 * @returns {string}
 */
export function formatVersion(info) {
  return versionText(info);
}

/**
 * @param {ReturnType<typeof collectAboutInfo>} info
 * @returns {string}
 */
export function formatMapLabel(info) {
  return mapText(info);
}

/**
 * @param {ReturnType<typeof collectAboutInfo>} info
 * @returns {string}
 */
function versionText(info) {
  const semver = info.semver ? `v${info.semver}` : ABOUT_UNKNOWN;

  return info.commit ? `${semver} (${info.commit})` : semver;
}

/**
 * @param {ReturnType<typeof collectAboutInfo>} info
 * @returns {string}
 */
function mapText(info) {
  if (!info.mapId && !info.mapName) {
    return ABOUT_UNKNOWN;
  }

  if (!info.mapName) {
    return String(info.mapId);
  }

  return info.mapId ? `${info.mapId} - ${info.mapName}` : info.mapName;
}

/**
 * @param {string} label
 * @param {string} value
 * @returns {string}
 */
function line(label, value) {
  return `${label}: ${value || ABOUT_UNKNOWN}`;
}

/**
 * 复制给 issue 用的简短摘要（版本 / 视图 / 引擎 / 游戏 / 当前场景）。
 *
 * @param {ReturnType<typeof collectAboutInfo>} info
 * @returns {string}
 */
export function formatSummary(info) {
  return [
    PRODUCT_NAME,
    line("Version", versionText(info)),
    line("View", info.standalone ? "Separate window" : "In-game overlay"),
    line("Engine", info.engine),
    line("Game", info.gameTitle),
    line("Scene", info.sceneName),
    line("Map", mapText(info)),
  ].join("\n");
}

/**
 * 完整诊断信息，额外包含语言、试玩标记、运行时版本和设置目录。
 * 字段名固定为英文，方便维护者按关键字检索。
 *
 * @param {ReturnType<typeof collectAboutInfo>} info
 * @returns {string}
 */
export function formatDiagnostics(info) {
  return [
    formatSummary(info),
    line("Language", info.locale),
    line("Playtest", info.playtest ? "yes" : "no"),
    line("NW.js", info.nwjs),
    line("Chromium", info.chromium),
    line("Node", info.node),
    line("Platform", info.platform),
    line("Settings", info.settingsDir),
  ].join("\n");
}
