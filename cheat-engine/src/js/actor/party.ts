// 队伍成员 / 战斗成员 / 可用角色的纯逻辑。

export function getActorId(actor: any): number {
  if (!actor) {
    return 0;
  }

  try {
    if (typeof actor.actorId === "function") {
      return Number(actor.actorId()) || 0;
    }
  } catch (error: any) {
    // 继续用内部字段
  }

  return Number(actor._actorId) || 0;
}

function getMembers(party: any): any[] {
  if (!party || typeof party.members !== "function") {
    return [];
  }

  try {
    const members = party.members();
    return Array.isArray(members) ? members : [];
  } catch (error: any) {
    return [];
  }
}

export function getPartyMemberIds(party: any): number[] {
  return getMembers(party)
    .map((actor) => getActorId(actor))
    .filter((id) => id > 0);
}

export function getMaxBattleMembers(party: any): number {
  if (!party || typeof party.maxBattleMembers !== "function") {
    return 0;
  }

  try {
    return Number(party.maxBattleMembers()) || 0;
  } catch (error: any) {
    return 0;
  }
}

/**
 * 队伍表格行。index 是原始队伍顺序，用于上移 / 下移。
 */
export function getPartyRows(
  party: any,
  dataActors: any,
  dataClasses: any,
): Array<{
  index: number;
  id: number;
  name: string;
  className: string;
  level: number;
  battleMember: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
}> {
  const members = getMembers(party);
  const maxBattleMembers = getMaxBattleMembers(party);

  return members.map((actor, index) => {
    const id = getActorId(actor);
    const actorData = dataActors && id ? dataActors[id] : null;

    let className = "";
    try {
      const currentClass =
        typeof actor?.currentClass === "function"
          ? actor.currentClass()
          : actor?.currentClass;
      if (currentClass && currentClass.name) {
        className = String(currentClass.name);
      }
    } catch (error: any) {
      className = "";
    }

    if (!className) {
      const classId = Number(actor?._classId) || 0;
      const classData = dataClasses && classId ? dataClasses[classId] : null;
      className = String(classData?.name ?? "");
    }

    const rawName =
      typeof actor?.name === "function" ? actor.name() : actor?.name;

    return {
      index,
      id,
      name: String(rawName ?? actorData?.name ?? `#${id}`),
      className,
      level: Number(actor?.level) || 0,
      battleMember: maxBattleMembers > 0 && index < maxBattleMembers,
      canMoveUp: index > 0,
      canMoveDown: index < members.length - 1,
    };
  });
}

/**
 * 还没加入队伍的角色（从数据库里取）。
 */
export function getAvailableActors(
  party: any,
  dataActors: any,
): Array<{ id: number; name: string }> {
  const memberIds = new Set(getPartyMemberIds(party));
  const list = Array.isArray(dataActors) ? dataActors : [];

  return list
    .filter((actor) => actor && Number(actor.id) > 0)
    .filter((actor) => !memberIds.has(Number(actor.id)))
    .map((actor) => ({
      id: Number(actor.id),
      name: String(actor.name || `#${actor.id}`),
    }));
}

/**
 * 至少保留一名队伍成员，避免把游戏状态改坏。
 */
export function canRemovePartyMember(party: any): boolean {
  return getPartyMemberIds(party).length > 1;
}

export function isPartyInBattle(party: any): boolean {
  try {
    return !!(
      party &&
      typeof party.inBattle === "function" &&
      party.inBattle()
    );
  } catch (error: any) {
    return false;
  }
}

function isActorAlive(actor: any): boolean {
  try {
    if (actor && typeof actor.isAlive === "function") {
      return !!actor.isAlive();
    }
  } catch (error: any) {
    // 回退到 HP 字段
  }

  const hp = Number(actor && (actor.hp ?? actor._hp));

  return Number.isFinite(hp) ? hp > 0 : true;
}

/**
 * 移除指定角色是否安全：不在战斗中、不是最后一名成员，且移除后至少还留
 * 一名存活成员（除非要移除的角色本身已经倒下）。
 */
export function canRemovePartyActor(party: any, actorId: number): boolean {
  if (isPartyInBattle(party)) {
    return false;
  }

  const members = getMembers(party);
  const id = Number(actorId);

  if (!Number.isInteger(id) || id <= 0 || members.length <= 1) {
    return false;
  }

  const target = members.find((actor) => getActorId(actor) === id);

  if (!target) {
    return false;
  }

  if (!isActorAlive(target)) {
    return true;
  }

  return members.some(
    (actor) => getActorId(actor) !== id && isActorAlive(actor),
  );
}

export function getSwapTargetIndex(
  length: number,
  index: number,
  offset: number,
): number | null {
  const target = index + offset;

  if (!Number.isInteger(target) || target < 0 || target >= length) {
    return null;
  }

  return target;
}
