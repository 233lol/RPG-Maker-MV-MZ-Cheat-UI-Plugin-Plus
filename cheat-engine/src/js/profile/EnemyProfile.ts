// 敌人档案的只读快照。
//
// 只读取 $dataEnemies 并生成纯文本行，不修改游戏数据；插件改写过的行动 /
// 掉落结构最多让对应行被跳过，档案本身仍然可以打开。

import { readTraitRows } from "./TraitSummary.js";
import type { ProfileTraitRow } from "./TraitSummary.js";
import { t } from "../strings.js";
import { getGameWindow } from "../message/MessageLogRuntime.js";
import { finiteNumber } from "../Tools.js";

const DEFAULT_PARAMS = ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"];

const DROP_TABLES: Record<
  number,
  { table: string; kind: string; label: string }
> = {
  1: { table: "$dataItems", kind: "item", label: "Item" },
  2: { table: "$dataWeapons", kind: "weapon", label: "Weapon" },
  3: { table: "$dataArmors", kind: "armor", label: "Armor" },
};

export type EnemyProfileAttribute = { id: number; name: string; value: number };

export type EnemyProfileAction = {
  index: number;
  skillId: number;
  name: string;
  rating: number;
  condition: string;
  mpCost: number;
  tpCost: number;
  successRate: number;
  repeats: number;
  damageType: number;
  formula: string;
  elementName: string;
};

export type EnemyProfileDrop = {
  index: number;
  kind: string;
  itemId: number;
  name: string;
  denominator: number;
  chance: number;
  chanceText: string;
};

