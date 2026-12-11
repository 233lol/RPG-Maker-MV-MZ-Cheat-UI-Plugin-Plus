// 角色档案的只读快照。
//
// 只把数字、名称和布尔值交给档案窗口；引擎的 Game_Actor / 数据库记录不会
// 被 Vue 的深层响应式代理包裹。所有引擎调用都在 try/catch 里，插件改写或
// 预览页缺少数据时仍能显示可用的一部分。

import { readTraitRows } from "./TraitSummary.js";
import type { ProfileTraitRow } from "./TraitSummary.js";
import { GeneralCheat } from "../cheat/general.js";
import { getGameWindow } from "../message/MessageLogRuntime.js";

const DEFAULT_PARAMS = ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"];
const PARAM_ICONS = [
  "mdi-heart",
  "mdi-flask",
  "mdi-sword",
  "mdi-lock",
  "mdi-auto-fix",
  "mdi-star",
  "mdi-run-fast",
  "mdi-star",
];
const DEFAULT_EQUIP_TYPES = [
  "",
  "Weapon",
  "Shield",
  "Head",
  "Body",
  "Accessory",
];

export type ActorProfileAttribute = {
  id: number;
  name: string;
  value: number;
  icon: string;
};

export type ActorProfileEquipment = {
  index: number;
  slot: string;
  itemId: number;
  name: string;
  kind: string;
  empty: boolean;
};

export type ActorProfileSkill = { id: number; name: string };
export type ActorProfileState = { id: number; name: string };

export type ActorProfileExp = {
  current: number;
  levelStart: number;
  intoLevel: number;
  required: number;
  available: boolean;
  maxed: boolean;
  percent: number;
};

export type ActorProfile = {
  id: number;
  name: string;
  nickname: string;
  profile: string;
  level: number;
  classId: number;
  className: string;
  godMode: boolean;
  hp: number;
  mhp: number;
  mp: number;
  mmp: number;
  tp: number;
  maxTp: number;
  exp: ActorProfileExp;
  attributes: ActorProfileAttribute[];
  art: { portrait: boolean; character: boolean; battler: boolean };
  traits: ProfileTraitRow[];
  equipment: ActorProfileEquipment[];
  skills: ActorProfileSkill[];
  states: ActorProfileState[];
};

function globalScope(): any {
  try {
    return (
      getGameWindow() || (typeof window !== "undefined" ? window : globalThis)
    );
  } catch (error: any) {
    return globalThis;
  }
}

function liveActor(id: number): any {
  try {
    const data = globalScope().$gameActors && globalScope().$gameActors._data;

    return data && data[id] ? data[id] : null;
  } catch (error: any) {
    return null;
  }
}

function dataActor(id: number): any {
  try {
    const rows = globalScope().$dataActors;

    return rows && rows[id] ? rows[id] : null;
  } catch (error: any) {
    return null;
  }
}

function safeArray(value: any): any[] {
  return Array.isArray(value) ? value : [];
}

function safeName(rows: any, id: number, fallback: string): string {
  const row = safeArray(rows)[id];

  return row && row.name ? String(row.name) : fallback;
}

function valueOf(record: any, key: string, fallback: any): any {
  if (!record) {
    return fallback;
  }

  try {
    if (typeof record[key] === "function") {
      const value = record[key]();

      return value === undefined || value === null ? fallback : value;
    }

    if (record[key] !== undefined && record[key] !== null) {
      return record[key];
    }

    if (record[`_${key}`] !== undefined && record[`_${key}`] !== null) {
      return record[`_${key}`];
    }
  } catch (error: any) {
    return fallback;
  }

  return fallback;
}

function finiteNumber(value: any, fallback: number): number {
  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : fallback;
}

function termList(key: string, fallback: string[]): string[] {
  try {
    const terms = globalScope().$dataSystem && globalScope().$dataSystem.terms;
    const list = terms && terms[key];

    if (Array.isArray(list) && list.length) {
      return list;
    }
  } catch (error: any) {
    // 使用默认名称
  }

  return fallback;
}

function systemList(key: string, fallback: string[]): string[] {
  try {
    const list = globalScope().$dataSystem && globalScope().$dataSystem[key];

    if (Array.isArray(list) && list.length) {
      return list;
    }
  } catch (error: any) {
    // 使用默认名称
  }

  return fallback;
}

function paramNames(): string[] {
  return termList("params", DEFAULT_PARAMS);
}

function className(classId: number): string {
  try {
    return safeName(
      globalScope().$dataClasses,
      classId,
      classId ? `Class ${classId}` : "No class",
    );
  } catch (error: any) {
    return classId ? `Class ${classId}` : "No class";
  }
}

