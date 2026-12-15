import { MapEventClassifier } from "./classifier.js";
import { readSelfSwitchState } from "./tools.js";

/**
 * 地图事件浏览器：把静态事件数据、运行时事件、页面条件和独立开关整理成
 * 可排序 / 过滤的行。保持纯函数，方便脱离 Vue 与真实引擎做单元测试。
 */

export type EventInspectorKind = "npc" | "enemy" | "treasure" | "event";

export type EventStateFilter = "all" | "active" | "inactive" | "erased";

export type EventKindFilter = "all" | EventInspectorKind;

export type EventSortMode = "id" | "distance" | "name";

export type ConditionKind =
  "switch" | "variable" | "selfSwitch" | "item" | "actor";

export interface EventConditionInfo {
  kind: ConditionKind;
  id: number;
  key: string;
  expected: number | boolean | null;
  value: number | boolean | null;
  met: boolean | null;
}

export interface EventInspectorRow {
  id: number;
  name: string;
  x: number;
  y: number;
  tileX: number;
  tileY: number;
  distance: number | null;
  kind: EventInspectorKind;
  runtime: boolean;
  erased: boolean;
  active: boolean;
  pageIndex: number;
  /** 按当前开关 / 变量条件重新计算会切到的页（1 起，0 表示没有满足条件的页）。 */
  predictedPageIndex: number;
  pageCount: number;
  through: boolean;
  trigger: number;
  priority: number;
  moveType: number;
  characterName: string;
  note: string;
  commandCount: number;
  preview: string;
  selfSwitches: Record<string, boolean>;
  conditions: EventConditionInfo[];
}

export interface EventInspectorContext {
  events: unknown;
  mapId: number;
  gameMap?: any;
  gamePlayer?: any;
  gameSwitches?: any;
  gameVariables?: any;
  gameSelfSwitches?: any;
  gameParty?: any;
  dataItems?: any;
}

export interface EventInspectorFilters {
  search?: string;
  kind?: EventKindFilter;
  state?: EventStateFilter;
}

const DEFAULT_SELF_SWITCHES: Record<string, boolean> = {
  A: false,
  B: false,
  C: false,
  D: false,
};

