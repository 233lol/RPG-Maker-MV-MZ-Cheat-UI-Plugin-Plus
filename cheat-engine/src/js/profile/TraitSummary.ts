// 角色 / 敌人档案共用的只读特性摘要。
//
// 引擎会返回原始特性行（code / dataId / value）；这里把它们合并、分组并
// 转成纯文本，避免档案窗口直接持有引擎数组。所有全局读取都做容错，
// 预览页、插件改写的记录和缺失的系统表都不会让档案打不开。

import { t } from "../strings.js";
import { getGameWindow } from "../message/MessageLogRuntime.js";
import type { TranslationKey } from "../strings.js";

export type ProfileTraitIcon = {
  kind?: "state" | "skill";
  id?: number;
  icon?: string;
  dot?: boolean;
};

export type ProfileTraitRow = {
  id: string;
  label: string;
  items: string[];
  itemIcons: ProfileTraitIcon[];
};

const DEFAULT_PARAMS = ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"];
const DEFAULT_XPARAMS = [
  "Hit",
  "Evasion",
  "Critical",
  "Critical Evasion",
  "Magic Evasion",
  "Magic Reflection",
  "Counter Attack",
  "HP Regen",
  "MP Regen",
  "TP Regen",
];
const DEFAULT_SPARAMS = [
  "Target Rate",
  "Guard Rate",
  "Recovery Rate",
  "Pharmacology",
  "MP Cost Rate",
  "TP Cost Rate",
  "Physical Damage Rate",
  "Magical Damage Rate",
  "Floor Damage Rate",
  "Experience Rate",
];
const DEFAULT_WEAPON_TYPES = ["", "Sword"];
const DEFAULT_ARMOR_TYPES = ["", "Armor"];
const DEFAULT_EQUIP_TYPES = [
  "",
  "Weapon",
  "Shield",
  "Head",
  "Body",
  "Accessory",
];

const SPECIAL_FLAGS = [
  "database.specialFlag.autoBattle",
  "database.specialFlag.guard",
  "database.specialFlag.substitute",
  "database.specialFlag.preserveTp",
] as const;
const COLLAPSE_TYPES = [
  "database.collapse.normal",
  "database.collapse.boss",
  "database.collapse.instant",
  "database.collapse.noDisappear",
] as const;
const PARTY_ABILITIES = [
  "database.partyAbility.encounterHalf",
  "database.partyAbility.encounterNone",
  "database.partyAbility.cancelSurprise",
  "database.partyAbility.raisePreemptive",
  "database.partyAbility.goldDouble",
  "database.partyAbility.dropDouble",
] as const;
const SLOT_TYPES = [
  "database.slotType.normal",
  "database.slotType.dualWield",
  "database.slotType.doubleAttack",
] as const;

const TRAIT_GROUPS: Array<{
  id: string;
  key: TranslationKey;
  codes: number[];
}> = [
  { id: "elementRates", key: "profile.traitGroup.elementRates", codes: [11] },
  { id: "debuffRates", key: "profile.traitGroup.debuffRates", codes: [12] },
  { id: "stateRates", key: "profile.traitGroup.stateRates", codes: [13] },
  { id: "stateResist", key: "profile.traitGroup.stateResist", codes: [14] },
  { id: "paramRates", key: "profile.traitGroup.paramRates", codes: [21] },
  { id: "xparams", key: "profile.traitGroup.xparams", codes: [22] },
  { id: "sparams", key: "profile.traitGroup.sparams", codes: [23] },
  {
    id: "attackElements",
    key: "profile.traitGroup.attackElements",
    codes: [31],
  },
  { id: "attackStates", key: "profile.traitGroup.attackStates", codes: [32] },
  { id: "attackSpeed", key: "profile.traitGroup.attackSpeed", codes: [33] },
  { id: "extraAttacks", key: "profile.traitGroup.extraAttacks", codes: [34] },
  { id: "attackSkills", key: "profile.traitGroup.attackSkills", codes: [35] },
  {
    id: "skillTypesAdded",
    key: "profile.traitGroup.skillTypesAdded",
    codes: [41],
  },
  {
    id: "skillTypesSealed",
    key: "profile.traitGroup.skillTypesSealed",
    codes: [42],
  },
  { id: "skillsAdded", key: "profile.traitGroup.skillsAdded", codes: [43] },
  { id: "skillsSealed", key: "profile.traitGroup.skillsSealed", codes: [44] },
  { id: "weaponTypes", key: "profile.traitGroup.weaponTypes", codes: [51] },
  { id: "armorTypes", key: "profile.traitGroup.armorTypes", codes: [52] },
  { id: "lockedSlots", key: "profile.traitGroup.lockedSlots", codes: [53] },
  { id: "sealedSlots", key: "profile.traitGroup.sealedSlots", codes: [54] },
  { id: "slotType", key: "profile.traitGroup.slotType", codes: [55] },
  { id: "extraActions", key: "profile.traitGroup.extraActions", codes: [61] },
  { id: "specialFlags", key: "profile.traitGroup.specialFlags", codes: [62] },
  { id: "collapse", key: "profile.traitGroup.collapse", codes: [63] },
  {
    id: "partyAbilities",
    key: "profile.traitGroup.partyAbilities",
    codes: [64],
  },
];

