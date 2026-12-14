// 运行状态快照与对比。
//
// 快照只读：记录变量、开关、地图事件 / 独立开关、角色、战斗中的敌人、
// 队伍 / 系统统计、位置与交通工具、画面（天气 / 计时器 / 图片）、
// 插件数值与持有物品，之后和当前游戏或另一份快照比较。不会修改游戏，也不写入存档。
//
// 数据存到 cheat-settings/snapshots/，每份快照一个 JSON 文件，
// 最多保留 MAX_SNAPSHOTS 份；浏览器预览下退回 localStorage。
import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";
import { writeJsonAtomic } from "../AtomicFile.js";
import { t } from "../strings.js";

export type SnapshotActor = {
  name: string;
  nickname?: string;
  className?: string;
  classId: number;
  level: number;
  exp: number;
  hp: number;
  mp: number;
  tp: number;
  params: number[];
  buffs?: number[];
  skills: string[];
  states: string[];
  equips: string[];
  equipSlots?: string[];
  faceName?: string;
  faceIndex?: number;
  characterName?: string;
  characterIndex?: number;
  battlerName?: string;
  plugin?: Record<string, unknown>;
};

export type SnapshotSelfSwitch = {
  name: string;
  value: boolean;
};

export type SnapshotMapEvent = {
  name: string;
  page: number;
  x: number;
  y: number;
  direction: number;
  erased: boolean;
  image: string;
  through: boolean;
  transparent: boolean;
  opacity: number;
  plugin?: Record<string, unknown>;
};

export type SnapshotVehicle = {
  mapId: number;
  mapName: string;
  x: number;
  y: number;
};

export type SnapshotLocation = {
  player: {
    mapId: number;
    mapName: string;
    x: number;
    y: number;
    direction: number;
    vehicle: string;
  };
  vehicles: Record<string, SnapshotVehicle>;
};

export type SnapshotPicture = {
  name: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  blendMode: number;
  angle: number;
};

export type SnapshotScreen = {
  timer: { working: boolean; seconds: number | null };
  weather: { type: number; power: number };
  tone: number[];
  brightness: number;
  pictures: Record<string, SnapshotPicture>;
};

export type SnapshotSystem = {
  battleCount: number;
  winCount: number;
  escapeCount: number;
  saveCount: number;
  saveEnabled: boolean;
  menuEnabled: boolean;
  encounterEnabled: boolean;
  formationEnabled: boolean;
};

export type SnapshotBattle = {
  inBattle: boolean;
  troopId: number;
};

export type SnapshotEnemy = {
  name: string;
  enemyId: number;
  hp: number;
  mp: number;
  tp: number;
  params: number[];
  states: string[];
  buffs: number[];
  hidden: boolean;
  plugin?: Record<string, unknown>;
};

export type SnapshotPluginValue = {
  name: string;
  value: unknown;
};

export type Snapshot = {
  version: number;
  id: string;
  name: string;
  description: string;
  createdAt: number;
  mapId: number;
  mapName: string;
  playtime: number;
  steps: number;
  gold: number;
  currencyUnit?: string;
  variables: Record<string, { name: string; value: unknown }>;
  switches: Record<string, { name: string; value: boolean }>;
  actors: Record<string, SnapshotActor>;
  party: number[];
  items: Record<
    string,
    {
      kind: "item" | "weapon" | "armor";
      id: number;
      name: string;
      amount: number;
    }
  >;
  selfSwitches?: Record<string, SnapshotSelfSwitch>;
  mapEvents?: Record<string, SnapshotMapEvent>;
  location?: SnapshotLocation;
  screen?: SnapshotScreen;
  system?: SnapshotSystem;
  battle?: SnapshotBattle;
  enemies?: Record<string, SnapshotEnemy>;
  plugins?: Record<string, SnapshotPluginValue>;
};

export type DiffKind = "added" | "removed" | "changed";

export type DiffGroupKey =
  | "variables"
  | "switches"
  | "events"
  | "actors"
  | "enemies"
  | "party"
  | "location"
  | "screen"
  | "plugins"
  | "items";

export type DiffBreakdown = {
  added: number;
  removed: number;
  changed: number;
};

export type DiffRow = {
  key: string;
  label: string;
  before: string;
  after: string;
  kind: DiffKind;
};

export type SnapshotDiff = {
  variables: DiffRow[];
  switches: DiffRow[];
  events: DiffRow[];
  actors: DiffRow[];
  enemies: DiffRow[];
  party: DiffRow[];
  location: DiffRow[];
  screen: DiffRow[];
  plugins: DiffRow[];
  items: DiffRow[];
  omitted: Record<DiffGroupKey, number>;
  breakdown: DiffBreakdown;
  notes: string[];
  total: number;
};

const STORAGE_KEY = "data";
const MAX_SNAPSHOTS = 30;
const MAX_DIFF_ROWS = 200;
const LEGACY_VERSION = 1;
const VERSION = 2;

let browserStorage: KeyValueStorage | null = null;
let readFailed = false;

function getBrowserStorage(): KeyValueStorage {
  if (!browserStorage) {
    browserStorage = new KeyValueStorage(
      getCheatSettingsPath("snapshots-browser.json"),
    );
  }

  return browserStorage;
}

function canUseFileSystem(): boolean {
  try {
    return (
      typeof require === "function" &&
      typeof process === "object" &&
      !!process.versions &&
      !!process.versions.node
    );
  } catch (error: any) {
    return false;
  }
}

function getSnapshotDir(): string {
  return getCheatSettingsPath("snapshots");
}

function snapshotFileName(id: string): string {
  return `${String(id).replace(/[^a-zA-Z0-9._-]/g, "_")}.json`;
}

function isSnapshotFileName(name: string): boolean {
  return name.startsWith("snap-") && name.endsWith(".json");
}

function snapshotFilePath(id: string): string {
  const path = require("path");

  return path.join(getSnapshotDir(), snapshotFileName(id));
}

function cloneValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }

  try {
    if (typeof structuredClone === "function") {
      return structuredClone(value);
    }
  } catch (error: any) {
    // 含函数 / DOM 时退回 JSON
  }

  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error: any) {
    return String(value);
  }
}

function displayValue(value: unknown): string {
  if (value === undefined) {
    return "—";
  }

  if (value === null) {
    return "null";
  }

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch (error: any) {
      return String(value);
    }
  }

  return String(value);
}

