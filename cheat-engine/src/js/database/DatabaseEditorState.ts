// 数据库编辑器面板的纯状态层。
//
// 编辑器只保存“原值 / 草稿”两份快照，不把 $dataXxx 记录直接放进 Vue；
// Apply 时只提交真正改过的字段，由 DatabaseOverrides 负责校验和写入。

import { t } from "../strings.js";
import { valuesEqual as deepEqual } from "../DeepEqual.js";
import { cloneJson as clone } from "../JsonClone.js";
import {
  DatabaseOverrides,
  type DatabaseKind,
  type DatabaseReferenceRow,
  type DatabaseRow,
  databaseEditableFields,
} from "./DatabaseOverrides.js";

export type DatabaseReferences = {
  skills: DatabaseReferenceRow[];
  states: DatabaseReferenceRow[];
  commonEvents: DatabaseReferenceRow[];
  troops: DatabaseReferenceRow[];
  items: DatabaseReferenceRow[];
  weapons: DatabaseReferenceRow[];
  armors: DatabaseReferenceRow[];
  elements: DatabaseReferenceRow[];
  skillTypes: DatabaseReferenceRow[];
  weaponTypes: DatabaseReferenceRow[];
  armorTypes: DatabaseReferenceRow[];
  equipTypes: DatabaseReferenceRow[];
  switches: DatabaseReferenceRow[];
  xparams: DatabaseReferenceRow[];
  sparams: DatabaseReferenceRow[];
  params: DatabaseReferenceRow[];
  animations: DatabaseReferenceRow[];
};

export type DatabaseEditorState = {
  kind: DatabaseKind;
  rows: ReadonlyArray<DatabaseRow>;
  selectedId: number | null;
  draft: any;
  original: any;
  edited: boolean;
  references: DatabaseReferences;
  error: string;
  status: string;
};

