import { CommandParser } from "./CommandParser.js";

/**
 * 公共事件互相调用时，正常游戏里最多几层。超过这个层数说明数据是
 * 生成器批量拼出来的、或者调用关系异常，继续递归只会把调用栈打爆。
 */
export const DEFAULT_MAX_TRACE_DEPTH = 64;

/**
 * 一次追踪最多展开多少个节点。共享的公共事件被多处调用时树会成倍放大
 * （A 调 B/C，B/C 又各自调 D…），没有上限时一次点击就能生成几十万个节点，
 * 面板会先卡死再在扁平化时报「Maximum call stack size exceeded」。
 */
export const DEFAULT_MAX_TRACE_NODES = 20000;

export interface SequenceTracerOptions {
  maxDepth?: number;
  maxNodes?: number;
}

function positiveLimit(value: unknown, fallback: number): number {
  const limit = Number(value);

  return Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : fallback;
}

/**
 * 从地图 / 公共 / 敌群事件出发，递归展开公共事件调用并标记循环引用。
 */
export class SequenceTracer {
  declare db: any;
  declare dataSystem: any | null;
  declare maxDepth: number;
  declare maxNodes: number;
  declare _nodeCount: number;
  declare _depth: number;

  constructor(
    db: import("./EventDatabase.js").EventDatabase,
    dataSystem: any | null,
    options: SequenceTracerOptions = {},
  ) {
    this.db = db;
    this.dataSystem = dataSystem;
    this.maxDepth = positiveLimit(options.maxDepth, DEFAULT_MAX_TRACE_DEPTH);
    this.maxNodes = positiveLimit(options.maxNodes, DEFAULT_MAX_TRACE_NODES);
    this._nodeCount = 0;
    this._depth = 0;
  }

  traceMapEvent(mapId: number, eventId: number, pageIndex: number): any | null {
    this._resetBudget();

    const event = this.db.getMapEvent(mapId, eventId);

    if (!event || !event.pages || !event.pages[pageIndex]) {
      return null;
    }

    const page = event.pages[pageIndex];
    const rootKey = `map:${mapId}:${eventId}:${pageIndex}`;

    return {
      kind: "root",
      eventKind: "map",
      mapId,
      eventId,
      pageIndex,
      name: `Map Event [${eventId}: ${event.name || "Unnamed"}] / Page ${pageIndex + 1}`,
      conditions: page.conditions,
      nodes: this._traceList(page.list || [], new Set([rootKey]), rootKey),
    };
  }

  traceCommonEvent(ceId: number): any | null {
    this._resetBudget();

    const ce = this.db.getCommonEvent(ceId);

    if (!ce) {
      return null;
    }

    const rootKey = `common:${ceId}`;

    return {
      kind: "root",
      eventKind: "common",
      ceId,
      name: `Common Event [${ceId}: ${ce.name || "Unnamed"}]`,
      trigger: ce.trigger,
      switchId: ce.switchId,
      nodes: this._traceList(ce.list || [], new Set([rootKey]), rootKey),
    };
  }

  traceBattleEvent(troopId: number, pageIndex: number): any | null {
    this._resetBudget();

    const troop = this.db.getBattleTroop(troopId);

    if (!troop || !troop.pages || !troop.pages[pageIndex]) {
      return null;
    }

    const page = troop.pages[pageIndex];
    const rootKey = `battle:${troopId}:${pageIndex}`;

    return {
      kind: "root",
      eventKind: "battle",
      troopId,
      pageIndex,
      name: `Battle Event [Troop ${troopId}: ${troop.name || "Unnamed"}] / Page ${pageIndex + 1}`,
      conditions: page.conditions,
      nodes: this._traceList(page.list || [], new Set([rootKey]), rootKey),
    };
  }

  _resetBudget(): void {
    this._nodeCount = 0;
    this._depth = 0;
  }

  _traceList(list: any[], stack: Set<string>, eventKey: string): any[] {
    const parsed = new CommandParser(list, this.db, this.dataSystem).parse();
    return this._resolveNodes(parsed, stack, eventKey);
  }

  _resolveNodes(nodes: any[], stack: Set<string>, eventKey: string): any[] {
    return nodes
      .map((node) => this._resolveNode(node, stack, eventKey))
      .filter(Boolean);
  }