function readMaxTp(actor: any): number {
  try {
    if (actor && typeof actor.maxTp === "function") {
      const value = Number(actor.maxTp());

      if (Number.isFinite(value) && value > 0) {
        return value;
      }
    }
  } catch (error: any) {
    // 使用默认值
  }

  return 100;
}

function readExp(actor: any, totalExp: number): ActorProfileExp {
  const total =
    Number.isFinite(totalExp) && totalExp > 0 ? Math.max(0, totalExp) : 0;
  let levelStart = 0;
  let levelStartKnown = false;
  let nextLevel = 0;
  let nextLevelKnown = false;
  let required = 0;
  let available = false;
  let maxed = false;

  try {
    if (actor && typeof actor.isMaxLevel === "function") {
      maxed = !!actor.isMaxLevel();
    }
  } catch (error: any) {
    maxed = false;
  }

  try {
    if (actor && typeof actor.currentLevelExp === "function") {
      const start = Number(actor.currentLevelExp());

      if (Number.isFinite(start) && start >= 0) {
        levelStart = start;
        levelStartKnown = true;
      }
    }
  } catch (error: any) {
    levelStartKnown = false;
  }

  try {
    if (actor && typeof actor.nextLevelExp === "function") {
      const next = Number(actor.nextLevelExp());

      if (Number.isFinite(next) && next > 0) {
        nextLevel = next;
        nextLevelKnown = true;
      }
    }
  } catch (error: any) {
    nextLevelKnown = false;
  }

  if (levelStartKnown && nextLevelKnown && nextLevel > levelStart) {
    required = nextLevel - levelStart;
    available = true;
  } else {
    try {
      if (actor && typeof actor.nextRequiredExp === "function") {
        const gap = Number(actor.nextRequiredExp());

        if (Number.isFinite(gap) && gap > 0) {
          required = gap;
          available = true;
        }
      }
    } catch (error: any) {
      required = 0;
    }
  }

  if (maxed) {
    available = false;
  }

  let intoLevel = available ? Math.max(0, total - levelStart) : 0;

  if (intoLevel > required) {
    intoLevel = required;
  }

  return {
    current: total,
    levelStart,
    intoLevel,
    required,
    available,
    maxed,
    percent: available ? Math.round((intoLevel / required) * 100) : 0,
  };
}

function equipTypeName(typeId: number, index: number): string {
  const types = systemList("equipTypes", DEFAULT_EQUIP_TYPES);
  const name = types[typeId];

  return typeof name === "string" && name ? name : `Slot ${index + 1}`;
}

function itemKind(item: any): string {
  if (!item) {
    return "";
  }

  if (typeof item.wtypeId === "number" && item.wtypeId > 0) {
    return "weapon";
  }

  if (typeof item.atypeId === "number" && item.atypeId > 0) {
    return "armor";
  }

  if (typeof item.itypeId === "number" && item.itypeId > 0) {
    return "item";
  }

  return "";
}

function readEquipment(actor: any): ActorProfileEquipment[] {
  if (!actor) {
    return [];
  }

  let slots: any[] = [];
  let equips: any[] = [];

  try {
    if (typeof actor.equipSlots === "function") {
      slots = safeArray(actor.equipSlots());
    }
  } catch (error: any) {
    slots = [];
  }

  try {
    if (typeof actor.equips === "function") {
      equips = safeArray(actor.equips());
    }
  } catch (error: any) {
    equips = [];
  }

  const count = Math.max(slots.length, equips.length);
  const rows: ActorProfileEquipment[] = [];

  for (let index = 0; index < count; index++) {
    const item = equips[index] || null;
    const itemId = item && typeof item.id === "number" ? item.id : 0;

    rows.push({
      index,
      slot: equipTypeName(Number(slots[index]) || 0, index),
      itemId,
      name: item && item.name ? String(item.name) : "",
      kind: itemKind(item),
      empty: !item,
    });
  }

  return rows;
}