function finite(value: unknown): number | null {
  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function eventIdOf(event: any): number {
  if (!event) {
    return 0;
  }

  const raw = typeof event.eventId === "function" ? event.eventId() : event.id;

  const id = Number(raw);

  return Number.isInteger(id) && id > 0 ? id : 0;
}

function runtimeEventOf(gameMap: any, eventId: number): any {
  if (!gameMap) {
    return null;
  }

  try {
    if (gameMap._events && gameMap._events[eventId]) {
      return gameMap._events[eventId];
    }

    if (typeof gameMap.event === "function") {
      return gameMap.event(eventId) || null;
    }
  } catch (error: any) {
    // 引擎对象异常时按静态事件处理
  }

  return null;
}

function eventPosition(
  runtime: any,
  dataEvent: any,
): {
  x: number | null;
  y: number | null;
} {
  const x = finite(
    runtime && runtime._realX !== undefined
      ? runtime._realX
      : runtime && runtime.x !== undefined
        ? runtime.x
        : dataEvent && dataEvent.x,
  );
  const y = finite(
    runtime && runtime._realY !== undefined
      ? runtime._realY
      : runtime && runtime.y !== undefined
        ? runtime.y
        : dataEvent && dataEvent.y,
  );

  return { x, y };
}

function currentPageOf(runtime: any, dataEvent: any): any {
  try {
    if (runtime && typeof runtime.page === "function") {
      const page = runtime.page();

      if (page) {
        return page;
      }
    }
  } catch (error: any) {
    // 页面读取失败时回退到第一页
  }

  return dataEvent && Array.isArray(dataEvent.pages)
    ? dataEvent.pages[0] || null
    : null;
}

function activePageOf(runtime: any): any {
  try {
    if (runtime && typeof runtime.page === "function") {
      return runtime.page() || null;
    }
  } catch (error: any) {
    return null;
  }

  return null;
}

/**
 * 预计页：调用引擎自己的 `findProperPageIndex()`，它只读取页面条件、不会
 * 改写事件状态。和 `_pageIndex` 不同，这个值能看出「条件已经变化、但事件
 * 还没刷新页面」的情况。
 */
function predictedPageIndexOf(runtime: any, fallback: number): number {
  if (!runtime || typeof runtime.findProperPageIndex !== "function") {
    return fallback;
  }

  try {
    const index = Number(runtime.findProperPageIndex());

    return Number.isInteger(index) && index >= -1 ? index : fallback;
  } catch (error: any) {
    return fallback;
  }
}

function isEventThrough(runtime: any): boolean {
  if (!runtime) {
    return false;
  }

  try {
    if (typeof runtime.isThrough === "function") {
      return !!runtime.isThrough();
    }
  } catch (error: any) {
    // 回退到内部字段
  }

  return runtime._through === true;
}

function readSwitchValue(store: any, id: number): boolean | null {
  if (!store || typeof store.value !== "function") {
    return null;
  }

  try {
    return !!store.value(id);
  } catch (error: any) {
    return null;
  }
}

function readVariableValue(store: any, id: number): number | null {
  if (!store || typeof store.value !== "function") {
    return null;
  }

  try {
    const value = Number(store.value(id));

    return Number.isFinite(value) ? value : null;
  } catch (error: any) {
    return null;
  }
}

function readSelfSwitchValue(
  store: any,
  mapId: number,
  eventId: number,
  key: string,
): boolean | null {
  if (!store || typeof store.value !== "function") {
    return null;
  }

  try {
    return !!store.value([mapId, eventId, key]);
  } catch (error: any) {
    return null;
  }
}

function partyHasItem(party: any, dataItems: any, id: number): boolean | null {
  const item = dataItems && dataItems[id];

  if (!party || !item) {
    return null;
  }

  try {
    if (typeof party.hasItem === "function") {
      return !!party.hasItem(item);
    }

    if (typeof party.numItems === "function") {
      return Number(party.numItems(item)) > 0;
    }
  } catch (error: any) {
    return null;
  }

  return null;
}

function partyHasActor(party: any, actorId: number): boolean | null {
  if (!party || typeof party.members !== "function") {
    return null;
  }

  try {
    const members = party.members();

    if (!Array.isArray(members)) {
      return null;
    }

    return members.some(
      (actor: any) =>
        Number(
          actor && typeof actor.actorId === "function"
            ? actor.actorId()
            : actor && actor._actorId,
        ) === actorId,
    );
  } catch (error: any) {
    return null;
  }
}

function readPageConditions(
  page: any,
  eventId: number,
  context: EventInspectorContext,
): EventConditionInfo[] {
  const conditions = (page && page.conditions) || {};
  const rows: EventConditionInfo[] = [];
  const mapId = Number(context.mapId) || 0;

  for (const suffix of ["1", "2"]) {
    const validKey = suffix === "1" ? "switch1Valid" : "switch2Valid";
    const idKey = suffix === "1" ? "switch1Id" : "switch2Id";

    if (!conditions[validKey]) {
      continue;
    }

    const id = Number(conditions[idKey]) || 0;
    const value = readSwitchValue(context.gameSwitches, id);

    rows.push({
      kind: "switch",
      id,
      key: "",
      expected: true,
      value,
      met: value === null ? null : value === true,
    });
  }

  if (conditions.variableValid) {
    const id = Number(conditions.variableId) || 0;
    const expected = finite(conditions.variableValue);
    const value = readVariableValue(context.gameVariables, id);

    rows.push({
      kind: "variable",
      id,
      key: "",
      expected,
      value,
      met:
        expected === null || value === null ? null : Number(value) === expected,
    });
  }

  if (conditions.selfSwitchValid) {
    const key = String(conditions.selfSwitchCh || "A");
    const value = readSelfSwitchValue(
      context.gameSelfSwitches,
      mapId,
      eventId,
      key,
    );

    rows.push({
      kind: "selfSwitch",
      id: eventId,
      key,
      expected: true,
      value,
      met: value === null ? null : value === true,
    });
  }

  if (conditions.itemValid) {
    const id = Number(conditions.itemId) || 0;
    const hasItem = partyHasItem(context.gameParty, context.dataItems, id);

    rows.push({
      kind: "item",
      id,
      key: "",
      expected: true,
      value: hasItem,
      met: hasItem,
    });
  }

  if (conditions.actorValid) {
    const id = Number(conditions.actorId) || 0;
    const hasActor = partyHasActor(context.gameParty, id);

    rows.push({
      kind: "actor",
      id,
      key: "",
      expected: true,
      value: hasActor,
      met: hasActor,
    });
  }

  return rows;
}

function firstTextOf(page: any): string {
  const list = page && Array.isArray(page.list) ? page.list : [];

  for (const command of list) {
    if (
      command &&
      (command.code === 401 || command.code === 405) &&
      Array.isArray(command.parameters)
    ) {
      const text = String(command.parameters[0] || "").trim();

      if (text) {
        return text;
      }
    }
  }

  return "";
}

function eventKindOf(
  runtime: any,
  dataEvent: any,
  characterName: string,
): EventInspectorKind {
  if (MapEventClassifier.isTreasureEvent(dataEvent)) {
    return "treasure";
  }

  if (runtime && MapEventClassifier.isEnemyEvent(runtime)) {
    return "enemy";
  }

  return characterName ? "npc" : "event";
}

function characterNameOf(dataEvent: any, page: any): string {
  return String(
    (page && page.image && page.image.characterName) ||
      (dataEvent &&
        dataEvent.pages &&
        dataEvent.pages[0] &&
        dataEvent.pages[0].image &&
        dataEvent.pages[0].image.characterName) ||
      "",
  );
}

/**
 * 构建当前地图的事件行。静态事件表提供名称 / 页面，运行时事件提供活动页、
 * 位置和擦除状态。
 */
export function buildEventInspectorRows(
  context: EventInspectorContext,
): EventInspectorRow[] {
  const events = Array.isArray(context.events) ? context.events : [];
  const player = context.gamePlayer;
  const playerX = finite(player && (player.x ?? player._x));
  const playerY = finite(player && (player.y ?? player._y));
  const rows: EventInspectorRow[] = [];

  for (const dataEvent of events) {
    const id = eventIdOf(dataEvent);

    if (id <= 0) {
      continue;
    }

    const runtime = runtimeEventOf(context.gameMap, id);
    const position = eventPosition(runtime, dataEvent);
    const page = currentPageOf(runtime, dataEvent);
    const activePage = activePageOf(runtime);
    const pageIndexRaw = runtime ? Number(runtime._pageIndex) : -1;
    const pageCount =
      dataEvent && Array.isArray(dataEvent.pages) ? dataEvent.pages.length : 0;
    // `_erased` 表示被「暂时消除事件」擦除；`_pageIndex === -1` 只表示
    // 当前没有满足条件的页面，不能混为一谈。
    const erased = !!runtime && runtime._erased === true;
    const active = !!runtime && !erased && pageIndexRaw >= 0;
    const pageIndex = active ? pageIndexRaw + 1 : 0;
    const predictedIndexRaw = predictedPageIndexOf(runtime, pageIndexRaw);
    const predictedPageIndex =
      predictedIndexRaw >= 0 ? predictedIndexRaw + 1 : 0;
    const through = isEventThrough(runtime);
    const characterName = characterNameOf(dataEvent, page);
    const x = position.x;
    const y = position.y;
    const distance =
      x !== null && y !== null && playerX !== null && playerY !== null
        ? Math.abs(x - playerX) + Math.abs(y - playerY)
        : null;

    rows.push({
      id,
      name: String((dataEvent && dataEvent.name) || `Event ${id}`),
      x: x === null ? 0 : x,
      y: y === null ? 0 : y,
      tileX: x === null ? 0 : Math.floor(x),
      tileY: y === null ? 0 : Math.floor(y),
      distance,
      kind: eventKindOf(runtime, dataEvent, characterName),
      runtime: !!runtime,
      erased,
      active,
      pageIndex,
      predictedPageIndex,
      pageCount,
      through,
      trigger: Number(page && page.trigger) || 0,
      priority: Number(page && page.priority) || 0,
      moveType: Number(page && page.moveType) || 0,
      characterName,
      note: String((dataEvent && dataEvent.note) || ""),
      commandCount: Array.isArray(page && page.list) ? page.list.length : 0,
      preview: firstTextOf(activePage || page),
      selfSwitches: context.gameSelfSwitches
        ? readSelfSwitchState(context.gameSelfSwitches, context.mapId, id)
        : { ...DEFAULT_SELF_SWITCHES },
      conditions: readPageConditions(page, id, context),
    });
  }

  return rows;
}

function conditionsEqual(
  left: EventConditionInfo[],
  right: EventConditionInfo[],
): boolean {
  if (left === right) {
    return true;
  }

  if (
    !Array.isArray(left) ||
    !Array.isArray(right) ||
    left.length !== right.length
  ) {
    return false;
  }

  for (let i = 0; i < left.length; i++) {
    const a = left[i];
    const b = right[i];

    if (
      !a ||
      !b ||
      a.kind !== b.kind ||
      a.id !== b.id ||
      a.key !== b.key ||
      a.expected !== b.expected ||
      a.value !== b.value ||
      a.met !== b.met
    ) {
      return false;
    }
  }

  return true;
}

function selfSwitchesEqual(left: any, right: any): boolean {
  if (left === right) {
    return true;
  }

  if (!left || !right) {
    return false;
  }

  return (
    !!left.A === !!right.A &&
    !!left.B === !!right.B &&
    !!left.C === !!right.C &&
    !!left.D === !!right.D
  );
}

export function eventInspectorRowEqual(
  left: EventInspectorRow | null | undefined,
  right: EventInspectorRow | null | undefined,
): boolean {
  if (left === right) {
    return true;
  }

  if (!left || !right) {
    return false;
  }

  return (
    left.id === right.id &&
    left.name === right.name &&
    left.x === right.x &&
    left.y === right.y &&
    left.tileX === right.tileX &&
    left.tileY === right.tileY &&
    left.distance === right.distance &&
    left.kind === right.kind &&
    left.runtime === right.runtime &&
    left.erased === right.erased &&
    left.active === right.active &&
    left.pageIndex === right.pageIndex &&
    left.predictedPageIndex === right.predictedPageIndex &&
    left.pageCount === right.pageCount &&
    left.through === right.through &&
    left.trigger === right.trigger &&
    left.priority === right.priority &&
    left.moveType === right.moveType &&
    left.characterName === right.characterName &&
    left.note === right.note &&
    left.commandCount === right.commandCount &&
    left.preview === right.preview &&
    selfSwitchesEqual(left.selfSwitches, right.selfSwitches) &&
    conditionsEqual(left.conditions, right.conditions)
  );
}

/**
 * 复用内容未变化的旧行对象；全部未变时返回原数组引用，避免轮询触发
 * 事件浏览器整张表格重渲染。
 */
export function mergeEventInspectorRows(
  previous: EventInspectorRow[] | null | undefined,
  next: EventInspectorRow[],
): { rows: EventInspectorRow[]; changed: boolean } {
  const previousRows = Array.isArray(previous) ? previous : [];

  if (previousRows.length !== next.length) {
    return { rows: next, changed: true };
  }

  let changed = false;
  const rows = next.map((row, index) => {
    const oldRow = previousRows[index];

    if (oldRow && eventInspectorRowEqual(oldRow, row)) {
      return oldRow;
    }

    changed = true;
    return row;
  });

  return { rows: changed ? rows : previousRows, changed };
}

export function filterEventInspectorRows(
  rows: EventInspectorRow[],
  filters: EventInspectorFilters = {},
): EventInspectorRow[] {
  const search = String(filters.search || "")
    .trim()
    .toLowerCase();
  const kind = filters.kind || "all";
  const state = filters.state || "all";

  return rows.filter((row) => {
    if (kind !== "all" && row.kind !== kind) {
      return false;
    }

    if (state === "active" && !row.active) {
      return false;
    }

    if (state === "inactive" && (row.active || row.erased)) {
      return false;
    }

    if (state === "erased" && !row.erased) {
      return false;
    }

    if (!search) {
      return true;
    }

    const text = [
      row.name,
      row.id,
      `${row.tileX},${row.tileY}`,
      row.characterName,
      row.note,
    ]
      .join(" ")
      .toLowerCase();

    return text.includes(search);
  });
}

export function sortEventInspectorRows(
  rows: EventInspectorRow[],
  sort: EventSortMode,
): EventInspectorRow[] {
  const result = rows.slice();

  if (sort === "name") {
    result.sort(
      (left, right) =>
        left.name.localeCompare(right.name) || left.id - right.id,
    );
    return result;
  }

  if (sort === "distance") {
    result.sort((left, right) => {
      if (left.distance === null && right.distance === null) {
        return left.id - right.id;
      }

      if (left.distance === null) {
        return 1;
      }

      if (right.distance === null) {
        return -1;
      }

      return left.distance - right.distance || left.id - right.id;
    });
    return result;
  }

  result.sort((left, right) => left.id - right.id);
  return result;
}
