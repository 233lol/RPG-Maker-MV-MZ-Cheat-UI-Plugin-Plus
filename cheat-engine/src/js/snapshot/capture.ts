// 从游戏运行时采集运行状态快照（只读）。
import { t } from "../strings.js";
import { VERSION } from "./types.js";
import { cloneValueForJson } from "../JsonClone.js";
import type {
  Snapshot,
  SnapshotPicture,
  SnapshotEnemy,
  SnapshotLocation,
  SnapshotMapEvent,
  SnapshotPluginValue,
  SnapshotScreen,
  SnapshotSelfSwitch,
  SnapshotSystem,
  SnapshotBattle,
} from "./types.js";

export function createId(): string {
  return `snap-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function listOf(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

export function readGlobal(name: string): any {
  try {
    return typeof globalThis !== "undefined"
      ? (globalThis as any)[name]
      : undefined;
  } catch (error: any) {
    return undefined;
  }
}

export function toNumber(value: unknown): number {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

export function readPosition(target: any): { x: number; y: number } {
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

export function currentMapId(): number {
  const gameMap = readGlobal("$gameMap");

  try {
    return gameMap && typeof gameMap.mapId === "function"
      ? toNumber(gameMap.mapId())
      : toNumber(gameMap && gameMap._mapId);
  } catch (error: any) {
    return toNumber(gameMap && gameMap._mapId);
  }
}

export function mapNameOf(mapId: number): string {
  const dataMapInfos = readGlobal("$dataMapInfos");

  return mapId > 0 && dataMapInfos && dataMapInfos[mapId]
    ? String(dataMapInfos[mapId].name || "")
    : "";
}

export function isSnapshotAvailable(): boolean {
  return !!readGlobal("$gameParty") && !!readGlobal("$gameMap");
}

export function collectVariables(): Snapshot["variables"] {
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
      value: cloneValueForJson(value),
    };
  }

  return result;
}

export function collectSwitches(): Snapshot["switches"] {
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

export function collectEquipSlots(actor: any, count: number): string[] {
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

export function collectActors(): Snapshot["actors"] {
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
    const buffTurns: number[] = [];

    for (let index = 0; index < 8; index += 1) {
      params.push(
        typeof actor.param === "function" ? Number(actor.param(index)) || 0 : 0,
      );
      buffs.push(
        Array.isArray(actor._buffs) ? Number(actor._buffs[index]) || 0 : 0,
      );
      buffTurns.push(
        Array.isArray(actor._buffTurns)
          ? Number(actor._buffTurns[index]) || 0
          : 0,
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
      buffTurns,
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

export function collectItems(): Snapshot["items"] {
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

export function collectSelfSwitches(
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

export function collectMapEvents(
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

export function collectLocation(
  mapId: number,
  mapName: string,
): SnapshotLocation {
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

export function collectScreen(): SnapshotScreen {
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

export function collectSystem(): SnapshotSystem {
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

export function readBattlerStat(
  target: any,
  name: string,
  fallback: string,
): number {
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

export function collectBattle(): {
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
    const buffTurns: number[] = [];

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
      buffTurns.push(
        Array.isArray(enemy._buffTurns)
          ? toNumber(enemy._buffTurns[paramIndex])
          : 0,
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
      buffTurns,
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

export function readablePluginValue(value: unknown): {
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

export function collectPluginFields(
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

export function collectPluginValues(): Record<string, SnapshotPluginValue> {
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