function createId(): string {
  return `snap-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function listOf(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function readGlobal(name: string): any {
  try {
    return typeof globalThis !== "undefined"
      ? (globalThis as any)[name]
      : undefined;
  } catch (error: any) {
    return undefined;
  }
}

function toNumber(value: unknown): number {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

function readPosition(target: any): { x: number; y: number } {
  if (!target) {
    return { x: 0, y: 0 };
  }

  try {
    return {
      x:
        typeof target.x === "function"
          ? toNumber(target.x())
          : toNumber(target._x),
      y:
        typeof target.y === "function"
          ? toNumber(target.y())
          : toNumber(target._y),
    };
  } catch (error: any) {
    return { x: toNumber(target._x), y: toNumber(target._y) };
  }
}

function currentMapId(): number {
  const gameMap = readGlobal("$gameMap");

  try {
    return gameMap && typeof gameMap.mapId === "function"
      ? toNumber(gameMap.mapId())
      : toNumber(gameMap && gameMap._mapId);
  } catch (error: any) {
    return toNumber(gameMap && gameMap._mapId);
  }
}

function mapNameOf(mapId: number): string {
  const dataMapInfos = readGlobal("$dataMapInfos");

  return mapId > 0 && dataMapInfos && dataMapInfos[mapId]
    ? String(dataMapInfos[mapId].name || "")
    : "";
}

function formatSeconds(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  const total = Math.max(0, Math.floor(value));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function weatherText(type: number): string {
  const keys = ["none", "rain", "storm", "snow"];
  const key = keys[type];

  return key ? t(`snapshot.weather_${key}` as any) : String(type);
}

function vehicleText(type: string): string {
  if (!type) {
    return t("snapshot.vehicleWalk");
  }

  const key = `snapshot.vehicle_${type}` as any;
  const text = t(key);

  return text === key ? type : text;
}

function onOffText(value: unknown): string {
  return value ? t("snapshot.valueOn") : t("snapshot.valueOff");
}

function yesNoText(value: unknown): string {
  return value ? t("snapshot.valueYes") : t("snapshot.valueNo");
}

function goldText(snapshot: Snapshot): string {
  const unit = String(snapshot.currencyUnit || "");

  return unit ? `${snapshot.gold} ${unit}` : String(snapshot.gold);
}

export function isSnapshotAvailable(): boolean {
  return !!readGlobal("$gameParty") && !!readGlobal("$gameMap");
}

function collectVariables(): Snapshot["variables"] {
  const result: Snapshot["variables"] = {};
  const system = readGlobal("$dataSystem");
  const gameVariables = readGlobal("$gameVariables");
  const names = listOf(system && system.variables);

  for (let id = 1; id < names.length; id += 1) {
    const value = gameVariables
      ? typeof gameVariables.value === "function"
        ? gameVariables.value(id)
        : gameVariables._data && gameVariables._data[id]
      : undefined;

    result[String(id)] = {
      name: String(names[id] || ""),
      value: cloneValue(value),
    };
  }

  return result;
}

function collectSwitches(): Snapshot["switches"] {
  const result: Snapshot["switches"] = {};
  const system = readGlobal("$dataSystem");
  const gameSwitches = readGlobal("$gameSwitches");
  const names = listOf(system && system.switches);

  for (let id = 1; id < names.length; id += 1) {
    const value = gameSwitches
      ? typeof gameSwitches.value === "function"
        ? !!gameSwitches.value(id)
        : !!(gameSwitches._data && gameSwitches._data[id])
      : false;

    result[String(id)] = {
      name: String(names[id] || ""),
      value,
    };
  }

  return result;
}

function collectEquipSlots(actor: any, count: number): string[] {
  const system = readGlobal("$dataSystem");
  const types = listOf(system && system.equipTypes);
  let slots: any[] = [];

  try {
    slots =
      typeof actor.equipSlots === "function"
        ? actor.equipSlots()
        : listOf(actor._equipSlots);
  } catch (error: any) {
    slots = [];
  }

  const labels: string[] = [];

  for (let index = 0; index < count; index += 1) {
    const typeId = slots[index];
    labels.push(
      typeof typeId === "number"
        ? String(types[typeId] || `#${index + 1}`)
        : `#${index + 1}`,
    );
  }

  const counts = new Map<string, number>();

  for (const label of labels) {
    counts.set(label, (counts.get(label) || 0) + 1);
  }

  return labels.map((label, index) =>
    (counts.get(label) || 0) > 1 ? `${label} ${index + 1}` : label,
  );
}

function collectActors(): Snapshot["actors"] {
  const result: Snapshot["actors"] = {};
  const gameActors = readGlobal("$gameActors");
  const dataActors = readGlobal("$dataActors");
  const dataClasses = readGlobal("$dataClasses");
  const dataSkills = readGlobal("$dataSkills");
  const dataStates = readGlobal("$dataStates");
  const list = listOf(dataActors);

  for (let id = 1; id < list.length; id += 1) {
    if (!list[id]) {
      continue;
    }

    let actor: any = null;

    try {
      actor =
        gameActors && typeof gameActors.actor === "function"
          ? gameActors.actor(id)
          : gameActors && gameActors._data
            ? gameActors._data[id]
            : null;
    } catch (error: any) {
      actor = null;
    }

    if (!actor) {
      continue;
    }

    const classId = Number(actor._classId) || 0;
    const params: number[] = [];
    const buffs: number[] = [];

    for (let index = 0; index < 8; index += 1) {
      params.push(
        typeof actor.param === "function" ? Number(actor.param(index)) || 0 : 0,
      );
      buffs.push(
        Array.isArray(actor._buffs) ? Number(actor._buffs[index]) || 0 : 0,
      );
    }

    const skills = listOf(actor._skills)
      .map((skillId: number) =>
        String((dataSkills && dataSkills[skillId]?.name) || ""),
      )
      .filter(Boolean);
    const states = listOf(actor._states)
      .map((stateId: number) =>
        String((dataStates && dataStates[stateId]?.name) || ""),
      )
      .filter(Boolean);
    const equips =
      typeof actor.equips === "function"
        ? actor
            .equips()
            .map((item: any) => (item ? String(item.name || "") : ""))
        : [];
    const equipSlots = collectEquipSlots(actor, equips.length);

    result[String(id)] = {
      name: typeof actor.name === "function" ? String(actor.name()) : "",
      nickname: String(actor._nickname || ""),
      className: String(
        (dataClasses && dataClasses[classId]?.name) || actor._className || "",
      ),
      classId,
      level: Number(actor._level) || 0,
      exp: Number(actor._exp && actor._exp[classId]) || 0,
      hp: Number(actor._hp) || 0,
      mp: Number(actor._mp) || 0,
      tp: Number(actor._tp) || 0,
      params,
      buffs,
      skills,
      states,
      equips,
      equipSlots,
      faceName: String(actor._faceName || ""),
      faceIndex: toNumber(actor._faceIndex),
      characterName: String(actor._characterName || ""),
      characterIndex: toNumber(actor._characterIndex),
      battlerName: String(actor._battlerName || ""),
      plugin: collectPluginFields(actor, ACTOR_CORE_FIELDS),
    };
  }

  return result;
}

function collectItems(): Snapshot["items"] {
  const result: Snapshot["items"] = {};
  const party = readGlobal("$gameParty");
  const databases: Array<["item" | "weapon" | "armor", any]> = [
    ["item", readGlobal("$dataItems")],
    ["weapon", readGlobal("$dataWeapons")],
    ["armor", readGlobal("$dataArmors")],
  ];

  if (!party || typeof party.numItems !== "function") {
    return result;
  }

  for (const [kind, database] of databases) {
    for (const item of listOf(database)) {
      if (!item) {
        continue;
      }

      const id = Number(item.id) || 0;

      if (id <= 0) {
        continue;
      }

      let amount = 0;

      try {
        amount = Number(party.numItems(item)) || 0;
      } catch (error: any) {
        amount = 0;
      }

      if (amount > 0) {
        result[`${kind}:${id}`] = {
          kind,
          id,
          name: String(item.name || ""),
          amount,
        };
      }
    }
  }

  return result;
}

function collectSelfSwitches(
  mapId: number,
  mapData: any,
): Record<string, SnapshotSelfSwitch> {
  const result: Record<string, SnapshotSelfSwitch> = {};
  const gameSelfSwitches = readGlobal("$gameSelfSwitches");
  const data = gameSelfSwitches && gameSelfSwitches._data;

  if (!data || typeof data !== "object") {
    return result;
  }

  for (const key of Object.keys(data)) {
    if (data[key] !== true) {
      continue;
    }

    const [mapText, eventText, letter = ""] = String(key).split(",");
    const eventId = toNumber(eventText);
    const eventName =
      toNumber(mapText) === mapId
        ? String(
            (mapData && mapData.events && mapData.events[eventId]?.name) || "",
          )
        : "";

    result[key] = {
      name: eventName
        ? `${eventName} · ${letter}`
        : letter
          ? `#${eventId} · ${letter}`
          : String(key),
      value: true,
    };
  }

  return result;
}

