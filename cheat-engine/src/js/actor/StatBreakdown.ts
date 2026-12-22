// 角色属性来源拆解：把最终属性拆成基础（等级 / 职业）、直接加点、装备、
// 特性倍率与状态增益几部分，方便调试改版职业 / 装备 / 状态效果。
import { getGameWindow } from "../message/MessageLogRuntime.js";

const DEFAULT_PARAMS = ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"];

export interface ParamBreakdownRow {
  id: number;
  name: string;
  total: number;
  base: number;
  paramPlus: number;
  equipment: number;
  traits: number;
  states: number;
  rounding: number;
  paramRate: number;
  buffRate: number;
}

export interface EquipmentBonusRow {
  id: number;
  name: string;
  value: number;
}

function globalScope(): any {
  try {
    return (
      getGameWindow() || (typeof window !== "undefined" ? window : globalThis)
    );
  } catch (error: any) {
    return globalThis;
  }
}

function finite(value: any, fallback = 0): number {
  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
}

function callNumber(
  record: any,
  method: string,
  ...args: any[]
): number | null {
  try {
    if (record && typeof record[method] === "function") {
      const value = Number(record[method](...args));

      return Number.isFinite(value) ? value : null;
    }
  } catch (error: any) {
    // ignore
  }

  return null;
}

function defaultParamNames(): string[] {
  try {
    const terms = globalScope().$dataSystem && globalScope().$dataSystem.terms;
    const names = terms && terms.params;

    if (Array.isArray(names) && names.length > 0) {
      return names.map((name: any, index: number) =>
        String(name || `Param ${index}`),
      );
    }
  } catch (error: any) {
    // 使用默认名称
  }

  return DEFAULT_PARAMS.slice();
}

function equippedItems(actor: any): any[] {
  try {
    if (actor && typeof actor.equips === "function") {
      const equips = actor.equips();

      if (Array.isArray(equips)) {
        return equips;
      }
    }
  } catch (error: any) {
    // ignore
  }

  return [];
}

function equipBonusFor(actor: any, paramId: number): number {
  let bonus = 0;

  for (const item of equippedItems(actor)) {
    if (!item || !Array.isArray(item.params)) {
      continue;
    }

    bonus += finite(item.params[paramId], 0);
  }

  return bonus;
}

function fallbackBase(actor: any, paramId: number): number {
  try {
    if (actor && typeof actor.currentClass === "function") {
      const klass = actor.currentClass();
      const curve =
        klass && Array.isArray(klass.params) ? klass.params[paramId] : null;
      const level = Math.max(1, Math.floor(finite(actor.level, 1)));

      if (Array.isArray(curve)) {
        return finite(curve[Math.min(level, curve.length - 1)], 0);
      }
    }
  } catch (error: any) {
    // ignore
  }

  return 0;
}

export function readParamBreakdown(
  actor: any,
  paramId: number,
  name?: string,
): ParamBreakdownRow {
  const id = Math.max(0, Math.floor(Number(paramId) || 0));
  const base = callNumber(actor, "paramBase", id) ?? fallbackBase(actor, id);
  const paramPlusRaw =
    actor && Array.isArray(actor._paramPlus) ? actor._paramPlus[id] : 0;
  const paramPlus = finite(paramPlusRaw, 0);
  const equipment = equipBonusFor(actor, id);
  const paramRate = callNumber(actor, "paramRate", id) ?? 1;
  const buffRate = callNumber(actor, "paramBuffRate", id) ?? 1;
  const preRate = base + paramPlus + equipment;
  const states = preRate * (buffRate - 1) * paramRate;
  const traits = preRate * (paramRate - 1) * buffRate;
  const computed = preRate * paramRate * buffRate;
  const total = callNumber(actor, "param", id) ?? Math.round(computed);
  const rounding = total - (base + paramPlus + equipment + traits + states);

  return {
    id,
    name: name || defaultParamNames()[id] || `Param ${id}`,
    total,
    base,
    paramPlus,
    equipment,
    traits,
    states,
    rounding,
    paramRate,
    buffRate,
  };
}

export function readActorParamBreakdowns(
  actor: any,
  names?: string[] | null,
): ParamBreakdownRow[] {
  if (!actor) {
    return [];
  }

  const paramNames =
    Array.isArray(names) && names.length > 0 ? names : defaultParamNames();
  let count = Math.max(paramNames.length, 8);

  try {
    if (Array.isArray(actor._paramPlus)) {
      count = Math.max(count, actor._paramPlus.length);
    }
  } catch (error: any) {
    // ignore
  }

  const rows: ParamBreakdownRow[] = [];

  for (let index = 0; index < count; index++) {
    rows.push(readParamBreakdown(actor, index, paramNames[index]));
  }

  return rows;
}

/**
 * 单件装备的属性加成行；没有属性加成时返回空数组。
 */
export function readEquipmentParamBonus(
  item: any,
  paramNames?: string[] | null,
): EquipmentBonusRow[] {
  if (!item || !Array.isArray(item.params)) {
    return [];
  }

  const names =
    Array.isArray(paramNames) && paramNames.length > 0
      ? paramNames
      : defaultParamNames();
  const rows: EquipmentBonusRow[] = [];

  for (let index = 0; index < item.params.length; index++) {
    const value = finite(item.params[index], 0);

    if (value === 0) {
      continue;
    }

    rows.push({
      id: index,
      name: names[index] || `Param ${index}`,
      value,
    });
  }

  return rows;
}

export function formatBreakdownDelta(value: unknown): string {
  const number = Number(value);

  if (!Number.isFinite(number) || Math.abs(number) < 0.05) {
    return "0";
  }

  const rounded = Math.round(number * 10) / 10;

  return `${rounded > 0 ? "+" : ""}${rounded}`;
}
