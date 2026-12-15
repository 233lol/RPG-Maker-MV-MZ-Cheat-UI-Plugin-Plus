/**
 * 游戏统计面板的纯逻辑。
 *
 * MV / MZ 的数据位置：
 *   - 游玩时长：`Game_System.prototype.playtime()`，实现在线时读 `Graphics.frameCount`
 *   - 步数：`$gameParty._steps`
 *   - 存档 / 战斗 / 胜利 / 逃跑次数：`$gameSystem._saveCount` 等
 *
 * 这里不直接访问全局变量，而是把对象当参数传入，方便单测。
 */

export const PLAY_TIME_MAX_SECONDS = 359999; // 99:59:59

const COUNTER_KEYS = ["saveCount", "battleCount", "winCount", "escapeCount"];

interface GameStatsEnv {
  gameSystem?: any;
  gameParty?: any;
  gameMap?: any;
  gamePlayer?: any;
  dataMapInfos?: any;
  graphics?: any;
  utils?: any;
}

/**
 * 解析非负整数；越界 / 非数字返回 null。
 */
export function parseStatInteger(
  value: unknown,
  options: { min?: number; max?: number } = {},
): number | null {
  // 输入框清空 / 只输入空格时 Number("") 会变成 0，
  // 不能把「清空」误当成「归零」。
  if (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return null;
  }

  const min = Number.isFinite(options.min) ? Number(options.min) : 0;
  const max = Number.isFinite(options.max)
    ? Number(options.max)
    : Number.MAX_SAFE_INTEGER;
  const numeric = Math.floor(Number(value));

  if (!Number.isFinite(numeric) || numeric < min || numeric > max) {
    return null;
  }

  return numeric;
}

export function framesToSeconds(frames: unknown): number {
  const numeric = Number(frames);

  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }

  return Math.floor(numeric / 60);
}

export function secondsToFrames(seconds: unknown): number {
  const numeric = Number(seconds);

  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }

  return Math.floor(numeric) * 60;
}