function collectMapEvents(
  mapId: number,
  mapData: any,
): Record<string, SnapshotMapEvent> {
  const result: Record<string, SnapshotMapEvent> = {};

  if (mapId <= 0) {
    return result;
  }

  const gameMap = readGlobal("$gameMap");
  let events: any[] = [];

  try {
    events =
      gameMap && typeof gameMap.events === "function"
        ? gameMap.events()
        : (gameMap && gameMap._events) || [];
  } catch (error: any) {
    events = (gameMap && gameMap._events) || [];
  }

  for (const event of listOf(events)) {
    if (!event) {
      continue;
    }

    let eventId = 0;

    try {
      eventId =
        typeof event.eventId === "function"
          ? toNumber(event.eventId())
          : toNumber(event._eventId);
    } catch (error: any) {
      eventId = toNumber(event._eventId);
    }

    if (eventId <= 0) {
      continue;
    }

    const position = readPosition(event);
    const tileId = toNumber(event._tileId);
    const characterName = String(event._characterName || "");
    const image = characterName
      ? `${characterName} [${toNumber(event._characterIndex)}]`
      : tileId > 0
        ? `tile ${tileId}`
        : "";
    const pageIndex = toNumber(event._pageIndex);

    result[String(eventId)] = {
      name: String(
        (mapData && mapData.events && mapData.events[eventId]?.name) ||
          `#${eventId}`,
      ),
      page: pageIndex >= 0 ? pageIndex + 1 : 0,
      x: position.x,
      y: position.y,
      direction: toNumber(event._direction),
      erased: !!event._erased,
      image,
      through: !!event._through,
      transparent: !!event._transparent,
      opacity: toNumber(event._opacity),
      plugin: collectPluginFields(event, EVENT_CORE_FIELDS),
    };
  }

  return result;
}

function collectLocation(mapId: number, mapName: string): SnapshotLocation {
  const player = readGlobal("$gamePlayer");
  const gameMap = readGlobal("$gameMap");
  const position = readPosition(player);
  const location: SnapshotLocation = {
    player: {
      mapId,
      mapName,
      x: position.x,
      y: position.y,
      direction: toNumber(player && player._direction),
      vehicle: String((player && player._vehicleType) || ""),
    },
    vehicles: {},
  };

  for (const vehicle of listOf(gameMap && gameMap._vehicles)) {
    const type = String((vehicle && vehicle._type) || "");

    if (!type) {
      continue;
    }

    const vehicleMapId = toNumber(vehicle._mapId);
    const vehiclePosition = readPosition(vehicle);

    location.vehicles[type] = {
      mapId: vehicleMapId,
      mapName: mapNameOf(vehicleMapId),
      x: vehiclePosition.x,
      y: vehiclePosition.y,
    };
  }

  return location;
}

function collectScreen(): SnapshotScreen {
  const screen = readGlobal("$gameScreen");
  const timer = readGlobal("$gameTimer");
  const frames = timer && timer._frames;
  const pictures: Record<string, SnapshotPicture> = {};

  listOf(screen && screen._pictures).forEach((picture: any, index: number) => {
    if (!picture || !String(picture._name || "")) {
      return;
    }

    pictures[String(index)] = {
      name: String(picture._name || ""),
      x: toNumber(picture._x),
      y: toNumber(picture._y),
      scaleX: toNumber(picture._scaleX),
      scaleY: toNumber(picture._scaleY),
      opacity: toNumber(picture._opacity),
      blendMode: toNumber(picture._blendMode),
      angle: toNumber(picture._angle),
    };
  });

  return {
    timer: {
      working: !!(timer && timer._working),
      seconds: typeof frames === "number" ? Math.floor(frames / 60) : null,
    },
    weather: {
      type: toNumber(screen && screen._weatherType),
      power: toNumber(
        screen && screen._weatherPowerTarget !== undefined
          ? screen._weatherPowerTarget
          : screen && screen._weatherPower,
      ),
    },
    tone: listOf(screen && screen._tone).map(toNumber),
    brightness: toNumber(screen && screen._brightness),
    pictures,
  };
}

function collectSystem(): SnapshotSystem {
  const system = readGlobal("$gameSystem");

  return {
    battleCount: toNumber(system && system._battleCount),
    winCount: toNumber(system && system._winCount),
    escapeCount: toNumber(system && system._escapeCount),
    saveCount: toNumber(system && system._saveCount),
    saveEnabled: !!(system && system._saveEnabled),
    menuEnabled: !!(system && system._menuEnabled),
    encounterEnabled: !!(system && system._encounterEnabled),
    formationEnabled: !!(system && system._formationEnabled),
  };
}

function readBattlerStat(target: any, name: string, fallback: string): number {
  try {
    const value = target ? target[name] : undefined;

    if (typeof value === "function") {
      return toNumber(value.call(target));
    }

    if (value !== undefined) {
      return toNumber(value);
    }

    return toNumber(target && target[fallback]);
  } catch (error: any) {
    return toNumber(target && target[fallback]);
  }
}

function collectBattle(): {
  battle: SnapshotBattle;
  enemies: Record<string, SnapshotEnemy>;
} {
  const party = readGlobal("$gameParty");
  const troop = readGlobal("$gameTroop");
  let inBattle = false;

  try {
    inBattle = !!(party && typeof party.inBattle === "function"
      ? party.inBattle()
      : troop && troop._inBattle);
  } catch (error: any) {
    inBattle = false;
  }

  if (!inBattle) {
    return { battle: { inBattle: false, troopId: 0 }, enemies: {} };
  }

  const dataEnemies = readGlobal("$dataEnemies");
  const dataStates = readGlobal("$dataStates");
  const enemies: Record<string, SnapshotEnemy> = {};
  let members: any[] = [];

  try {
    members =
      troop && typeof troop.members === "function"
        ? troop.members()
        : (troop && troop._enemies) || [];
  } catch (error: any) {
    members = (troop && troop._enemies) || [];
  }

  listOf(members).forEach((enemy: any, index: number) => {
    if (!enemy) {
      return;
    }

    const enemyId = toNumber(
      typeof enemy.enemyId === "function" ? enemy.enemyId() : enemy._enemyId,
    );
    const enemyData = enemyId > 0 && dataEnemies ? dataEnemies[enemyId] : null;
    const params: number[] = [];
    const buffs: number[] = [];

    for (let paramIndex = 0; paramIndex < 8; paramIndex += 1) {
      try {
        params.push(
          typeof enemy.param === "function"
            ? toNumber(enemy.param(paramIndex))
            : 0,
        );
      } catch (error: any) {
        params.push(0);
      }

      buffs.push(
        Array.isArray(enemy._buffs) ? toNumber(enemy._buffs[paramIndex]) : 0,
      );
    }

    const states = listOf(enemy._states)
      .map((stateId: number) =>
        String((dataStates && dataStates[stateId]?.name) || ""),
      )
      .filter(Boolean);

    enemies[String(index)] = {
      name: String((enemyData && enemyData.name) || `#${enemyId}`),
      enemyId,
      hp: readBattlerStat(enemy, "hp", "_hp"),
      mp: readBattlerStat(enemy, "mp", "_mp"),
      tp: readBattlerStat(enemy, "tp", "_tp"),
      params,
      states,
      buffs,
      hidden: !!enemy._hidden,
      plugin: collectPluginFields(enemy, ENEMY_CORE_FIELDS),
    };
  });

  return {
    battle: { inBattle: true, troopId: toNumber(troop && troop._troopId) },
    enemies,
  };
}

const PLUGIN_GLOBALS = [
  "$gameSystem",
  "$gameScreen",
  "$gameTimer",
  "$gameParty",
  "$gameMap",
  "$gamePlayer",
  "$gameSwitches",
  "$gameVariables",
  "$gameSelfSwitches",
  "$gameActors",
];

