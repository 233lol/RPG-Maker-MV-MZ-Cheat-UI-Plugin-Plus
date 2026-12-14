// 运行状态快照与对比。
//
// 快照只读：记录变量、开关、角色、队伍 / 金钱 / 步数 / 地图与持有物品，
// 之后和当前游戏或另一份快照比较。不会修改游戏，也不写入存档。
//
// 数据存到 cheat-settings/snapshots.json（最多保留 MAX_SNAPSHOTS 份）。
// 物品 / 变量可能很多，但只保存名称 + 值，体积可控；需要更完整的对比
// （地图事件、插件数据）时再扩展字段即可。
import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";
import { t } from "../strings.js";

export type SnapshotActor = {
  name: string;
  classId: number;
  level: number;
  exp: number;
  hp: number;
  mp: number;
  tp: number;
  params: number[];
  skills: string[];
  states: string[];
  equips: string[];
};

export type Snapshot = {
  version: 1;
  id: string;
  name: string;
  createdAt: number;
  mapId: number;
  mapName: string;
  playtime: number;
  steps: number;
  gold: number;
  variables: Record<string, { name: string; value: unknown }>;
  switches: Record<string, { name: string; value: boolean }>;
  actors: Record<string, SnapshotActor>;
  party: number[];
  items: Record<
    string,
    {
      kind: "item" | "weapon" | "armor";
      id: number;
      name: string;
      amount: number;
    }
  >;
};

export type DiffKind = "added" | "removed" | "changed";

export type DiffRow = {
  key: string;
  label: string;
  before: string;
  after: string;
  kind: DiffKind;
};

export type SnapshotDiff = {
  variables: DiffRow[];
  switches: DiffRow[];
  actors: DiffRow[];
  party: DiffRow[];
  items: DiffRow[];
  total: number;
};

const STORAGE_KEY = "data";
const MAX_SNAPSHOTS = 30;
const VERSION = 1;

let storage: KeyValueStorage | null = null;

function getStorage(): KeyValueStorage {
  if (!storage) {
    storage = new KeyValueStorage(getCheatSettingsPath("snapshots.json"));
  }

  return storage;
}

function cloneValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }

  try {
    if (typeof structuredClone === "function") {
      return structuredClone(value);
    }
  } catch (error: any) {
    // 含函数 / DOM 时退回 JSON
  }

  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error: any) {
    return String(value);
  }
}

function displayValue(value: unknown): string {
  if (value === undefined) {
    return "—";
  }

  if (value === null) {
    return "null";
  }

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch (error: any) {
      return String(value);
    }
  }

  return String(value);
}

