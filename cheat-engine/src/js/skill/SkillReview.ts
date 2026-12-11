// 技能学习路径审查：扫描事件指令里对某个技能的引用。
//
// 只读取 data/MapXXX.json 里的指令，不进入地图、不执行事件。结果用于提示
// 「哪些事件会学习 / 遗忘这个技能」，以及相关事件页的开关 / 变量条件。
export interface SkillReviewCondition {
  type: "switch" | "variable" | "selfSwitch";
  id: number;
  ch?: string;
  label: string;
  value: any;
}

export interface SkillReviewRow {
  id: string;
  kind: "learn" | "forget" | "name";
  source: "map" | "common" | "battle";
  mapId: number;
  eventId: number;
  eventName: string;
  page: number;
  commandIndex: number;
  evidence: string;
  conditions: SkillReviewCondition[];
}

export interface SkillLike {
  id: number;
  name: string;
}

export interface SkillReviewContext {
  mapId?: number;
  eventId?: number;
  eventName?: string;
  page?: number;
  source?: "map" | "common" | "battle";
}

const NAME_MATCH_CODES = new Set([108, 408, 401, 355, 655]);

function skillName(skill: SkillLike): string {
  return String(skill && skill.name ? skill.name : "").trim();
}

function commandText(command: any): string {
  const params =
    command && Array.isArray(command.parameters) ? command.parameters : [];

  return params
    .map((parameter: any) =>
      typeof parameter === "string" ? parameter : String(parameter ?? ""),
    )
    .join(" ");
}

function isSkillCommand(command: any, skill: SkillLike): boolean {
  if (!command || Number(command.code) !== 318) {
    return false;
  }

  const params = Array.isArray(command.parameters) ? command.parameters : [];

  return Number(params[2]) === Number(skill.id);
}

export function readPageConditions(
  page: any,
  dataSystem: any,
  game: any,
  context: SkillReviewContext = {},
): SkillReviewCondition[] {
  const conditions = page && page.conditions;

  if (!conditions) {
    return [];
  }

  const rows: SkillReviewCondition[] = [];

  if (conditions.switchValid) {
    rows.push({
      type: "switch",
      id: Number(conditions.switchId) || 0,
      label:
        (dataSystem &&
          dataSystem.switches &&
          dataSystem.switches[conditions.switchId]) ||
        `Switch ${conditions.switchId}`,
      value: readSwitchValue(game, conditions.switchId),
    });
  }

  if (conditions.variableValid) {
    rows.push({
      type: "variable",
      id: Number(conditions.variableId) || 0,
      label:
        (dataSystem &&
          dataSystem.variables &&
          dataSystem.variables[conditions.variableId]) ||
        `Variable ${conditions.variableId}`,
      value: readVariableValue(game, conditions.variableId),
    });
  }

  if (conditions.selfSwitchValid && context.mapId && context.eventId) {
    const ch = String(conditions.selfSwitchCh || "A");

    rows.push({
      type: "selfSwitch",
      id: 0,
      ch,
      label: `Self Switch ${ch}`,
      value: readSelfSwitchValue(game, context.mapId, context.eventId, ch),
    });
  }

  return rows;
}

function readSwitchValue(game: any, id: any): boolean {
  try {
    return !!game.$gameSwitches.value(Number(id));
  } catch (error: any) {
    return false;
  }
}

function readVariableValue(game: any, id: any): any {
  try {
    return game.$gameVariables.value(Number(id));
  } catch (error: any) {
    return 0;
  }
}

function readSelfSwitchValue(
  game: any,
  mapId: number,
  eventId: number,
  ch: string,
): boolean {
  try {
    return !!game.$gameSelfSwitches.value([mapId, eventId, ch]);
  } catch (error: any) {
    return false;
  }
}

export function scanSkillList(
  list: any[],
  skill: SkillLike,
  context: SkillReviewContext = {},
  dataSystem: any = null,
  game: any = null,
  page: any = null,
): SkillReviewRow[] {
  const rows: SkillReviewRow[] = [];
  const name = skillName(skill).toLocaleLowerCase();
  const source = context.source || "map";
  const mapId = Number(context.mapId) || 0;
  const eventId = Number(context.eventId) || 0;
  const eventName = String(context.eventName || "");
  const pageNumber = Number(context.page) || 0;
  const conditions =
    source === "map" ? readPageConditions(page, dataSystem, game, context) : [];

  (Array.isArray(list) ? list : []).forEach((command, index) => {
    if (!command) {
      return;
    }

    if (isSkillCommand(command, skill)) {
      const params = Array.isArray(command.parameters)
        ? command.parameters
        : [];
      const operation = Number(params[1]) === 1 ? "forget" : "learn";

      rows.push({
        id: `${source}:${mapId}:${eventId}:${pageNumber}:${index}:${operation}`,
        kind: operation,
        source,
        mapId,
        eventId,
        eventName,
        page: pageNumber,
        commandIndex: index,
        evidence: `Actor #${Number(params[0]) || 0} ${
          operation === "learn" ? "learns" : "forgets"
        } ${skill.name || "Skill " + skill.id}`,
        conditions,
      });
      return;
    }

    if (
      name.length >= 2 &&
      NAME_MATCH_CODES.has(Number(command.code)) &&
      commandText(command).toLocaleLowerCase().includes(name)
    ) {
      rows.push({
        id: `${source}:${mapId}:${eventId}:${pageNumber}:${index}:name`,
        kind: "name",
        source,
        mapId,
        eventId,
        eventName,
        page: pageNumber,
        commandIndex: index,
        evidence: commandText(command).slice(0, 160),
        conditions,
      });
    }
  });

  return rows;
}

export function scanSkillEvent(
  event: any,
  skill: SkillLike,
  dataSystem: any,
  game: any,
  mapId: number,
): SkillReviewRow[] {
  const rows: SkillReviewRow[] = [];

  (event && Array.isArray(event.pages) ? event.pages : []).forEach(
    (page: any, pageIndex: number) => {
      rows.push(
        ...scanSkillList(
          page && page.list,
          skill,
          {
            source: "map",
            mapId,
            eventId: Number(event.id) || 0,
            eventName: String(event.name || ""),
            page: pageIndex + 1,
          },
          dataSystem,
          game,
          page,
        ),
      );
    },
  );

  return rows;
}

export function scanSkillCommonEvent(
  commonEvent: any,
  skill: SkillLike,
  dataSystem: any,
  game: any,
): SkillReviewRow[] {
  if (!commonEvent) {
    return [];
  }

  return scanSkillList(
    commonEvent.list,
    skill,
    {
      source: "common",
      eventId: Number(commonEvent.id) || 0,
      eventName: String(commonEvent.name || ""),
      page: 1,
    },
    dataSystem,
    game,
    null,
  );
}

export function scanSkillTroop(
  troop: any,
  skill: SkillLike,
  dataSystem: any,
  game: any,
): SkillReviewRow[] {
  const rows: SkillReviewRow[] = [];

  (troop && Array.isArray(troop.pages) ? troop.pages : []).forEach(
    (page: any, pageIndex: number) => {
      rows.push(
        ...scanSkillList(
          page && page.list,
          skill,
          {
            source: "battle",
            eventId: Number(troop.id) || 0,
            eventName: String(troop.name || ""),
            page: pageIndex + 1,
          },
          dataSystem,
          game,
          null,
        ),
      );
    },
  );

  return rows;
}
