// 监视项取值：开关 / 变量以外的数据（角色属性、物品数量、全局变量路径、
// 游戏统计数据）都在这里解析。
//
// 所有函数只读取传入的 game 对象（游戏窗口，独立窗口里是 opener），
// 不缓存游戏对象引用，读取失败时返回安全默认值。
import { formatPlaytime, readGameStats } from "../game-system/stats.js";
import { formatPathText, resolvePathValue } from "../global-object/scan.js";
import { t } from "../strings.js";
import type { TranslationKey } from "../strings.js";

export type WatchType =
  | "switch"
  | "variable"
  | "item"
  | "weapon"
  | "armor"
  | "actor"
  | "global"
  | "system";

export const WATCH_TYPES: readonly WatchType[] = Object.freeze([
  "switch",
  "variable",
  "item",
  "weapon",
  "armor",
  "actor",
  "global",
  "system",
]);

export const ACTOR_WATCH_FIELDS = Object.freeze([
  "hp",
  "mp",
  "tp",
  "level",
  "exp",
  "mhp",
  "mmp",
  "atk",
  "def",
  "mat",
  "mdf",
  "agi",
  "luk",
  "buffmhp",
  "buffmmp",
  "buffatk",
  "buffdef",
  "buffmat",
  "buffmdf",
  "buffagi",
  "buffluk",
  "buffturnsmhp",
  "buffturnsmmp",
  "buffturnsatk",
  "buffturnsdef",
  "buffturnsmat",
  "buffturnsmdf",
  "buffturnsagi",
  "buffturnsluk",
] as const);

export type ActorWatchField = (typeof ACTOR_WATCH_FIELDS)[number];

export const SYSTEM_WATCH_FIELDS = Object.freeze([
  "gold",
  "playtime",
  "steps",
  "saveCount",
  "battleCount",
  "winCount",
  "escapeCount",
  "mapId",
  "partySize",
] as const);

export type SystemWatchField = (typeof SYSTEM_WATCH_FIELDS)[number];

export type ItemWatchType = "item" | "weapon" | "armor";

export interface WatchSource {
  panel: string;
  props: Record<string, unknown>;
}

const MAX_PATH_LENGTH = 32;
const MAX_PATH_KEY_LENGTH = 128;
const UNSAFE_PATH_KEYS = new Set([
  "__proto__",
  "prototype",
  "constructor",
  "window",
  "self",
  "top",
  "parent",
  "frames",
  "globalThis",
  "document",
  "location",
]);

const ACTOR_FIELD_LABELS: Record<ActorWatchField, TranslationKey> = {
  hp: "watch.actorField.hp",
  mp: "watch.actorField.mp",
  tp: "watch.actorField.tp",
  level: "watch.actorField.level",
  exp: "watch.actorField.exp",
  mhp: "watch.actorField.mhp",
  mmp: "watch.actorField.mmp",
  atk: "watch.actorField.atk",
  def: "watch.actorField.def",
  mat: "watch.actorField.mat",
  mdf: "watch.actorField.mdf",
  agi: "watch.actorField.agi",
  luk: "watch.actorField.luk",
  buffmhp: "watch.actorField.buffMhp",
  buffmmp: "watch.actorField.buffMmp",
  buffatk: "watch.actorField.buffAtk",
  buffdef: "watch.actorField.buffDef",
  buffmat: "watch.actorField.buffMat",
  buffmdf: "watch.actorField.buffMdf",
  buffagi: "watch.actorField.buffAgi",
  buffluk: "watch.actorField.buffLuk",
  buffturnsmhp: "watch.actorField.buffTurnsMhp",
  buffturnsmmp: "watch.actorField.buffTurnsMmp",
  buffturnsatk: "watch.actorField.buffTurnsAtk",
  buffturnsdef: "watch.actorField.buffTurnsDef",
  buffturnsmat: "watch.actorField.buffTurnsMat",
  buffturnsmdf: "watch.actorField.buffTurnsMdf",
  buffturnsagi: "watch.actorField.buffTurnsAgi",
  buffturnsluk: "watch.actorField.buffTurnsLuk",
};