function createId(): string {
  return `snap-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function listOf(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function readGlobal(name: string): any {
  try {
    return typeof globalThis !== "undefined"
      ? (globalThis as any)[name]
      : undefined;
  } catch (error: any) {
    return undefined;
  }
}

export function isSnapshotAvailable(): boolean {
  return !!readGlobal("$gameParty") && !!readGlobal("$gameMap");
}

function collectVariables(): Snapshot["variables"] {
  const result: Snapshot["variables"] = {};
  const system = readGlobal("$dataSystem");
  const gameVariables = readGlobal("$gameVariables");
  const names = listOf(system && system.variables);

  for (let id = 1; id < names.length; id += 1) {
    const value = gameVariables
      ? typeof gameVariables.value === "function"
        ? gameVariables.value(id)
        : gameVariables._data && gameVariables._data[id]
      : undefined;

    result[String(id)] = {
      name: String(names[id] || ""),
      value: cloneValue(value),
    };
  }

  return result;
}

function collectSwitches(): Snapshot["switches"] {
  const result: Snapshot["switches"] = {};
  const system = readGlobal("$dataSystem");
  const gameSwitches = readGlobal("$gameSwitches");
  const names = listOf(system && system.switches);

  for (let id = 1; id < names.length; id += 1) {
    const value = gameSwitches
      ? typeof gameSwitches.value === "function"
        ? !!gameSwitches.value(id)
        : !!(gameSwitches._data && gameSwitches._data[id])
      : false;

    result[String(id)] = {
      name: String(names[id] || ""),
      value,
    };
  }

  return result;
}

function collectActors(): Snapshot["actors"] {
  const result: Snapshot["actors"] = {};
  const gameActors = readGlobal("$gameActors");
  const dataActors = readGlobal("$dataActors");
  const dataSkills = readGlobal("$dataSkills");
  const dataStates = readGlobal("$dataStates");
  const list = listOf(dataActors);

  for (let id = 1; id < list.length; id += 1) {
    if (!list[id]) {
      continue;
    }

    let actor: any = null;

    try {
      actor =
        gameActors && typeof gameActors.actor === "function"
          ? gameActors.actor(id)
          : gameActors && gameActors._data
            ? gameActors._data[id]
            : null;
    } catch (error: any) {
      actor = null;
    }

    if (!actor) {
      continue;
    }

    const classId = Number(actor._classId) || 0;
    const params: number[] = [];

    for (let index = 0; index < 8; index += 1) {
      params.push(
        typeof actor.param === "function" ? Number(actor.param(index)) || 0 : 0,
      );
    }

    const skills = listOf(actor._skills)
      .map((skillId: number) =>
        String((dataSkills && dataSkills[skillId]?.name) || ""),
      )
      .filter(Boolean);
    const states = listOf(actor._states)
      .map((stateId: number) =>
        String((dataStates && dataStates[stateId]?.name) || ""),
      )
      .filter(Boolean);
    const equips =
      typeof actor.equips === "function"
        ? actor
            .equips()
            .map((item: any) => (item ? String(item.name || "") : ""))
        : [];

    result[String(id)] = {
      name: typeof actor.name === "function" ? String(actor.name()) : "",
      classId,
      level: Number(actor._level) || 0,
      exp: Number(actor._exp && actor._exp[classId]) || 0,
      hp: Number(actor._hp) || 0,
      mp: Number(actor._mp) || 0,
      tp: Number(actor._tp) || 0,
      params,
      skills,
      states,
      equips,
    };
  }

  return result;
}

function collectItems(): Snapshot["items"] {
  const result: Snapshot["items"] = {};
  const party = readGlobal("$gameParty");
  const databases: Array<["item" | "weapon" | "armor", any]> = [
    ["item", readGlobal("$dataItems")],
    ["weapon", readGlobal("$dataWeapons")],
    ["armor", readGlobal("$dataArmors")],
  ];

  if (!party || typeof party.numItems !== "function") {
    return result;
  }

  for (const [kind, database] of databases) {
    for (const item of listOf(database)) {
      if (!item) {
        continue;
      }

      const id = Number(item.id) || 0;

      if (id <= 0) {
        continue;
      }

      let amount = 0;

      try {
        amount = Number(party.numItems(item)) || 0;
      } catch (error: any) {
        amount = 0;
      }

      if (amount > 0) {
        result[`${kind}:${id}`] = {
          kind,
          id,
          name: String(item.name || ""),
          amount,
        };
      }
    }
  }

  return result;
}

export function buildSnapshot(name = ""): Snapshot {
  const gameMap = readGlobal("$gameMap");
  const dataMapInfos = readGlobal("$dataMapInfos");
  const gameSystem = readGlobal("$gameSystem");
  const party = readGlobal("$gameParty");
  let mapId = 0;

  try {
    mapId =
      gameMap && typeof gameMap.mapId === "function"
        ? Number(gameMap.mapId()) || 0
        : 0;
  } catch (error: any) {
    mapId = 0;
  }

  const mapName =
    mapId > 0 && dataMapInfos && dataMapInfos[mapId]
      ? String(dataMapInfos[mapId].name || "")
      : "";
  const frames = Number(gameSystem && gameSystem._frames) || 0;

  return {
    version: VERSION,
    id: createId(),
    name: String(name || "").trim() || t("snapshot.defaultName"),
    createdAt: Date.now(),
    mapId,
    mapName,
    playtime: Math.floor(frames / 60),
    steps: Number(gameSystem && gameSystem._steps) || 0,
    gold: Number(party && party._gold) || 0,
    variables: collectVariables(),
    switches: collectSwitches(),
    actors: collectActors(),
    party:
      party && typeof party._actors === "function"
        ? party._actors().map((actor: any) => Number(actor._actorId) || 0)
        : party && Array.isArray(party._actors)
          ? party._actors.slice()
          : [],
    items: collectItems(),
  };
}

function normalizeSnapshot(raw: unknown): Snapshot | null {
  const value = raw as any;

  if (!value || typeof value !== "object" || value.version !== VERSION) {
    return null;
  }

  if (typeof value.id !== "string" || !value.id) {
    return null;
  }

  return {
    version: VERSION,
    id: value.id,
    name: String(value.name || t("snapshot.defaultName")),
    createdAt: Number(value.createdAt) || 0,
    mapId: Number(value.mapId) || 0,
    mapName: String(value.mapName || ""),
    playtime: Number(value.playtime) || 0,
    steps: Number(value.steps) || 0,
    gold: Number(value.gold) || 0,
    variables:
      value.variables && typeof value.variables === "object"
        ? value.variables
        : {},
    switches:
      value.switches && typeof value.switches === "object"
        ? value.switches
        : {},
    actors:
      value.actors && typeof value.actors === "object" ? value.actors : {},
    party: Array.isArray(value.party) ? value.party : [],
    items: value.items && typeof value.items === "object" ? value.items : {},
  };
}

export function readSnapshots(): Snapshot[] {
  try {
    const raw = getStorage().getItem(STORAGE_KEY);

    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .map(normalizeSnapshot)
      .filter((snapshot): snapshot is Snapshot => !!snapshot)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error: any) {
    console.warn("[cheat plugin] 读取快照失败", error);
    return [];
  }
}

export function writeSnapshots(snapshots: Snapshot[]): Snapshot[] {
  const list = Array.isArray(snapshots)
    ? snapshots.slice(0, MAX_SNAPSHOTS)
    : [];

  try {
    getStorage().setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (error: any) {
    console.warn("[cheat plugin] 写入快照失败", error);
  }

  return list;
}

export function saveSnapshot(snapshot: Snapshot): Snapshot[] {
  const list = readSnapshots().filter((item) => item.id !== snapshot.id);

  list.unshift(snapshot);

  return writeSnapshots(list);
}

export function deleteSnapshot(id: string): Snapshot[] {
  return writeSnapshots(readSnapshots().filter((item) => item.id !== id));
}

function sameValue(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch (error: any) {
    return Object.is(a, b);
  }
}

function pushRow(
  rows: DiffRow[],
  key: string,
  label: string,
  before: string,
  after: string,
  kind?: DiffKind,
) {
  if (before === after && !kind) {
    return;
  }

  rows.push({
    key,
    label,
    before,
    after,
    kind:
      kind || (before === "" ? "added" : after === "" ? "removed" : "changed"),
  });
}

function diffNamedValues(
  before: Record<string, { name: string; value: unknown }>,
  after: Record<string, { name: string; value: unknown }>,
): DiffRow[] {
  const rows: DiffRow[] = [];
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const id of ids) {
    const left = before[id];
    const right = after[id];
    const name = String(right?.name || left?.name || `#${id}`);
    const label = `#${id} ${name}`.trim();
    const beforeValue = left ? displayValue(left.value) : "—";
    const afterValue = right ? displayValue(right.value) : "—";

    if (!left) {
      pushRow(rows, id, label, "—", afterValue, "added");
    } else if (!right) {
      pushRow(rows, id, label, beforeValue, "—", "removed");
    } else if (!sameValue(left.value, right.value)) {
      pushRow(rows, id, label, beforeValue, afterValue, "changed");
    }
  }

  return rows;
}

