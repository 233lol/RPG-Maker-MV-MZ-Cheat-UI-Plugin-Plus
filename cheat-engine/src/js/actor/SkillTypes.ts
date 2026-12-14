// 角色技能类型：开启 / 封印，以及职业升级技能列表。
//
// RPG Maker 没有提供修改「角色额外技能类型」的公开方法，所以这里对
// Game_Actor.prototype 做一次轻量包装：
//   - addedSkillTypes() 追加用户开启的类型；
//   - isSkillTypeSealed() 优先使用用户的开启 / 封印选择。
// 覆盖表只存在当前会话里，不改存档数据结构。

export interface ActorSkillTypeRow {
  id: number;
  name: string;
  added: boolean;
  sealed: boolean;
  usable: boolean;
  hasSkills: boolean;
}

export interface ClassLearningRow {
  level: number;
  skillId: number;
  name: string;
  learned: boolean;
}

interface SkillTypeOverride {
  added: Set<number>;
  sealed: Set<number>;
  opened: Set<number>;
}

const overrides = new Map<number, SkillTypeOverride>();
const PATCH_FLAG = "__cheatSkillTypePatched";

function actorIdOf(actor: any): number {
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

function overrideFor(actorId: number): SkillTypeOverride {
  let entry = overrides.get(actorId);

  if (!entry) {
    entry = { added: new Set(), sealed: new Set(), opened: new Set() };
    overrides.set(actorId, entry);
  }

  return entry;
}

function currentProto(): any {
  try {
    if (
      typeof Game_Actor !== "undefined" &&
      Game_Actor &&
      Game_Actor.prototype
    ) {
      return Game_Actor.prototype;
    }
  } catch (error: any) {
    // 没有加载引擎时保持纯函数行为
  }

  return null;
}

/**
 * 给 Game_Actor 打补丁。重复调用安全；没有 Game_Actor 时返回 false。
 */
export function ensureActorSkillTypePatches(): boolean {
  const proto = currentProto();

  if (!proto || proto[PATCH_FLAG]) {
    return !!proto;
  }

  const originalAdded = proto.addedSkillTypes;
  const originalSealed = proto.isSkillTypeSealed;

  proto.addedSkillTypes = function () {
    const base =
      typeof originalAdded === "function"
        ? originalAdded.call(this)
        : this._addedSkillTypes || [];
    const entry = overrides.get(actorIdOf(this));

    if (!entry || entry.added.size === 0) {
      return Array.isArray(base) ? base : [];
    }

    return Array.from(
      new Set([
        ...(Array.isArray(base) ? base : []).map((id: any) => Number(id)),
        ...entry.added,
      ]),
    );
  };

  proto.isSkillTypeSealed = function (skillTypeId: any) {
    const id = Number(skillTypeId);
    const entry = overrides.get(actorIdOf(this));

    if (entry && entry.sealed.has(id)) {
      return true;
    }

    if (entry && entry.opened.has(id)) {
      return false;
    }

    return typeof originalSealed === "function"
      ? !!originalSealed.call(this, skillTypeId)
      : false;
  };

  proto[PATCH_FLAG] = true;
  return true;
}

function addedSkillTypeIds(actor: any): Set<number> {
  try {
    if (actor && typeof actor.addedSkillTypes === "function") {
      const list = actor.addedSkillTypes();

      return new Set(
        (Array.isArray(list) ? list : [])
          .map((id: any) => Number(id))
          .filter((id: number) => id > 0),
      );
    }
  } catch (error: any) {
    // 读取失败按「没有额外类型」处理
  }

  return new Set();
}

export function isActorSkillTypeSealed(actor: any, typeId: number): boolean {
  try {
    return !!(
      actor &&
      typeof actor.isSkillTypeSealed === "function" &&
      actor.isSkillTypeSealed(typeId)
    );
  } catch (error: any) {
    return false;
  }
}

export function isActorSkillTypeUsable(actor: any, typeId: unknown): boolean {
  const id = Number(typeId);

  if (!Number.isInteger(id) || id <= 0) {
    return false;
  }

  return addedSkillTypeIds(actor).has(id) && !isActorSkillTypeSealed(actor, id);
}

/**
 * 读取角色相关的技能类型。只列出「已学技能涉及 / 已开启 / 已封印」的类型，
 * 避免把数据库里几十个用不到的类型全部塞进面板。
 */
export function getActorSkillTypes(
  actor: any,
  dataSystem: any,
): ActorSkillTypeRow[] {
  ensureActorSkillTypePatches();

  const names = Array.isArray(dataSystem && dataSystem.skillTypes)
    ? dataSystem.skillTypes
    : [];
  const added = addedSkillTypeIds(actor);
  let learnedTypes = new Set<number>();

  try {
    const skills =
      actor && typeof actor.skills === "function" ? actor.skills() : [];

    learnedTypes = new Set(
      (Array.isArray(skills) ? skills : [])
        .map((skill: any) => Number(skill && skill.stypeId))
        .filter((id: number) => id > 0),
    );
  } catch (error: any) {
    learnedTypes = new Set();
  }

  const rows: ActorSkillTypeRow[] = [];

  names.forEach((name: any, id: number) => {
    if (id <= 0) {
      return;
    }

    const sealed = isActorSkillTypeSealed(actor, id);
    const isAdded = added.has(id);

    if (!isAdded && !sealed && !learnedTypes.has(id)) {
      return;
    }

    rows.push({
      id,
      name: String(name || `#${id}`),
      added: isAdded,
      sealed,
      usable: isAdded && !sealed,
      hasSkills: learnedTypes.has(id),
    });
  });

  return rows;
}

/**
 * 开启或封印某角色的技能类型。返回 false 表示角色 / 类型无效。
 */
export function setActorSkillTypeEnabled(
  actor: any,
  typeId: unknown,
  enabled: boolean,
): boolean {
  ensureActorSkillTypePatches();

  const id = Number(typeId);

  if (!Number.isInteger(id) || id <= 0 || !actor) {
    return false;
  }

  const actorId = actorIdOf(actor);

  if (actorId <= 0) {
    return false;
  }

  const entry = overrideFor(actorId);

  if (enabled) {
    entry.added.add(id);
    entry.opened.add(id);
    entry.sealed.delete(id);
  } else {
    entry.sealed.add(id);
    entry.opened.delete(id);
  }

  return true;
}

export function getClassLearnings(
  actor: any,
  dataSkills: any,
): ClassLearningRow[] {
  let learnings: any[] = [];

  try {
    const currentClass =
      actor && typeof actor.currentClass === "function"
        ? actor.currentClass()
        : null;

    learnings = Array.isArray(currentClass && currentClass.learnings)
      ? currentClass.learnings
      : [];
  } catch (error: any) {
    learnings = [];
  }

  const skills = Array.isArray(dataSkills) ? dataSkills : [];

  return learnings
    .map((learning: any) => {
      const skillId = Number(learning && learning.skillId);
      const skill = skillId > 0 ? skills[skillId] : null;

      if (!skill) {
        return null;
      }

      let learned = false;

      try {
        learned =
          typeof actor.isLearnedSkill === "function" &&
          !!actor.isLearnedSkill(skillId);
      } catch (error: any) {
        learned = false;
      }

      return {
        level: Number(learning.level) || 1,
        skillId,
        name: String(skill.name || `#${skillId}`),
        learned,
      } as ClassLearningRow;
    })
    .filter((row: ClassLearningRow | null): row is ClassLearningRow => !!row)
    .sort(
      (left, right) => left.level - right.level || left.skillId - right.skillId,
    );
}