const SYSTEM_FIELD_LABELS: Record<SystemWatchField, TranslationKey> = {
  gold: "watch.systemField.gold",
  playtime: "watch.systemField.playtime",
  steps: "watch.systemField.steps",
  saveCount: "watch.systemField.saveCount",
  battleCount: "watch.systemField.battleCount",
  winCount: "watch.systemField.winCount",
  escapeCount: "watch.systemField.escapeCount",
  mapId: "watch.systemField.mapId",
  partySize: "watch.systemField.partySize",
};

// RPG Maker 的 param() 索引：0=MHP 1=MMP 2=ATK 3=DEF 4=MAT 5=MDF 6=AGI 7=LUK
const PARAM_INDEX: Partial<Record<ActorWatchField, number>> = {
  atk: 2,
  def: 3,
  mat: 4,
  mdf: 5,
  agi: 6,
  luk: 7,
};

const BUFF_WATCH_PARAMS: Partial<
  Record<ActorWatchField, { paramId: number; turns: boolean }>
> = {
  buffmhp: { paramId: 0, turns: false },
  buffmmp: { paramId: 1, turns: false },
  buffatk: { paramId: 2, turns: false },
  buffdef: { paramId: 3, turns: false },
  buffmat: { paramId: 4, turns: false },
  buffmdf: { paramId: 5, turns: false },
  buffagi: { paramId: 6, turns: false },
  buffluk: { paramId: 7, turns: false },
  buffturnsmhp: { paramId: 0, turns: true },
  buffturnsmmp: { paramId: 1, turns: true },
  buffturnsatk: { paramId: 2, turns: true },
  buffturnsdef: { paramId: 3, turns: true },
  buffturnsmat: { paramId: 4, turns: true },
  buffturnsmdf: { paramId: 5, turns: true },
  buffturnsagi: { paramId: 6, turns: true },
  buffturnsluk: { paramId: 7, turns: true },
};

export function normalizeWatchType(value: unknown): WatchType | "" {
  const text = String(value || "").toLowerCase();

  return (WATCH_TYPES as readonly string[]).includes(text)
    ? (text as WatchType)
    : "";
}

export function isItemWatchType(type: unknown): type is ItemWatchType {
  return type === "item" || type === "weapon" || type === "armor";
}

export function normalizeActorField(value: unknown): ActorWatchField | "" {
  const text = String(value || "").toLowerCase();

  return (ACTOR_WATCH_FIELDS as readonly string[]).includes(text)
    ? (text as ActorWatchField)
    : "";
}

export function normalizeSystemField(value: unknown): SystemWatchField | "" {
  const text = String(value || "").toLowerCase();
  const match = SYSTEM_WATCH_FIELDS.find(
    (field) => field.toLowerCase() === text,
  );

  return match || "";
}

export function normalizeWatchPath(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const path: string[] = [];

  for (const raw of value) {
    if (typeof raw !== "string" && typeof raw !== "number") {
      return [];
    }

    const key = String(raw);

    if (!key || key.length > MAX_PATH_KEY_LENGTH || UNSAFE_PATH_KEYS.has(key)) {
      return [];
    }

    path.push(key);

    if (path.length > MAX_PATH_LENGTH) {
      return [];
    }
  }

  return path;
}

// 手动输入 `$gameParty._gold` / `a.b[0].c`，统一转成路径数组。
export function parseGlobalPathText(value: unknown): string[] {
  const text = String(value || "").trim();

  if (!text) {
    return [];
  }

  const dotted = text.replace(
    /\[\s*(?:(\d+)|"([^"]*)"|'([^']*)')\s*\]/g,
    (_match, index, doubleQuoted, singleQuoted) =>
      `.${index || doubleQuoted || singleQuoted || ""}`,
  );
  const tokens = dotted
    .split(".")
    .map((token) => token.trim())
    .filter(Boolean);

  return normalizeWatchPath(tokens);
}