const PLUGIN_CORE_FIELDS: Record<string, string[]> = {
  $gameSystem: [
    "_battleBgm",
    "_battleCount",
    "_bgmOnSave",
    "_bgsOnSave",
    "_defeatMe",
    "_encounterEnabled",
    "_escapeCount",
    "_formationEnabled",
    "_frames",
    "_framesOnSave",
    "_menuEnabled",
    "_saveCount",
    "_saveEnabled",
    "_savedBgm",
    "_savefileId",
    "_steps",
    "_versionId",
    "_victoryMe",
    "_walkingBgm",
    "_winCount",
    "_windowTone",
  ],
  $gameScreen: [
    "_brightness",
    "_fadeInDuration",
    "_fadeOutDuration",
    "_flashColor",
    "_flashDuration",
    "_pictures",
    "_shake",
    "_shakeDirection",
    "_shakeDuration",
    "_shakePower",
    "_shakeSpeed",
    "_tone",
    "_toneDuration",
    "_toneTarget",
    "_weatherDuration",
    "_weatherPower",
    "_weatherPowerTarget",
    "_weatherType",
    "_zoomDuration",
    "_zoomScale",
    "_zoomScaleTarget",
    "_zoomX",
    "_zoomY",
  ],
  $gameTimer: ["_frames", "_working"],
  $gameParty: [
    "_inBattle",
    "_actors",
    "_armors",
    "_gold",
    "_items",
    "_lastItem",
    "_menuActorId",
    "_steps",
    "_targetActorId",
    "_weapons",
  ],
  $gameMap: [
    "_battleback1Name",
    "_battleback2Name",
    "_commonEvents",
    "_displayX",
    "_displayY",
    "_events",
    "_interpreter",
    "_mapId",
    "_nameDisplay",
    "_needsRefresh",
    "_parallaxLoopX",
    "_parallaxLoopY",
    "_parallaxName",
    "_parallaxSx",
    "_parallaxSy",
    "_parallaxX",
    "_parallaxY",
    "_parallaxZero",
    "_scrollDirection",
    "_scrollRest",
    "_scrollSpeed",
    "_tileEvents",
    "_tilesetId",
    "_vehicles",
    "tileEvents",
  ],
  $gamePlayer: [
    "_animationCount",
    "_animationId",
    "_animationPlaying",
    "_balloonId",
    "_balloonPlaying",
    "_blendMode",
    "_bushDepth",
    "_characterIndex",
    "_characterName",
    "_dashing",
    "_direction",
    "_directionFix",
    "_encounterCount",
    "_fadeType",
    "_followers",
    "_isObjectCharacter",
    "_jumpCount",
    "_jumpPeak",
    "_mapId",
    "_moveFrequency",
    "_moveRoute",
    "_moveRouteForcing",
    "_moveRouteIndex",
    "_moveSpeed",
    "_movementSuccess",
    "_needsMapReload",
    "_newDirection",
    "_newMapId",
    "_newX",
    "_newY",
    "_opacity",
    "_originalMoveRoute",
    "_originalMoveRouteIndex",
    "_pattern",
    "_priorityType",
    "_realX",
    "_realY",
    "_stepAnime",
    "_stopCount",
    "_through",
    "_tileId",
    "_transferring",
    "_transparent",
    "_vehicleGettingOff",
    "_vehicleGettingOn",
    "_vehicleType",
    "_waitCount",
    "_walkAnime",
    "_x",
    "_y",
  ],
  $gameSwitches: ["_data"],
  $gameVariables: ["_data"],
  $gameSelfSwitches: ["_data"],
  $gameActors: ["_data"],
};

const STANDARD_GLOBALS = new Set([
  ...PLUGIN_GLOBALS,
  "$gameTemp",
  "$gameMessage",
  "$gameTroop",
]);

function readablePluginValue(value: unknown): {
  ok: boolean;
  value?: unknown;
} {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return { ok: true, value };
  }

  if (typeof value !== "object") {
    return { ok: false };
  }

  try {
    const json = JSON.stringify(value);

    if (!json || json.length > 2000) {
      return { ok: false };
    }

    return { ok: true, value: JSON.parse(json) };
  } catch (error: any) {
    return { ok: false };
  }
}

const BATTLER_CORE_FIELDS = [
  "_buffTurns",
  "_buffs",
  "_hidden",
  "_hp",
  "_mp",
  "_paramPlus",
  "_stateTurns",
  "_states",
  "_tp",
  "hp",
  "mp",
  "tp",
  "_actionState",
  "_actions",
  "_animations",
  "_damagePopup",
  "_effectType",
  "_lastTargetIndex",
  "_motionRefresh",
  "_motionType",
  "_result",
  "_selected",
  "_speed",
  "_tpbCastTime",
  "_tpbChargeTime",
  "_tpbIdleTime",
  "_tpbState",
  "_tpbTurnCount",
  "_tpbTurnEnd",
  "_weaponImageId",
];

const ACTOR_CORE_FIELDS = new Set([
  ...BATTLER_CORE_FIELDS,
  "_actionInputIndex",
  "_actorId",
  "_battlerName",
  "_characterIndex",
  "_characterName",
  "_classId",
  "_equipSlots",
  "_equips",
  "_exp",
  "_faceIndex",
  "_faceName",
  "_lastBattleSkill",
  "_lastCommandSymbol",
  "_lastMenuSkill",
  "_level",
  "_name",
  "_nickname",
  "_profile",
  "_skills",
  "_stateSteps",
]);

const EVENT_CORE_FIELDS = new Set([
  "_animationCount",
  "_animationId",
  "_animationPlaying",
  "_balloonId",
  "_balloonPlaying",
  "_blendMode",
  "_bushDepth",
  "_characterIndex",
  "_characterName",
  "_direction",
  "_directionFix",
  "_isObjectCharacter",
  "_jumpCount",
  "_jumpPeak",
  "_moveFrequency",
  "_moveSpeed",
  "_movementSuccess",
  "_opacity",
  "_pattern",
  "_priorityType",
  "_realX",
  "_realY",
  "_stepAnime",
  "_stopCount",
  "_through",
  "_tileId",
  "_transparent",
  "_walkAnime",
  "_x",
  "_y",
  "_moveRoute",
  "_moveRouteForcing",
  "_moveRouteIndex",
  "_originalMoveRoute",
  "_originalMoveRouteIndex",
  "_waitCount",
  "_erased",
  "_eventId",
  "_interpreter",
  "_locked",
  "_mapId",
  "_moveType",
  "_originalDirection",
  "_originalPattern",
  "_pageIndex",
  "_prelockDirection",
  "_starting",
  "_trigger",
]);

const ENEMY_CORE_FIELDS = new Set([
  ...BATTLER_CORE_FIELDS,
  "_enemyId",
  "_letter",
  "_plural",
  "_screenX",
  "_screenY",
]);

