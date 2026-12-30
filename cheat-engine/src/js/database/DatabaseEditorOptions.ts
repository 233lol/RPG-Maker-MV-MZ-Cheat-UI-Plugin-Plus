// 数据库编辑器下拉框使用的选项集合。全部返回新数组，方便直接交给 Vuetify。

import {
  EFFECT_CODES,
  TRAIT_CODES,
  effectLabel,
  traitLabel,
} from "./DatabaseDetails.js";
import type { DatabaseReferences } from "./DatabaseEditorState.js";
import { t } from "../strings.js";
import type { TranslationKey } from "../strings.js";

export type DatabaseEditorOption = { title: string; value: number };

function tk(key: string, params?: Record<string, unknown>): string {
  return t(key as TranslationKey, params || {});
}

function fromRows(
  rows: Array<{ id: number; name: string }>,
): DatabaseEditorOption[] {
  return rows.map((row) => ({ title: row.name, value: row.id }));
}

const SCOPE_KEYS = [
  "none",
  "oneEnemy",
  "allEnemies",
  "oneAlly",
  "allAllies",
  "oneDeadAlly",
  "allDeadAllies",
  "user",
  "oneAllyOrUser",
  "allAlliesOrUser",
  "oneDeadAlly",
  "allDeadAllies",
] as const;

const OCCASION_KEYS = ["always", "battleOnly", "menuOnly", "never"] as const;

const HIT_TYPE_KEYS = ["certain", "physical", "magical"] as const;

const DAMAGE_TYPE_KEYS = [
  "physicalHp",
  "magicalHp",
  "certainHp",
  "physicalMp",
  "magicalMp",
  "certainMp",
] as const;

const CONDITION_KEYS = [
  "always",
  "turn",
  "hp",
  "mp",
  "state",
  "partyLevel",
  "switch",
] as const;

const DROP_KIND_KEYS = ["none", "item", "weapon", "armor"] as const;

const SLOT_TYPE_KEYS = ["normal", "dualWield", "doubleAttack"] as const;
const SPECIAL_FLAG_KEYS = [
  "autoBattle",
  "guard",
  "substitute",
  "preserveTp",
] as const;
const COLLAPSE_KEYS = ["normal", "boss", "instant", "noDisappear"] as const;
const PARTY_ABILITY_KEYS = [
  "encounterHalf",
  "encounterNone",
  "cancelSurprise",
  "raisePreemptive",
  "goldDouble",
  "dropDouble",
] as const;

function keyedOptions(prefix: string, keys: readonly string[]) {
  return keys.map((key, value) => ({
    title: tk(`${prefix}.${key}`),
    value,
  }));
}

export function scopeOptions(): DatabaseEditorOption[] {
  const options = keyedOptions("tcg.scope", SCOPE_KEYS);

  for (let value = SCOPE_KEYS.length; value <= 14; value++) {
    options.push({
      title: tk("databaseEditor.customScope", { value }),
      value,
    });
  }

  return options;
}

export function hitTypeOptions(): DatabaseEditorOption[] {
  return keyedOptions("tcg.hitType", HIT_TYPE_KEYS);
}

export function damageTypeOptions(): DatabaseEditorOption[] {
  return [
    { title: tk("databaseEditor.noDamage"), value: 0 },
    ...DAMAGE_TYPE_KEYS.map((key, index) => ({
      title: tk(`tcg.damageType.${key}`),
      value: index + 1,
    })),
  ];
}

export function occasionOptions(): DatabaseEditorOption[] {
  return keyedOptions("tcg.value", OCCASION_KEYS);
}

export function conditionOptions(): DatabaseEditorOption[] {
  return keyedOptions("databaseEditor.condition", CONDITION_KEYS);
}

export function dropKindOptions(): DatabaseEditorOption[] {
  return keyedOptions("databaseEditor.dropKind", DROP_KIND_KEYS);
}

export function itemTypeOptions(): DatabaseEditorOption[] {
  return [
    { title: tk("databaseEditor.itemType.normal"), value: 1 },
    { title: tk("databaseEditor.itemType.key"), value: 2 },
  ];
}

