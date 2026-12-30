import test from "node:test";
import assert from "node:assert/strict";

import { CommandParser } from "../../cheat-engine/www/cheat/js/event-analyzer/CommandParser.js";
import { buildCommandTreeRows } from "../../cheat-engine/www/cheat/js/event-analyzer/CommandTree.js";
import { SequenceTracer } from "../../cheat-engine/www/cheat/js/event-analyzer/SequenceTracer.js";
import {
  fuzzIterations,
  genCommandList,
  genString,
  runFuzz,
} from "./harness.mjs";

function makeDb() {
  return {
    getCommonEvent: () => null,
    getBattleTroop: () => null,
    getMapEvent: () => null,
  };
}

test(
  "fuzz: CommandParser / buildCommandTreeRows 处理畸形事件指令不崩溃",
  { timeout: 30000 },
  () => {
    const db = makeDb();
    const system = { switches: {}, variables: {} };

    runFuzz({
      name: "event-command-parser",
      gen: (rng) => genCommandList(rng, { maxLength: 45 }),
      check: (list) => {
        const parsed = new CommandParser(list, db, system).parse();

        assert.ok(Array.isArray(parsed));

        const rows = buildCommandTreeRows(list, db, system);

        assert.ok(Array.isArray(rows));
        assert.ok(
          rows.length <= list.length * 4 + 8,
          "解析产出的行数应有线性上界",
        );

        for (const row of rows) {
          assert.equal(typeof row.id, "number");
          assert.equal(typeof row.depth, "number");
          assert.equal(typeof row.label, "string");
          assert.ok(Number.isFinite(row.depth));
        }

        // 结果应可序列化，不残留循环引用。
        assert.equal(typeof JSON.stringify(parsed), "string");
      },
    });
  },
);

test(
  "fuzz: SequenceTracer 对随机公共事件引用遵守展开上限",
  { timeout: 30000 },
  () => {
    runFuzz({
      name: "event-sequence-tracer",
      iterations: fuzzIterations(60),
      gen: (rng) => {
        const commonEvents = Array.from({ length: 4 }, () => ({
          name: genString(rng, { maxLength: 12 }),
          list: genCommandList(rng, { maxLength: 18 }),
        }));
        const mapEvent = {
          name: genString(rng, { maxLength: 12 }),
          pages: [
            {
              conditions: {},
              list: genCommandList(rng, { maxLength: 18 }),
            },
          ],
        };
        const troop = {
          name: genString(rng, { maxLength: 12 }),
          pages: [
            {
              conditions: {},
              list: genCommandList(rng, { maxLength: 18 }),
            },
          ],
        };

        return { commonEvents, mapEvent, troop };
      },
      check: ({ commonEvents, mapEvent, troop }) => {
        const db = {
          getCommonEvent(id) {
            const index = Number(id);

            if (!Number.isFinite(index)) {
              return null;
            }

            return commonEvents[
              Math.abs(Math.trunc(index)) % commonEvents.length
            ];
          },
          getMapEvent: () => mapEvent,
          getBattleTroop: () => troop,
        };
        const tracer = new SequenceTracer(db, null, {
          maxDepth: 6,
          maxNodes: 120,
        });

        for (const result of [
          tracer.traceCommonEvent(0),
          tracer.traceMapEvent(1, 1, 0),
          tracer.traceBattleEvent(1, 0),
        ]) {
          assert.ok(result === null || typeof result === "object");
          assert.equal(typeof JSON.stringify(result), "string");
        }
      },
    });
  },
);
