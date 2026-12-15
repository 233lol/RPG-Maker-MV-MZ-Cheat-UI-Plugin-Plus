/**
 * 地图事件工具的纯逻辑：
 *   - 独立开关（A-D）的键名 / 读写
 *   - 事件下拉列表
 *   - 公共事件下拉列表与校验
 *
 * RPG Maker MV / MZ 都用 `$gameSelfSwitches.value([mapId, eventId, "A"])`
 * 读写独立开关，`$gameTemp.reserveCommonEvent(id)` 排队执行公共事件。
 */

export type SelfSwitchKey = "A" | "B" | "C" | "D";

export const SELF_SWITCH_KEYS: readonly SelfSwitchKey[] = ["A", "B", "C", "D"];

const SELF_SWITCH_KEY_SET: Set<string> = new Set(SELF_SWITCH_KEYS);

export function normalizeSelfSwitchKey(value: unknown): SelfSwitchKey | null {
  const key = String(value || "").toUpperCase();
  return SELF_SWITCH_KEY_SET.has(key) ? (key as SelfSwitchKey) : null;
}

export function normalizeSelfSwitchValue(value: unknown): boolean {
  return value === true;
}

export function selfSwitchTarget(
  mapId: unknown,
  eventId: unknown,
  key: unknown,
): [number, number, string] | null {
  const map = Number(mapId);
  const event = Number(eventId);
  const letter = normalizeSelfSwitchKey(key);

  if (!Number.isInteger(map) || map <= 0) {
    return null;
  }

  if (!Number.isInteger(event) || event <= 0) {
    return null;
  }

  if (!letter) {
    return null;
  }

  return [map, event, letter];
}

export function readSelfSwitchValue(
  selfSwitches: any,
  mapId: unknown,
  eventId: unknown,
  key: unknown,
): boolean {
  const target = selfSwitchTarget(mapId, eventId, key);

  if (!target || !selfSwitches || typeof selfSwitches.value !== "function") {
    return false;
  }

  try {
    return !!selfSwitches.value(target);
  } catch (error: any) {
    return false;
  }
}

export function writeSelfSwitchValue(
  selfSwitches: any,
  mapId: unknown,
  eventId: unknown,
  key: unknown,
  value: unknown,
): boolean {
  const target = selfSwitchTarget(mapId, eventId, key);

  if (!target || !selfSwitches || typeof selfSwitches.setValue !== "function") {
    return false;
  }

  try {
    selfSwitches.setValue(target, normalizeSelfSwitchValue(value));
    return true;
  } catch (error: any) {
    return false;
  }
}

/**
 * 读取一个事件的 A-D 四个独立开关。
 */
export function readSelfSwitchState(
  selfSwitches: any,
  mapId: unknown,
  eventId: unknown,
): Record<SelfSwitchKey, boolean> {
  const state: Record<SelfSwitchKey, boolean> = {
    A: false,
    B: false,
    C: false,
    D: false,
  };

  for (const key of SELF_SWITCH_KEYS) {
    state[key as SelfSwitchKey] = readSelfSwitchValue(
      selfSwitches,
      mapId,
      eventId,
      key,
    );
  }

  return state;
}

/**
 * 把地图事件整理成下拉列表项。兼容 `$dataMap.events`（静态数据）
 * 和 `$gameMap.events()`（运行时事件，带 eventId()）。
 */
export function buildEventOptions(
  events: unknown,
): Array<{ id: number; name: string; title: string; x: number; y: number }> {
  if (!Array.isArray(events)) {
    return [];
  }

  const options: Array<{
    id: number;
    name: string;
    title: string;
    x: number;
    y: number;
  }> = [];

  for (let index = 0; index < events.length; index++) {
    const event = events[index];

    if (!event) {
      continue;
    }

    const rawId =
      typeof event.eventId === "function" ? event.eventId() : event.id;

    const id = Number(rawId);

    if (!Number.isInteger(id) || id <= 0) {
      continue;
    }

    const name = String(event.name || "").trim();
    const x = Number(event.x ?? event._x);
    const y = Number(event.y ?? event._y);
    const title = `${id}: ${name || "(unnamed)"}`;

    options.push({
      id,
      name,
      title,
      x: Number.isFinite(x) ? x : 0,
      y: Number.isFinite(y) ? y : 0,
    });
  }

  return options;
}

export function buildCommonEventOptions(
  dataCommonEvents: unknown,
  keyword = "",
): Array<{ id: number; name: string; title: string }> {
  if (!Array.isArray(dataCommonEvents)) {
    return [];
  }

  const search = String(keyword || "")
    .trim()
    .toLowerCase();
  const options: Array<{ id: number; name: string; title: string }> = [];

  for (let id = 1; id < dataCommonEvents.length; id++) {
    const event = dataCommonEvents[id];

    if (!event || typeof event !== "object") {
      continue;
    }

    const name = String(event.name || "").trim();

    if (!name) {
      continue;
    }

    if (search && !`${id} ${name}`.toLowerCase().includes(search)) {
      continue;
    }

    options.push({ id, name, title: `${id}: ${name}` });
  }

  return options;
}

export function resolveCommonEvent(
  dataCommonEvents: unknown,
  id: unknown,
): { id: number; name: string; title: string } | null {
  const numericId = Number(id);

  if (
    !Array.isArray(dataCommonEvents) ||
    !Number.isInteger(numericId) ||
    numericId <= 0 ||
    numericId >= dataCommonEvents.length
  ) {
    return null;
  }

  const event = dataCommonEvents[numericId];

  if (!event || typeof event !== "object") {
    return null;
  }

  const name = String(event.name || "").trim();

  if (!name) {
    return null;
  }

  return { id: numericId, name, title: `${numericId}: ${name}` };
}