function readAttributes(actor: any): ActorProfileAttribute[] {
  const names = paramNames();
  const rows: ActorProfileAttribute[] = [];
  let count = Math.max(names.length, 8);

  try {
    if (actor && Array.isArray(actor._paramPlus)) {
      count = Math.max(count, actor._paramPlus.length);
    }
  } catch (error: any) {
    // 忽略
  }

  try {
    const klass =
      actor && typeof actor.currentClass === "function"
        ? actor.currentClass()
        : null;

    if (klass && Array.isArray(klass.params)) {
      count = Math.max(count, klass.params.length);
    }
  } catch (error: any) {
    // 忽略
  }

  for (let index = 0; index < count; index++) {
    let value: any = undefined;

    try {
      if (actor && typeof actor.param === "function") {
        value = actor.param(index);
      }
    } catch (error: any) {
      value = undefined;
    }

    if (typeof value !== "number" || !Number.isFinite(value)) {
      try {
        if (actor && typeof actor.paramBase === "function") {
          value = actor.paramBase(index);
        }
      } catch (error: any) {
        value = undefined;
      }
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      rows.push({
        id: index,
        name: names[index] || `Param ${index}`,
        value,
        icon: PARAM_ICONS[index] || "mdi-star",
      });
    }
  }

  return rows;
}

function readArt(actor: any, id: number) {
  const data = dataActor(id) || {};
  const faceName = String(valueOf(actor, "faceName", data.faceName || ""));
  const characterName = String(
    valueOf(actor, "characterName", data.characterName || ""),
  );
  const battlerName = String(
    valueOf(actor, "battlerName", data.battlerName || ""),
  );

  return {
    portrait: !!faceName,
    character: !!characterName,
    battler: !!battlerName,
  };
}

function readTraits(actor: any, id: number): ProfileTraitRow[] {
  try {
    if (actor && typeof actor.allTraits === "function") {
      return readTraitRows(actor.allTraits());
    }
  } catch (error: any) {
    // 退化到静态数据
  }

  const data = dataActor(id);
  const classId = Number(
    (data && data.classId) || (actor && actor._classId) || 0,
  );
  const classRows = safeArray(globalScope().$dataClasses)[classId];
  const traits: any[] = [];

  if (data && Array.isArray(data.traits)) {
    traits.push(...data.traits);
  }

  if (classRows && Array.isArray(classRows.traits)) {
    traits.push(...classRows.traits);
  }

  return readTraitRows(traits);
}

function readSkills(actor: any): ActorProfileSkill[] {
  let rows: any[] = [];

  try {
    if (actor && typeof actor.skills === "function") {
      rows = safeArray(actor.skills());
    }
  } catch (error: any) {
    rows = [];
  }

  return rows
    .filter((row) => row && Number(row.id) > 0)
    .map((row) => ({ id: Number(row.id), name: String(row.name || "") }));
}

function readStates(actor: any): ActorProfileState[] {
  let rows: any[] = [];

  try {
    if (actor && typeof actor.states === "function") {
      rows = safeArray(actor.states());
    }
  } catch (error: any) {
    rows = [];
  }

  return rows
    .filter((row) => row && Number(row.id) > 0)
    .map((row) => ({ id: Number(row.id), name: String(row.name || "") }));
}

function readGodMode(actor: any): boolean {
  try {
    if (typeof Game_Actor === "undefined") {
      return false;
    }

    return !!GeneralCheat.isGodMode(actor);
  } catch (error: any) {
    return false;
  }
}

/**
 * 读取一个角色的档案快照；角色不存在时返回 null。
 */
export function readActorProfile(actorId: number): ActorProfile | null {
  const id = Number(actorId);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  const actor = liveActor(id);
  const data = dataActor(id);

  if (!actor && !data) {
    return null;
  }

  const classId = Number(
    (actor && actor._classId) || (data && data.classId) || 0,
  );
  const level = Number((actor && actor.level) || 1) || 1;
  const currentExp =
    actor && typeof actor.currentExp === "function"
      ? finiteNumber(actor.currentExp(), 0)
      : 0;

  return {
    id,
    name: String(valueOf(actor, "name", (data && data.name) || `#${id}`)),
    nickname: String(valueOf(actor, "nickname", (data && data.nickname) || "")),
    profile: String(valueOf(actor, "profile", (data && data.profile) || "")),
    level,
    classId,
    className: className(classId),
    godMode: readGodMode(actor),
    hp: finiteNumber(actor && actor.hp, 0),
    mhp: finiteNumber(actor && actor.mhp, 0),
    mp: finiteNumber(actor && actor.mp, 0),
    mmp: finiteNumber(actor && actor.mmp, 0),
    tp: finiteNumber(actor && actor.tp, 0),
    maxTp: readMaxTp(actor),
    exp: readExp(actor, currentExp),
    attributes: readAttributes(actor),
    art: readArt(actor, id),
    traits: readTraits(actor, id),
    equipment: readEquipment(actor),
    skills: readSkills(actor),
    states: readStates(actor),
  };
}
