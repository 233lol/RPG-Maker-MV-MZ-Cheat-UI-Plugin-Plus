import test from "node:test";
import assert from "node:assert/strict";

import { createMessageChoices } from "../../cheat-engine/www/cheat/js/message/MessageChoices.js";

function makeProto() {
  const events = [];
  const proto = {
    setChoices(values) {
      this.values = values.slice();
      events.push("setChoices");
      return "choices-result";
    },
    onChoice(index) {
      this.chosen = index;
      events.push(`onChoice:${index}`);
      return "choice-result";
    },
  };

  return { proto, events };
}

function makeGame(overrides = {}) {
  return {
    $dataActors: [
      null,
      { id: 1, name: "Hero", faceName: "Actor1", faceIndex: 0 },
    ],
    $gameParty: { _actors: [1] },
    $gameMessage: null,
    ...overrides,
  };
}

test("createMessageChoices：缺少所需方法时不包装原型", () => {
  const game = makeGame();
  const choices = createMessageChoices(game, () => () => {});

  const empty = {};
  choices.install(empty);
  assert.deepEqual(Object.keys(empty), []);

  const partial = { setChoices() {} };
  choices.install(partial);
  assert.equal(partial.onChoice, undefined);
});

test("createMessageChoices：捕获最终选择，原回调先执行、提交后执行", () => {
  const game = makeGame();
  const queue = {};
  const { proto, events } = makeProto();
  const captured = [];
  const choices = createMessageChoices(game, (target, selected) => {
    events.push(`capture:${selected.raw}`);
    captured.push([target, selected]);
    return () => events.push("commit");
  });

  choices.install(proto);
  assert.equal(proto.setChoices.call(queue, ["Yes", "No"]), "choices-result");
  assert.equal(proto.onChoice.call(queue, 1), "choice-result");

  assert.deepEqual(events, [
    "setChoices",
    "capture:No",
    "onChoice:1",
    "commit",
  ]);
  assert.equal(captured[0][0], queue);
  assert.equal(captured[0][1].raw, "No");
  assert.equal(captured[0][1].decoded.text, "No");
  assert.equal(captured[0][1].metadata.speaker, "Hero");
  assert.equal(captured[0][1].textStyle, "");
});

test("createMessageChoices：choices() 缺失时使用传入数组，异常或非数组不记录", () => {
  const game = makeGame();
  const { proto } = makeProto();
  let captured = 0;
  const choices = createMessageChoices(game, () => () => captured++);

  choices.install(proto);

  const queue = {
    setChoices(values) {
      this.values = values;
      return "ok";
    },
    onChoice() {
      return "done";
    },
  };

  assert.equal(proto.setChoices.call(queue, ["A", "B"]), "choices-result");
  assert.equal(proto.onChoice.call(queue, 0), "choice-result");
  assert.equal(captured, 1);

  // choices() 抛错 -> 仍返回原结果，但不记录
  const throwingQueue = {
    ...queue,
    choices() {
      throw new Error("choices failed");
    },
  };
  assert.equal(proto.setChoices.call(throwingQueue, ["A"]), "choices-result");
  assert.equal(proto.onChoice.call(throwingQueue, 0), "choice-result");
  assert.equal(captured, 1);

  // choices() 返回非数组
  const nonArrayQueue = {
    ...queue,
    choices() {
      return "not-an-array";
    },
  };
  proto.setChoices.call(nonArrayQueue, ["A"]);
  proto.onChoice.call(nonArrayQueue, 0);
  assert.equal(captured, 1);
});

test("createMessageChoices：无效索引 / 其他队列 / clear 后都不记录但仍调用原回调", () => {
  const game = makeGame();
  const { proto } = makeProto();
  let captureCalls = 0;
  let commitCalls = 0;
  const choices = createMessageChoices(game, () => {
    captureCalls += 1;
    return () => {
      commitCalls += 1;
    };
  });

  choices.install(proto);
  const queue = {};

  for (const index of [-1, 2, 1.5, 0, "1"]) {
    proto.setChoices.call(queue, ["A", "B"]);
    const result = proto.onChoice.call(queue, index);
    assert.equal(result, "choice-result");
    assert.equal(queue.chosen, index);
  }
  assert.equal(captureCalls, 1, "只有数字 0 是合法整数索引");
  assert.equal(commitCalls, 1);

  proto.setChoices.call(queue, ["A"]);
  choices.clear(queue);
  proto.onChoice.call(queue, 0);
  assert.equal(captureCalls, 1);

  game.$gameMessage = { other: true };
  proto.setChoices.call(queue, ["A"]);
  proto.onChoice.call(queue, 0);
  assert.equal(captureCalls, 1);
});

test("createMessageChoices：capture / commit / 元数据抛错都不影响原回调", () => {
  const game = makeGame();
  const { proto } = makeProto();
  let commits = 0;
  let captureCalls = 0;

  const choices = createMessageChoices(game, () => {
    captureCalls += 1;

    if (captureCalls === 1) {
      throw new Error("capture failed");
    }

    return () => {
      commits += 1;
      throw new Error("commit failed");
    };
  });

  choices.install(proto);
  const queue = {};

  proto.setChoices.call(queue, ["A"]);
  assert.equal(proto.onChoice.call(queue, 0), "choice-result");
  assert.equal(queue.chosen, 0);
  assert.equal(commits, 0);

  proto.setChoices.call(queue, ["B"]);
  assert.doesNotThrow(() => proto.onChoice.call(queue, 0));
  assert.equal(queue.chosen, 0);
  assert.equal(commits, 1);

  // 元数据读取抛错时跳过记录，但保留正常回调
  Object.defineProperty(game, "SceneManager", {
    configurable: true,
    get() {
      throw new Error("scene failed");
    },
  });
  proto.setChoices.call(queue, ["C"]);
  assert.equal(proto.onChoice.call(queue, 0), "choice-result");
  assert.equal(captureCalls, 2);
});
