// 两份快照（或快照与当前游戏）的结构化对比。
import { t } from "../strings.js";
import { MAX_DIFF_ROWS } from "./types.js";
import {
  displayValue,
  formatSeconds,
  goldText,
  onOffText,
  vehicleText,
  weatherText,
  yesNoText,
} from "./format.js";
import type {
  DiffBreakdown,
  DiffGroupKey,
  DiffKind,
  DiffRow,
  Snapshot,
  SnapshotActor,
  SnapshotDiff,
  SnapshotEnemy,
  SnapshotMapEvent,
  SnapshotPicture,
  SnapshotSystem,
} from "./types.js";

export function sameValue(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch (error: any) {
    return Object.is(a, b);
  }
}

export function pushRow(
  rows: DiffRow[],
  key: string,
  label: string,
  before: string,
  after: string,
  kind?: DiffKind,
) {
  if (before === after && kind !== "added" && kind !== "removed") {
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

export function diffNamedValues(
  before: Record<string, { name: string; value: unknown }>,
  after: Record<string, { name: string; value: unknown }>,
  format: (value: unknown) => string = displayValue,
): DiffRow[] {
  const rows: DiffRow[] = [];
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const id of ids) {
    const left = before[id];
    const right = after[id];
    const name = String(right?.name || left?.name || `#${id}`);
    const label = `#${id} ${name}`.trim();
    const beforeValue = left ? format(left.value) : "—";
    const afterValue = right ? format(right.value) : "—";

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

export function diffLabeledValues(
  before: Record<string, { name?: string; value: unknown }> | undefined,
  after: Record<string, { name?: string; value: unknown }> | undefined,
  format: (value: unknown) => string = displayValue,
): DiffRow[] {
  if (!before || !after) {
    return [];
  }

  const rows: DiffRow[] = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const key of keys) {
    const left = before[key];
    const right = after[key];
    const label = String(right?.name || left?.name || key);
    const beforeValue = left ? format(left.value) : "—";
    const afterValue = right ? format(right.value) : "—";

    if (!left) {
      pushRow(rows, key, label, "—", afterValue, "added");
    } else if (!right) {
      pushRow(rows, key, label, beforeValue, "—", "removed");
    } else if (!sameValue(left.value, right.value)) {
      pushRow(rows, key, label, beforeValue, afterValue, "changed");
    }
  }

  return rows;
}

export function diffPluginFields(
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown> | undefined,
  keyPrefix: string,
  labelPrefix: string,
): DiffRow[] {
  if (!before && !after) {
    return [];
  }

  const left = before || {};
  const right = after || {};
  const rows: DiffRow[] = [];
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);

  for (const key of keys) {
    const hasLeft = Object.prototype.hasOwnProperty.call(left, key);
    const hasRight = Object.prototype.hasOwnProperty.call(right, key);
    const label = `${labelPrefix} · ${key}`;
    const keyPath = `${keyPrefix}:plugin:${key}`;

    if (!hasLeft) {
      pushRow(rows, keyPath, label, "—", displayValue(right[key]), "added");
    } else if (!hasRight) {
      pushRow(rows, keyPath, label, displayValue(left[key]), "—", "removed");
    } else if (!sameValue(left[key], right[key])) {
      pushRow(
        rows,
        keyPath,
        label,
        displayValue(left[key]),
        displayValue(right[key]),
        "changed",
      );
    }
  }

  return rows;
}

export function equipText(
  actor: SnapshotActor | undefined,
): string | undefined {
  if (!actor || !Array.isArray(actor.equips)) {
    return undefined;
  }

  if (actor.equips.length === 0) {
    return undefined;
  }

  if (
    !Array.isArray(actor.equipSlots) ||
    actor.equipSlots.length !== actor.equips.length
  ) {
    return actor.equips.join(", ");
  }

  return actor.equips
    .map(
      (name, index) =>
        `${actor.equipSlots?.[index] || `#${index + 1}`}: ${name || "—"}`,
    )
    .join(", ");
}

export function actorFieldRows(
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

  push(
    "class",
    "snapshot.fieldClass",
    before?.className || before?.classId,
    after?.className || after?.classId,
  );
  push("nickname", "snapshot.fieldNickname", before?.nickname, after?.nickname);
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
    "buffs",
    "snapshot.fieldBuffs",
    Array.isArray(before?.buffs) ? before?.buffs.join(", ") : undefined,
    Array.isArray(after?.buffs) ? after?.buffs.join(", ") : undefined,
  );
  push(
    "buffTurns",
    "snapshot.fieldBuffTurns",
    Array.isArray(before?.buffTurns) ? before?.buffTurns.join(", ") : undefined,
    Array.isArray(after?.buffTurns) ? after?.buffTurns.join(", ") : undefined,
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
  push("equips", "snapshot.fieldEquips", equipText(before), equipText(after));
  push(
    "face",
    "snapshot.fieldFaceName",
    before?.faceName
      ? `${before.faceName} [${before.faceIndex || 0}]`
      : undefined,
    after?.faceName ? `${after.faceName} [${after.faceIndex || 0}]` : undefined,
  );
  push(
    "character",
    "snapshot.fieldCharacterName",
    before?.characterName
      ? `${before.characterName} [${before.characterIndex || 0}]`
      : undefined,
    after?.characterName
      ? `${after.characterName} [${after.characterIndex || 0}]`
      : undefined,
  );
  push(
    "battler",
    "snapshot.fieldBattlerName",
    before?.battlerName,
    after?.battlerName,
  );

  return rows;
}

export function diffActors(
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

    rows.push(
      ...diffPluginFields(left.plugin, right.plugin, `actor:${id}`, name),
    );
  }

  return rows;
}

