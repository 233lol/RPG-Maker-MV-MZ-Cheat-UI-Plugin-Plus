// 敌人 / 技能 / 职业数据库的受控编辑层。
//
// 只允许修改白名单字段，并在写入 $dataXxx 前做完整校验。每个字段第一次被
// 修改时记录原值，因此「重置」可以精确还原；存档时把已修改字段写进存档
// 内容，读档 / 新游戏时自动恢复或回滚，避免污染原始游戏文件。

import { getGameWindow } from "../message/MessageLogRuntime.js";
import { cloneJson as clone } from "../JsonClone.js";

export type DatabaseKind =
  "enemy" | "skill" | "class" | "state" | "item" | "weapon" | "armor";

export type DatabaseRow = {
  id: number;
  name: string;
  edited: boolean;
};

export type DatabaseReferenceRow = { id: number; name: string };

export type DatabaseOverrideEntry = {
  kind: DatabaseKind;
  id: number;
  patch: Record<string, any>;
};

type BaselineValue = { present: boolean; value: any };
type OverrideEntry = {
  kind: DatabaseKind;
  id: number;
  baseline: Record<string, BaselineValue>;
  patch: Record<string, any>;
};

const DATABASES: Record<DatabaseKind, string> = {
  enemy: "$dataEnemies",
  skill: "$dataSkills",
  class: "$dataClasses",
  state: "$dataStates",
  item: "$dataItems",
  weapon: "$dataWeapons",
  armor: "$dataArmors",
};

const EDITABLE: Record<DatabaseKind, string[]> = {
  enemy: [
    "name",
    "description",
    "params",
    "exp",
    "gold",
    "actions",
    "traits",
    "dropItems",
  ],
  skill: [
    "name",
    "description",
    "mpCost",
    "tpCost",
    "successRate",
    "repeats",
    "speed",
    "tpGain",
    "scope",
    "hitType",
    "stypeId",
    "occasion",
    "animationId",
    "damage",
    "effects",
    "traits",
    "message1",
    "message2",
  ],
  class: ["name", "params", "expParams", "learnings", "traits"],
  state: [
    "name",
    "iconIndex",
    "restriction",
    "priority",
    "removeAtBattleEnd",
    "removeByDamage",
    "removeByWalking",
    "stepsToRemove",
    "maxTurns",
    "motion",
    "overlay",
    "removeByRestriction",
    "message1",
    "message2",
    "message3",
    "message4",
  ],
  item: [
    "name",
    "description",
    "iconIndex",
    "price",
    "consumable",
    "itypeId",
    "scope",
    "occasion",
    "speed",
    "successRate",
    "repeats",
    "tpGain",
    "damage",
    "effects",
    "traits",
    "hitType",
    "animationId",
  ],
  weapon: [
    "name",
    "description",
    "iconIndex",
    "price",
    "wtypeId",
    "etypeId",
    "params",
    "traits",
    "animationId",
  ],
  armor: [
    "name",
    "description",
    "iconIndex",
    "price",
    "atypeId",
    "etypeId",
    "params",
    "traits",
  ],
};

const NUMBER_RANGES: Record<string, [number, number]> = {
  exp: [0, 999999999],
  gold: [0, 999999999],
  mpCost: [0, 999999],
  tpCost: [0, 999999],
  successRate: [0, 100],
  repeats: [1, 100],
  speed: [-99999, 99999],
  tpGain: [-99999, 99999],
  scope: [0, 14],
  hitType: [0, 2],
  stypeId: [0, 99999],
  occasion: [0, 3],
  animationId: [-1, 99999],
  iconIndex: [0, 99999],
  restriction: [0, 4],
  priority: [0, 100],
  stepsToRemove: [0, 999999],
  maxTurns: [0, 999999],
  motion: [0, 3],
  overlay: [0, 2],
  price: [0, 99999999],
  itypeId: [1, 99],
};