export function formatPlaytime(seconds: unknown): string {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const secs = total % 60;

  return [hours, minutes, secs]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function callNumber(target: any, method: string, fallback = 0): number {
  try {
    if (target && typeof target[method] === "function") {
      const value = Number(target[method]());
      return Number.isFinite(value) ? value : fallback;
    }
  } catch (error: any) {
    // ignore
  }

  return fallback;
}

function readNumber(target: any, key: string, fallback = 0): number {
  try {
    const value = Number(target && target[key]);
    return Number.isFinite(value) ? value : fallback;
  } catch (error: any) {
    return fallback;
  }
}

export function readPlaytimeSeconds(gameSystem: any, graphics: any): number {
  try {
    if (gameSystem && typeof gameSystem.playtime === "function") {
      const value = Number(gameSystem.playtime());

      if (Number.isFinite(value) && value >= 0) {
        return Math.floor(value);
      }
    }
  } catch (error: any) {
    // 回退到 Graphics.frameCount
  }

  return framesToSeconds(graphics && graphics.frameCount);
}

export function readGameStats(env: GameStatsEnv = {}) {
  const {
    gameSystem,
    gameParty,
    gameMap,
    gamePlayer,
    dataMapInfos,
    graphics,
    utils,
  } = env;

  const mapId = Math.max(0, Math.floor(callNumber(gameMap, "mapId", 0)));
  let mapName = "";

  try {
    if (gameMap && typeof gameMap.displayName === "function") {
      mapName = String(gameMap.displayName() || "");
    }
  } catch (error: any) {
    mapName = "";
  }

  if (!mapName && dataMapInfos && dataMapInfos[mapId]) {
    mapName = String(dataMapInfos[mapId].name || "");
  }

  let partySize = 0;

  try {
    if (gameParty && typeof gameParty.members === "function") {
      partySize = gameParty.members().length;
    } else if (gameParty && Array.isArray(gameParty._actors)) {
      partySize = gameParty._actors.length;
    }
  } catch (error: any) {
    partySize = 0;
  }

  const playtimeSeconds = readPlaytimeSeconds(gameSystem, graphics);

  return {
    playtimeSeconds,
    playtimeText: formatPlaytime(playtimeSeconds),
    steps: Math.max(0, Math.floor(readNumber(gameParty, "_steps", 0))),
    saveCount: Math.max(0, Math.floor(readNumber(gameSystem, "_saveCount", 0))),
    battleCount: Math.max(
      0,
      Math.floor(readNumber(gameSystem, "_battleCount", 0)),
    ),
    winCount: Math.max(0, Math.floor(readNumber(gameSystem, "_winCount", 0))),
    escapeCount: Math.max(
      0,
      Math.floor(readNumber(gameSystem, "_escapeCount", 0)),
    ),
    gold: Math.max(0, Math.floor(readNumber(gameParty, "_gold", 0))),
    mapId,
    mapName,
    playerX: Math.floor(readNumber(gamePlayer, "x", 0)),
    playerY: Math.floor(readNumber(gamePlayer, "y", 0)),
    partySize,
    engine: String((utils && utils.RPGMAKER_NAME) || ""),
  };
}

/**
 * 修改当前游玩时长。在线时 `Game_System.playtime()` 读 Graphics.frameCount，
 * 所以优先改它；没有 Graphics 时退回 `_framesOnSave`（读档 / 存档头会用）。
 */
export function writePlaytime(
  gameSystem: any,
  graphics: any,
  seconds: unknown,
): { ok: boolean; message?: string } {
  const value = parseStatInteger(seconds, {
    min: 0,
    max: PLAY_TIME_MAX_SECONDS,
  });

  if (value === null) {
    return { ok: false, message: "invalid playtime" };
  }

  const frames = secondsToFrames(value);

  try {
    // MV / MZ 的 Graphics 是「静态类」（函数对象），不是普通对象。
    // 只判断 typeof === "object" 会漏掉它，然后错误地退回 _framesOnSave。
    if (
      graphics &&
      (typeof graphics === "object" || typeof graphics === "function")
    ) {
      graphics.frameCount = frames;
      return { ok: true };
    }
  } catch (error: any) {
    // 回退到 _framesOnSave
  }

  if (!gameSystem || typeof gameSystem !== "object") {
    return { ok: false, message: "game system is not available" };
  }

  try {
    gameSystem._framesOnSave = frames;
    return { ok: true };
  } catch (error: any) {
    return {
      ok: false,
      message: String((error && error.message) || error),
    };
  }
}

export function writeSteps(
  gameParty: any,
  steps: unknown,
): { ok: boolean; message?: string } {
  const value = parseStatInteger(steps);

  if (value === null) {
    return { ok: false, message: "invalid steps" };
  }

  if (!gameParty || typeof gameParty !== "object") {
    return { ok: false, message: "game party is not available" };
  }

  try {
    gameParty._steps = value;
    return { ok: true };
  } catch (error: any) {
    return {
      ok: false,
      message: String((error && error.message) || error),
    };
  }
}

export function writeCounters(
  gameSystem: any,
  patch: Partial<
    Record<"saveCount" | "battleCount" | "winCount" | "escapeCount", unknown>
  >,
): { ok: boolean; message?: string; changed?: string[] } {
  if (!gameSystem || typeof gameSystem !== "object") {
    return { ok: false, message: "game system is not available" };
  }

  const next: Record<string, number> = {};
  const changed: any[] = [];

  for (const key of COUNTER_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(patch || {}, key)) {
      continue;
    }

    const value = parseStatInteger((patch as Record<string, unknown>)[key]);

    if (value === null) {
      return { ok: false, message: `invalid ${key}` };
    }

    next[`_${key}`] = value;
    changed.push(key);
  }

  try {
    Object.assign(gameSystem, next);
    return { ok: true, changed };
  } catch (error: any) {
    return {
      ok: false,
      message: String((error && error.message) || error),
    };
  }
}

export function writeGold(
  gameParty: any,
  gold: unknown,
): { ok: boolean; message?: string } {
  const value = parseStatInteger(gold);

  if (value === null) {
    return { ok: false, message: "invalid gold" };
  }

  if (!gameParty || typeof gameParty !== "object") {
    return { ok: false, message: "game party is not available" };
  }

  const current = Math.max(0, Math.floor(readNumber(gameParty, "_gold", 0)));
  const diff = value - current;

  if (diff === 0) {
    return { ok: true };
  }

  try {
    if (diff > 0 && typeof gameParty.gainGold === "function") {
      gameParty.gainGold(diff);
    } else if (diff < 0 && typeof gameParty.loseGold === "function") {
      gameParty.loseGold(-diff);
    } else {
      gameParty._gold = value;
    }

    return { ok: true };
  } catch (error: any) {
    return {
      ok: false,
      message: String((error && error.message) || error),
    };
  }
}

export { COUNTER_KEYS };
