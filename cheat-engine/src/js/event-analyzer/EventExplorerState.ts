export function readNearbyEvents(game: any): any[] {
  const map = game && game.$gameMap;
  const player = game && game.$gamePlayer;
  const data = game && game.$dataMap;

  if (!map || !player || !data || !Array.isArray(data.events)) {
    return [];
  }

  return data.events
    .filter(Boolean)
    .map((event: any) => {
      const live = map.event ? map.event(event.id) : null;
      const x = live && Number.isFinite(live.x) ? live.x : event.x;
      const y = live && Number.isFinite(live.y) ? live.y : event.y;

      return {
        id: event.id,
        mapId: map.mapId(),
        name: event.name || "Event " + event.id,
        x,
        y,
        distance: Math.abs(player.x - x) + Math.abs(player.y - y),
        page: live && live._pageIndex >= 0 ? live._pageIndex + 1 : 0,
      };
    })
    .sort((a: any, b: any) => a.distance - b.distance || a.id - b.id);
}

// 面板每秒刷新一次附近事件；内容没变时保持原数组引用，避免整张列表重渲染。
export function sameNearbyEvents(a: any, b: any): boolean {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return false;
  }

  for (let index = 0; index < a.length; index++) {
    const left = a[index];
    const right = b[index];

    if (!left || !right) {
      return false;
    }

    if (
      left.id !== right.id ||
      left.mapId !== right.mapId ||
      left.name !== right.name ||
      left.x !== right.x ||
      left.y !== right.y ||
      left.distance !== right.distance ||
      left.page !== right.page
    ) {
      return false;
    }
  }

  return true;
}

export function facingEventId(game: any): number {
  try {
    const map = game.$gameMap;
    const player = game.$gamePlayer;
    const direction = player.direction();
    const rows = map.eventsXy(
      map.roundXWithDirection(player.x, direction),
      map.roundYWithDirection(player.y, direction),
    );
    const event = rows && rows[0];

    return event ? Number(event._eventId || event.eventId()) : 0;
  } catch (error: any) {
    return 0;
  }
}

export function battleConditionLines(conditions: any, system: any): string[] {
  const c = conditions || {};
  const rows: any[] = [];

  if (c.turnEnding) {
    rows.push("At the end of a turn");
  }

  if (c.turnValid) {
    rows.push(
      c.turnB
        ? "Turn " + c.turnA + ", then every " + c.turnB + " turns"
        : "Turn " + c.turnA,
    );
  }

  if (c.enemyValid) {
    rows.push(
      "Enemy slot " + (c.enemyIndex + 1) + " HP is " + c.enemyHp + "% or lower",
    );
  }

  if (c.actorValid) {
    rows.push("Actor #" + c.actorId + " HP is " + c.actorHp + "% or lower");
  }

  if (c.switchValid) {
    rows.push(
      "Switch #" +
        c.switchId +
        ": " +
        ((system && system.switches && system.switches[c.switchId]) || "") +
        " must be ON",
    );
  }

  return rows;
}

export function readReferenceValue(
  row: {
    type: string;
    id: number;
    label: string;
    value: any;
    mapId?: number;
    eventId?: number;
    ch?: string;
  },
  game: any,
): any {
  try {
    if (row.type === "switch") {
      return !!game.$gameSwitches.value(row.id);
    }

    if (row.type === "variable") {
      return game.$gameVariables.value(row.id);
    }

    if (row.type === "selfSwitch") {
      return !!game.$gameSelfSwitches.value([row.mapId, row.eventId, row.ch]);
    }
  } catch (error: any) {
    return row.type === "variable" ? 0 : false;
  }

  return row.value;
}

export function writeReferenceValue(row: any, value: any, game: any): boolean {
  try {
    if (row.type === "switch") {
      game.$gameSwitches.setValue(row.id, !!value);
      return true;
    }

    if (row.type === "variable") {
      game.$gameVariables.setValue(row.id, value);
      return true;
    }

    if (row.type === "selfSwitch") {
      game.$gameSelfSwitches.setValue(
        [row.mapId, row.eventId, row.ch],
        !!value,
      );
      return true;
    }
  } catch (error: any) {
    return false;
  }

  return false;
}

/**
 * 从扁平指令与页面条件里提取开关 / 变量引用。
 */
export function extractReferences(
  list: any[],
  conditions: any,
  context: { mapId?: number; eventId?: number },
  dataSystem: any,
): any[] {
  const rows: Map<string, any> = new Map();

  const add = (type: string, id: number, ch?: string, source?: string) => {
    if (
      type !== "selfSwitch" &&
      (!Number.isFinite(Number(id)) || Number(id) <= 0)
    ) {
      return;
    }

    const key = `${type}:${id}:${ch || ""}`;

    if (rows.has(key)) {
      return;
    }

    const label =
      type === "variable"
        ? (dataSystem && dataSystem.variables && dataSystem.variables[id]) ||
          `Variable ${id}`
        : type === "switch"
          ? (dataSystem && dataSystem.switches && dataSystem.switches[id]) ||
            `Switch ${id}`
          : `Self Switch ${ch}`;

    rows.set(key, {
      type,
      id: Number(id),
      ch: ch || "",
      label,
      source: source || "Event command",
      mapId: context.mapId,
      eventId: context.eventId,
      value: type === "variable" ? 0 : false,
    });
  };

  const c = conditions || {};

  if (c.switch1Valid) {
    add("switch", c.switch1Id, "", "Page condition");
  }

  if (c.switch2Valid) {
    add("switch", c.switch2Id, "", "Page condition");
  }

  if (c.variableValid) {
    add("variable", c.variableId, "", "Page condition");
  }

  if (c.selfSwitchValid) {
    add("selfSwitch", c.selfSwitchCh, c.selfSwitchCh, "Page condition");
  }

  for (const cmd of list || []) {
    if (!cmd || !Array.isArray(cmd.parameters)) {
      continue;
    }

    if (cmd.code === 111) {
      const type = Number(cmd.parameters[0]);

      if (type === 0) {
        add("switch", cmd.parameters[1], "", "Conditional Branch");
      } else if (type === 1) {
        add("variable", cmd.parameters[1], "", "Conditional Branch");

        if (cmd.parameters[3] === 1) {
          add("variable", cmd.parameters[4], "", "Conditional Branch");
        }
      } else if (type === 2) {
        add(
          "selfSwitch",
          cmd.parameters[1],
          cmd.parameters[1],
          "Conditional Branch",
        );
      }
    } else if (cmd.code === 121) {
      for (
        let id = Number(cmd.parameters[0]);
        id <= Number(cmd.parameters[1]);
        id++
      ) {
        add("switch", id, "", "Control Switches");
      }
    } else if (cmd.code === 122) {
      for (
        let id = Number(cmd.parameters[0]);
        id <= Number(cmd.parameters[1]);
        id++
      ) {
        add("variable", id, "", "Control Variables");
      }

      if (cmd.parameters[3] === 1) {
        add("variable", cmd.parameters[4], "", "Control Variables");
      }
    } else if (cmd.code === 123) {
      add(
        "selfSwitch",
        cmd.parameters[0],
        cmd.parameters[0],
        "Control Self Switch",
      );
    }
  }

  return [...rows.values()];
}

export function filterReferenceRows(rows: any[], query: string): any[] {
  const words = String(query || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (!words.length) {
    return rows.slice();
  }

  return rows.filter((row) => {
    const text = [row.label, row.id, row.type, row.source]
      .join(" ")
      .toLowerCase();

    return words.every((word) => text.includes(word));
  });
}