const TEXT_FIELDS = new Set([
  "name",
  "description",
  "message1",
  "message2",
  "message3",
  "message4",
]);
const BOOLEAN_FIELDS = new Set([
  "removeAtBattleEnd",
  "removeByDamage",
  "removeByWalking",
  "removeByRestriction",
  "consumable",
]);
const ROW_FIELDS = new Set([
  "actions",
  "traits",
  "effects",
  "learnings",
  "dropItems",
]);

export function databaseEditableFields(kind: DatabaseKind): string[] {
  return EDITABLE[kind].slice();
}

function numberValue(
  value: any,
  label: string,
  min: number,
  max: number,
  integer = true,
): number {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    String(value).trim() === ""
  ) {
    throw new Error(`${label}: enter a number.`);
  }

  const result = Number(value);

  if (
    !Number.isFinite(result) ||
    result < min ||
    result > max ||
    (integer && !Number.isInteger(result))
  ) {
    throw new Error(`${label}: invalid number or range.`);
  }

  return result;
}

function assertSafe(value: any, depth: number): void {
  if (depth > 16) {
    throw new Error("Edit data is too deeply nested.");
  }

  if (!value || typeof value !== "object") {
    return;
  }

  for (const key of Object.keys(value)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      throw new Error("Unsafe edit key.");
    }

    assertSafe(value[key], depth + 1);
  }
}

function asArray(value: any, label: string, max: number): any[] {
  if (!Array.isArray(value) || value.length > max) {
    throw new Error(`${label}: invalid list shape.`);
  }

  return value;
}

