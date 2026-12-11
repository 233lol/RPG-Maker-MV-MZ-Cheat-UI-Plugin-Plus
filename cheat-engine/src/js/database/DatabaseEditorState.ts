// 数据库编辑器面板的纯状态层。
//
// 编辑器只保存“原值 / 草稿”两份快照，不把 $dataXxx 记录直接放进 Vue；
// Apply 时只提交真正改过的字段，由 DatabaseOverrides 负责校验和写入。

import { t } from "../strings.js";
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

function clone(value: any): any {
  if (value === undefined) {
    return undefined;
  }

  return JSON.parse(JSON.stringify(value));
}

function normalizeRows(rows: any, defaults: Record<string, any>): any[] {
  return (Array.isArray(rows) ? rows : []).map((row) =>
    Object.assign({}, defaults, row),
  );
}

export function normalizeDatabaseRecord(kind: DatabaseKind, record: any): any {
  const copy = clone(record) || {};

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
  } else {
    copy.learnings = normalizeRows(copy.learnings, { level: 1 });
    copy.traits = normalizeRows(copy.traits, { dataId: 0, value: 0 });

    if (!Array.isArray(copy.params)) {
      copy.params = [];
    }

    if (!Array.isArray(copy.expParams)) {
      copy.expParams = [];
    }
  }

  return copy;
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

/**
 * 读取下拉框需要的引用表；只返回新分配的 { id, name }，不暴露引擎记录。
 */
export function readDatabaseReferences(game: any): DatabaseReferences {
  const system = (game && game.$dataSystem) || {};

  return {
    skills: tableRows(game, "$dataSkills"),
    states: tableRows(game, "$dataStates"),
    commonEvents: tableRows(game, "$dataCommonEvents"),
    troops: tableRows(game, "$dataTroops"),
    items: tableRows(game, "$dataItems"),
    weapons: tableRows(game, "$dataWeapons"),
    armors: tableRows(game, "$dataArmors"),
    elements: systemRows(system.elements),
    skillTypes: systemRows(system.skillTypes),
    weaponTypes: systemRows(system.weaponTypes),
    armorTypes: systemRows(system.armorTypes),
    equipTypes: systemRows(system.equipTypes),
    switches: systemRows(system.switches),
    xparams: termRows(game, "xparams", DEFAULT_XPARAMS),
    sparams: termRows(game, "sparams", DEFAULT_SPARAMS),
    params: termRows(game, "params", [
      "MHP",
      "MMP",
      "ATK",
      "DEF",
      "MAT",
      "MDF",
      "AGI",
      "LUK",
    ]),
    animations: tableRows(game, "$dataAnimations"),
  };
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
    references: Object.freeze({
      ...references,
      skills: Object.freeze((references.skills || []).slice()),
    }) as DatabaseReferences,
    error: "",
    status: "",
  };
}

export function hasDatabaseDraftChanges(state: DatabaseEditorState): boolean {
  return !!(
    state &&
    state.draft &&
    JSON.stringify(state.draft) !== JSON.stringify(state.original)
  );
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

    if (
      JSON.stringify(draft[field]) === JSON.stringify((original || {})[field])
    ) {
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

  const record = normalizeDatabaseRecord(
    state.kind,
    DatabaseOverrides.read(state.kind, numeric),
  );

  state.selectedId = numeric;
  state.original = clone(record);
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
  const updated = normalizeDatabaseRecord(
    state.kind,
    DatabaseOverrides.apply(state.kind, state.selectedId, patch),
  );

  state.original = clone(updated);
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
