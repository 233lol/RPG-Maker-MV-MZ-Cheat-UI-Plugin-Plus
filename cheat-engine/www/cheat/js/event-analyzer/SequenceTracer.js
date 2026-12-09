// @ts-check
import { CommandParser } from "./CommandParser.js";

/**
 * 从地图 / 公共 / 敌群事件出发，递归展开公共事件调用并标记循环引用。
 */
export class SequenceTracer {
  /**
   * @param {import("./EventDatabase.js").EventDatabase} db
   * @param {any | null} dataSystem
   */
  constructor(db, dataSystem) {
    this.db = db;
    this.dataSystem = dataSystem;
  }

  /**
   * @param {number} mapId
   * @param {number} eventId
   * @param {number} pageIndex
   * @returns {any | null}
   */
  traceMapEvent(mapId, eventId, pageIndex) {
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

  /**
   * @param {number} ceId
   * @returns {any | null}
   */
  traceCommonEvent(ceId) {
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

  /**
   * @param {number} troopId
   * @param {number} pageIndex
   * @returns {any | null}
   */
  traceBattleEvent(troopId, pageIndex) {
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

  /**
   * @param {any[]} list
   * @param {Set<string>} stack
   * @param {string} eventKey
   * @returns {any[]}
   */
  _traceList(list, stack, eventKey) {
    const parsed = new CommandParser(list, this.db, this.dataSystem).parse();
    return this._resolveNodes(parsed, stack, eventKey);
  }

  /**
   * @param {any[]} nodes
   * @param {Set<string>} stack
   * @param {string} eventKey
   * @returns {any[]}
   */
  _resolveNodes(nodes, stack, eventKey) {
    return nodes
      .map((node) => this._resolveNode(node, stack, eventKey))
      .filter(Boolean);
  }

  /**
   * @param {any} node
   * @param {Set<string>} stack
   * @param {string} eventKey
   * @returns {any | null}
   */
  _resolveNode(node, stack, eventKey) {
    if (!node) {
      return null;
    }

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
          branches: node.branches.map((branch) => ({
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
          sections: node.sections.map((section) => ({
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

  /**
   * @param {any} node
   * @param {Set<string>} stack
   * @returns {any}
   */
  _resolveCommand(node, stack) {
    if (node.code === 117) {
      return {
        ...this._resolveCommonEventCall(Number(node.params[0]), stack),
        commandIndex: node.commandIndex,
      };
    }

    return node;
  }

  /**
   * @param {number} ceId
   * @param {Set<string>} stack
   * @returns {any}
   */
  _resolveCommonEventCall(ceId, stack) {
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

  /**
   * @param {any[]} params
   * @returns {any}
   */
  _resolveBattleProcessing(params) {
    const type = params[0];
    const troopId = type === 0 ? Number(params[1]) : null;
    const troop = troopId ? this.db.getBattleTroop(troopId) : null;
    const label = troopId
      ? `Battle Processing → Troop [${troopId}${troop ? ": " + troop.name : ""}]`
      : "Battle Processing (Random Encounter)";

    return { kind: "battle-ref", troopId, label };
  }
}