function collectPluginFields(
  target: any,
  core: Set<string>,
): Record<string, unknown> | undefined {
  if (!target || typeof target !== "object") {
    return undefined;
  }

  const result: Record<string, unknown> = {};

  for (const key of Object.keys(target)) {
    if (key === "@" || key === "@c" || key === "@a" || core.has(key)) {
      continue;
    }

    const value = target[key];

    if (typeof value === "function") {
      continue;
    }

    const readable = readablePluginValue(value);

    if (readable.ok) {
      result[key] = readable.value;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

function collectPluginValues(): Record<string, SnapshotPluginValue> {
  const result: Record<string, SnapshotPluginValue> = {};
  const add = (key: string, value: unknown) => {
    const readable = readablePluginValue(value);

    if (readable.ok) {
      result[key] = { name: key, value: readable.value };
    }
  };

  for (const globalName of PLUGIN_GLOBALS) {
    const target = readGlobal(globalName);

    if (!target || typeof target !== "object") {
      continue;
    }

    const core = new Set(PLUGIN_CORE_FIELDS[globalName] || []);

    for (const key of Object.keys(target)) {
      if (key === "@" || key === "@c" || key === "@a" || core.has(key)) {
        continue;
      }

      const value = (target as any)[key];

      if (typeof value !== "function") {
        add(`${globalName}.${key}`, value);
      }
    }
  }

  try {
    for (const globalName of Object.keys(globalThis)) {
      if (!globalName.startsWith("$game") || STANDARD_GLOBALS.has(globalName)) {
        continue;
      }

      const value = readGlobal(globalName);

      if (typeof value !== "function") {
        add(globalName, value);
      }
    }
  } catch (error: any) {
    // 某些宿主环境不允许枚举 globalThis
  }

  return result;
}

export function buildSnapshot(name = ""): Snapshot {
  const gameSystem = readGlobal("$gameSystem");
  const dataSystem = readGlobal("$dataSystem");
  const party = readGlobal("$gameParty");
  const mapId = currentMapId();
  const mapName = mapNameOf(mapId);
  const mapData = readGlobal("$dataMap");
  const frames = Number(gameSystem && gameSystem._frames) || 0;
  const battle = collectBattle();

  return {
    version: VERSION,
    id: createId(),
    name: String(name || "").trim() || t("snapshot.defaultName"),
    description: "",
    createdAt: Date.now(),
    mapId,
    mapName,
    playtime: Math.floor(frames / 60),
    steps: toNumber(
      (party && party._steps) !== undefined
        ? party._steps
        : gameSystem && gameSystem._steps,
    ),
    gold: Number(party && party._gold) || 0,
    currencyUnit: String((dataSystem && dataSystem.currencyUnit) || ""),
    variables: collectVariables(),
    switches: collectSwitches(),
    actors: collectActors(),
    party:
      party && typeof party._actors === "function"
        ? party._actors().map((actor: any) => Number(actor._actorId) || 0)
        : party && Array.isArray(party._actors)
          ? party._actors.slice()
          : [],
    items: collectItems(),
    selfSwitches: collectSelfSwitches(mapId, mapData),
    mapEvents: collectMapEvents(mapId, mapData),
    location: collectLocation(mapId, mapName),
    screen: collectScreen(),
    system: collectSystem(),
    battle: battle.battle,
    enemies: battle.enemies,
    plugins: collectPluginValues(),
  };
}

function recordOrUndefined(value: unknown): Record<string, any> | undefined {
  return value && typeof value === "object"
    ? (value as Record<string, any>)
    : undefined;
}

function normalizeSnapshot(raw: unknown): Snapshot | null {
  const value = raw as any;

  if (!value || typeof value !== "object") {
    return null;
  }

  const version = Number(value.version);

  if (version !== LEGACY_VERSION && version !== VERSION) {
    return null;
  }

  if (typeof value.id !== "string" || !value.id) {
    return null;
  }

  const snapshot: Snapshot = {
    version,
    id: value.id,
    name: String(value.name || t("snapshot.defaultName")),
    description: String(value.description || ""),
    createdAt: Number(value.createdAt) || 0,
    mapId: Number(value.mapId) || 0,
    mapName: String(value.mapName || ""),
    playtime: Number(value.playtime) || 0,
    steps: Number(value.steps) || 0,
    gold: Number(value.gold) || 0,
    currencyUnit: String(value.currencyUnit || ""),
    variables:
      value.variables && typeof value.variables === "object"
        ? value.variables
        : {},
    switches:
      value.switches && typeof value.switches === "object"
        ? value.switches
        : {},
    actors:
      value.actors && typeof value.actors === "object" ? value.actors : {},
    party: Array.isArray(value.party) ? value.party : [],
    items: value.items && typeof value.items === "object" ? value.items : {},
  };

  if (version >= 2) {
    snapshot.selfSwitches = (recordOrUndefined(value.selfSwitches) ||
      {}) as Snapshot["selfSwitches"];
    snapshot.mapEvents = (recordOrUndefined(value.mapEvents) ||
      {}) as Snapshot["mapEvents"];
    snapshot.location = recordOrUndefined(
      value.location,
    ) as Snapshot["location"];
    snapshot.screen = recordOrUndefined(value.screen) as Snapshot["screen"];
    snapshot.system = recordOrUndefined(value.system) as Snapshot["system"];
    snapshot.battle = recordOrUndefined(value.battle) as Snapshot["battle"];
    snapshot.enemies = recordOrUndefined(value.enemies) as Snapshot["enemies"];
    snapshot.plugins = (recordOrUndefined(value.plugins) ||
      {}) as Snapshot["plugins"];
  }

  return snapshot;
}

function readSnapshotsFromBrowser(): Snapshot[] {
  try {
    const raw = getBrowserStorage().getItem(STORAGE_KEY);

    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      readFailed = true;
      return [];
    }

    return parsed
      .map(normalizeSnapshot)
      .filter((snapshot): snapshot is Snapshot => !!snapshot)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error: any) {
    readFailed = true;
    console.warn("[cheat plugin] 读取快照失败", error);
    return [];
  }
}

function readSnapshotsFromFiles(): Snapshot[] {
  const fs = require("fs");
  const path = require("path");
  const dir = getSnapshotDir();
  let names: string[];

  try {
    names = fs.readdirSync(dir);
  } catch (error: any) {
    if (!error || error.code !== "ENOENT") {
      readFailed = true;
      console.warn("[cheat plugin] 读取快照目录失败", error);
    }

    return [];
  }

  const snapshots: Snapshot[] = [];
  let failed = false;

  for (const name of names) {
    if (!isSnapshotFileName(name)) {
      continue;
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, name), "utf-8"));
      const snapshot = normalizeSnapshot(parsed);

      if (snapshot) {
        snapshots.push(snapshot);
      } else {
        failed = true;
      }
    } catch (error: any) {
      failed = true;
      console.warn("[cheat plugin] 读取快照文件失败", name, error);
    }
  }

  if (failed) {
    readFailed = true;
  }

  return snapshots.sort((a, b) => b.createdAt - a.createdAt);
}

export function didSnapshotReadFail(): boolean {
  return readFailed;
}

export function readSnapshots(): Snapshot[] {
  readFailed = false;

  return canUseFileSystem()
    ? readSnapshotsFromFiles()
    : readSnapshotsFromBrowser();
}

function writeSnapshotsToBrowser(list: Snapshot[]): void {
  try {
    getBrowserStorage().setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (error: any) {
    console.warn("[cheat plugin] 写入快照失败", error);
  }
}

function writeSnapshotsToFiles(list: Snapshot[]): void {
  const fs = require("fs");
  const path = require("path");
  const dir = getSnapshotDir();
  const keep = new Set(list.map((snapshot) => snapshotFileName(snapshot.id)));

  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch (error: any) {
    console.warn("[cheat plugin] 创建快照目录失败", error);
    return;
  }

  try {
    for (const name of fs.readdirSync(dir)) {
      if (!isSnapshotFileName(name) || keep.has(name)) {
        continue;
      }

      try {
        fs.unlinkSync(path.join(dir, name));
      } catch (error: any) {
        console.warn("[cheat plugin] 删除旧快照文件失败", name, error);
      }
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 清理旧快照失败", error);
  }

  for (const snapshot of list) {
    try {
      writeJsonAtomic(snapshotFilePath(snapshot.id), snapshot);
    } catch (error: any) {
      console.warn("[cheat plugin] 写入快照失败", error);
    }
  }
}

export function writeSnapshots(snapshots: Snapshot[]): Snapshot[] {
  const list = Array.isArray(snapshots)
    ? snapshots.slice(0, MAX_SNAPSHOTS)
    : [];

  if (canUseFileSystem()) {
    writeSnapshotsToFiles(list);
  } else {
    writeSnapshotsToBrowser(list);
  }

  return list;
}

export function saveSnapshot(snapshot: Snapshot): Snapshot[] {
  const list = readSnapshots().filter((item) => item.id !== snapshot.id);

  list.unshift(snapshot);

  return writeSnapshots(list);
}

export function updateSnapshotSummary(
  id: string,
  patch: { name?: string; description?: string },
): Snapshot[] {
  const list = readSnapshots();
  const index = list.findIndex((item) => item.id === id);

  if (index < 0) {
    return list;
  }

  const current = list[index];

  if (!current) {
    return list;
  }

  list[index] = {
    ...current,
    name:
      patch.name !== undefined
        ? String(patch.name).trim() || t("snapshot.defaultName")
        : current.name,
    description:
      patch.description !== undefined
        ? String(patch.description).trim()
        : current.description,
  };

  return writeSnapshots(list);
}

export function deleteSnapshot(id: string): Snapshot[] {
  return writeSnapshots(readSnapshots().filter((item) => item.id !== id));
}

function sameValue(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch (error: any) {
    return Object.is(a, b);
  }
}

function pushRow(
  rows: DiffRow[],
  key: string,
  label: string,
  before: string,
  after: string,
  kind?: DiffKind,
) {
  if (before === after && kind !== "added" && kind !== "removed") {
    return;
  }

  rows.push({
    key,
    label,
    before,
    after,
    kind:
      kind || (before === "" ? "added" : after === "" ? "removed" : "changed"),
  });
}

function diffNamedValues(
  before: Record<string, { name: string; value: unknown }>,
  after: Record<string, { name: string; value: unknown }>,
  format: (value: unknown) => string = displayValue,
): DiffRow[] {
  const rows: DiffRow[] = [];
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const id of ids) {
    const left = before[id];
    const right = after[id];
    const name = String(right?.name || left?.name || `#${id}`);
    const label = `#${id} ${name}`.trim();
    const beforeValue = left ? format(left.value) : "—";
    const afterValue = right ? format(right.value) : "—";

    if (!left) {
      pushRow(rows, id, label, "—", afterValue, "added");
    } else if (!right) {
      pushRow(rows, id, label, beforeValue, "—", "removed");
    } else if (!sameValue(left.value, right.value)) {
      pushRow(rows, id, label, beforeValue, afterValue, "changed");
    }
  }

  return rows;
}

function diffLabeledValues(
  before: Record<string, { name?: string; value: unknown }> | undefined,
  after: Record<string, { name?: string; value: unknown }> | undefined,
  format: (value: unknown) => string = displayValue,
): DiffRow[] {
  if (!before || !after) {
    return [];
  }

  const rows: DiffRow[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const key of keys) {
    const left = before[key];
    const right = after[key];
    const label = String(right?.name || left?.name || key);
    const beforeValue = left ? format(left.value) : "—";
    const afterValue = right ? format(right.value) : "—";

    if (!left) {
      pushRow(rows, key, label, "—", afterValue, "added");
    } else if (!right) {
      pushRow(rows, key, label, beforeValue, "—", "removed");
    } else if (!sameValue(left.value, right.value)) {
      pushRow(rows, key, label, beforeValue, afterValue, "changed");
    }
  }

  return rows;
}

function diffPluginFields(
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown> | undefined,
  keyPrefix: string,
  labelPrefix: string,
): DiffRow[] {
  if (!before && !after) {
    return [];
  }

  const left = before || {};
  const right = after || {};
  const rows: DiffRow[] = [];
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);

  for (const key of keys) {
    const hasLeft = Object.prototype.hasOwnProperty.call(left, key);
    const hasRight = Object.prototype.hasOwnProperty.call(right, key);
    const label = `${labelPrefix} · ${key}`;
    const keyPath = `${keyPrefix}:plugin:${key}`;

    if (!hasLeft) {
      pushRow(rows, keyPath, label, "—", displayValue(right[key]), "added");
    } else if (!hasRight) {
      pushRow(rows, keyPath, label, displayValue(left[key]), "—", "removed");
    } else if (!sameValue(left[key], right[key])) {
      pushRow(
        rows,
        keyPath,
        label,
        displayValue(left[key]),
        displayValue(right[key]),
        "changed",
      );
    }
  }

  return rows;
}

