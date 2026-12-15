// 全地图事件 / 脚本检索的纯逻辑。
//
// 只扫描已经读入内存的事件数据，不读取文件、不执行事件，也不依赖 Vue；
// 地图文件由 EventDatabase.loadMapData() 按需异步读取后传进来。
import { createKeywordMatcher, normalizeKeyword } from "../SearchFilter.js";

export type GlobalEventSearchScope =
  "all" | "message" | "script" | "plugin" | "event";

export type GlobalEventSearchSource = "map" | "common" | "battle";

export type GlobalEventSearchKind =
  "event" | "message" | "script" | "comment" | "plugin";

export interface GlobalEventSearchCriteria {
  query: string;
  scope?: GlobalEventSearchScope | string;
}

export interface GlobalEventSearchRow {
  id: string;
  source: GlobalEventSearchSource;
  mapId: number;
  mapName: string;
  eventId: number;
  eventName: string;
  // 1 开始；0 表示只匹配到事件名称、没有定位到具体事件页。
  page: number;
  commandIndex: number | null;
  kind: GlobalEventSearchKind;
  evidence: string;
}

export interface GlobalEventSearchEntry {
  kind: Exclude<GlobalEventSearchKind, "event">;
  commandIndex: number | null;
  text: string;
}

const MAX_EVIDENCE_LENGTH = 220;

const SCOPE_VALUES: readonly GlobalEventSearchScope[] = [
  "all",
  "message",
  "script",
  "plugin",
  "event",
];

const SCRIPT_CODES = new Set([355, 655]);
const COMMENT_CODES = new Set([108, 408]);
const PLUGIN_CODES = new Set([356, 357]);

function normalizeScope(scope: unknown): GlobalEventSearchScope {
  return SCOPE_VALUES.includes(scope as GlobalEventSearchScope)
    ? (scope as GlobalEventSearchScope)
    : "all";
}

function paramText(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => paramText(item))
      .filter(Boolean)
      .join(" ");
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

function compactEvidence(text: string): string {
  const compact = String(text || "")
    .replace(/\s+/g, " ")
    .trim();

  return compact.length > MAX_EVIDENCE_LENGTH
    ? `${compact.slice(0, MAX_EVIDENCE_LENGTH - 1)}…`
    : compact;
}

function kindMatchesScope(
  kind: GlobalEventSearchKind,
  scope: GlobalEventSearchScope,
): boolean {
  if (scope === "all") {
    return true;
  }

  if (scope === "script") {
    return kind === "script" || kind === "comment";
  }

  return kind === scope;
}

function pluginCommandText(params: any[]): string {
  return params
    .map((value) => paramText(value))
    .filter(Boolean)
    .join(" ");
}

/**
 * 把事件页的指令列表折叠成可检索的文本块：
 * - 355 + 655 合并成完整脚本块，避免函数体被拆成多条结果；
 * - 108 + 408 合并成注释块；
 * - 356 / 357 插件指令、对话 / 选项 / 滚动文字各自成条；
 * - 101 的说话人名字单独成条，便于按角色名反查。
 */