export function weaponTypeOptions(
  references: DatabaseReferences,
): DatabaseEditorOption[] {
  return fromRows(references.weaponTypes || []);
}

export function armorTypeOptions(
  references: DatabaseReferences,
): DatabaseEditorOption[] {
  return fromRows(references.armorTypes || []);
}

export function equipTypeOptions(
  references: DatabaseReferences,
): DatabaseEditorOption[] {
  return fromRows(references.equipTypes || []);
}

export function skillTypeOptions(
  references: DatabaseReferences,
): DatabaseEditorOption[] {
  return fromRows(references.skillTypes || []);
}

export function animationOptions(
  references: DatabaseReferences,
): DatabaseEditorOption[] {
  return [
    { title: tk("databaseEditor.noAnimation"), value: -1 },
    ...fromRows(references.animations || []),
  ];
}

export function traitCodeOptions(): DatabaseEditorOption[] {
  return TRAIT_CODES.map((code) => ({
    title: traitLabel(code),
    value: code,
  }));
}

export function effectCodeOptions(): DatabaseEditorOption[] {
  return EFFECT_CODES.map((code) => ({
    title: effectLabel(code),
    value: code,
  }));
}

/**
 * traits 行的 dataId 是“按 code 变化含义”的引用；返回 null 时 UI 使用数字输入。
 */
export function traitDataOptions(
  code: number,
  references: DatabaseReferences,
): DatabaseEditorOption[] | null {
  if (code === 11 || code === 31) {
    return fromRows(references.elements || []);
  }

  if (code === 12 || code === 21) {
    return fromRows(references.params || []);
  }

  if (code === 22) {
    return fromRows(references.xparams || []);
  }

  if (code === 23) {
    return fromRows(references.sparams || []);
  }

  if (code === 13 || code === 14 || code === 32) {
    return fromRows(references.states || []);
  }

  if (code === 41 || code === 42) {
    return fromRows(references.skillTypes || []);
  }

  if (code === 35 || code === 43 || code === 44) {
    return fromRows(references.skills || []);
  }

  if (code === 51) {
    return fromRows(references.weaponTypes || []);
  }

  if (code === 52) {
    return fromRows(references.armorTypes || []);
  }

  if (code === 53 || code === 54) {
    return fromRows(references.equipTypes || []);
  }

  if (code === 55) {
    return keyedOptions("database.slotType", SLOT_TYPE_KEYS);
  }

  if (code === 62) {
    return keyedOptions("database.specialFlag", SPECIAL_FLAG_KEYS);
  }

  if (code === 63) {
    return keyedOptions("database.collapse", COLLAPSE_KEYS);
  }

  if (code === 64) {
    return keyedOptions("database.partyAbility", PARTY_ABILITY_KEYS);
  }

  return null;
}

/**
 * effects 行的 dataId 引用；返回 null 时 UI 使用数字输入。
 */
export function effectDataOptions(
  code: number,
  references: DatabaseReferences,
): DatabaseEditorOption[] | null {
  if (code === 21) {
    return [
      { title: tk("database.normalAttackStates"), value: 0 },
      ...fromRows(references.states || []),
    ];
  }

  if (code === 22) {
    return fromRows(references.states || []);
  }

  if (code === 43) {
    return fromRows(references.skills || []);
  }

  if (code === 44) {
    return fromRows(references.commonEvents || []);
  }

  if (code === 31 || code === 32 || code === 33 || code === 34 || code === 42) {
    return fromRows(references.params || []);
  }

  return null;
}

export function actionConditionParamOptions(
  conditionType: number,
  references: DatabaseReferences,
): DatabaseEditorOption[] | null {
  if (conditionType === 4) {
    return fromRows(references.states || []);
  }

  if (conditionType === 6) {
    return fromRows(references.switches || []);
  }

  return null;
}

export function dropDataOptions(
  kind: number,
  references: DatabaseReferences,
): DatabaseEditorOption[] | null {
  if (kind === 1) {
    return fromRows(references.items || []);
  }

  if (kind === 2) {
    return fromRows(references.weapons || []);
  }

  if (kind === 3) {
    return fromRows(references.armors || []);
  }

  return null;
}