function equipText(actor: SnapshotActor | undefined): string | undefined {
  if (!actor || !Array.isArray(actor.equips)) {
    return undefined;
  }

  if (actor.equips.length === 0) {
    return undefined;
  }

  if (
    !Array.isArray(actor.equipSlots) ||
    actor.equipSlots.length !== actor.equips.length
  ) {
    return actor.equips.join(", ");
  }

  return actor.equips
    .map(
      (name, index) =>
        `${actor.equipSlots?.[index] || `#${index + 1}`}: ${name || "—"}`,
    )
    .join(", ");
}

function actorFieldRows(
  before: SnapshotActor | undefined,
  after: SnapshotActor | undefined,
): Array<{ key: string; labelKey: string; before: string; after: string }> {
  const rows: Array<{
    key: string;
    labelKey: string;
    before: string;
    after: string;
  }> = [];
  const push = (
    key: string,
    labelKey: string,
    left: unknown,
    right: unknown,
  ) => {
    const beforeText = left === undefined ? "—" : displayValue(left);
    const afterText = right === undefined ? "—" : displayValue(right);

    if (beforeText !== afterText) {
      rows.push({ key, labelKey, before: beforeText, after: afterText });
    }
  };

  push(
    "class",
    "snapshot.fieldClass",
    before?.className || before?.classId,
    after?.className || after?.classId,
  );
  push("nickname", "snapshot.fieldNickname", before?.nickname, after?.nickname);
  push("level", "snapshot.fieldLevel", before?.level, after?.level);
  push("exp", "snapshot.fieldExp", before?.exp, after?.exp);
  push("hp", "snapshot.fieldHp", before?.hp, after?.hp);
  push("mp", "snapshot.fieldMp", before?.mp, after?.mp);
  push("tp", "snapshot.fieldTp", before?.tp, after?.tp);
  push(
    "params",
    "snapshot.fieldParams",
    Array.isArray(before?.params) ? before?.params.join(", ") : undefined,
    Array.isArray(after?.params) ? after?.params.join(", ") : undefined,
  );
  push(
    "buffs",
    "snapshot.fieldBuffs",
    Array.isArray(before?.buffs) ? before?.buffs.join(", ") : undefined,
    Array.isArray(after?.buffs) ? after?.buffs.join(", ") : undefined,
  );
  push(
    "skills",
    "snapshot.fieldSkills",
    Array.isArray(before?.skills) ? before?.skills.join(", ") : undefined,
    Array.isArray(after?.skills) ? after?.skills.join(", ") : undefined,
  );
  push(
    "states",
    "snapshot.fieldStates",
    Array.isArray(before?.states) ? before?.states.join(", ") : undefined,
    Array.isArray(after?.states) ? after?.states.join(", ") : undefined,
  );
  push("equips", "snapshot.fieldEquips", equipText(before), equipText(after));
  push(
    "face",
    "snapshot.fieldFaceName",
    before?.faceName
      ? `${before.faceName} [${before.faceIndex || 0}]`
      : undefined,
    after?.faceName ? `${after.faceName} [${after.faceIndex || 0}]` : undefined,
  );
  push(
    "character",
    "snapshot.fieldCharacterName",
    before?.characterName
      ? `${before.characterName} [${before.characterIndex || 0}]`
      : undefined,
    after?.characterName
      ? `${after.characterName} [${after.characterIndex || 0}]`
      : undefined,
  );
  push(
    "battler",
    "snapshot.fieldBattlerName",
    before?.battlerName,
    after?.battlerName,
  );

  return rows;
}

function diffActors(
  before: Snapshot["actors"],
  after: Snapshot["actors"],
): DiffRow[] {
  const rows: DiffRow[] = [];
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const id of ids) {
    const left = before[id];
    const right = after[id];
    const name = String(right?.name || left?.name || `#${id}`);

    if (!left || !right) {
      rows.push({
        key: `actor:${id}`,
        label: name,
        before: left ? t("snapshot.present") : t("snapshot.missing"),
        after: right ? t("snapshot.present") : t("snapshot.missing"),
        kind: left ? "removed" : "added",
      });
      continue;
    }

    for (const field of actorFieldRows(left, right)) {
      rows.push({
        key: `actor:${id}:${field.key}`,
        label: `${name} · ${t(field.labelKey as any)}`,
        before: field.before,
        after: field.after,
        kind: "changed",
      });
    }

    rows.push(
      ...diffPluginFields(left.plugin, right.plugin, `actor:${id}`, name),
    );
  }

  return rows;
}

function diffEvents(before: Snapshot, after: Snapshot): DiffRow[] {
  const rows = diffLabeledValues(
    before.selfSwitches,
    after.selfSwitches,
    onOffText,
  );

  if (before.mapId !== after.mapId) {
    return rows;
  }

  if (!before.mapEvents || !after.mapEvents) {
    return rows;
  }

  const ids = new Set([
    ...Object.keys(before.mapEvents),
    ...Object.keys(after.mapEvents),
  ]);
  const fields: Array<{
    key: string;
    labelKey: string;
    read: (event: SnapshotMapEvent) => unknown;
    format?: (value: unknown) => string;
  }> = [
    {
      key: "page",
      labelKey: "snapshot.fieldPage",
      read: (event) => event.page,
    },
    {
      key: "position",
      labelKey: "snapshot.fieldPosition",
      read: (event) => `${event.x}, ${event.y}`,
    },
    {
      key: "direction",
      labelKey: "snapshot.fieldDirection",
      read: (event) => event.direction,
    },
    {
      key: "erased",
      labelKey: "snapshot.fieldErased",
      read: (event) => event.erased,
      format: yesNoText,
    },
    {
      key: "image",
      labelKey: "snapshot.fieldImage",
      read: (event) => event.image,
    },
    {
      key: "through",
      labelKey: "snapshot.fieldThrough",
      read: (event) => event.through,
      format: yesNoText,
    },
    {
      key: "transparent",
      labelKey: "snapshot.fieldTransparent",
      read: (event) => event.transparent,
      format: yesNoText,
    },
    {
      key: "opacity",
      labelKey: "snapshot.fieldOpacity",
      read: (event) => event.opacity,
    },
  ];

  for (const id of ids) {
    const left = before.mapEvents[id];
    const right = after.mapEvents[id];
    const name = String(right?.name || left?.name || `#${id}`);

    if (!left || !right) {
      rows.push({
        key: `event:${id}`,
        label: name,
        before: left ? t("snapshot.present") : t("snapshot.missing"),
        after: right ? t("snapshot.present") : t("snapshot.missing"),
        kind: left ? "removed" : "added",
      });
      continue;
    }

    for (const field of fields) {
      const format = field.format || displayValue;

      pushRow(
        rows,
        `event:${id}:${field.key}`,
        `${name} · ${t(field.labelKey as any)}`,
        format(field.read(left)),
        format(field.read(right)),
        "changed",
      );
    }

    rows.push(
      ...diffPluginFields(left.plugin, right.plugin, `event:${id}`, name),
    );
  }

  return rows;
}