export function collectEventSearchEntries(
  list: any[],
): GlobalEventSearchEntry[] {
  const commands = Array.isArray(list) ? list : [];
  const entries: GlobalEventSearchEntry[] = [];
  let index = 0;

  while (index < commands.length) {
    const command = commands[index];
    const code = Number(command && command.code);
    const params = Array.isArray(command && command.parameters)
      ? command.parameters
      : [];

    if (SCRIPT_CODES.has(code)) {
      if (code === 355) {
        const lines = [paramText(params[0])];
        let next = index + 1;

        while (
          next < commands.length &&
          Number(commands[next] && commands[next].code) === 655
        ) {
          const continuation = commands[next];
          lines.push(
            paramText(
              continuation &&
                Array.isArray(continuation.parameters) &&
                continuation.parameters[0],
            ),
          );
          next += 1;
        }

        entries.push({
          kind: "script",
          commandIndex: index,
          text: lines.join("\n"),
        });
        index = next;
        continue;
      }

      entries.push({
        kind: "script",
        commandIndex: index,
        text: paramText(params[0]),
      });
    } else if (COMMENT_CODES.has(code)) {
      if (code === 108) {
        const lines = [paramText(params[0])];
        let next = index + 1;

        while (
          next < commands.length &&
          Number(commands[next] && commands[next].code) === 408
        ) {
          const continuation = commands[next];
          lines.push(
            paramText(
              continuation &&
                Array.isArray(continuation.parameters) &&
                continuation.parameters[0],
            ),
          );
          next += 1;
        }

        entries.push({
          kind: "comment",
          commandIndex: index,
          text: lines.join("\n"),
        });
        index = next;
        continue;
      }

      entries.push({
        kind: "comment",
        commandIndex: index,
        text: paramText(params[0]),
      });
    } else if (PLUGIN_CODES.has(code)) {
      entries.push({
        kind: "plugin",
        commandIndex: index,
        text: pluginCommandText(params),
      });
    } else if (code === 102) {
      const text = Array.isArray(params[0])
        ? params[0]
            .map((choice: unknown) => paramText(choice))
            .filter(Boolean)
            .join(" / ")
        : "";

      if (text) {
        entries.push({
          kind: "message",
          commandIndex: index,
          text,
        });
      }
    } else if (code === 401 || code === 405) {
      const text = paramText(params[0]);

      if (text) {
        entries.push({
          kind: "message",
          commandIndex: index,
          text,
        });
      }
    } else if (code === 402) {
      const text = paramText(params[1]);

      if (text) {
        entries.push({
          kind: "message",
          commandIndex: index,
          text,
        });
      }
    } else if (code === 101) {
      const speaker = paramText(params[4]);

      if (speaker) {
        entries.push({
          kind: "message",
          commandIndex: index,
          text: speaker,
        });
      }
    }

    index += 1;
  }

  return entries;
}

function makeRow(
  context: {
    source: GlobalEventSearchSource;
    mapId: number;
    mapName: string;
    eventId: number;
    eventName: string;
  },
  page: number,
  commandIndex: number | null,
  kind: GlobalEventSearchKind,
  evidence: string,
): GlobalEventSearchRow {
  return {
    id: `${context.source}:${context.mapId}:${context.eventId}:${page}:${
      commandIndex === null ? "name" : commandIndex
    }:${kind}`,
    source: context.source,
    mapId: context.mapId,
    mapName: context.mapName,
    eventId: context.eventId,
    eventName: context.eventName,
    page,
    commandIndex,
    kind,
    evidence: compactEvidence(evidence),
  };
}

function appendNameRow(
  rows: GlobalEventSearchRow[],
  context: {
    source: GlobalEventSearchSource;
    mapId: number;
    mapName: string;
    eventId: number;
    eventName: string;
  },
  scope: GlobalEventSearchScope,
  matches: (...values: unknown[]) => boolean,
): void {
  if (!kindMatchesScope("event", scope) || !matches(context.eventName)) {
    return;
  }

  rows.push(makeRow(context, 0, null, "event", context.eventName));
}

function appendPageRows(
  rows: GlobalEventSearchRow[],
  list: any[],
  page: number,
  context: {
    source: GlobalEventSearchSource;
    mapId: number;
    mapName: string;
    eventId: number;
    eventName: string;
  },
  scope: GlobalEventSearchScope,
  matches: (...values: unknown[]) => boolean,
): void {
  for (const entry of collectEventSearchEntries(list)) {
    if (!entry.text || !kindMatchesScope(entry.kind, scope)) {
      continue;
    }

    if (!matches(entry.text)) {
      continue;
    }

    rows.push(
      makeRow(context, page, entry.commandIndex, entry.kind, entry.text),
    );
  }
}

