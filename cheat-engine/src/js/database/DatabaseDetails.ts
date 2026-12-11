// 数据库记录（特性 / 效果）的只读文本格式化。
//
// 这里只读取游戏数据并生成纯文本，不把数据库记录交给 Vue 的响应式系统；
// 插件留下的异常结构最多让单行显示为兜底文本，不影响调用方继续渲染。

import { t } from "../strings.js";
import type { TranslationKey } from "../strings.js";

const PARAMS = [
  "Max HP",
  "Max MP",
  "Attack",
  "Defense",
  "Magic",
  "Magic Defense",
  "Agility",
  "Luck",
];

const XPARAMS = [
  "Hit",
  "Evasion",
  "Critical",
  "Critical Evasion",
  "Magic Evasion",
  "Magic Reflection",
  "Counter",
  "HP Regen",
  "MP Regen",
  "TP Regen",
];

const SPARAMS = [
  "Target Rate",
  "Guard",
  "Recovery",
  "Item Effect",
  "MP Cost",
  "TP Charge",
  "Physical Damage",
  "Magic Damage",
  "Floor Damage",
  "EXP Rate",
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

export const EFFECT_LABEL_KEYS: Record<number, TranslationKey> = {
  11: "database.effect.recoverHp",
  12: "database.effect.recoverMp",
  13: "database.effect.gainTp",
  21: "database.effect.addState",
  22: "database.effect.removeState",
  31: "database.effect.addBuff",
  32: "database.effect.addDebuff",
  33: "database.effect.removeBuff",
  34: "database.effect.removeDebuff",
  41: "database.effect.special",
  42: "database.effect.growParam",
  43: "database.effect.learnSkill",
  44: "database.effect.commonEvent",
};

export const TRAIT_LABEL_KEYS: Record<number, TranslationKey> = {
  11: "database.trait.elementRate",
  12: "database.trait.debuffRate",
  13: "database.trait.stateRate",
  14: "database.trait.stateResist",
  21: "database.trait.paramRate",
  22: "database.trait.xparam",
  23: "database.trait.sparam",
  31: "database.trait.attackElement",
  32: "database.trait.attackState",
  33: "database.trait.attackSpeed",
  34: "database.trait.attackTimes",
  35: "database.trait.attackSkill",
  41: "database.trait.addSkillType",
  42: "database.trait.sealSkillType",
  43: "database.trait.addSkill",
  44: "database.trait.sealSkill",
  51: "database.trait.equipWeaponType",
  52: "database.trait.equipArmorType",
  53: "database.trait.lockEquip",
  54: "database.trait.sealEquip",
  55: "database.trait.slotType",
  61: "database.trait.extraAction",
  62: "database.trait.specialFlag",
  63: "database.trait.collapse",
  64: "database.trait.partyAbility",
};

const RATE_TRAIT_CODES = new Set([11, 12, 13, 21, 22, 23, 32, 61]);

export function traitLabel(code: number): string {
  const key = TRAIT_LABEL_KEYS[code];

  return key ? t(key) : t("database.trait.unknown", { code });
}

export function effectLabel(code: number): string {
  const key = EFFECT_LABEL_KEYS[code];

  return key ? t(key) : t("database.effect.unknown", { code });
}

export const TRAIT_CODES = Object.keys(TRAIT_LABEL_KEYS)
  .map(Number)
  .sort((a, b) => a - b);
export const EFFECT_CODES = Object.keys(EFFECT_LABEL_KEYS)
  .map(Number)
  .sort((a, b) => a - b);

function dataList(game: any, key: string): any[] {
  const list = game && game[key];

  return Array.isArray(list) ? list : [];
}

function termsList(game: any, key: string, fallback: string[]): string[] {
  const terms = game && game.$dataSystem && game.$dataSystem.terms;
  const list = terms && terms[key];

  return Array.isArray(list) && list.length > 0 ? list : fallback;
}

function systemList(game: any, key: string): any[] {
  const list = game && game.$dataSystem && game.$dataSystem[key];

  return Array.isArray(list) ? list : [];
}

function nameOf(game: any, table: string, id: number, fallback: string) {
  const rows = dataList(game, table);
  const row = rows[id];

  return row && row.name ? String(row.name) : fallback;
}

export function databaseParamNames(game: any): string[] {
  return termsList(game, "params", PARAMS);
}

export function databaseXParamNames(game: any): string[] {
  return termsList(game, "xparams", XPARAMS);
}

export function databaseSParamNames(game: any): string[] {
  return termsList(game, "sparams", SPARAMS);
}

export function formatPercent(value: unknown): string {
  const rounded = Math.round(Number(value) * 10000) / 100;

  return `${rounded > 0 ? "+" : ""}${rounded}%`;
}

export function formatSigned(value: unknown): string {
  const rounded = Math.round(Number(value) * 100) / 100;

  return `${rounded > 0 ? "+" : ""}${rounded}`;
}

function traitTarget(game: any, code: number, dataId: number): string {
  const fallback = `#${dataId}`;

  if (code === 13 || code === 14 || code === 32) {
    return nameOf(game, "$dataStates", dataId, fallback);
  }

  if (code === 35 || code === 43 || code === 44) {
    return nameOf(game, "$dataSkills", dataId, fallback);
  }

  if (code === 12 || code === 21) {
    return databaseParamNames(game)[dataId] || fallback;
  }

  if (code === 22) {
    return databaseXParamNames(game)[dataId] || fallback;
  }

  if (code === 23) {
    return databaseSParamNames(game)[dataId] || fallback;
  }

  if (code === 62) {
    const key = SPECIAL_FLAGS[dataId];
    return key ? t(key) : fallback;
  }

  if (code === 63) {
    const key = COLLAPSE_TYPES[dataId];
    return key ? t(key) : fallback;
  }

  if (code === 64) {
    const key = PARTY_ABILITIES[dataId];
    return key ? t(key) : fallback;
  }

  if (code === 55) {
    const key = SLOT_TYPES[dataId];
    return key ? t(key) : fallback;
  }

  const names: Record<number, string> = {
    11: "elements",
    31: "elements",
    41: "skillTypes",
    42: "skillTypes",
    51: "weaponTypes",
    52: "armorTypes",
    53: "equipTypes",
    54: "equipTypes",
  };
  const list = names[code] ? systemList(game, names[code]) : [];

  return list[dataId] ? String(list[dataId]) : fallback;
}

/**
 * 把一条特性转换成 "标签: 目标 = 数值" 的文本。
 */
export function formatTrait(game: any, row: any): string {
  const code = Number(row && row.code);
  const dataId = Number(row && row.dataId) || 0;
  const value = Number(row && row.value);
  const label = traitLabel(code);
  const target = traitTarget(game, code, dataId);
  const shown = RATE_TRAIT_CODES.has(code)
    ? formatPercent(Number.isFinite(value) ? value : 0)
    : String(Number.isFinite(value) ? value : 0);

  return `${label}: ${target} = ${shown}`;
}

function stateText(game: any, id: number): string {
  if (id === 0) {
    return t("database.normalAttackStates");
  }

  return nameOf(game, "$dataStates", id, `#${id}`);
}

function skillText(game: any, id: number): string {
  return nameOf(game, "$dataSkills", id, `#${id}`);
}

function commonEventText(game: any, id: number): string {
  return nameOf(game, "$dataCommonEvents", id, `#${id}`);
}

function effectDetails(game: any, code: number, row: any): string {
  const dataId = Number(row && row.dataId) || 0;
  const value1 = Number(row && row.value1);
  const value2 = Number(row && row.value2);

  if (code === 11 || code === 12) {
    const percent = formatPercent(value1);

    return value2 ? `${percent} + ${value2}` : percent;
  }

  if (code === 21 || code === 22) {
    return `${stateText(game, dataId)} ${formatPercent(value1)}`;
  }

  if (code === 43) {
    return skillText(game, dataId);
  }

  if (code === 44) {
    return commonEventText(game, dataId);
  }

  if (code === 31 || code === 32 || code === 33 || code === 34 || code === 42) {
    return `${databaseParamNames(game)[dataId] || `#${dataId}`} ${value1}`;
  }

  return String(value1 || 0);
}

/**
 * 把一条使用效果转换成 "标签: 详情" 的文本。
 */
export function formatEffect(game: any, row: any): string {
  const code = Number(row && row.code);
  const label = effectLabel(code);

  return `${label}: ${effectDetails(game, code, row)}`;
}

/**
 * 把 "标签 = 值" / "标签: 值" 的格式化文本拆成表格行。
 */
export function splitDetailText(text: string): {
  label: string;
  value: string;
} {
  const equals = text.lastIndexOf(" = ");

  if (equals > 0) {
    return {
      label: text.slice(0, equals),
      value: text.slice(equals + 3),
    };
  }

  const colon = text.indexOf(": ");

  if (colon > 0) {
    return {
      label: text.slice(0, colon),
      value: text.slice(colon + 2),
    };
  }

  return { label: "", value: text };
}