const DEFAULT_XPARAMS = [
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
const DEFAULT_SPARAMS = [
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

function normalizeRows(rows: any, defaults: Record<string, any>): any[] {
  return (Array.isArray(rows) ? rows : []).map((row) =>
    Object.assign({}, defaults, row),
  );
}

function normalizeDatabaseRecordInPlace(kind: DatabaseKind, copy: any): any {
  if (kind === "enemy") {
    copy.actions = normalizeRows(copy.actions, {
      rating: 5,
      conditionType: 0,
      conditionParam1: 0,
      conditionParam2: 0,
    });
    copy.traits = normalizeRows(copy.traits, { dataId: 0, value: 0 });
    copy.dropItems = normalizeRows(copy.dropItems, {
      dataId: 0,
      denominator: 1,
    });

    if (!Array.isArray(copy.params)) {
      copy.params = [];
    }
  } else if (kind === "skill") {
    copy.effects = normalizeRows(copy.effects, {
      dataId: 0,
      value1: 0,
      value2: 0,
    });
    copy.traits = normalizeRows(copy.traits, { dataId: 0, value: 0 });
    copy.damage = Object.assign(
      {
        type: 0,
        elementId: 0,
        formula: "",
        variance: 0,
        critical: false,
      },
      copy.damage || {},
    );
  } else if (kind === "class") {
    copy.learnings = normalizeRows(copy.learnings, { level: 1 });
    copy.traits = normalizeRows(copy.traits, { dataId: 0, value: 0 });

    if (!Array.isArray(copy.params)) {
      copy.params = [];
    }

    if (!Array.isArray(copy.expParams)) {
      copy.expParams = [];
    }
  } else if (kind === "state") {
    copy.messages = copy.messages || {};

    for (const key of ["message1", "message2", "message3", "message4"]) {
      if (typeof copy[key] !== "string") {
        copy[key] = "";
      }
    }

    for (const key of [
      "removeAtBattleEnd",
      "removeByDamage",
      "removeByWalking",
      "removeByRestriction",
    ]) {
      if (typeof copy[key] !== "boolean") {
        copy[key] = false;
      }
    }
  } else if (kind === "item") {
    copy.effects = normalizeRows(copy.effects, {
      dataId: 0,
      value1: 0,
      value2: 0,
    });
    copy.traits = normalizeRows(copy.traits, { dataId: 0, value: 0 });
    copy.damage = Object.assign(
      {
        type: 0,
        elementId: 0,
        formula: "",
        variance: 0,
        critical: false,
      },
      copy.damage || {},
    );

    for (const key of ["description", "name"]) {
      if (typeof copy[key] !== "string") {
        copy[key] = "";
      }
    }

    for (const key of [
      "iconIndex",
      "price",
      "itypeId",
      "scope",
      "occasion",
      "speed",
      "successRate",
      "repeats",
      "tpGain",
      "hitType",
      "animationId",
    ]) {
      if (typeof copy[key] !== "number" || !Number.isFinite(copy[key])) {
        copy[key] = Number(copy[key]) || 0;
      }
    }

    if (typeof copy.consumable !== "boolean") {
      copy.consumable = true;
    }
  } else if (kind === "weapon" || kind === "armor") {
    copy.traits = normalizeRows(copy.traits, { dataId: 0, value: 0 });

    if (!Array.isArray(copy.params)) {
      copy.params = [0, 0, 0, 0, 0, 0, 0, 0];
    }

    for (const key of ["description", "name"]) {
      if (typeof copy[key] !== "string") {
        copy[key] = "";
      }
    }

    for (const key of [
      "iconIndex",
      "price",
      kind === "weapon" ? "wtypeId" : "atypeId",
      "etypeId",
      ...(kind === "weapon" ? ["animationId"] : []),
    ]) {
      if (typeof copy[key] !== "number" || !Number.isFinite(copy[key])) {
        copy[key] = Number(copy[key]) || 0;
      }
    }
  }

  return copy;
}

export function normalizeDatabaseRecord(kind: DatabaseKind, record: any): any {
  const copy = clone(record) || {};

  return normalizeDatabaseRecordInPlace(kind, copy);
}

function tableRows(game: any, tableName: string): DatabaseReferenceRow[] {
  const table = game && game[tableName];

  if (!Array.isArray(table)) {
    return [];
  }

  return table
    .filter((row: any) => row && Number(row.id) > 0)
    .map((row: any) => ({
      id: Number(row.id),
      name: String(row.name || `#${row.id}`),
    }));
}

function systemRows(list: any): DatabaseReferenceRow[] {
  if (!Array.isArray(list)) {
    return [];
  }

  return list
    .map((name: any, id: number) => ({ id, name: String(name || `#${id}`) }))
    .filter((row) => row.id > 0);
}

function termRows(
  game: any,
  key: string,
  fallback: string[],
): DatabaseReferenceRow[] {
  const terms = game && game.$dataSystem && game.$dataSystem.terms;
  const list = terms && Array.isArray(terms[key]) ? terms[key] : fallback;

  return list.map((name: any, id: number) => ({
    id,
    name: String(name || `#${id}`),
  }));
}

const REFERENCE_FIELDS: Array<{
  key: keyof DatabaseReferences;
  build: (game: any, system: any) => DatabaseReferenceRow[];
}> = [
  { key: "skills", build: (game) => tableRows(game, "$dataSkills") },
  { key: "states", build: (game) => tableRows(game, "$dataStates") },
  {
    key: "commonEvents",
    build: (game) => tableRows(game, "$dataCommonEvents"),
  },
  { key: "troops", build: (game) => tableRows(game, "$dataTroops") },
  { key: "items", build: (game) => tableRows(game, "$dataItems") },
  { key: "weapons", build: (game) => tableRows(game, "$dataWeapons") },
  { key: "armors", build: (game) => tableRows(game, "$dataArmors") },
  { key: "elements", build: (_game, system) => systemRows(system.elements) },
  {
    key: "skillTypes",
    build: (_game, system) => systemRows(system.skillTypes),
  },
  {
    key: "weaponTypes",
    build: (_game, system) => systemRows(system.weaponTypes),
  },
  {
    key: "armorTypes",
    build: (_game, system) => systemRows(system.armorTypes),
  },
  {
    key: "equipTypes",
    build: (_game, system) => systemRows(system.equipTypes),
  },
  { key: "switches", build: (_game, system) => systemRows(system.switches) },
  {
    key: "xparams",
    build: (game) => termRows(game, "xparams", DEFAULT_XPARAMS),
  },
  {
    key: "sparams",
    build: (game) => termRows(game, "sparams", DEFAULT_SPARAMS),
  },
  {
    key: "params",
    build: (game) =>
      termRows(game, "params", [
        "MHP",
        "MMP",
        "ATK",
        "DEF",
        "MAT",
        "MDF",
        "AGI",
        "LUK",
      ]),
  },
  { key: "animations", build: (game) => tableRows(game, "$dataAnimations") },
];

function createLazyReferences(game: any): DatabaseReferences {
  const system = (game && game.$dataSystem) || {};
  const values = new Map<string, DatabaseReferenceRow[]>();
  const references: Record<string, unknown> = {};

  for (const field of REFERENCE_FIELDS) {
    Object.defineProperty(references, field.key, {
      enumerable: true,
      configurable: false,
      get() {
        if (!values.has(field.key)) {
          values.set(
            field.key,
            Object.freeze(field.build(game, system)) as DatabaseReferenceRow[],
          );
        }

        return values.get(field.key);
      },
    });
  }

  return Object.freeze(references) as unknown as DatabaseReferences;
}

/**
 * 读取下拉框需要的引用表；只返回新分配的 { id, name }，不暴露引擎记录。
 * 各表在第一次访问时构建，避免打开一个面板就扫描整个数据库和 5000 个开关。
 */
export function readDatabaseReferences(game: any): DatabaseReferences {
  return createLazyReferences(game);
}

// 同一局游戏里三个数据库面板共用引用表；新游戏 / 读档 / 数据库编辑后再失效。
const cachedReferenceGeneration = { value: 0 };
const cachedReferences = new WeakMap<
  object,
  { generation: number; references: DatabaseReferences }
>();

export function invalidateDatabaseReferenceCache(): void {
  cachedReferenceGeneration.value += 1;
}

export function getCachedDatabaseReferences(game: any): DatabaseReferences {
  if (!game || (typeof game !== "object" && typeof game !== "function")) {
    return readDatabaseReferences(game);
  }

  const key = game as object;
  const cached = cachedReferences.get(key);

  if (cached && cached.generation === cachedReferenceGeneration.value) {
    return cached.references;
  }

  const references = createLazyReferences(game);
  cachedReferences.set(key, {
    generation: cachedReferenceGeneration.value,
    references,
  });
  return references;
}

export function createDatabaseEditorState(
  kind: DatabaseKind,
  references: DatabaseReferences,
): DatabaseEditorState {
  return {
    kind,
    rows: Object.freeze(DatabaseOverrides.list(kind)),
    selectedId: null,
    draft: null,
    original: null,
    edited: false,
    references: Object.freeze(references) as DatabaseReferences,
    error: "",
    status: "",
  };
}

function valuesEqual(a: any, b: any): boolean {
  return deepEqual(a, b, { ignoreUndefinedKeys: true });
}

export function hasDatabaseDraftChanges(state: DatabaseEditorState): boolean {
  return !!(state && state.draft && !valuesEqual(state.draft, state.original));
}

export function buildDatabasePatch(
  kind: DatabaseKind,
  draft: any,
  original: any,
): Record<string, any> {
  const patch: Record<string, any> = {};

  for (const field of databaseEditableFields(kind)) {
    if (!Object.prototype.hasOwnProperty.call(draft || {}, field)) {
      continue;
    }

    if (valuesEqual(draft[field], (original || {})[field])) {
      continue;
    }

    patch[field] = clone(draft[field]);
  }

  return patch;
}

export function selectDatabaseRecord(
  state: DatabaseEditorState,
  id: number,
): void {
  const numeric = Number(id);

  if (
    !Number.isInteger(numeric) ||
    !state.rows.some((row) => row.id === numeric)
  ) {
    throw new Error(t("databaseEditor.selectValidRecord"));
  }

  // DatabaseOverrides.read 已经返回一份与引擎数据隔离的新副本，
  // 原地补齐字段后再克隆一份给草稿，避免整条记录重复 JSON 序列化多次。
  const record = normalizeDatabaseRecordInPlace(
    state.kind,
    DatabaseOverrides.read(state.kind, numeric),
  );

  state.selectedId = numeric;
  state.original = record;
  state.draft = clone(record);
  state.edited = DatabaseOverrides.isEdited(state.kind, numeric);
  state.error = "";
  state.status = "";
}

export function applyDatabaseDraft(state: DatabaseEditorState): any {
  if (!state.draft || state.selectedId == null) {
    throw new Error(t("databaseEditor.selectRecordFirst"));
  }

  const patch = buildDatabasePatch(state.kind, state.draft, state.original);
  const updated = normalizeDatabaseRecordInPlace(
    state.kind,
    DatabaseOverrides.apply(state.kind, state.selectedId, patch),
  );

  state.original = updated;
  state.draft = clone(updated);
  state.edited = DatabaseOverrides.isEdited(state.kind, state.selectedId);
  state.error = "";
  state.status = t("databaseEditor.applied");
  state.rows = Object.freeze(DatabaseOverrides.list(state.kind));

  return patch;
}

export function discardDatabaseDraft(state: DatabaseEditorState): void {
  if (state.selectedId == null) {
    return;
  }

  selectDatabaseRecord(state, state.selectedId);
}

export function resetDatabaseRecord(state: DatabaseEditorState): void {
  if (state.selectedId == null) {
    throw new Error(t("databaseEditor.selectRecordFirst"));
  }

  DatabaseOverrides.reset(state.kind, state.selectedId);
  selectDatabaseRecord(state, state.selectedId);
  state.rows = Object.freeze(DatabaseOverrides.list(state.kind));
  state.status = t("databaseEditor.resetStatus");
}
