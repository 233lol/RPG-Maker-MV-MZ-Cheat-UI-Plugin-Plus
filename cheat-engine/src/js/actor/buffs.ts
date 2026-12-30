// 角色能力增减益（Buff / Debuff）读写。
//
// RPG Maker 把 8 项能力的增减益分别存在 `_buffs`（-2 ~ +2）和
// `_buffTurns`（剩余回合）。这里统一处理边界、默认值和引擎刷新，
// 面板和测试只面对普通数组，不直接摸引擎内部字段。

export const PARAM_COUNT = 8;
export const MAX_BUFF_TURNS = 999;

export const BUFF_PARAM_FIELDS = [
  "mhp",
  "mmp",
  "atk",
  "def",
  "mat",
  "mdf",
  "agi",
  "luk",
] as const;

const LEVEL_RATES: Record<number, number> = {
  [-2]: 0.5,
  [-1]: 0.75,
  0: 1,
  1: 1.25,
  2: 1.5,
};

export type ActorBuffRow = {
  id: number;
  field: string;
  name: string;
  level: number;
  turns: number;
  rate: number;
};

export function clampBuffLevel(value: unknown): number {
  const level = Math.trunc(Number(value) || 0);

  return Math.max(-2, Math.min(2, Number.isFinite(level) ? level : 0));
}

export function clampBuffTurns(value: unknown): number {
  const turns = Math.trunc(Number(value) || 0);

  if (!Number.isFinite(turns) || turns <= 0) {
    return 1;
  }

  return Math.min(MAX_BUFF_TURNS, turns);
}

export function buffRateForLevel(level: unknown): number {
  return LEVEL_RATES[clampBuffLevel(level)] ?? 1;
}

function buffCount(actor: any): number {
  const arrays = [actor && actor._buffs, actor && actor._buffTurns];

  for (const list of arrays) {
    if (Array.isArray(list) && list.length > PARAM_COUNT) {
      return Math.trunc(list.length);
    }
  }

  return PARAM_COUNT;
}

function refreshActor(actor: any): void {
  try {
    if (actor && typeof actor.refresh === "function") {
      actor.refresh();
    }
  } catch (error: any) {
    // 引擎对象尚未初始化时刷新失败不应中断作弊面板。
  }
}

export function readActorBuffs(
  actor: any,
  paramNames?: unknown,
): ActorBuffRow[] {
  if (!actor || typeof actor !== "object") {
    return [];
  }

  const names = Array.isArray(paramNames) ? paramNames : [];
  const buffs = Array.isArray(actor._buffs) ? actor._buffs : [];
  const turns = Array.isArray(actor._buffTurns) ? actor._buffTurns : [];
  const count = buffCount(actor);
  const rows: ActorBuffRow[] = [];

  for (let id = 0; id < count; id++) {
    const level = clampBuffLevel(buffs[id]);
    let rate = buffRateForLevel(level);

    try {
      if (typeof actor.paramBuffRate === "function") {
        const engineRate = Number(actor.paramBuffRate(id));
        if (Number.isFinite(engineRate) && engineRate > 0) {
          rate = engineRate;
        }
      }
    } catch (error: any) {
      // 使用按等级计算的默认倍率。
    }

    const rawTurns = Math.trunc(Number(turns[id]) || 0);

    rows.push({
      id,
      field: BUFF_PARAM_FIELDS[id] || `param${id}`,
      name: String(names[id] || BUFF_PARAM_FIELDS[id] || `Param ${id + 1}`),
      level,
      turns: level === 0 ? 0 : Math.max(1, rawTurns),
      rate,
    });
  }

  return rows;
}

export function setActorBuff(
  actor: any,
  paramId: unknown,
  level: unknown,
  turns?: unknown,
): boolean {
  if (!actor || typeof actor !== "object") {
    return false;
  }

  const id = Math.trunc(Number(paramId));

  if (!Number.isFinite(id) || id < 0 || id >= buffCount(actor)) {
    return false;
  }

  const normalizedLevel = clampBuffLevel(level);
  const normalizedTurns =
    normalizedLevel === 0
      ? 0
      : clampBuffTurns(
          turns === undefined || turns === null
            ? actor._buffTurns && actor._buffTurns[id]
            : turns,
        );

  if (!Array.isArray(actor._buffs)) {
    actor._buffs = new Array(PARAM_COUNT).fill(0);
  }
  if (!Array.isArray(actor._buffTurns)) {
    actor._buffTurns = new Array(PARAM_COUNT).fill(0);
  }

  actor._buffs[id] = normalizedLevel;
  actor._buffTurns[id] = normalizedTurns;
  refreshActor(actor);

  return true;
}

export function clearActorBuffs(actor: any): boolean {
  if (!actor || typeof actor !== "object") {
    return false;
  }

  const count = buffCount(actor);

  if (!Array.isArray(actor._buffs)) {
    actor._buffs = new Array(count).fill(0);
  }
  if (!Array.isArray(actor._buffTurns)) {
    actor._buffTurns = new Array(count).fill(0);
  }

  for (let id = 0; id < count; id++) {
    actor._buffs[id] = 0;
    actor._buffTurns[id] = 0;
  }

  refreshActor(actor);

  return true;
}