export function diffEvents(before: Snapshot, after: Snapshot): DiffRow[] {
  const rows = diffLabeledValues(
    before.selfSwitches,
    after.selfSwitches,
    onOffText,
  );

  if (before.mapId !== after.mapId) {
    return rows;
  }

  if (!before.mapEvents || !after.mapEvents) {
    return rows;
  }

  const ids = new Set([
    ...Object.keys(before.mapEvents),
    ...Object.keys(after.mapEvents),
  ]);
  const fields: Array<{
    key: string;
    labelKey: string;
    read: (event: SnapshotMapEvent) => unknown;
    format?: (value: unknown) => string;
  }> = [
    {
      key: "page",
      labelKey: "snapshot.fieldPage",
      read: (event) => event.page,
    },
    {
      key: "position",
      labelKey: "snapshot.fieldPosition",
      read: (event) => `${event.x}, ${event.y}`,
    },
    {
      key: "direction",
      labelKey: "snapshot.fieldDirection",
      read: (event) => event.direction,
    },
    {
      key: "erased",
      labelKey: "snapshot.fieldErased",
      read: (event) => event.erased,
      format: yesNoText,
    },
    {
      key: "image",
      labelKey: "snapshot.fieldImage",
      read: (event) => event.image,
    },
    {
      key: "through",
      labelKey: "snapshot.fieldThrough",
      read: (event) => event.through,
      format: yesNoText,
    },
    {
      key: "transparent",
      labelKey: "snapshot.fieldTransparent",
      read: (event) => event.transparent,
      format: yesNoText,
    },
    {
      key: "opacity",
      labelKey: "snapshot.fieldOpacity",
      read: (event) => event.opacity,
    },
  ];

  for (const id of ids) {
    const left = before.mapEvents[id];
    const right = after.mapEvents[id];
    const name = String(right?.name || left?.name || `#${id}`);

    if (!left || !right) {
      rows.push({
        key: `event:${id}`,
        label: name,
        before: left ? t("snapshot.present") : t("snapshot.missing"),
        after: right ? t("snapshot.present") : t("snapshot.missing"),
        kind: left ? "removed" : "added",
      });
      continue;
    }

    for (const field of fields) {
      const format = field.format || displayValue;

      pushRow(
        rows,
        `event:${id}:${field.key}`,
        `${name} · ${t(field.labelKey as any)}`,
        format(field.read(left)),
        format(field.read(right)),
        "changed",
      );
    }

    rows.push(
      ...diffPluginFields(left.plugin, right.plugin, `event:${id}`, name),
    );
  }

  return rows;
}

export function mapLabel(mapName: string, mapId: number): string {
  return mapName || `#${mapId}`;
}