function asObject(value: any, label: string): any {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label}: invalid row.`);
  }

  return value;
}

type SharedOverrideState = {
  changes: Map<string, OverrideEntry>;
  installed: boolean;
};

const SHARED_STATE_KEY = "__cheatDatabaseOverrideState";

export function createDatabaseOverrides(provider: () => any) {
  const fallbackState: SharedOverrideState = {
    changes: new Map(),
    installed: false,
  };

  function game(): any {
    try {
      return provider() || getGameWindow() || null;
    } catch (error: any) {
      return null;
    }
  }

  function sharedState(): SharedOverrideState {
    const target = game();

    if (!target) {
      return fallbackState;
    }

    try {
      if (!target[SHARED_STATE_KEY]) {
        Object.defineProperty(target, SHARED_STATE_KEY, {
          configurable: true,
          writable: true,
          value: { changes: new Map(), installed: false },
        });
      }

      return target[SHARED_STATE_KEY];
    } catch (error: any) {
      return fallbackState;
    }
  }

  function changes(): Map<string, OverrideEntry> {
    return sharedState().changes;
  }

  function keyFor(kind: DatabaseKind, id: number): string {
    return `${kind}:${id}`;
  }

  function record(kind: DatabaseKind, id: number): any {
    const table = game() && game()[DATABASES[kind]];

    if (
      !Object.prototype.hasOwnProperty.call(DATABASES, kind) ||
      !Number.isInteger(Number(id)) ||
      Number(id) <= 0 ||
      !table ||
      !table[Number(id)]
    ) {
      throw new Error("Database entry is not available.");
    }

    return table[Number(id)];
  }

  function reference(
    tableName: string,
    value: any,
    label: string,
    allowZero = false,
  ): number {
    const id = numberValue(value, label, allowZero ? 0 : 1, 99999);

    if (id === 0 && allowZero) {
      return id;
    }

    const table = game() && game()[tableName];

    if (!table || !table[id]) {
      throw new Error(`${label}: referenced entry #${id} was not found.`);
    }

    return id;
  }

  function systemReference(
    key: string,
    value: any,
    label: string,
    allowZero = false,
  ): number {
    const id = numberValue(value, label, allowZero ? 0 : 1, 99999);
    const system = game() && game().$dataSystem;
    const list = system && system[key];

    if (id === 0 && allowZero) {
      return id;
    }

    if (
      !Array.isArray(list) ||
      id < 0 ||
      id >= list.length ||
      list[id] === undefined
    ) {
      throw new Error(`${label}: system entry #${id} was not found.`);
    }

    return id;
  }

  function validateTrait(row: any, index: number): any {
    const label = `Trait row ${index + 1}`;
    const result = Object.assign(clone(asObject(row, label)), {
      code: numberValue(row.code, `${label} code`, 1, 99999),
      dataId: numberValue(row.dataId, `${label} dataId`, 0, 99999),
      value: numberValue(row.value, `${label} value`, -999999, 999999, false),
    });
    const tables: Record<number, string> = {
      11: "$elements",
      13: "$dataStates",
      14: "$dataStates",
      31: "$elements",
      32: "$dataStates",
      35: "$dataSkills",
      41: "$skillTypes",
      42: "$skillTypes",
      43: "$dataSkills",
      44: "$dataSkills",
      51: "$weaponTypes",
      52: "$armorTypes",
      53: "$equipTypes",
      54: "$equipTypes",
    };
    const table = tables[result.code];

    if (table === "$elements" || table === "$skillTypes") {
      result.dataId = systemReference(
        table.slice(1),
        result.dataId,
        `${label} dataId`,
      );
    } else if (table === "$weaponTypes") {
      result.dataId = systemReference(
        "weaponTypes",
        result.dataId,
        `${label} dataId`,
      );
    } else if (table === "$armorTypes") {
      result.dataId = systemReference(
        "armorTypes",
        result.dataId,
        `${label} dataId`,
      );
    } else if (table === "$equipTypes") {
      result.dataId = systemReference(
        "equipTypes",
        result.dataId,
        `${label} dataId`,
      );
    } else if (table) {
      result.dataId = reference(table, result.dataId, `${label} dataId`);
    }

    if ([12, 21].includes(result.code)) {
      result.dataId = numberValue(result.dataId, `${label} dataId`, 0, 7);
    } else if ([22, 23].includes(result.code)) {
      result.dataId = numberValue(result.dataId, `${label} dataId`, 0, 9);
    } else if (result.code === 55) {
      result.dataId = numberValue(result.dataId, `${label} dataId`, 0, 2);
    } else if (result.code === 62) {
      result.dataId = numberValue(result.dataId, `${label} dataId`, 0, 3);
    } else if (result.code === 63) {
      result.dataId = numberValue(result.dataId, `${label} dataId`, 0, 3);
    } else if (result.code === 64) {
      result.dataId = numberValue(result.dataId, `${label} dataId`, 0, 5);
    }

    return result;
  }

  function validateEffect(row: any, index: number): any {
    const label = `Effect row ${index + 1}`;
    const result = Object.assign(clone(asObject(row, label)), {
      code: numberValue(row.code, `${label} code`, 1, 99999),
      dataId: numberValue(row.dataId, `${label} dataId`, 0, 99999),
      value1: numberValue(
        row.value1,
        `${label} value1`,
        -999999,
        999999,
        false,
      ),
      value2: numberValue(
        row.value2,
        `${label} value2`,
        -999999,
        999999,
        false,
      ),
    });

    if ([21, 22].includes(result.code)) {
      result.dataId = reference(
        "$dataStates",
        result.dataId,
        `${label} dataId`,
        result.code === 21,
      );
    } else if (result.code === 43) {
      result.dataId = reference(
        "$dataSkills",
        result.dataId,
        `${label} dataId`,
      );
    } else if (result.code === 44) {
      result.dataId = reference(
        "$dataCommonEvents",
        result.dataId,
        `${label} dataId`,
      );
    } else if ([31, 32, 33, 34, 42].includes(result.code)) {
      result.dataId = numberValue(result.dataId, `${label} dataId`, 0, 7);
    }

    return result;
  }

  function validateAction(row: any, index: number): any {
    const label = `Action row ${index + 1}`;
    const result = Object.assign(clone(asObject(row, label)), {
      skillId: reference("$dataSkills", row.skillId, `${label} skillId`),
      rating: numberValue(row.rating, `${label} rating`, 1, 9),
      conditionType: numberValue(
        row.conditionType,
        `${label} conditionType`,
        0,
        6,
      ),
      conditionParam1: numberValue(
        row.conditionParam1,
        `${label} conditionParam1`,
        0,
        999999,
        false,
      ),
      conditionParam2: numberValue(
        row.conditionParam2,
        `${label} conditionParam2`,
        0,
        999999,
        false,
      ),
    });

    if (result.conditionType === 2 || result.conditionType === 3) {
      result.conditionParam1 = numberValue(
        result.conditionParam1,
        `${label} conditionParam1`,
        0,
        1,
        false,
      );
      result.conditionParam2 = numberValue(
        result.conditionParam2,
        `${label} conditionParam2`,
        0,
        1,
        false,
      );

      if (result.conditionParam1 > result.conditionParam2) {
        throw new Error(`${label}: lower bound exceeds upper bound.`);
      }
    } else if (result.conditionType === 4) {
      result.conditionParam1 = reference(
        "$dataStates",
        result.conditionParam1,
        `${label} conditionParam1`,
      );
    } else if (result.conditionType === 5) {
      result.conditionParam1 = numberValue(
        result.conditionParam1,
        `${label} conditionParam1`,
        1,
        999999,
      );
    } else if (result.conditionType === 6) {
      result.conditionParam1 = systemReference(
        "switches",
        result.conditionParam1,
        `${label} conditionParam1`,
      );
    } else {
      result.conditionParam1 = numberValue(
        result.conditionParam1,
        `${label} conditionParam1`,
        0,
        999999,
      );
      result.conditionParam2 = numberValue(
        result.conditionParam2,
        `${label} conditionParam2`,
        0,
        999999,
      );
    }

    return result;
  }

  function validateDrop(row: any, index: number): any {
    const label = `Drop row ${index + 1}`;
    const kind = numberValue(row.kind, `${label} kind`, 0, 3);
    const tables = [null, "$dataItems", "$dataWeapons", "$dataArmors"];
    const result = Object.assign(clone(asObject(row, label)), {
      kind,
      dataId: kind
        ? reference(tables[kind] as string, row.dataId, `${label} dataId`)
        : 0,
      denominator: numberValue(
        row.denominator,
        `${label} denominator`,
        1,
        999999,
      ),
    });

    return result;
  }

  function validateLearning(row: any, index: number): any {
    const label = `Learning row ${index + 1}`;

    return Object.assign(clone(asObject(row, label)), {
      level: numberValue(row.level, `${label} level`, 1, 1000),
      skillId: reference("$dataSkills", row.skillId, `${label} skillId`),
    });
  }

  function validateRows(field: string, value: any): any[] {
    const max =
      field === "actions"
        ? 128
        : field === "learnings"
          ? 512
          : field === "dropItems"
            ? 16
            : 256;
    const rows = asArray(value, field, max);

    return rows.map((row, index) => {
      if (field === "traits") {
        return validateTrait(row, index);
      }

      if (field === "effects") {
        return validateEffect(row, index);
      }

      if (field === "actions") {
        return validateAction(row, index);
      }

      if (field === "dropItems") {
        return validateDrop(row, index);
      }

      if (field === "learnings") {
        return validateLearning(row, index);
      }

      throw new Error(`Unsupported row field: ${field}`);
    });
  }

  function validate(
    kind: DatabaseKind,
    field: string,
    value: any,
    current: any,
  ): any {
    if (field === "wtypeId") {
      return systemReference("weaponTypes", value, field);
    }

    if (field === "atypeId") {
      return systemReference("armorTypes", value, field);
    }

    if (field === "etypeId") {
      return systemReference("equipTypes", value, field);
    }

    if (NUMBER_RANGES[field]) {
      const [min, max] = NUMBER_RANGES[field];

      return numberValue(value, field, min as number, max as number);
    }

    if (TEXT_FIELDS.has(field)) {
      if (typeof value !== "string" || value.length > 8192) {
        throw new Error(`${field}: text is too long or invalid.`);
      }

      return value;
    }

    if (BOOLEAN_FIELDS.has(field)) {
      if (typeof value !== "boolean") {
        throw new Error(`${field}: must be true or false.`);
      }

      return value;
    }

    if (field === "params") {
      const params = asArray(value, field, 8);

      if (kind === "class") {
        return params.map((curve: any, index: number) => {
          if (
            !Array.isArray(curve) ||
            curve.length < 2 ||
            !current.params ||
            !current.params[index] ||
            curve.length !== current.params[index].length
          ) {
            throw new Error(
              "Class parameter curves must keep all existing levels.",
            );
          }

          return curve.map((entry: any) =>
            numberValue(entry, `params ${index + 1}`, 0, 99999999),
          );
        });
      }

      if (params.length !== 8) {
        throw new Error("All eight parameters are required.");
      }

      return params.map((entry: any, index: number) =>
        numberValue(entry, `params ${index + 1}`, 0, 99999999),
      );
    }

    if (field === "expParams") {
      const exp = asArray(value, field, 4);

      if (exp.length !== 4) {
        throw new Error("Four EXP parameters are required.");
      }

      return exp.map((entry: any, index: number) =>
        numberValue(entry, `expParams ${index + 1}`, 0, 999999),
      );
    }

    if (field === "damage") {
      const damage = asObject(value, field);
      const result = clone(damage);

      result.type = numberValue(damage.type, "damage type", 0, 6);
      result.elementId = numberValue(
        damage.elementId,
        "damage element",
        -1,
        99999,
      );

      if (result.elementId > 0) {
        result.elementId = systemReference(
          "elements",
          result.elementId,
          "damage element",
        );
      }

      result.variance = numberValue(damage.variance, "damage variance", 0, 100);

      if (
        typeof damage.formula !== "string" ||
        damage.formula.length > 8192 ||
        typeof damage.critical !== "boolean"
      ) {
        throw new Error("Damage formula or critical flag is invalid.");
      }

      return result;
    }

    if (ROW_FIELDS.has(field)) {
      return validateRows(field, value);
    }

    throw new Error(`Field cannot be edited: ${field}`);
  }

  function refresh(kind: DatabaseKind, id: number): void {
    const view = game();

    try {
      if (kind === "class") {
        const actors = view && view.$gameActors && view.$gameActors._data;

        if (Array.isArray(actors)) {
          for (const actor of actors) {
            if (actor && Number(actor._classId) === Number(id)) {
              if (typeof actor.refresh === "function") {
                actor.refresh();
              }
            }
          }
        }
      } else if (kind === "enemy") {
        const troop = view && view.$gameTroop;

        if (troop && typeof troop.members === "function") {
          for (const enemy of troop.members()) {
            if (
              enemy &&
              typeof enemy.enemyId === "function" &&
              Number(enemy.enemyId()) === Number(id) &&
              typeof enemy.refresh === "function"
            ) {
              enemy.refresh();
            }
          }
        }
      } else if (
        kind === "state" ||
        kind === "item" ||
        kind === "weapon" ||
        kind === "armor"
      ) {
        const troop = view && view.$gameTroop;

        if (troop && typeof troop.members === "function") {
          for (const enemy of troop.members()) {
            if (enemy && typeof enemy.refresh === "function") {
              enemy.refresh();
            }
          }
        }

        const actors = view && view.$gameActors && view.$gameActors._data;

        if (Array.isArray(actors)) {
          for (const actor of actors) {
            if (actor && typeof actor.refresh === "function") {
              actor.refresh();
            }
          }
        }
      }
    } catch (error: any) {
      // 刷新失败不应该阻止已经写入的数据
    }
  }

  function apply(
    kind: DatabaseKind,
    id: number,
    patch: any,
    shouldRefresh = true,
  ): any {
    const target = record(kind, id);

    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
      throw new Error("Invalid database edit.");
    }

    assertSafe(patch, 0);
    const serialized = JSON.stringify(patch);

    if (serialized.length > 2000000) {
      throw new Error("Edit is too large.");
    }

    const fields = Object.keys(patch);
    const validated: Record<string, any> = {};

    for (const field of fields) {
      if (!EDITABLE[kind].includes(field)) {
        throw new Error(`Field cannot be edited: ${field}`);
      }

      validated[field] = validate(kind, field, patch[field], target);
    }

    if (!fields.length) {
      return clone(target);
    }

    const key = keyFor(kind, Number(id));
    const entry = changes().get(key) || {
      kind,
      id: Number(id),
      baseline: {},
      patch: {},
    };

    for (const field of fields) {
      if (!Object.prototype.hasOwnProperty.call(entry.baseline, field)) {
        entry.baseline[field] = {
          present: Object.prototype.hasOwnProperty.call(target, field),
          value: clone(target[field]),
        };
      }

      target[field] = clone(validated[field]);
      entry.patch[field] = clone(validated[field]);
    }

    changes().set(key, entry);

    if (shouldRefresh) {
      refresh(kind, Number(id));
    }

    return clone(target);
  }

  function reset(
    kind: DatabaseKind,
    id: number,
    shouldRefresh = true,
  ): boolean {
    const key = keyFor(kind, Number(id));
    const entry = changes().get(key);

    if (!entry) {
      return false;
    }

    let target: any;

    try {
      target = record(kind, id);
    } catch (error: any) {
      changes().delete(key);
      return false;
    }

    for (const field of Object.keys(entry.baseline)) {
      const original = entry.baseline[field];

      if (!original) {
        continue;
      }

      if (original.present) {
        target[field] = clone(original.value);
      } else {
        delete target[field];
      }
    }

    changes().delete(key);

    if (shouldRefresh) {
      refresh(kind, Number(id));
    }

    return true;
  }

  function resetAll(shouldRefresh = true): void {
    for (const entry of Array.from(changes().values())) {
      reset(entry.kind, entry.id, shouldRefresh);
    }
  }

  function exportSave(): any {
    return clone({
      version: 1,
      entries: Array.from(changes().values()).map((entry) => ({
        kind: entry.kind,
        id: entry.id,
        patch: entry.patch,
      })),
    });
  }

  function importSave(payload: any): void {
    if (
      !payload ||
      payload.version !== 1 ||
      !Array.isArray(payload.entries) ||
      payload.entries.length > 10000
    ) {
      return;
    }

    for (const entry of payload.entries) {
      try {
        if (entry) {
          apply(entry.kind, entry.id, entry.patch, false);
        }
      } catch (error: any) {
        try {
          if (typeof console !== "undefined" && console.warn) {
            console.warn(
              "[Cheat] Skipped invalid database override:",
              error && error.message ? error.message : error,
            );
          }
        } catch (logError: any) {
          // 记录日志失败时忽略
        }
      }
    }
  }

  function install(): boolean {
    if (sharedState().installed) {
      return true;
    }

    const local = typeof window !== "undefined" ? (window as any) : null;
    const target = game();

    // 独立窗口不要把自己的闭包装到游戏窗口的 DataManager 上；主窗口启动时
    // 已经安装过。否则关闭独立窗口后，存档钩子会引用已销毁的 JS 上下文。
    if (target && local && target !== local) {
      return false;
    }

    const manager = target && target.DataManager;

    if (
      !manager ||
      !["makeSaveContents", "extractSaveContents", "setupNewGame"].every(
        (name) => typeof manager[name] === "function",
      )
    ) {
      return false;
    }

    try {
      const make = manager.makeSaveContents;
      manager.makeSaveContents = function (this: any) {
        const contents = make.apply(this, arguments);

        if (contents && typeof contents === "object") {
          (contents as any).cheatDatabaseOverrides = exportSave();
        }

        return contents;
      };

      const extract = manager.extractSaveContents;
      const extractWrapper = function (this: any, contents: any) {
        const previous = exportSave();
        resetAll(false);
        importSave(contents && contents.cheatDatabaseOverrides);

        try {
          return extract.apply(this, arguments);
        } catch (error: any) {
          resetAll(false);
          importSave(previous);
          throw error;
        }
      };
      // SaveBackup 的重置钩子用这个标记保证「只包一次」。如果它先装好，
      // 我们再包到外层就必须把标记带过来，否则它下次调用会再包一层，
      // 形成 SB2 -> DB -> SB1。
      if ((extract as any).__cheatAutoSnapshotReset) {
        (extractWrapper as any).__cheatAutoSnapshotReset = true;
      }
      manager.extractSaveContents = extractWrapper;

      const setup = manager.setupNewGame;
      const setupWrapper = function (this: any) {
        const previous = exportSave();
        resetAll(false);

        try {
          return setup.apply(this, arguments);
        } catch (error: any) {
          resetAll(false);
          importSave(previous);
          throw error;
        }
      };
      if ((setup as any).__cheatAutoSnapshotReset) {
        (setupWrapper as any).__cheatAutoSnapshotReset = true;
      }
      manager.setupNewGame = setupWrapper;
    } catch (error: any) {
      return false;
    }

    sharedState().installed = true;
    return true;
  }

  function list(kind: DatabaseKind): DatabaseRow[] {
    const table = game() && game()[DATABASES[kind]];

    if (!Array.isArray(table)) {
      return [];
    }

    const overrideKeys = changes();
    const rows: DatabaseRow[] = [];

    for (let index = 0; index < table.length; index++) {
      const row = table[index];
      const id = row ? Number(row.id) : 0;

      if (!row || id <= 0) {
        continue;
      }

      rows.push({
        id,
        name: String(row.name || `#${row.id}`),
        edited: overrideKeys.has(keyFor(kind, id)),
      });
    }

    return rows;
  }

  function read(kind: DatabaseKind, id: number): any {
    return clone(record(kind, id));
  }

  function isEdited(kind: DatabaseKind, id: number): boolean {
    return changes().has(keyFor(kind, Number(id)));
  }

  function listOverrides(): Array<{
    kind: DatabaseKind;
    id: number;
    name: string;
    fieldCount: number;
  }> {
    const target = game();
    const result: Array<{
      kind: DatabaseKind;
      id: number;
      name: string;
      fieldCount: number;
    }> = [];

    for (const entry of changes().values()) {
      if (!Object.prototype.hasOwnProperty.call(DATABASES, entry.kind)) {
        continue;
      }

      const table = target && target[DATABASES[entry.kind]];
      const record = table && table[entry.id];
      const name =
        record && typeof record.name === "string" && record.name
          ? record.name
          : `#${entry.id}`;

      result.push({
        kind: entry.kind,
        id: entry.id,
        name,
        fieldCount: Object.keys(entry.patch).length,
      });
    }

    return result.sort(
      (a, b) => a.kind.localeCompare(b.kind) || Number(a.id) - Number(b.id),
    );
  }

  return {
    list,
    read,
    apply,
    reset,
    resetAll,
    exportSave,
    importSave,
    install,
    isEdited,
    listOverrides,
    hasChanges: () => changes().size > 0,
    editableFields: databaseEditableFields,
  };
}

const defaultOverrides = createDatabaseOverrides(() => getGameWindow());

export const DatabaseOverrides = {
  list: (kind: DatabaseKind) => defaultOverrides.list(kind),
  read: (kind: DatabaseKind, id: number) => defaultOverrides.read(kind, id),
  apply: (kind: DatabaseKind, id: number, patch: any) =>
    defaultOverrides.apply(kind, id, patch),
  reset: (kind: DatabaseKind, id: number) => defaultOverrides.reset(kind, id),
  resetAll: (shouldRefresh = true) => defaultOverrides.resetAll(shouldRefresh),
  exportSave: () => defaultOverrides.exportSave(),
  importSave: (payload: any) => defaultOverrides.importSave(payload),
  install: () => defaultOverrides.install(),
  isEdited: (kind: DatabaseKind, id: number) =>
    defaultOverrides.isEdited(kind, id),
  listOverrides: () => defaultOverrides.listOverrides(),
  hasChanges: () => defaultOverrides.hasChanges(),
  editableFields: (kind: DatabaseKind) => defaultOverrides.editableFields(kind),
};

export function installDatabaseOverrides(): boolean {
  return DatabaseOverrides.install();
}
