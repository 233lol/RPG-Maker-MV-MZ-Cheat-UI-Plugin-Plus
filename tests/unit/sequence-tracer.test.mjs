import test from "node:test";
import assert from "node:assert/strict";

import { SequenceTracer } from "../../cheat-engine/www/cheat/js/event-analyzer/SequenceTracer.js";

function createDb() {
  const common = new Map([
    [
      1,
      {
        id: 1,
        name: "Intro",
        trigger: 0,
        list: [
          { code: 101, indent: 0, parameters: [] },
          { code: 401, indent: 0, parameters: ["Hello"] },
          { code: 0, indent: 0 },
        ],
      },
    ],
    [
      2,
      {
        id: 2,
        name: "Loop CE",
        trigger: 0,
        list: [
          { code: 117, indent: 0, parameters: [1] },
          { code: 117, indent: 0, parameters: [2] },
          { code: 0, indent: 0 },
        ],
      },
    ],
  ]);
  const mapEvents = new Map([
    [
      "5:3",
      {
        id: 3,
        name: "Chest",
        pages: [
          {
            list: [
              { code: 117, indent: 0, parameters: [1] },
              { code: 301, indent: 0, parameters: [0, 9] },
              { code: 0, indent: 0 },
            ],
            conditions: { switch1Valid: true, switch1Id: 1 },
          },
        ],
      },
    ],
  ]);
  const troops = new Map([
    [
      9,
      {
        id: 9,
        name: "Slimes",
        pages: [
          {
            list: [
              { code: 101, indent: 0, parameters: [] },
              { code: 401, indent: 0, parameters: ["Battle!"] },
              { code: 0, indent: 0 },
            ],
            conditions: { turnValid: true, turnA: 1, turnB: 0 },
          },
        ],
      },
    ],
  ]);

  return {
    getCommonEvent: (id) => common.get(id) || null,
    getMapEvent: (mapId, eventId) =>
      mapEvents.get(`${mapId}:${eventId}`) || null,
    getBattleTroop: (id) => troops.get(id) || null,
    getAllCommonEvents: () => [...common.values()],
    getAllBattleTroops: () => [...troops.values()],
  };
}

const system = { switches: { 1: "Door" }, variables: {} };

test("SequenceTracer：地图事件展开公共事件与战斗引用", () => {
  const tracer = new SequenceTracer(createDb(), system);
  const root = tracer.traceMapEvent(5, 3, 0);

  assert.equal(root.kind, "root");
  assert.equal(root.eventKind, "map");
  assert.equal(root.mapId, 5);
  assert.equal(root.nodes.length, 2);
  assert.equal(root.nodes[0].kind, "event-ref");
  assert.equal(root.nodes[0].resolved, true);
  assert.equal(root.nodes[0].nodes.length, 1);
  assert.equal(root.nodes[1].kind, "battle");
  assert.equal(root.nodes[1].troopId, 9);
});

test("SequenceTracer：公共事件循环引用", () => {
  const tracer = new SequenceTracer(createDb(), system);
  const root = tracer.traceCommonEvent(2);

  assert.equal(root.eventKind, "common");
  assert.equal(root.nodes[0].kind, "event-ref");
  assert.equal(root.nodes[1].kind, "cycle-ref");
  assert.equal(root.nodes[1].label.includes("CYCLE"), true);
});

test("SequenceTracer：敌群事件", () => {
  const tracer = new SequenceTracer(createDb(), system);
  const root = tracer.traceBattleEvent(9, 0);

  assert.equal(root.eventKind, "battle");
  assert.equal(root.troopId, 9);
  assert.equal(root.nodes[0].code, 101);
  assert.equal(root.conditions.turnValid, true);
});

test("SequenceTracer：缺失事件 / 未加载公共事件", () => {
  const tracer = new SequenceTracer(createDb(), system);

  assert.equal(tracer.traceMapEvent(1, 1, 0), null);
  assert.equal(tracer.traceMapEvent(5, 3, 9), null);
  assert.equal(tracer.traceCommonEvent(99), null);
  assert.equal(tracer.traceBattleEvent(99, 0), null);

  const root = tracer.traceCommonEvent(1);
  assert.equal(root.nodes.length, 1);
  assert.equal(root.nodes[0].code, 101);
});

test("SequenceTracer：分支 / 循环 / 选项 / 战斗块递归", () => {
  const db = {
    getCommonEvent: (id) =>
      id === 5
        ? {
            id: 5,
            name: "Complex",
            trigger: 0,
            list: [
              { code: 111, indent: 0, parameters: [0, 1, 0] },
              { code: 121, indent: 1, parameters: [1, 1, 0] },
              { code: 411, indent: 0, parameters: [] },
              { code: 122, indent: 1, parameters: [2, 2, 0] },
              { code: 412, indent: 0, parameters: [] },
              { code: 112, indent: 0, parameters: [] },
              { code: 121, indent: 1, parameters: [1, 1, 0] },
              { code: 413, indent: 0, parameters: [] },
              { code: 102, indent: 0, parameters: [["Yes"], -1] },
              { code: 402, indent: 0, parameters: [0] },
              { code: 121, indent: 1, parameters: [1, 1, 0] },
              { code: 404, indent: 0, parameters: [] },
              { code: 301, indent: 0, parameters: [1] },
              { code: 601, indent: 0, parameters: [] },
              { code: 121, indent: 1, parameters: [1, 1, 0] },
              { code: 0, indent: 1 },
              { code: 604, indent: 0, parameters: [] },
              { code: 117, indent: 0, parameters: [99] },
              { code: 0, indent: 0 },
            ],
          }
        : null,
    getMapEvent: () => null,
    getBattleTroop: () => null,
  };
  const tracer = new SequenceTracer(db, system);
  const root = tracer.traceCommonEvent(5);

  assert.equal(root.nodes[0].kind, "branch");
  assert.equal(root.nodes[1].kind, "loop");
  assert.equal(root.nodes[2].kind, "choices");
  assert.equal(root.nodes[2].branches[0].nodes.length, 1);
  assert.equal(root.nodes[3].kind, "battle");
  assert.equal(root.nodes[3].sections[0].nodes.length, 1);
  assert.equal(root.nodes[3].troopId, null);
  assert.equal(root.nodes[4].kind, "event-ref");
  assert.equal(root.nodes[4].resolved, false);
});

test("SequenceTracer：空节点与未知节点类型", () => {
  const tracer = new SequenceTracer(createDb(), system);

  assert.equal(tracer._resolveNode(null, new Set(), "x"), null);

  const unknown = tracer._resolveNode(
    { kind: "unknown", value: 1 },
    new Set(),
    "x",
  );
  assert.equal(unknown.kind, "unknown");
  assert.equal(unknown.eventKey, "x");
});