export function diffLocation(before: Snapshot, after: Snapshot): DiffRow[] {
  if (!before.location || !after.location) {
    return [];
  }

  const rows: DiffRow[] = [];
  const left = before.location;
  const right = after.location;

  pushRow(
    rows,
    "location:map",
    `${t("snapshot.fieldPlayer")} · ${t("snapshot.map")}`,
    mapLabel(left.player.mapName, left.player.mapId),
    mapLabel(right.player.mapName, right.player.mapId),
  );
  pushRow(
    rows,
    "location:position",
    `${t("snapshot.fieldPlayer")} · ${t("snapshot.fieldPosition")}`,
    `${left.player.x}, ${left.player.y}`,
    `${right.player.x}, ${right.player.y}`,
  );
  pushRow(
    rows,
    "location:direction",
    `${t("snapshot.fieldPlayer")} · ${t("snapshot.fieldDirection")}`,
    String(left.player.direction),
    String(right.player.direction),
  );
  pushRow(
    rows,
    "location:vehicle",
    `${t("snapshot.fieldPlayer")} · ${t("snapshot.fieldVehicle")}`,
    vehicleText(left.player.vehicle),
    vehicleText(right.player.vehicle),
  );

  const types = new Set([
    ...Object.keys(left.vehicles),
    ...Object.keys(right.vehicles),
  ]);

  for (const type of types) {
    const beforeVehicle = left.vehicles[type];
    const afterVehicle = right.vehicles[type];
    const label = vehicleText(type);

    if (!beforeVehicle || !afterVehicle) {
      rows.push({
        key: `location:vehicle:${type}`,
        label,
        before: beforeVehicle ? t("snapshot.present") : t("snapshot.missing"),
        after: afterVehicle ? t("snapshot.present") : t("snapshot.missing"),
        kind: beforeVehicle ? "removed" : "added",
      });
      continue;
    }

    pushRow(
      rows,
      `location:vehicle:${type}:map`,
      `${label} · ${t("snapshot.map")}`,
      mapLabel(beforeVehicle.mapName, beforeVehicle.mapId),
      mapLabel(afterVehicle.mapName, afterVehicle.mapId),
    );
    pushRow(
      rows,
      `location:vehicle:${type}:position`,
      `${label} · ${t("snapshot.fieldPosition")}`,
      `${beforeVehicle.x}, ${beforeVehicle.y}`,
      `${afterVehicle.x}, ${afterVehicle.y}`,
    );
  }

  return rows;
}

export function diffScreen(before: Snapshot, after: Snapshot): DiffRow[] {
  if (!before.screen || !after.screen) {
    return [];
  }

  const rows: DiffRow[] = [];
  const left = before.screen;
  const right = after.screen;
  const timer = t("snapshot.fieldTimer");

  pushRow(
    rows,
    "screen:timer:working",
    `${timer} · ${t("snapshot.fieldWorking")}`,
    onOffText(left.timer.working),
    onOffText(right.timer.working),
    "changed",
  );
  pushRow(
    rows,
    "screen:timer:seconds",
    `${timer} · ${t("snapshot.fieldSeconds")}`,
    formatSeconds(left.timer.seconds),
    formatSeconds(right.timer.seconds),
    "changed",
  );

  const weather = t("snapshot.fieldWeather");

  pushRow(
    rows,
    "screen:weather:type",
    `${weather} · ${t("snapshot.fieldWeatherType")}`,
    weatherText(left.weather.type),
    weatherText(right.weather.type),
    "changed",
  );
  pushRow(
    rows,
    "screen:weather:power",
    `${weather} · ${t("snapshot.fieldWeatherPower")}`,
    String(left.weather.power),
    String(right.weather.power),
    "changed",
  );
  pushRow(
    rows,
    "screen:tone",
    t("snapshot.fieldTone"),
    displayValue(left.tone),
    displayValue(right.tone),
    "changed",
  );
  pushRow(
    rows,
    "screen:brightness",
    t("snapshot.fieldBrightness"),
    displayValue(left.brightness),
    displayValue(right.brightness),
    "changed",
  );

  const indexes = new Set([
    ...Object.keys(left.pictures),
    ...Object.keys(right.pictures),
  ]);

  for (const index of indexes) {
    const beforePicture = left.pictures[index];
    const afterPicture = right.pictures[index];
    const label = `${t("snapshot.fieldPicture")} ${Number(index) + 1}`;

    if (!beforePicture || !afterPicture) {
      rows.push({
        key: `screen:picture:${index}`,
        label,
        before: beforePicture ? t("snapshot.present") : t("snapshot.missing"),
        after: afterPicture ? t("snapshot.present") : t("snapshot.missing"),
        kind: beforePicture ? "removed" : "added",
      });
      continue;
    }

    const fields: Array<{
      key: string;
      label: string;
      read: (picture: SnapshotPicture) => unknown;
    }> = [
      { key: "name", label: t("snapshot.fieldImage"), read: (p) => p.name },
      {
        key: "position",
        label: t("snapshot.fieldPosition"),
        read: (p) => `${p.x}, ${p.y}`,
      },
      {
        key: "scale",
        label: t("snapshot.fieldScale"),
        read: (p) => `${p.scaleX} × ${p.scaleY}`,
      },
      {
        key: "opacity",
        label: t("snapshot.fieldOpacity"),
        read: (p) => p.opacity,
      },
      {
        key: "blendMode",
        label: t("snapshot.fieldBlendMode"),
        read: (p) => p.blendMode,
      },
      { key: "angle", label: t("snapshot.fieldAngle"), read: (p) => p.angle },
    ];

    for (const field of fields) {
      pushRow(
        rows,
        `screen:picture:${index}:${field.key}`,
        `${label} · ${field.label}`,
        displayValue(field.read(beforePicture)),
        displayValue(field.read(afterPicture)),
        "changed",
      );
    }
  }

  return rows;
}