function globalScope(): any {
  try {
    return (
      getGameWindow() || (typeof window !== "undefined" ? window : globalThis)
    );
  } catch (error: any) {
    return globalThis;
  }
}

function safeDataArray(globalName: string): any[] {
  try {
    const value = globalScope()[globalName];

    return Array.isArray(value) ? value : [];
  } catch (error: any) {
    return [];
  }
}

function safeRecord(globalName: string, id: number): any {
  const rows = safeDataArray(globalName);

  return rows[id] || null;
}

function safeName(globalName: string, id: number, fallback: string): string {
  const row = safeRecord(globalName, id);

  return row && row.name ? String(row.name) : fallback;
}

function systemList(key: string, fallback: string[]): string[] {
  try {
    const list = globalScope().$dataSystem && globalScope().$dataSystem[key];

    if (Array.isArray(list) && list.length) {
      return list;
    }
  } catch (error: any) {
    // 使用引擎默认值
  }

  return fallback;
}

function termList(key: string, fallback: string[]): string[] {
  try {
    const terms = globalScope().$dataSystem && globalScope().$dataSystem.terms;
    const list = terms && terms[key];

    if (Array.isArray(list) && list.length) {
      return list;
    }
  } catch (error: any) {
    // 使用引擎默认值
  }

  return fallback;
}

function listName(list: any[], id: number, fallback: string): string {
  const name = list[id];

  return typeof name === "string" && name ? name : fallback;
}

function paramNames(): string[] {
  return termList("params", DEFAULT_PARAMS);
}

function isRateTrait(code: number): boolean {
  return [11, 12, 13, 21, 23].includes(code);
}

function isSumTrait(code: number): boolean {
  return [22, 32, 33, 34, 61].includes(code);
}

function formatRate(value: unknown): string {
  const percent = Math.round(Number(value) * 1000) / 10;

  return `×${percent}%`;
}

function formatPercent(value: unknown): string {
  const percent = Math.round(Number(value) * 1000) / 10;

  return `${percent}%`;
}

function formatSignedPercent(value: unknown): string {
  const percent = Math.round(Number(value) * 1000) / 10;

  return `${percent > 0 ? "+" : ""}${percent}%`;
}

function formatSigned(value: unknown): string {
  const rounded = Math.round(Number(value) * 100) / 100;

  return `${rounded > 0 ? "+" : ""}${rounded}`;
}

function traitStateName(id: number): string {
  return safeName("$dataStates", id, `State ${id}`);
}

function traitSkillName(id: number): string {
  return safeName("$dataSkills", id, `Skill ${id}`);
}

function traitParamName(id: number): string {
  return listName(paramNames(), id, `Param ${id}`);
}

function traitElementName(id: number): string {
  return listName(systemList("elements", [""]), id, `Element ${id}`);
}

function traitSkillTypeName(id: number): string {
  return listName(systemList("skillTypes", [""]), id, `Skill type ${id}`);
}

function traitWeaponTypeName(id: number): string {
  return listName(
    systemList("weaponTypes", DEFAULT_WEAPON_TYPES),
    id,
    `Weapon type ${id}`,
  );
}

function traitArmorTypeName(id: number): string {
  return listName(
    systemList("armorTypes", DEFAULT_ARMOR_TYPES),
    id,
    `Armor type ${id}`,
  );
}

function traitEquipTypeName(id: number): string {
  return listName(
    systemList("equipTypes", DEFAULT_EQUIP_TYPES),
    id,
    `Slot ${id}`,
  );
}

function traitXparamName(id: number): string {
  return listName(termList("xparams", DEFAULT_XPARAMS), id, `Ex-param ${id}`);
}

function traitSparamName(id: number): string {
  return listName(termList("sparams", DEFAULT_SPARAMS), id, `Sp-param ${id}`);
}

function indexedLabel(
  keys: readonly TranslationKey[],
  id: number,
  fallback: string,
): string {
  const key = keys[id];

  return key ? t(key) : fallback;
}