function actorFieldRows(
  before: SnapshotActor | undefined,
  after: SnapshotActor | undefined,
): Array<{ key: string; labelKey: string; before: string; after: string }> {
  const rows: Array<{
    key: string;
    labelKey: string;
    before: string;
    after: string;
  }> = [];
  const push = (
    key: string,
    labelKey: string,
    left: unknown,
    right: unknown,
  ) => {
    const beforeText = left === undefined ? "—" : displayValue(left);
    const afterText = right === undefined ? "—" : displayValue(right);

    if (beforeText !== afterText) {
      rows.push({ key, labelKey, before: beforeText, after: afterText });
    }
  };

  push("class", "snapshot.fieldClass", before?.classId, after?.classId);
  push("level", "snapshot.fieldLevel", before?.level, after?.level);
  push("exp", "snapshot.fieldExp", before?.exp, after?.exp);
  push("hp", "snapshot.fieldHp", before?.hp, after?.hp);
  push("mp", "snapshot.fieldMp", before?.mp, after?.mp);
  push("tp", "snapshot.fieldTp", before?.tp, after?.tp);
  push(
    "params",
    "snapshot.fieldParams",
    Array.isArray(before?.params) ? before?.params.join(", ") : undefined,
    Array.isArray(after?.params) ? after?.params.join(", ") : undefined,
  );
  push(
    "skills",
    "snapshot.fieldSkills",
    Array.isArray(before?.skills) ? before?.skills.join(", ") : undefined,
    Array.isArray(after?.skills) ? after?.skills.join(", ") : undefined,
  );
  push(
    "states",
    "snapshot.fieldStates",
    Array.isArray(before?.states) ? before?.states.join(", ") : undefined,
    Array.isArray(after?.states) ? after?.states.join(", ") : undefined,
  );
  push(
    "equips",
    "snapshot.fieldEquips",
    Array.isArray(before?.equips) ? before?.equips.join(", ") : undefined,
    Array.isArray(after?.equips) ? after?.equips.join(", ") : undefined,
  );

  return rows;
}