function prepareSearch(
  criteria: GlobalEventSearchCriteria | null | undefined,
): {
  scope: GlobalEventSearchScope;
  matches: (...values: unknown[]) => boolean;
} | null {
  const query = normalizeKeyword(criteria && criteria.query);

  if (!query) {
    return null;
  }

  return {
    scope: normalizeScope(criteria && criteria.scope),
    matches: createKeywordMatcher(query),
  };
}

function hasEventId(event: any): boolean {
  return !!event && Number.isInteger(Number(event.id)) && Number(event.id) > 0;
}

/**
 * 扫描一张地图的 events 数组。mapName 仅用于结果定位展示。
 */
export function searchMapEvents(
  events: any[],
  mapId: number,
  mapName: string,
  criteria: GlobalEventSearchCriteria,
): GlobalEventSearchRow[] {
  const search = prepareSearch(criteria);

  if (!search || !Array.isArray(events)) {
    return [];
  }

  const rows: GlobalEventSearchRow[] = [];
  const normalizedMapId = Number(mapId) || 0;
  const normalizedMapName = String(mapName || `Map ${normalizedMapId}`);

  for (const event of events) {
    if (!hasEventId(event)) {
      continue;
    }

    const eventId = Number(event.id);
    const eventName = String(event.name || `Event ${eventId}`);
    const context = {
      source: "map" as const,
      mapId: normalizedMapId,
      mapName: normalizedMapName,
      eventId,
      eventName,
    };

    appendNameRow(rows, context, search.scope, search.matches);

    const pages = Array.isArray(event.pages) ? event.pages : [];

    pages.forEach((page: any, index: number) => {
      appendPageRows(
        rows,
        page && Array.isArray(page.list) ? page.list : [],
        index + 1,
        context,
        search.scope,
        search.matches,
      );
    });
  }

  return rows;
}

/** 扫描 MapXXX.json 的原始对象（与 searchMapEvents 等价，方便直接传文件数据）。 */
export function searchMapData(
  mapData: any,
  mapId: number,
  mapName: string,
  criteria: GlobalEventSearchCriteria,
): GlobalEventSearchRow[] {
  return searchMapEvents(
    mapData && Array.isArray(mapData.events) ? mapData.events : [],
    mapId,
    mapName,
    criteria,
  );
}

/** 扫描单个公共事件（source = common，mapId = 0，固定第 1 页）。 */
export function searchCommonEvent(
  record: any,
  criteria: GlobalEventSearchCriteria,
): GlobalEventSearchRow[] {
  const search = prepareSearch(criteria);

  if (!search || !hasEventId(record)) {
    return [];
  }

  const eventId = Number(record.id);
  const eventName = String(record.name || `Common Event ${eventId}`);
  const context = {
    source: "common" as const,
    mapId: 0,
    mapName: "",
    eventId,
    eventName,
  };
  const rows: GlobalEventSearchRow[] = [];

  appendNameRow(rows, context, search.scope, search.matches);
  appendPageRows(
    rows,
    Array.isArray(record.list) ? record.list : [],
    1,
    context,
    search.scope,
    search.matches,
  );

  return rows;
}

/** 扫描单个敌群的事件页（source = battle，mapId = 0）。 */
export function searchBattleTroop(
  troop: any,
  criteria: GlobalEventSearchCriteria,
): GlobalEventSearchRow[] {
  const search = prepareSearch(criteria);

  if (!search || !hasEventId(troop)) {
    return [];
  }

  const eventId = Number(troop.id);
  const eventName = String(troop.name || `Troop ${eventId}`);
  const context = {
    source: "battle" as const,
    mapId: 0,
    mapName: "",
    eventId,
    eventName,
  };
  const rows: GlobalEventSearchRow[] = [];

  appendNameRow(rows, context, search.scope, search.matches);

  const pages = Array.isArray(troop.pages) ? troop.pages : [];

  pages.forEach((page: any, index: number) => {
    appendPageRows(
      rows,
      page && Array.isArray(page.list) ? page.list : [],
      index + 1,
      context,
      search.scope,
      search.matches,
    );
  });

  return rows;
}
