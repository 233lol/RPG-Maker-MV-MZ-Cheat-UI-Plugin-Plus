// 最近触发的地图事件 / 公共事件轻量记录。
//
// 只钩住 Game_Event.start 和 Game_Temp.reserveCommonEvent 两个入口，记录最近
// 50 条触发，不保存事件内容也不修改执行流程。游戏窗口安装一次即可。

export type EventTraceKind = "map" | "common";

export interface EventTraceEntry {
  id: number;
  timestamp: number;
  kind: EventTraceKind;
  mapId: number;
  eventId: number;
  name: string;
  x: number | null;
  y: number | null;
  page: number;
}

export interface EventTraceInput {
  kind: EventTraceKind;
  mapId?: number;
  eventId: number;
  name?: string;
  x?: number | null;
  y?: number | null;
  page?: number;
  timestamp?: number;
}

const MAX_ENTRIES = 50;

let entries: EventTraceEntry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch (error: any) {
      console.warn("[cheat plugin] 事件触发记录监听器执行失败", error);
    }
  }
}

function finiteOrNull(value: unknown): number | null {
  const number = Number(value);

  return Number.isFinite(number) ? Math.round(number) : null;
}

export function recordEventTrace(
  input: EventTraceInput,
): EventTraceEntry | null {
  if (!input || (input.kind !== "map" && input.kind !== "common")) {
    return null;
  }

  const eventId = Number(input.eventId);

  if (!Number.isInteger(eventId) || eventId <= 0) {
    return null;
  }

  const mapId = Math.max(0, Math.floor(Number(input.mapId) || 0));
  const timestamp =
    Number.isFinite(Number(input.timestamp)) && Number(input.timestamp) > 0
      ? Number(input.timestamp)
      : Date.now();
  const entry: EventTraceEntry = {
    id: nextId++,
    timestamp,
    kind: input.kind,
    mapId,
    eventId,
    name: String(input.name || "").trim() || `#${eventId}`,
    x: finiteOrNull(input.x),
    y: finiteOrNull(input.y),
    page: Math.max(0, Math.floor(Number(input.page) || 0)),
  };

  entries = [entry, ...entries].slice(0, MAX_ENTRIES);
  notify();
  return { ...entry };
}

export function getEventTraceEntries(): EventTraceEntry[] {
  return entries.map((entry) => ({ ...entry }));
}

export function clearEventTrace(): void {
  if (entries.length === 0) {
    return;
  }

  entries = [];
  notify();
}

export function subscribeEventTrace(listener: () => void): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function mapIdOf(scope: any): number {
  try {
    const map = scope && scope.$gameMap;

    if (map && typeof map.mapId === "function") {
      const id = Number(map.mapId());

      return Number.isFinite(id) && id > 0 ? id : 0;
    }
  } catch (error: any) {
    // ignore
  }

  return 0;
}

function markWrapped(fn: any): any {
  fn.__cheatEventTraceWrapped = true;
  return fn;
}

export function installEventTrace(scope: any = globalThis): boolean {
  if (!scope) {
    return false;
  }

  let installed = false;

  try {
    const eventClass = scope.Game_Event;
    const eventProto = eventClass && eventClass.prototype;

    if (
      eventProto &&
      typeof eventProto.start === "function" &&
      !eventProto.start.__cheatEventTraceWrapped
    ) {
      const originalStart = eventProto.start;

      eventProto.start = markWrapped(function (this: any, ...args: any[]) {
        try {
          const eventId =
            typeof this.eventId === "function"
              ? Number(this.eventId())
              : Number(this._eventId);
          let name = "";
          let x = this._x;
          let y = this._y;

          if (typeof this.event === "function") {
            const data = this.event();

            if (data) {
              name = String(data.name || "");
              x = data.x ?? x;
              y = data.y ?? y;
            }
          }

          if (!name) {
            const data =
              scope.$dataMap && scope.$dataMap.events
                ? scope.$dataMap.events[eventId]
                : null;

            if (data) {
              name = String(data.name || "");
            }
          }

          const page = Number(this._pageIndex) + 1 || 0;

          recordEventTrace({
            kind: "map",
            mapId: mapIdOf(scope),
            eventId,
            name,
            x,
            y,
            page,
          });
        } catch (error: any) {
          // 记录失败不能影响事件执行
        }

        return originalStart.apply(this, args);
      });

      installed = true;
    }
  } catch (error: any) {
    // ignore
  }

  try {
    const tempClass = scope.Game_Temp;
    const tempProto = tempClass && tempClass.prototype;

    if (
      tempProto &&
      typeof tempProto.reserveCommonEvent === "function" &&
      !tempProto.reserveCommonEvent.__cheatEventTraceWrapped
    ) {
      const originalReserve = tempProto.reserveCommonEvent;

      tempProto.reserveCommonEvent = markWrapped(function (
        this: any,
        ...args: any[]
      ) {
        try {
          const id = Number(args[0]);
          const rows = scope.$dataCommonEvents;
          const record = Array.isArray(rows) && rows[id] ? rows[id] : null;

          recordEventTrace({
            kind: "common",
            mapId: mapIdOf(scope),
            eventId: id,
            name: record && record.name ? String(record.name) : "",
          });
        } catch (error: any) {
          // ignore
        }

        return originalReserve.apply(this, args);
      });

      installed = true;
    }
  } catch (error: any) {
    // ignore
  }

  return installed;
}
