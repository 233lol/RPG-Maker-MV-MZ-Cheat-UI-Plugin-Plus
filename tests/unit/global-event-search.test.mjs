import test from "node:test";
import assert from "node:assert/strict";

import {
  collectEventSearchEntries,
  searchBattleTroop,
  searchCommonEvent,
  searchMapData,
  searchMapEvents,
} from "../../cheat-engine/www/cheat/js/event-analyzer/GlobalEventSearch.js";

function makeMapData() {
  return {
    events: [
      null,
      {
        id: 0,
        name: "Invalid",
        pages: [],
      },
      {
        id: 1,
        name: "Healer",
        pages: [
          {
            list: [
              { code: 101, parameters: ["", 0, 0, 2, "Cleric"] },
              {
                code: 102,
                parameters: [["Heal", "Attack", "Run"], 1, 0, 2, 0],
              },
              { code: 402, parameters: [0, "Heal"] },
              { code: 401, parameters: ["Please heal me"] },
              { code: 405, parameters: ["Healing..."] },
              { code: 355, parameters: ["const heal = () => {"] },
              { code: 655, parameters: ["  return 'heal';"] },
              { code: 108, parameters: ["heal comment"] },
              { code: 408, parameters: ["second comment line"] },
              { code: 356, parameters: ["MyPlugin", "healAll", 5] },
              { code: 357, parameters: ["MZPlugin", "healMZ", 3] },
              { code: 101, parameters: ["", 0, 0, 2, ""] },
            ],
          },
          {
            list: [
              { code: 655, parameters: ["healOrphan()"] },
              { code: 408, parameters: ["orphan comment"] },
              { code: 402, parameters: [1] },
              { code: 102, parameters: ["not-an-array", 0] },
            ],
          },
        ],
      },
      {
        id: 5,
        pages: [{ list: [{ code: 401, parameters: ["No name"] }] }],
      },
    ],
  };
}

test("collectEventSearchEntries：对话 / 脚本 / 注释 / 插件指令折叠", () => {
  const entries = collectEventSearchEntries(
    makeMapData().events[2].pages[0].list,
  );

  assert.deepEqual(
    entries.map((entry) => entry.kind),
    [
      "message",
      "message",
      "message",
      "message",
      "message",
      "script",
      "comment",
      "plugin",
      "plugin",
    ],
  );

  // 说话人名字（101 的 params[4]）
  assert.equal(entries[0].text, "Cleric");
  // 选项（102）和分支文本（402）
  assert.equal(entries[1].text, "Heal / Attack / Run");
  assert.equal(entries[2].text, "Heal");
  // 355 + 655 合并成一个脚本块，指令索引指向 355
  assert.equal(entries[5].commandIndex, 5);
  assert.equal(entries[5].text, "const heal = () => {\n  return 'heal';");
  // 108 + 408 合并成一个注释块
  assert.equal(entries[6].commandIndex, 7);
  assert.equal(entries[6].text, "heal comment\nsecond comment line");
  // 356 / 357 插件指令保留全部参数
  assert.equal(entries[7].text, "MyPlugin healAll 5");
  assert.equal(entries[8].text, "MZPlugin healMZ 3");
});

test("collectEventSearchEntries：孤立续行与空参数安全处理", () => {
  const entries = collectEventSearchEntries(
    makeMapData().events[2].pages[1].list,
  );

  assert.deepEqual(entries, [
    { kind: "script", commandIndex: 0, text: "healOrphan()" },
    { kind: "comment", commandIndex: 1, text: "orphan comment" },
  ]);

  assert.deepEqual(collectEventSearchEntries(null), []);
  assert.deepEqual(
    collectEventSearchEntries([
      { code: 655 },
      { code: 408, parameters: [] },
      { code: 402, parameters: [1] },
      { code: 102, parameters: ["bad", 0] },
    ]),
    [
      { kind: "script", commandIndex: 0, text: "" },
      { kind: "comment", commandIndex: 1, text: "" },
    ],
  );
});

test("searchMapEvents：全量结果包含来源 / 页码 / 指令索引且 id 唯一", () => {
  const rows = searchMapEvents(makeMapData().events, 3, "Town", {
    query: "heal",
    scope: "all",
  });

  assert.ok(rows.length >= 10);
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length);

  const nameRow = rows.find((row) => row.kind === "event");
  assert.equal(nameRow.eventId, 1);
  assert.equal(nameRow.eventName, "Healer");
  assert.equal(nameRow.page, 0);
  assert.equal(nameRow.commandIndex, null);
  assert.equal(nameRow.mapId, 3);
  assert.equal(nameRow.mapName, "Town");

  const scriptRow = rows.find(
    (row) => row.kind === "script" && row.eventId === 1 && row.page === 1,
  );
  assert.equal(scriptRow.commandIndex, 5);
  assert.match(scriptRow.evidence, /const heal/);

  const secondPageScript = rows.find(
    (row) => row.kind === "script" && row.eventId === 1 && row.page === 2,
  );
  assert.equal(secondPageScript.commandIndex, 0);

  // 没有名称的事件使用 Event #id 兜底，并且同样可以按事件名搜索
  const unnamed = searchMapEvents(makeMapData().events, 3, "Town", {
    query: "event 5",
    scope: "event",
  });
  assert.equal(unnamed.length, 1);
  assert.equal(unnamed[0].eventName, "Event 5");
});