export function diffPlugins(before: Snapshot, after: Snapshot): DiffRow[] {
  return diffLabeledValues(before.plugins, after.plugins);
}

export function diffEnemies(before: Snapshot, after: Snapshot): DiffRow[] {
  if (
    !before.battle ||
    !after.battle ||
    !before.battle.inBattle ||
    !after.battle.inBattle ||
    before.battle.troopId !== after.battle.troopId ||
    !before.enemies ||
    !after.enemies
  ) {
    return [];
  }

  const rows: DiffRow[] = [];
  const indexes = new Set([
    ...Object.keys(before.enemies),
    ...Object.keys(after.enemies),
  ]);
  const fields: Array<{
    key: string;
    labelKey: string;
    read: (enemy: SnapshotEnemy) => unknown;
    format?: (value: unknown) => string;
  }> = [
    { key: "hp", labelKey: "snapshot.fieldHp", read: (enemy) => enemy.hp },
    { key: "mp", labelKey: "snapshot.fieldMp", read: (enemy) => enemy.mp },
    { key: "tp", labelKey: "snapshot.fieldTp", read: (enemy) => enemy.tp },
    {
      key: "params",
      labelKey: "snapshot.fieldParams",
      read: (enemy) => enemy.params.join(", "),
    },
    {
      key: "states",
      labelKey: "snapshot.fieldStates",
      read: (enemy) => enemy.states.join(", "),
    },
    {
      key: "buffs",
      labelKey: "snapshot.fieldBuffs",
      read: (enemy) => enemy.buffs.join(", "),
    },
    {
      key: "buffTurns",
      labelKey: "snapshot.fieldBuffTurns",
      read: (enemy) => (enemy.buffTurns || []).join(", "),
    },
    {
      key: "hidden",
      labelKey: "snapshot.fieldHidden",
      read: (enemy) => enemy.hidden,
      format: yesNoText,
    },
  ];

  for (const index of indexes) {
    const left = before.enemies[index];
    const right = after.enemies[index];
    const name = String(right?.name || left?.name || `#${Number(index) + 1}`);
    const label = `${t("snapshot.fieldEnemy")} ${Number(index) + 1} · ${name}`;

    if (!left || !right) {
      rows.push({
        key: `enemy:${index}`,
        label,
        before: left ? t("snapshot.present") : t("snapshot.missing"),
        after: right ? t("snapshot.present") : t("snapshot.missing"),
        kind: left ? "removed" : "added",
      });
      continue;
    }

    for (const field of fields) {
      const format = field.format || displayValue;

      pushRow(
        rows,
        `enemy:${index}:${field.key}`,
        `${label} · ${t(field.labelKey as any)}`,
        format(field.read(left)),
        format(field.read(right)),
        "changed",
      );
    }

    rows.push(
      ...diffPluginFields(left.plugin, right.plugin, `enemy:${index}`, label),
    );
  }

  return rows;
}