  _resolveNode(node: any, stack: Set<string>, eventKey: string): any | null {
    if (!node) {
      return null;
    }

    this._nodeCount += 1;
    this._depth += 1;

    try {
      return this._resolveNodeInner(node, stack, eventKey);
    } finally {
      this._depth -= 1;
    }
  }

  _resolveNodeInner(
    node: any,
    stack: Set<string>,
    eventKey: string,
  ): any | null {
    let result = node;

    switch (node.kind) {
      case "command":
        result = this._resolveCommand(node, stack);
        break;
      case "branch":
        result = {
          ...node,
          trueNodes: this._resolveNodes(node.trueNodes, stack, eventKey),
          falseNodes: this._resolveNodes(node.falseNodes, stack, eventKey),
        };
        break;
      case "loop":
        result = {
          ...node,
          bodyNodes: this._resolveNodes(node.bodyNodes, stack, eventKey),
        };
        break;
      case "choices":
        result = {
          ...node,
          branches: node.branches.map((branch: any) => ({
            ...branch,
            nodes: this._resolveNodes(branch.nodes, stack, eventKey),
          })),
        };
        break;
      case "battle":
        result = {
          ...this._resolveBattleProcessing(node.params || []),
          kind: "battle",
          commandIndex: node.commandIndex,
          indent: node.indent,
          sections: node.sections.map((section: any) => ({
            ...section,
            nodes: this._resolveNodes(section.nodes, stack, eventKey),
          })),
        };
        break;
      default:
        break;
    }

    if (result) {
      result.eventKey = eventKey;
    }

    return result;
  }

  _resolveCommand(node: any, stack: Set<string>): any {
    if (node.code === 117) {
      return {
        ...this._resolveCommonEventCall(Number(node.params[0]), stack),
        commandIndex: node.commandIndex,
      };
    }

    return node;
  }

  _resolveCommonEventCall(ceId: number, stack: Set<string>): any {
    const key = `common:${ceId}`;
    const ce = this.db.getCommonEvent(ceId);
    const ceName = ce
      ? ce.name || `Common Event ${ceId}`
      : `Common Event ${ceId}`;

    if (stack.has(key)) {
      return {
        kind: "cycle-ref",
        ceId,
        name: ceName,
        label: `CYCLE → Common Event [${ceId}: ${ceName}]`,
      };
    }

    if (!ce) {
      return {
        kind: "event-ref",
        ceId,
        name: ceName,
        label: `Common Event [${ceId}] (not loaded)`,
        resolved: false,
        nodes: [],
      };
    }

    const limitReason = this._expansionLimitReason(stack);

    if (limitReason) {
      return {
        kind: "event-ref",
        ceId,
        name: ceName,
        label: `Common Event [${ceId}: ${ceName}] (${limitReason})`,
        resolved: false,
        truncated: true,
        nodes: [],
      };
    }

    stack.add(key);
    const nodes = this._traceList(ce.list || [], stack, key);
    stack.delete(key);

    return {
      kind: "event-ref",
      ceId,
      name: ceName,
      label: `Common Event [${ceId}: ${ceName}]`,
      resolved: true,
      nodes,
    };
  }

  /** 返回截断原因；正常展开时返回空字符串。 */
  _expansionLimitReason(stack: Set<string>): string {
    // stack.size 只看公共事件链，_depth 还包含分支 / 循环的嵌套，
    // 两个上限都遵守，扁平化和节点统计的递归深度才有保证。
    if (this._depth > this.maxDepth || stack.size > this.maxDepth) {
      return "expansion stopped: depth limit";
    }

    if (this._nodeCount >= this.maxNodes) {
      return "expansion stopped: node limit";
    }

    return "";
  }

  _resolveBattleProcessing(params: any[]): any {
    const type = params[0];
    const troopId = type === 0 ? Number(params[1]) : null;
    const troop = troopId ? this.db.getBattleTroop(troopId) : null;
    const label = troopId
      ? `Battle Processing → Troop [${troopId}${troop ? ": " + troop.name : ""}]`
      : "Battle Processing (Random Encounter)";

    return { kind: "battle-ref", troopId, label };
  }
}
