import test from "node:test";
import assert from "node:assert/strict";

import {
  getGameWindow,
  getMessageHistory,
  installMessageHistory,
} from "../../cheat-engine/www/cheat/js/message/MessageLogRuntime.js";

test("getGameWindow：独立窗口优先使用 opener", () => {
  const opener = { name: "game" };
  const standalone = { __CHEAT_STANDALONE__: true, opener };
  const normal = { name: "normal" };

  assert.equal(getGameWindow(standalone), opener);
  assert.equal(getGameWindow(normal), normal);

  const noOpener = { __CHEAT_STANDALONE__: true };
  assert.equal(getGameWindow(noOpener), noOpener);
});

test("getMessageHistory：读取当前窗口或 opener 的运行时", () => {
  const history = { list: () => [] };
  const opener = { __CHEAT_MESSAGE_HISTORY__: history };
  const standalone = {
    __CHEAT_STANDALONE__: true,
    opener,
  };

  assert.equal(getMessageHistory(standalone), history);
  assert.equal(
    getMessageHistory({ __CHEAT_MESSAGE_HISTORY__: history }),
    history,
  );
  assert.equal(getMessageHistory({}), null);
});

test("installMessageHistory：安装一次并在目标窗口暴露历史", () => {
  class Game_Message {
    constructor() {
      this._texts = [];
    }

    add(text) {
      this._texts.push(text);
    }

    clear() {
      this._texts = [];
    }
  }

  const queue = new Game_Message();
  const target = {
    Game_Message,
    $gameMessage: queue,
    $dataActors: [],
    $gameActors: { _data: {} },
    $gameParty: { _actors: [] },
    $gameVariables: { value: () => "" },
    $dataSystem: { currencyUnit: "G" },
    $gameMap: { mapId: () => 0, displayName: () => "" },
    $dataMapInfos: [],
    $gameScreen: { maxPictures: () => 0, picture: () => null },
    addEventListener() {},
  };

  const history = installMessageHistory(target);

  assert.ok(history);
  assert.equal(target.__CHEAT_MESSAGE_HISTORY__, history);
  assert.equal(installMessageHistory(target), history);

  queue.add("Hello");
  assert.equal(history.list().length, 1);
  assert.equal(history.list()[0].text, "Hello");

  history.clear();
  assert.equal(history.list().length, 0);
});