export function formatWatchPath(path: readonly string[]): string {
  return formatPathText(path);
}

export function watchTypeLabel(type: WatchType | string): string {
  switch (type) {
    case "variable":
      return t("watch.typeVariable");
    case "item":
      return t("watch.typeItem");
    case "weapon":
      return t("watch.typeWeapon");
    case "armor":
      return t("watch.typeArmor");
    case "actor":
      return t("watch.typeActor");
    case "global":
      return t("watch.typeGlobal");
    case "system":
      return t("watch.typeSystem");
    default:
      return t("watch.typeSwitch");
  }
}

export function actorFieldLabel(field: ActorWatchField | string): string {
  const normalized = normalizeActorField(field);

  return normalized ? t(ACTOR_FIELD_LABELS[normalized]) : String(field || "");
}

export function systemFieldLabel(field: SystemWatchField | string): string {
  const normalized = normalizeSystemField(field);

  return normalized ? t(SYSTEM_FIELD_LABELS[normalized]) : String(field || "");
}

function getActor(game: any, id: number): any {
  try {
    if (
      game &&
      game.$gameActors &&
      typeof game.$gameActors.actor === "function"
    ) {
      return game.$gameActors.actor(id) || null;
    }
  } catch (error: any) {
    // 游戏数据未就绪
  }

  return null;
}

export function actorWatchName(game: any, id: number): string {
  const actor = getActor(game, id);

  try {
    if (actor && typeof actor.name === "function") {
      const name = String(actor.name() || "");

      if (name) {
        return name;
      }
    }
  } catch (error: any) {
    // 回退到数据库名字
  }

  try {
    const data = game && game.$dataActors && game.$dataActors[id];
    const name = data && String(data.name || "");

    if (name) {
      return name;
    }
  } catch (error: any) {
    // 使用兜底名称
  }

  return `${t("watch.typeActor")} ${id}`;
}

export function readActorWatchValue(
  game: any,
  id: number,
  field: ActorWatchField | string,
): number {
  const normalized = normalizeActorField(field);
  const actor = getActor(game, id);

  if (!normalized || !actor) {
    return 0;
  }

  try {
    if (normalized === "exp") {
      if (typeof actor.currentExp === "function") {
        const current = Number(actor.currentExp());

        if (Number.isFinite(current)) {
          return current;
        }
      }

      const level = Math.max(1, Math.floor(Number(actor.level) || 1));
      const classId = Math.max(1, Math.floor(Number(actor._classId) || 1));
      const classExp = actor._exp && actor._exp[classId];

      if (Array.isArray(classExp)) {
        return Math.max(0, Math.floor(Number(classExp[level - 1]) || 0));
      }

      const value = Number(classExp);

      return Number.isFinite(value) ? value : 0;
    }

    const paramId = PARAM_INDEX[normalized];

    if (paramId !== undefined) {
      const value = Number(actor.param(paramId));

      return Number.isFinite(value) ? value : 0;
    }

    const buffField = BUFF_WATCH_PARAMS[normalized];

    if (buffField) {
      const list = buffField.turns ? actor._buffTurns : actor._buffs;
      const value = Number(Array.isArray(list) ? list[buffField.paramId] : 0);

      return Number.isFinite(value) ? value : 0;
    }

    const value = Number(actor[normalized]);

    return Number.isFinite(value) ? value : 0;
  } catch (error: any) {
    return 0;
  }
}

function itemData(game: any, type: ItemWatchType, id: number): any {
  const list =
    type === "item"
      ? game && game.$dataItems
      : type === "weapon"
        ? game && game.$dataWeapons
        : game && game.$dataArmors;

  try {
    return Array.isArray(list) ? list[id] : null;
  } catch (error: any) {
    return null;
  }
}