function mapLabel(mapName: string, mapId: number): string {
  return mapName || `#${mapId}`;
}

function diffLocation(before: Snapshot, after: Snapshot): DiffRow[] {
  if (!before.location || !after.location) {
    return [];
  }

  const rows: DiffRow[] = [];
  const left = before.location;
  const right = after.location;

  pushRow(
    rows,
    "location:map",
    `${t("snapshot.fieldPlayer")} · ${t("snapshot.map")}`,
    mapLabel(left.player.mapName, left.player.mapId),
    mapLabel(right.player.mapName, right.player.mapId),
  );
  pushRow(
    rows,
    "location:position",
    `${t("snapshot.fieldPlayer")} · ${t("snapshot.fieldPosition")}`,
    `${left.player.x}, ${left.player.y}`,
    `${right.player.x}, ${right.player.y}`,
  );
  pushRow(
    rows,
    "location:direction",
    `${t("snapshot.fieldPlayer")} · ${t("snapshot.fieldDirection")}`,
    String(left.player.direction),
    String(right.player.direction),
  );
  pushRow(
    rows,
    "location:vehicle",
    `${t("snapshot.fieldPlayer")} · ${t("snapshot.fieldVehicle")}`,
    vehicleText(left.player.vehicle),
    vehicleText(right.player.vehicle),
  );

  const types = new Set([
    ...Object.keys(left.vehicles),
    ...Object.keys(right.vehicles),
  ]);

  for (const type of types) {
    const beforeVehicle = left.vehicles[type];
    const afterVehicle = right.vehicles[type];
    const label = vehicleText(type);

    if (!beforeVehicle || !afterVehicle) {
      rows.push({
        key: `location:vehicle:${type}`,
        label,
        before: beforeVehicle ? t("snapshot.present") : t("snapshot.missing"),
        after: afterVehicle ? t("snapshot.present") : t("snapshot.missing"),
        kind: beforeVehicle ? "removed" : "added",
      });
      continue;
    }

    pushRow(
      rows,
      `location:vehicle:${type}:map`,
      `${label} · ${t("snapshot.map")}`,
      mapLabel(beforeVehicle.mapName, beforeVehicle.mapId),
      mapLabel(afterVehicle.mapName, afterVehicle.mapId),
    );
    pushRow(
      rows,
      `location:vehicle:${type}:position`,
      `${label} · ${t("snapshot.fieldPosition")}`,
      `${beforeVehicle.x}, ${beforeVehicle.y}`,
      `${afterVehicle.x}, ${afterVehicle.y}`,
    );
  }

  return rows;
}

function diffScreen(before: Snapshot, after: Snapshot): DiffRow[] {
  if (!before.screen || !after.screen) {
    return [];
  }

  const rows: DiffRow[] = [];
  const left = before.screen;
  const right = after.screen;
  const timer = t("snapshot.fieldTimer");

  pushRow(
    rows,
    "screen:timer:working",
    `${timer} · ${t("snapshot.fieldWorking")}`,
    onOffText(left.timer.working),
    onOffText(right.timer.working),
    "changed",
  );
  pushRow(
    rows,
    "screen:timer:seconds",
    `${timer} · ${t("snapshot.fieldSeconds")}`,
    formatSeconds(left.timer.seconds),
    formatSeconds(right.timer.seconds),
    "changed",
  );

  const weather = t("snapshot.fieldWeather");

  pushRow(
    rows,
    "screen:weather:type",
    `${weather} · ${t("snapshot.fieldWeatherType")}`,
    weatherText(left.weather.type),
    weatherText(right.weather.type),
    "changed",
  );
  pushRow(
    rows,
    "screen:weather:power",
    `${weather} · ${t("snapshot.fieldWeatherPower")}`,
    String(left.weather.power),
    String(right.weather.power),
    "changed",
  );
  pushRow(
    rows,
    "screen:tone",
    t("snapshot.fieldTone"),
    displayValue(left.tone),
    displayValue(right.tone),
    "changed",
  );
  pushRow(
    rows,
    "screen:brightness",
    t("snapshot.fieldBrightness"),
    displayValue(left.brightness),
    displayValue(right.brightness),
    "changed",
  );

  const indexes = new Set([
    ...Object.keys(left.pictures),
    ...Object.keys(right.pictures),
  ]);

  for (const index of indexes) {
    const beforePicture = left.pictures[index];
    const afterPicture = right.pictures[index];
    const label = `${t("snapshot.fieldPicture")} ${Number(index) + 1}`;

    if (!beforePicture || !afterPicture) {
      rows.push({
        key: `screen:picture:${index}`,
        label,
        before: beforePicture ? t("snapshot.present") : t("snapshot.missing"),
        after: afterPicture ? t("snapshot.present") : t("snapshot.missing"),
        kind: beforePicture ? "removed" : "added",
      });
      continue;
    }

    const fields: Array<{
      key: string;
      label: string;
      read: (picture: SnapshotPicture) => unknown;
    }> = [
      { key: "name", label: t("snapshot.fieldImage"), read: (p) => p.name },
      {
        key: "position",
        label: t("snapshot.fieldPosition"),
        read: (p) => `${p.x}, ${p.y}`,
      },
      {
        key: "scale",
        label: t("snapshot.fieldScale"),
        read: (p) => `${p.scaleX} × ${p.scaleY}`,
      },
      {
        key: "opacity",
        label: t("snapshot.fieldOpacity"),
        read: (p) => p.opacity,
      },
      {
        key: "blendMode",
        label: t("snapshot.fieldBlendMode"),
        read: (p) => p.blendMode,
      },
      { key: "angle", label: t("snapshot.fieldAngle"), read: (p) => p.angle },
    ];

    for (const field of fields) {
      pushRow(
        rows,
        `screen:picture:${index}:${field.key}`,
        `${label} · ${field.label}`,
        displayValue(field.read(beforePicture)),
        displayValue(field.read(afterPicture)),
        "changed",
      );
    }
  }

  return rows;
}

function diffPlugins(before: Snapshot, after: Snapshot): DiffRow[] {
  return diffLabeledValues(before.plugins, after.plugins);
}