test("searchMapEvents：作用域筛选（message / script / plugin / event / 非法值）", () => {
  const events = makeMapData().events;
  const kindsOf = (scope) =>
    new Set(
      searchMapEvents(events, 3, "Town", { query: "heal", scope }).map(
        (row) => row.kind,
      ),
    );

  assert.deepEqual([...kindsOf("message")], ["message"]);
  assert.deepEqual(kindsOf("script"), new Set(["script", "comment"]));
  assert.deepEqual([...kindsOf("plugin")], ["plugin"]);
  assert.deepEqual([...kindsOf("event")], ["event"]);
  // 非法作用域回退 all
  assert.equal(kindsOf("unknown").has("message"), true);
  assert.equal(kindsOf("unknown").has("plugin"), true);
});

test("searchMapEvents：多关键词 AND、大小写不敏感与空查询", () => {
  const events = makeMapData().events;

  assert.equal(
    searchMapEvents(events, 1, "Town", { query: "  HEAL   mz " }).length,
    1,
  );
  assert.equal(
    searchMapEvents(events, 1, "Town", { query: "heal missing" }).length,
    0,
  );
  assert.deepEqual(searchMapEvents(events, 1, "Town", { query: "   " }), []);
  assert.deepEqual(searchMapEvents(null, 1, "Town", { query: "heal" }), []);
  assert.deepEqual(searchMapData(null, 1, "Town", { query: "heal" }), []);
});

test("searchMapData：直接扫描地图文件对象，超长证据会截断", () => {
  const longText = `heal ${"x".repeat(400)}`;
  const rows = searchMapData(
    {
      events: [
        null,
        {
          id: 9,
          name: "Long",
          pages: [{ list: [{ code: 401, parameters: [longText] }] }],
        },
      ],
    },
    2,
    "Cave",
    { query: "heal", scope: "message" },
  );

  assert.equal(rows.length, 1);
  assert.equal(rows[0].evidence.length, 220);
  assert.equal(rows[0].evidence.endsWith("…"), true);
  assert.deepEqual(
    searchMapData({ events: null }, 2, "Cave", { query: "heal" }),
    [],
  );
});

test("searchCommonEvent / searchBattleTroop：来源、页码与名称匹配", () => {
  const common = {
    id: 4,
    name: "Heal Common",
    list: [{ code: 401, parameters: ["Common heal"] }],
  };
  const commonRows = searchCommonEvent(common, { query: "heal" });

  assert.equal(commonRows.length, 2);
  assert.equal(commonRows[0].source, "common");
  assert.equal(commonRows[0].mapId, 0);
  assert.equal(commonRows[0].kind, "event");
  assert.equal(commonRows[0].page, 0);
  assert.equal(commonRows[1].kind, "message");
  assert.equal(commonRows[1].page, 1);
  assert.equal(commonRows[1].commandIndex, 0);

  assert.deepEqual(searchCommonEvent(null, { query: "heal" }), []);
  assert.deepEqual(
    searchCommonEvent({ id: 0, name: "Heal" }, { query: "heal" }),
    [],
  );
  assert.deepEqual(
    searchCommonEvent({ id: 1, name: "No Heal" }, { query: "  " }),
    [],
  );

  const troop = {
    id: 8,
    name: "Heal Troop",
    pages: [
      { list: [{ code: 355, parameters: ["healBattle()"] }] },
      { list: [{ code: 401, parameters: ["Heal after battle"] }] },
    ],
  };
  const troopRows = searchBattleTroop(troop, {
    query: "heal",
    scope: "all",
  });

  assert.equal(troopRows.length, 3);
  assert.equal(troopRows[0].source, "battle");
  assert.equal(troopRows[0].kind, "event");
  assert.deepEqual(
    troopRows.slice(1).map((row) => [row.kind, row.page]),
    [
      ["script", 1],
      ["message", 2],
    ],
  );
  assert.deepEqual(searchBattleTroop(null, { query: "heal" }), []);
  assert.deepEqual(
    searchBattleTroop({ id: 1, name: "Heal", pages: null }, { query: "heal" }),
    [
      // 名称仍然命中；pages 缺失时不报错
      searchBattleTroop({ id: 1, name: "Heal" }, { query: "heal" })[0],
    ],
  );
});