export type EnemyProfile = {
  id: number;
  name: string;
  description: string;
  exp: number;
  gold: number;
  attributes: EnemyProfileAttribute[];
  art: { battler: boolean };
  actions: EnemyProfileAction[];
  drops: EnemyProfileDrop[];
  traits: ProfileTraitRow[];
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

function switchNames(): string[] {
  try {
    const list =
      globalScope().$dataSystem && globalScope().$dataSystem.switches;

    return Array.isArray(list) ? list : [];
  } catch (error: any) {
    return [];
  }
}

function listName(list: any[], id: number, fallback: string): string {
  const name = list[id];

  return typeof name === "string" && name ? name : fallback;
}

function paramNames(): string[] {
  return termList("params", DEFAULT_PARAMS);
}

function nonNegativeNumber(value: any): number {
  const number = finiteNumber(value, 0);

  return number > 0 ? number : 0;
}

function readAttributes(record: any): EnemyProfileAttribute[] {
  const params = Array.isArray(record && record.params) ? record.params : [];
  const names = paramNames();
  const count = Math.max(params.length, 8);
  const rows: EnemyProfileAttribute[] = [];

  for (let index = 0; index < count; index++) {
    const value = Number(params[index]);

    if (Number.isFinite(value)) {
      rows.push({
        id: index,
        name: names[index] || `Param ${index}`,
        value,
      });
    }
  }

  return rows;
}

function readArt(record: any) {
  const battlerName =
    record && record.battlerName ? String(record.battlerName) : "";

  return { battler: !!battlerName };
}

function readDrops(record: any): EnemyProfileDrop[] {
  const drops = Array.isArray(record && record.dropItems)
    ? record.dropItems
    : [];
  const rows: EnemyProfileDrop[] = [];

  for (let index = 0; index < drops.length; index++) {
    const drop = drops[index];

    if (!drop) {
      continue;
    }

    const kind = Number(drop.kind);
    const target = DROP_TABLES[kind];

    if (!target) {
      continue;
    }

    const itemId = finiteNumber(drop.dataId, 0);
    const item = safeRecord(target.table, itemId);
    const denominator = finiteNumber(drop.denominator, 0);
    let chance = 0;
    let chanceText = t("profile.chanceUnknown");

    if (denominator === 1) {
      chance = 100;
      chanceText = t("profile.chanceAlways");
    } else if (denominator > 1) {
      chance = Math.round((100 / denominator) * 10) / 10;
      chanceText = t("profile.chanceIn", {
        denominator,
        percent: chance,
      });
    }

    rows.push({
      index,
      kind: target.kind,
      itemId,
      name:
        item && item.name ? String(item.name) : `${target.label} #${itemId}`,
      denominator,
      chance,
      chanceText,
    });
  }

  return rows;
}

function stateName(id: number): string {
  const row = safeRecord("$dataStates", id);

  return row && row.name ? String(row.name) : `State ${id}`;
}

function percentRatio(value: any): number {
  let ratio = finiteNumber(value, 0);

  if (ratio < 0) {
    ratio = 0;
  } else if (ratio > 1) {
    ratio = 1;
  }

  return Math.round(ratio * 1000) / 10;
}

function actionCondition(action: any): string {
  const type = finiteNumber(action && action.conditionType, 0);
  const first = action && action.conditionParam1;
  const second = action && action.conditionParam2;

  switch (type) {
    case 1:
      return t("profile.actionTurn", { turn: nonNegativeNumber(first) });
    case 2:
      return t("profile.actionHp", {
        min: percentRatio(first),
        max: percentRatio(second),
      });
    case 3:
      return t("profile.actionMp", {
        min: percentRatio(first),
        max: percentRatio(second),
      });
    case 4:
      return t("profile.actionState", {
        name: stateName(finiteNumber(first, 0)),
      });
    case 5:
      return t("profile.actionPartyLevel", {
        level: nonNegativeNumber(first),
      });
    case 6: {
      const id = finiteNumber(first, 0);

      return t("profile.actionSwitch", {
        name: listName(switchNames(), id, `Switch ${id}`),
      });
    }
    default:
      return t("profile.actionAlways");
  }
}

function readActions(record: any): EnemyProfileAction[] {
  const actions = Array.isArray(record && record.actions) ? record.actions : [];
  const rows: EnemyProfileAction[] = [];

  for (let index = 0; index < actions.length; index++) {
    const action = actions[index];

    if (!action) {
      continue;
    }

    const skillId = finiteNumber(action.skillId, 0);

    if (skillId <= 0) {
      continue;
    }

    const skill = safeRecord("$dataSkills", skillId);
    const damage =
      skill && skill.damage && typeof skill.damage === "object"
        ? skill.damage
        : {};
    const elementId = finiteNumber(damage.elementId, 0);
    const elements = (() => {
      try {
        const list =
          globalScope().$dataSystem && globalScope().$dataSystem.elements;

        return Array.isArray(list) ? list : [];
      } catch (error: any) {
        return [];
      }
    })();

    rows.push({
      index,
      skillId,
      name: skill && skill.name ? String(skill.name) : `Skill #${skillId}`,
      rating: finiteNumber(action.rating, 0),
      condition: actionCondition(action),
      mpCost: nonNegativeNumber(skill && skill.mpCost),
      tpCost: nonNegativeNumber(skill && skill.tpCost),
      successRate: finiteNumber(skill && skill.successRate, 100),
      repeats: Math.max(1, finiteNumber(skill && skill.repeats, 1)),
      damageType: nonNegativeNumber(damage.type),
      formula:
        typeof damage.formula === "string" ? damage.formula.slice(0, 240) : "",
      elementName:
        elementId > 0
          ? listName(elements, elementId, `Element #${elementId}`)
          : "",
    });
  }

  return rows;
}

/**
 * 读取一个敌人记录的档案快照；ID 无效或记录不存在时返回 null。
 */
export function readEnemyProfile(enemyId: number): EnemyProfile | null {
  const id = Number(enemyId);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  const record = safeRecord("$dataEnemies", id);

  if (!record) {
    return null;
  }

  return {
    id,
    name: record.name ? String(record.name) : `Enemy #${id}`,
    description:
      typeof record.description === "string"
        ? record.description
        : typeof record.profile === "string"
          ? record.profile
          : "",
    exp: nonNegativeNumber(record.exp),
    gold: nonNegativeNumber(record.gold),
    attributes: readAttributes(record),
    art: readArt(record),
    actions: readActions(record),
    drops: readDrops(record),
    traits: readTraitRows(record.traits),
  };
}