export function diffParty(before: Snapshot, after: Snapshot): DiffRow[] {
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
    goldText(before),
    goldText(after),
  );
  pushRow(
    rows,
    "party:steps",
    t("snapshot.steps"),
    String(before.steps),
    String(after.steps),
  );

  if (before.system && after.system) {
    const fields: Array<{
      key: string;
      labelKey: string;
      read: (system: SnapshotSystem) => unknown;
      format?: (value: unknown) => string;
    }> = [
      {
        key: "battleCount",
        labelKey: "snapshot.fieldBattleCount",
        read: (system) => system.battleCount,
      },
      {
        key: "winCount",
        labelKey: "snapshot.fieldWinCount",
        read: (system) => system.winCount,
      },
      {
        key: "escapeCount",
        labelKey: "snapshot.fieldEscapeCount",
        read: (system) => system.escapeCount,
      },
      {
        key: "saveCount",
        labelKey: "snapshot.fieldSaveCount",
        read: (system) => system.saveCount,
      },
      {
        key: "saveEnabled",
        labelKey: "snapshot.fieldSaveEnabled",
        read: (system) => system.saveEnabled,
        format: onOffText,
      },
      {
        key: "menuEnabled",
        labelKey: "snapshot.fieldMenuEnabled",
        read: (system) => system.menuEnabled,
        format: onOffText,
      },
      {
        key: "encounterEnabled",
        labelKey: "snapshot.fieldEncounterEnabled",
        read: (system) => system.encounterEnabled,
        format: onOffText,
      },
      {
        key: "formationEnabled",
        labelKey: "snapshot.fieldFormationEnabled",
        read: (system) => system.formationEnabled,
        format: onOffText,
      },
    ];

    for (const field of fields) {
      const format = field.format || displayValue;

      pushRow(
        rows,
        `party:system:${field.key}`,
        t(field.labelKey as any),
        format(field.read(before.system)),
        format(field.read(after.system)),
        "changed",
      );
    }
  }

  return rows;
}

export function diffItems(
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

export function finalizeRows(
  key: DiffGroupKey,
  rows: DiffRow[],
  omitted: Record<DiffGroupKey, number>,
  breakdown: DiffBreakdown,
): DiffRow[] {
  for (const row of rows) {
    breakdown[row.kind] += 1;
  }

  if (rows.length > MAX_DIFF_ROWS) {
    omitted[key] = rows.length - MAX_DIFF_ROWS;
    return rows.slice(0, MAX_DIFF_ROWS);
  }

  return rows;
}

export function compareSnapshots(
  before: Snapshot,
  after: Snapshot,
): SnapshotDiff {
  const omitted: Record<DiffGroupKey, number> = {
    variables: 0,
    switches: 0,
    events: 0,
    actors: 0,
    enemies: 0,
    party: 0,
    location: 0,
    screen: 0,
    plugins: 0,
    items: 0,
  };
  const breakdown: DiffBreakdown = { added: 0, removed: 0, changed: 0 };
  const variables = finalizeRows(
    "variables",
    diffNamedValues(before.variables, after.variables),
    omitted,
    breakdown,
  );
  const switches = finalizeRows(
    "switches",
    diffNamedValues(before.switches, after.switches, onOffText),
    omitted,
    breakdown,
  );
  const events = finalizeRows(
    "events",
    diffEvents(before, after),
    omitted,
    breakdown,
  );
  const actors = finalizeRows(
    "actors",
    diffActors(before.actors, after.actors),
    omitted,
    breakdown,
  );
  const enemies = finalizeRows(
    "enemies",
    diffEnemies(before, after),
    omitted,
    breakdown,
  );
  const party = finalizeRows(
    "party",
    diffParty(before, after),
    omitted,
    breakdown,
  );
  const location = finalizeRows(
    "location",
    diffLocation(before, after),
    omitted,
    breakdown,
  );
  const screen = finalizeRows(
    "screen",
    diffScreen(before, after),
    omitted,
    breakdown,
  );
  const plugins = finalizeRows(
    "plugins",
    diffPlugins(before, after),
    omitted,
    breakdown,
  );
  const items = finalizeRows(
    "items",
    diffItems(before.items, after.items),
    omitted,
    breakdown,
  );
  const notes: string[] = [];

  if (before.mapEvents !== undefined && after.mapEvents !== undefined) {
    if (before.mapId <= 0 || after.mapId <= 0) {
      notes.push(t("snapshot.mapEventsOutsideMap"));
    } else if (before.mapId !== after.mapId) {
      notes.push(t("snapshot.mapEventsOtherMap"));
    }
  }

  if (before.enemies !== undefined || after.enemies !== undefined) {
    if (!before.battle || !after.battle) {
      notes.push(t("snapshot.enemiesUnavailable"));
    } else if (!before.battle.inBattle || !after.battle.inBattle) {
      notes.push(t("snapshot.enemiesOutsideBattle"));
    } else if (before.battle.troopId !== after.battle.troopId) {
      notes.push(t("snapshot.enemiesOtherBattle"));
    }
  }

  return {
    variables,
    switches,
    events,
    actors,
    enemies,
    party,
    location,
    screen,
    plugins,
    items,
    omitted,
    breakdown,
    notes,
    total: breakdown.added + breakdown.removed + breakdown.changed,
  };
}