function diffActors(
  before: Snapshot["actors"],
  after: Snapshot["actors"],
): DiffRow[] {
  const rows: DiffRow[] = [];
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const id of ids) {
    const left = before[id];
    const right = after[id];
    const name = String(right?.name || left?.name || `#${id}`);

    if (!left || !right) {
      rows.push({
        key: `actor:${id}`,
        label: name,
        before: left ? t("snapshot.present") : t("snapshot.missing"),
        after: right ? t("snapshot.present") : t("snapshot.missing"),
        kind: left ? "removed" : "added",
      });
      continue;
    }

    for (const field of actorFieldRows(left, right)) {
      rows.push({
        key: `actor:${id}:${field.key}`,
        label: `${name} · ${t(field.labelKey as any)}`,
        before: field.before,
        after: field.after,
        kind: "changed",
      });
    }
  }

  return rows;
}

function diffParty(before: Snapshot, after: Snapshot): DiffRow[] {
  const rows: DiffRow[] = [];
  const namesOf = (snapshot: Snapshot) =>
    snapshot.party
      .map((id) => snapshot.actors[String(id)]?.name || `#${id}`)
      .join(", ");

  pushRow(
    rows,
    "party:members",
    t("snapshot.partyMembers"),
    namesOf(before),
    namesOf(after),
  );
  pushRow(
    rows,
    "party:gold",
    t("snapshot.gold"),
    String(before.gold),
    String(after.gold),
  );
  pushRow(
    rows,
    "party:steps",
    t("snapshot.steps"),
    String(before.steps),
    String(after.steps),
  );
  pushRow(
    rows,
    "party:map",
    t("snapshot.map"),
    `${before.mapName || `#${before.mapId}`}`,
    `${after.mapName || `#${after.mapId}`}`,
  );

  return rows;
}

function diffItems(
  before: Snapshot["items"],
  after: Snapshot["items"],
): DiffRow[] {
  const rows: DiffRow[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const key of keys) {
    const left = before[key];
    const right = after[key];
    const item = right || left;

    if (!item) {
      continue;
    }

    const beforeAmount = left ? left.amount : 0;
    const afterAmount = right ? right.amount : 0;

    if (beforeAmount === afterAmount) {
      continue;
    }

    rows.push({
      key,
      label: `${t(`nav.${item.kind}` as any)} · ${item.name || `#${item.id}`}`,
      before: String(beforeAmount),
      after: String(afterAmount),
      kind:
        beforeAmount === 0
          ? "added"
          : afterAmount === 0
            ? "removed"
            : "changed",
    });
  }

  return rows;
}

export function compareSnapshots(
  before: Snapshot,
  after: Snapshot,
): SnapshotDiff {
  const variables = diffNamedValues(before.variables, after.variables);
  const switches = diffNamedValues(before.switches, after.switches);
  const actors = diffActors(before.actors, after.actors);
  const party = diffParty(before, after);
  const items = diffItems(before.items, after.items);

  return {
    variables,
    switches,
    actors,
    party,
    items,
    total:
      variables.length +
      switches.length +
      actors.length +
      party.length +
      items.length,
  };
}

export function formatSnapshotTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString();
  } catch (error: any) {
    return String(timestamp);
  }
}

export { MAX_SNAPSHOTS, VERSION };