export function itemWatchName(
  game: any,
  type: ItemWatchType,
  id: number,
): string {
  const data = itemData(game, type, id);
  const name = data && typeof data.name === "string" ? data.name : "";

  return name || `${watchTypeLabel(type)} ${id}`;
}

export function readItemWatchValue(
  game: any,
  type: ItemWatchType,
  id: number,
): number {
  const data = itemData(game, type, id);

  if (!data) {
    return 0;
  }

  try {
    if (
      game &&
      game.$gameParty &&
      typeof game.$gameParty.numItems === "function"
    ) {
      const value = Number(game.$gameParty.numItems(data));

      return Number.isFinite(value) ? value : 0;
    }

    const store =
      type === "item" ? "_items" : type === "weapon" ? "_weapons" : "_armors";
    const counts = game && game.$gameParty && game.$gameParty[store];
    const count = counts ? Number(counts[id]) : 0;

    return Number.isFinite(count) ? count : 0;
  } catch (error: any) {
    return 0;
  }
}

export function globalWatchName(path: readonly string[]): string {
  return formatWatchPath(path);
}

export function readGlobalWatchValue(game: any, path: readonly string[]): any {
  if (!game || path.length === 0) {
    return undefined;
  }

  try {
    const result = resolvePathValue(game, path);

    return result.ok ? result.value : undefined;
  } catch (error: any) {
    return undefined;
  }
}

export function gameStatsEnv(game: any) {
  return {
    gameSystem: game && game.$gameSystem,
    gameParty: game && game.$gameParty,
    gameMap: game && game.$gameMap,
    gamePlayer: game && game.$gamePlayer,
    dataMapInfos: game && game.$dataMapInfos,
    graphics: game && game.Graphics,
    utils: game && game.Utils,
  };
}

export function readSystemWatchValue(
  game: any,
  field: SystemWatchField | string,
  stats?: ReturnType<typeof readGameStats>,
): { value: any; text?: string } {
  const normalized = normalizeSystemField(field);

  if (!normalized) {
    return { value: undefined };
  }

  const data = stats || readGameStats(gameStatsEnv(game));

  if (normalized === "playtime") {
    return { value: data.playtimeSeconds, text: data.playtimeText };
  }

  if (normalized === "partySize") {
    return { value: data.partySize };
  }

  return { value: data[normalized] };
}

export function readWatchStats(game: any): ReturnType<typeof readGameStats> {
  return readGameStats(gameStatsEnv(game));
}

export function systemWatchName(field: SystemWatchField | string): string {
  return systemFieldLabel(field);
}

export function formatSystemPlaytime(value: unknown): string {
  return formatPlaytime(value);
}

export function watchSourceFor(entry: {
  type: WatchType;
  id?: number;
  field?: string;
  path?: string[];
}): WatchSource | null {
  const id = Number(entry.id) || 0;

  switch (entry.type) {
    case "switch":
      return { panel: "switch-setting-panel", props: { initialSwitchId: id } };
    case "variable":
      return {
        panel: "variable-setting-panel",
        props: { initialVariableId: id },
      };
    case "item":
      return {
        panel: "item-setting-panel",
        props: { initialItemId: id },
      };
    case "weapon":
      return {
        panel: "weapon-setting-panel",
        props: { initialItemId: id },
      };
    case "armor":
      return {
        panel: "armor-setting-panel",
        props: { initialItemId: id },
      };
    case "actor": {
      const field = String(entry.field || "");
      const panel =
        field === "hp" || field === "mp" || field === "tp"
          ? "health-setting-panel"
          : "stats-setting-panel";

      return {
        panel,
        props: { initialActorId: id, initialStat: field },
      };
    }
    case "global":
      return {
        panel: "global-variable-panel",
        props: {
          initialPath: Array.isArray(entry.path) ? [...entry.path] : [],
        },
      };
    case "system":
      return {
        panel: "game-system-panel",
        props: { initialField: entry.field || "" },
      };
    default:
      return null;
  }
}
