// 事件分析器的「执行指令」入口。
//
// 只负责把选中的指令列表交给引擎自己的 Game_Interpreter，不解析 / 改写指令。
// 地图事件必须与当前地图一致；战斗中或解释器忙碌时不执行，避免覆盖正在
// 运行的事件流程。真正的确认提示由面板负责。
export type EventRunKind = "map" | "common" | "battle";

export interface EventRunResult {
  ok: boolean;
  reason:
    | "ok"
    | "no-game"
    | "battle"
    | "other-map"
    | "busy"
    | "no-interpreter"
    | "empty";
}

export function canRunEventKind(kind: string): boolean {
  return kind === "map" || kind === "common";
}

export function runEventCommands(
  game: any,
  kind: EventRunKind | string,
  list: unknown,
  options: { eventId?: number; mapId?: number } = {},
): EventRunResult {
  if (!game) {
    return { ok: false, reason: "no-game" };
  }

  if (!canRunEventKind(kind)) {
    return { ok: false, reason: "battle" };
  }

  if (!Array.isArray(list) || list.length === 0) {
    return { ok: false, reason: "empty" };
  }

  const currentMapId =
    game.$gameMap && typeof game.$gameMap.mapId === "function"
      ? Number(game.$gameMap.mapId())
      : 0;

  if (
    kind === "map" &&
    Number.isInteger(options.mapId) &&
    Number(options.mapId) !== currentMapId
  ) {
    return { ok: false, reason: "other-map" };
  }

  const interpreter =
    game.$gameMap &&
    game.$gameMap._interpreter &&
    typeof game.$gameMap._interpreter.setup === "function"
      ? game.$gameMap._interpreter
      : null;

  if (!interpreter) {
    return { ok: false, reason: "no-interpreter" };
  }

  if (typeof interpreter.isRunning === "function" && interpreter.isRunning()) {
    return { ok: false, reason: "busy" };
  }

  if (kind === "map") {
    const eventId = Number(options.eventId) || 0;

    interpreter.setup(list, eventId > 0 ? eventId : 0);
  } else {
    interpreter.setup(list);
  }

  return { ok: true, reason: "ok" };
}