function diffEnemies(before: Snapshot, after: Snapshot): DiffRow[] {
  if (
    !before.battle ||
    !after.battle ||
    !before.battle.inBattle ||
    !after.battle.inBattle ||
    before.battle.troopId !== after.battle.troopId ||
    !before.enemies ||
    !after.enemies
  ) {
    return [];
  }

  const rows: DiffRow[] = [];
  const indexes = new Set([
    ...Object.keys(before.enemies),
    ...Object.keys(after.enemies),
  ]);
  const fields: Array<{
    key: string;
    labelKey: string;
    read: (enemy: SnapshotEnemy) => unknown;
    format?: (value: unknown) => string;
  }> = [
    { key: "hp", labelKey: "snapshot.fieldHp", read: (enemy) => enemy.hp },
    { key: "mp", labelKey: "snapshot.fieldMp", read: (enemy) => enemy.mp },
    { key: "tp", labelKey: "snapshot.fieldTp", read: (enemy) => enemy.tp },
    {
      key: "params",
      labelKey: "snapshot.fieldParams",
      read: (enemy) => enemy.params.join(", "),
    },
    {
      key: "states",
      labelKey: "snapshot.fieldStates",
      read: (enemy) => enemy.states.join(", "),
    },
    {
      key: "buffs",
      labelKey: "snapshot.fieldBuffs",
      read: (enemy) => enemy.buffs.join(", "),
    },
    {
      key: "hidden",
      labelKey: "snapshot.fieldHidden",
      read: (enemy) => enemy.hidden,
      format: yesNoText,
    },
  ];

  for (const index of indexes) {
    const left = before.enemies[index];
    const right = after.enemies[index];
    const name = String(right?.name || left?.name || `#${Number(index) + 1}`);
    const label = `${t("snapshot.fieldEnemy")} ${Number(index) + 1} · ${name}`;

    if (!left || !right) {
      rows.push({
        key: `enemy:${index}`,
        label,
        before: left ? t("snapshot.present") : t("snapshot.missing"),
        after: right ? t("snapshot.present") : t("snapshot.missing"),
        kind: left ? "removed" : "added",
      });
      continue;
    }

    for (const field of fields) {
      const format = field.format || displayValue;

      pushRow(
        rows,
        `enemy:${index}:${field.key}`,
        `${label} · ${t(field.labelKey as any)}`,
        format(field.read(left)),
        format(field.read(right)),
        "changed",
      );
    }

    rows.push(
      ...diffPluginFields(left.plugin, right.plugin, `enemy:${index}`, label),
    );
  }

  return rows;
}

function diffParty(before: Snapshot, after: Snapshot): DiffRow[] {
  const rows: DiffRow[] = [];
  const namesOf = (snapshot: Snapshot) =>
    snapshot.party
      .map((id) => snapshot.actors[String(id)]?.name || `#${id}`)
      .join(", ");

  pushRow(
    rows,
    "party:members",
    t("snapshot.partyMembers"),
    namesOf(before),
    namesOf(after),
  );
  pushRow(
    rows,
    "party:gold",
    t("snapshot.gold"),
    goldText(before),
    goldText(after),
  );
  pushRow(
    rows,
    "party:steps",
    t("snapshot.steps"),
    String(before.steps),
    String(after.steps),
  );

  if (before.system && after.system) {
    const fields: Array<{
      key: string;
      labelKey: string;
      read: (system: SnapshotSystem) => unknown;
      format?: (value: unknown) => string;
    }> = [
      {
        key: "battleCount",
        labelKey: "snapshot.fieldBattleCount",
        read: (system) => system.battleCount,
      },
      {
        key: "winCount",
        labelKey: "snapshot.fieldWinCount",
        read: (system) => system.winCount,
      },
      {
        key: "escapeCount",
        labelKey: "snapshot.fieldEscapeCount",
        read: (system) => system.escapeCount,
      },
      {
        key: "saveCount",
        labelKey: "snapshot.fieldSaveCount",
        read: (system) => system.saveCount,
      },
      {
        key: "saveEnabled",
        labelKey: "snapshot.fieldSaveEnabled",
        read: (system) => system.saveEnabled,
        format: onOffText,
      },
      {
        key: "menuEnabled",
        labelKey: "snapshot.fieldMenuEnabled",
        read: (system) => system.menuEnabled,
        format: onOffText,
      },
      {
        key: "encounterEnabled",
        labelKey: "snapshot.fieldEncounterEnabled",
        read: (system) => system.encounterEnabled,
        format: onOffText,
      },
      {
        key: "formationEnabled",
        labelKey: "snapshot.fieldFormationEnabled",
        read: (system) => system.formationEnabled,
        format: onOffText,
      },
    ];

    for (const field of fields) {
      const format = field.format || displayValue;

      pushRow(
        rows,
        `party:system:${field.key}`,
        t(field.labelKey as any),
        format(field.read(before.system)),
        format(field.read(after.system)),
        "changed",
      );
    }
  }

  return rows;
}

function diffItems(
  before: Snapshot["items"],
  after: Snapshot["items"],
): DiffRow[] {
  const rows: DiffRow[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const key of keys) {
    const left = before[key];
    const right = after[key];
    const item = right || left;

    if (!item) {
      continue;
    }

    const beforeAmount = left ? left.amount : 0;
    const afterAmount = right ? right.amount : 0;

    if (beforeAmount === afterAmount) {
      continue;
    }

    rows.push({
      key,
      label: `${t(`nav.${item.kind}` as any)} · ${item.name || `#${item.id}`}`,
      before: String(beforeAmount),
      after: String(afterAmount),
      kind:
        beforeAmount === 0
          ? "added"
          : afterAmount === 0
            ? "removed"
            : "changed",
    });
  }

  return rows;
}

function finalizeRows(
  key: DiffGroupKey,
  rows: DiffRow[],
  omitted: Record<DiffGroupKey, number>,
  breakdown: DiffBreakdown,
): DiffRow[] {
  for (const row of rows) {
    breakdown[row.kind] += 1;
  }

  if (rows.length > MAX_DIFF_ROWS) {
    omitted[key] = rows.length - MAX_DIFF_ROWS;
    return rows.slice(0, MAX_DIFF_ROWS);
  }

  return rows;
}

export function compareSnapshots(
  before: Snapshot,
  after: Snapshot,
): SnapshotDiff {
  const omitted: Record<DiffGroupKey, number> = {
    variables: 0,
    switches: 0,
    events: 0,
    actors: 0,
    enemies: 0,
    party: 0,
    location: 0,
    screen: 0,
    plugins: 0,
    items: 0,
  };
  const breakdown: DiffBreakdown = { added: 0, removed: 0, changed: 0 };
  const variables = finalizeRows(
    "variables",
    diffNamedValues(before.variables, after.variables),
    omitted,
    breakdown,
  );
  const switches = finalizeRows(
    "switches",
    diffNamedValues(before.switches, after.switches, onOffText),
    omitted,
    breakdown,
  );
  const events = finalizeRows(
    "events",
    diffEvents(before, after),
    omitted,
    breakdown,
  );
  const actors = finalizeRows(
    "actors",
    diffActors(before.actors, after.actors),
    omitted,
    breakdown,
  );
  const enemies = finalizeRows(
    "enemies",
    diffEnemies(before, after),
    omitted,
    breakdown,
  );
  const party = finalizeRows(
    "party",
    diffParty(before, after),
    omitted,
    breakdown,
  );
  const location = finalizeRows(
    "location",
    diffLocation(before, after),
    omitted,
    breakdown,
  );
  const screen = finalizeRows(
    "screen",
    diffScreen(before, after),
    omitted,
    breakdown,
  );
  const plugins = finalizeRows(
    "plugins",
    diffPlugins(before, after),
    omitted,
    breakdown,
  );
  const items = finalizeRows(
    "items",
    diffItems(before.items, after.items),
    omitted,
    breakdown,
  );
  const notes: string[] = [];

  if (before.mapEvents !== undefined && after.mapEvents !== undefined) {
    if (before.mapId <= 0 || after.mapId <= 0) {
      notes.push(t("snapshot.mapEventsOutsideMap"));
    } else if (before.mapId !== after.mapId) {
      notes.push(t("snapshot.mapEventsOtherMap"));
    }
  }

  if (before.enemies !== undefined || after.enemies !== undefined) {
    if (!before.battle || !after.battle) {
      notes.push(t("snapshot.enemiesUnavailable"));
    } else if (!before.battle.inBattle || !after.battle.inBattle) {
      notes.push(t("snapshot.enemiesOutsideBattle"));
    } else if (before.battle.troopId !== after.battle.troopId) {
      notes.push(t("snapshot.enemiesOtherBattle"));
    }
  }

  return {
    variables,
    switches,
    events,
    actors,
    enemies,
    party,
    location,
    screen,
    plugins,
    items,
    omitted,
    breakdown,
    notes,
    total: breakdown.added + breakdown.removed + breakdown.changed,
  };
}

export function formatSnapshotTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString();
  } catch (error: any) {
    return String(timestamp);
  }
}

export { MAX_SNAPSHOTS, VERSION };