export function traitText(code: number, dataId: number, value: number): string {
  switch (code) {
    case 11:
      return `${traitElementName(dataId)} ${formatRate(value)}`;
    case 12:
      return `${traitParamName(dataId)} ${formatRate(value)}`;
    case 13:
      return `${traitStateName(dataId)} ${formatRate(value)}`;
    case 14:
      return traitStateName(dataId);
    case 21:
      return `${traitParamName(dataId)} ${formatRate(value)}`;
    case 22:
      return `${traitXparamName(dataId)} ${formatSignedPercent(value)}`;
    case 23:
      return `${traitSparamName(dataId)} ${formatRate(value)}`;
    case 31:
      return traitElementName(dataId);
    case 32:
      return `${traitStateName(dataId)} ${formatPercent(value)}`;
    case 33:
      return formatSigned(value);
    case 34:
      return `+${Math.round(Number(value))}`;
    case 35:
      return traitSkillName(dataId);
    case 41:
    case 42:
      return traitSkillTypeName(dataId);
    case 43:
    case 44:
      return traitSkillName(dataId);
    case 51:
      return traitWeaponTypeName(dataId);
    case 52:
      return traitArmorTypeName(dataId);
    case 53:
    case 54:
      return traitEquipTypeName(dataId);
    case 55:
      return indexedLabel(SLOT_TYPES, dataId, `Slot type ${dataId}`);
    case 61:
      return formatPercent(value);
    case 62:
      return indexedLabel(SPECIAL_FLAGS, dataId, `Special flag ${dataId}`);
    case 63:
      return indexedLabel(COLLAPSE_TYPES, dataId, `Collapse type ${dataId}`);
    case 64:
      return indexedLabel(PARTY_ABILITIES, dataId, `Party ability ${dataId}`);
    default:
      return `Trait ${code} · ${dataId}${value ? ` (${value})` : ""}`;
  }
}

function traitGroup(code: number): { id: string; key: TranslationKey } {
  for (const group of TRAIT_GROUPS) {
    if (group.codes.includes(code)) {
      return { id: group.id, key: group.key };
    }
  }

  return { id: "other", key: "profile.traitGroup.other" };
}

function traitIcon(code: number, dataId: number): ProfileTraitIcon {
  if ([13, 14, 32].includes(code) && dataId > 0) {
    return { kind: "state", id: dataId };
  }

  if ([35, 43, 44].includes(code) && dataId > 0) {
    return { kind: "skill", id: dataId };
  }

  if ([33, 34, 61].includes(code)) {
    return { icon: "mdi-repeat" };
  }

  if ([51, 52, 53, 54, 55].includes(code)) {
    return { icon: "mdi-sword-cross" };
  }

  if (code === 64) {
    return { icon: "mdi-account-group" };
  }

  if (code === 63) {
    return { icon: "mdi-skull" };
  }

  if (code === 62) {
    return { icon: "mdi-star" };
  }

  return { dot: true };
}

/**
 * 合并并分组原始特性行。默认值（倍率 1 / 加算 0）会被过滤掉。
 */
export function readTraitRows(traits: any): ProfileTraitRow[] {
  const rows = Array.isArray(traits) ? traits : [];
  const entries = new Map<string, any>();
  const order: string[] = [];

  for (const trait of rows) {
    if (!trait || typeof trait.code !== "number") {
      continue;
    }

    const code = Number(trait.code);
    const dataId = Number(trait.dataId) || 0;
    let value = Number(trait.value);

    if (!Number.isFinite(value)) {
      value = 0;
    }

    if (
      (isRateTrait(code) && value === 1) ||
      (isSumTrait(code) && value === 0)
    ) {
      continue;
    }

    const key = `${code}:${dataId}`;
    const existing = entries.get(key);

    if (!existing) {
      entries.set(key, { code, dataId, value });
      order.push(key);
    } else if (isRateTrait(code)) {
      existing.value *= value;
    } else if (isSumTrait(code)) {
      existing.value += value;
    }
  }

  const buckets = new Map<
    string,
    {
      id: string;
      label: string;
      items: string[];
      itemIcons: ProfileTraitIcon[];
    }
  >();

  for (const key of order) {
    const entry = entries.get(key);

    if (!entry) {
      continue;
    }

    const group = traitGroup(entry.code);
    let bucket = buckets.get(group.id);

    if (!bucket) {
      bucket = {
        id: group.id,
        label: t(group.key),
        items: [],
        itemIcons: [],
      };
      buckets.set(group.id, bucket);
    }

    bucket.items.push(traitText(entry.code, entry.dataId, entry.value));
    bucket.itemIcons.push(traitIcon(entry.code, entry.dataId));
  }

  const groups: ProfileTraitRow[] = [];

  for (const group of TRAIT_GROUPS) {
    const bucket = buckets.get(group.id);

    if (bucket && bucket.items.length) {
      groups.push(bucket);
    }
  }

  const other = buckets.get("other");

  if (other && other.items.length) {
    groups.push(other);
  }

  return groups;
}
