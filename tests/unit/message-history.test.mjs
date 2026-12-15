import test from "node:test";
import assert from "node:assert/strict";

import {
  createMessageHistory,
  MAX_MESSAGE_LOG_ENTRIES,
} from "../../cheat-engine/www/cheat/js/message/MessageHistory.js";

function makeClasses() {
  class Game_Message {
    constructor() {
      this._texts = [];
      this._choices = [];
    }

    clear() {
      this._texts = [];
      this._choices = [];
    }

    add(text) {
      this._texts.push(String(text));
    }

    newPage() {
      this._texts.push("");
      return this._texts;
    }

    setChoices(values) {
      this._choices = values.slice();
    }

    choices() {
      return this._choices.slice();
    }

    onChoice(index) {
      this._chosen = index;
    }

    speakerName() {
      return this._speakerName || "";
    }

    faceName() {
      return this._faceName || "";
    }

    faceIndex() {
      return this._faceIndex || 0;
    }
  }

  class Window_Message {
    startMessage() {
      return true;
    }
  }

  return { Game_Message, Window_Message };
}

function makeGame(overrides = {}) {
  const classes = makeClasses();
  const queue = new classes.Game_Message();
  const game = {
    ...classes,
    $gameMessage: queue,
    $dataActors: [
      null,
      { id: 1, name: "Harold", faceName: "Actor1", faceIndex: 0 },
    ],
    $gameActors: { _data: {} },
    $gameParty: { _actors: [1] },
    $gameVariables: { value: () => "Alice" },
    $dataSystem: { currencyUnit: "G" },
    $gameMap: { mapId: () => 3, displayName: () => "Town" },
    $dataMapInfos: { 3: { name: "Town" } },
    $gameScreen: { maxPictures: () => 10, picture: () => null },
    SceneManager: {
      _scene: {
        _messageWindow: {
          _choiceWindow: {
            contents: {
              fontFace: "GameFont",
              fontSize: 24,
              fontBold: false,
              fontItalic: false,
              textColor: "#ffffff",
              outlineColor: "#000000",
              outlineWidth: 4,
            },
          },
          _textState: { text: "" },
          _nameWindow: null,
        },
      },
    },
    ...overrides,
  };

  return { game, queue, classes };
}

function makeHistory(options = {}) {
  const { game, queue } = makeGame(options.game);
  const storage = options.storage || null;
  const history = createMessageHistory(game, {
    storage,
    preferences: options.preferences || {},
    subscribeGameData: options.subscribeGameData,
    now: () => new Date("2020-01-01T00:00:00.000Z"),
    setTimeout: (fn) => {
      fn();
      return 1;
    },
    clearTimeout: () => {},
  });

  history.install();

  return { game, queue, history };
}

test("version：捕获 / 清空消息时递增，list 不改变版本", () => {
  const { queue, history } = makeHistory();
  const initial = history.version();

  assert.equal(initial, 0);

  queue.add("Hello");
  assert.equal(history.version(), initial + 1);

  const afterAdd = history.version();
  history.list();
  assert.equal(history.version(), afterAdd, "只读列表不产生新版本");

  history.clear();
  assert.ok(history.version() > afterAdd);
});

test("install：幂等，并包装消息队列", () => {
  const { game, queue, history } = makeHistory();

  assert.equal(history.install(), false);
  assert.equal(history.size(), 0);

  queue.add("\\N<Bob>Hello");

  const rows = history.list();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].text, "Hello");
  assert.equal(rows[0].speaker, "Bob");
  assert.equal(rows[0].mapName, "Town");
  assert.equal(rows[0].mapId, 3);
  assert.equal(rows[0].timestamp, "2020-01-01T00:00:00.000Z");

  history.dispose();
  assert.ok(game);
});

test("dispose：销毁前同步落一次盘", () => {
  const saves = [];
  const storage = {
    load: () => [],
    isAvailable: () => true,
    save(rows, limit, options) {
      saves.push(options);
      return null;
    },
    clear() {},
  };

  const history = createMessageHistory(makeGame().game, {
    storage,
    preferences: { persist: true },
    now: () => new Date("2020-01-01T00:00:00.000Z"),
    setTimeout: (fn) => {
      fn();
      return 1;
    },
    clearTimeout: () => {},
  });

  history.install();
  history.dispose();

  assert.deepEqual(saves, [{ async: false }]);
});

test("clear / newPage：清空与分页追加", () => {
  const { queue, history } = makeHistory();

  queue.add("line1");
  queue.newPage();
  queue._texts.push("line2");
  queue.newPage();

  const rows = history.list();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].text, "line1\n\nline2\n");

  queue.clear();
  queue.add("again");
  assert.equal(history.size(), 2);
  assert.equal(history.list()[1].text, "again");
});

test("选项：只记录最终选择", () => {
  const { queue, history } = makeHistory();

  queue.setChoices(["Yes", "No"]);
  queue.onChoice(1);

  const rows = history.list();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].text, "No");
  assert.equal(rows[0].type, "choice");
  assert.equal(rows[0].speaker, "Harold");
  assert.equal(rows[0].textStyle.includes("GameFont"), true);
});

test("startMessage：同步渲染文本与样式", () => {
  const { game, queue, history } = makeHistory();

  queue.add("first");
  queue._texts = ["Rendered"];
  const window = game.SceneManager._scene._messageWindow;
  window.contents =
    game.SceneManager._scene._messageWindow._choiceWindow.contents;
  window._textState.text = "Rendered";

  game.Window_Message.prototype.startMessage.call(window);

  const rows = history.list();
  assert.equal(rows[0].text, "Rendered");
  assert.equal(rows[0].textStyle.includes("GameFont"), true);
});

test("上限：最多保留 1000 条", () => {
  const { queue, history } = makeHistory();

  for (let i = 0; i < MAX_MESSAGE_LOG_ENTRIES + 5; i++) {
    queue._texts = [];
    queue.add("line " + i);
  }

  assert.equal(history.size(), MAX_MESSAGE_LOG_ENTRIES);
  assert.equal(history.list()[0].text, "line 5");
});

test("上限：保留条数设置同时约束内存列表", () => {
  const { queue, history } = makeHistory({
    preferences: { retention: 100 },
  });

  for (let i = 0; i < 150; i++) {
    queue._texts = [];
    queue.add("line " + i);
  }

  assert.equal(history.size(), 100);
  assert.equal(history.list()[0].text, "line 50");
});

test("搜索与导出", () => {
  const { queue, history } = makeHistory();

  queue.add("\\N<Bob>Hello there");
  queue.add("Another line");

  assert.equal(history.list("hello").length, 1);
  assert.equal(history.list("town").length, 2);
  assert.equal(history.list("hello bob").length, 1);
  assert.equal(history.list("missing").length, 0);

  const exported = history.exportText();
  assert.equal(exported.includes("[Chosen response]"), false);
  assert.equal(exported.includes("Hello there"), true);

  queue.setChoices(["Yes"]);
  queue.onChoice(0);
  assert.equal(history.exportText().includes("[Chosen response] Yes"), true);
});

test("磁盘历史：load / configure / clear / flush", () => {
  const saved = [];
  const storage = {
    available: true,
    cleared: false,
    isAvailable() {
      return this.available;
    },
    load() {
      return [
        {
          id: 1,
          text: "restored",
          rawText: "restored",
          type: "message",
          speaker: "",
          speakerDisplay: "",
          textStyle: "",
          faceName: "",
          faceIndex: 0,
          actorId: 0,
          speakerIcon: 0,
          pictureName: "",
          mapId: 0,
          mapName: "",
          timestamp: "",
        },
      ];
    },
    save(rows, limit) {
      saved.push({ rows: rows.slice(), limit });
    },
    clear() {
      this.cleared = true;
    },
  };

  const { queue, history } = makeHistory({
    storage,
    preferences: { persist: true, retention: 200 },
  });

  assert.equal(history.list()[0].text, "restored");

  queue.add("new");
  assert.equal(history.size(), 2);
  assert.equal(saved.length > 0, true);
  assert.equal(saved[0].limit, 200);

  history.flush();
  assert.equal(saved.length > 0, true);

  history.configure({ persist: false });
  const before = saved.length;
  queue.add("ignored");
  assert.equal(saved.length, before);

  history.configure({ persist: true });
  queue.add("saved");
  assert.equal(saved.length > before, true);

  history.clear();
  assert.equal(storage.cleared, true);
  assert.equal(history.size(), 0);
});

test("clearOnLoad：按配置响应新游戏 / 读档", () => {
  let listener;
  const { queue, history } = makeHistory({
    preferences: { clearOnLoad: true },
    subscribeGameData(callback) {
      listener = callback;
      return () => {};
    },
  });

  queue.add("line");
  listener("new-game");
  assert.equal(history.size(), 0);

  queue.add("line");
  listener("load-game");
  assert.equal(history.size(), 0);

  queue.add("line");
  listener("battle-end");
  assert.equal(history.size(), 1);

  const second = makeHistory({
    preferences: { clearOnLoad: false },
    subscribeGameData(callback) {
      listener = callback;
      return () => {};
    },
  });
  second.queue.add("line");
  listener("new-game");
  assert.equal(second.history.size(), 1);
});

test("configure：保留条数会约束磁盘写入与内存上限", () => {
  const saved = [];
  const storage = {
    isAvailable: () => true,
    load: () => [],
    save(rows, limit) {
      saved.push({ rows: rows.slice(), limit });
    },
    clear() {},
  };
  const { queue, history } = makeHistory({
    storage,
    preferences: { persist: true, retention: 100 },
  });

  history.configure({ persist: true, retention: 150 });
  queue.add("a");
  assert.equal(saved[saved.length - 1].limit, 150);
  assert.equal(history.getPreferences().retention, 150);
});

test("磁盘历史：会话中开启持久化时 id 保持唯一", () => {
  const storage = {
    isAvailable: () => true,
    load: () => [
      {
        id: 1,
        text: "restored",
        rawText: "restored",
        type: "message",
        speaker: "",
        speakerDisplay: "",
        textStyle: "",
        faceName: "",
        faceIndex: 0,
        actorId: 0,
        speakerIcon: 0,
        pictureName: "",
        mapId: 0,
        mapName: "",
        timestamp: "",
      },
    ],
    save() {},
    clear() {},
  };
  const { queue, history } = makeHistory({
    storage,
    preferences: { persist: false },
  });

  queue.add("live");
  history.configure({ persist: true, retention: 1000 });
  queue.add("after");

  const rows = history.list();
  const ids = rows.map((row) => row.id);

  assert.equal(rows.length, 3);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(rows[0].text, "restored");
  assert.equal(rows[1].text, "live");
  assert.equal(rows[2].text, "after");
});

test("选项提交期间插入的新消息仍按 ID 排序", () => {
  const { game, queue, classes } = makeGame();

  classes.Game_Message.prototype.onChoice = function (index) {
    this._chosen = index;
    this.add("during choice");
  };

  const history = createMessageHistory(game, {
    now: () => new Date("2020-01-01T00:00:00.000Z"),
    setTimeout: (fn) => {
      fn();
      return 1;
    },
    clearTimeout() {},
  });

  history.install();
  queue.add("before");
  queue.setChoices(["Yes", "No"]);
  queue.onChoice(0);

  assert.deepEqual(
    history.list().map((row) => row.text),
    ["before", "Yes", "during choice"],
  );
});

test("append：标题为空时不记录，元数据读取失败时仍记录原始文本", () => {
  const { queue, history } = makeHistory();

  queue.add("\u001b>\u001bI[3]\u001b}Bob\u001b{\u001b<");
  assert.equal(history.size(), 0);

  const broken = makeHistory({
    game: {
      $gameMap: {
        mapId() {
          throw new Error("map broken");
        },
      },
    },
  });
  broken.queue.add("plain text");
  const row = broken.history.list()[0];
  assert.equal(row.text, "plain text");
  assert.equal(row.mapId, 0);
  assert.equal(row.mapName, "");
});

test("install：事件监听注册抛错时仍能继续安装", () => {
  const { game } = makeGame();
  game.addEventListener = () => {
    throw new Error("cannot listen");
  };

  const history = createMessageHistory(game, {
    now: () => new Date("2020-01-01T00:00:00.000Z"),
  });

  assert.equal(history.install(), true);
  assert.equal(history.install(), false);
});

test("loadPersisted：无效行、存储不可用、读取异常都被忽略", () => {
  const invalid = makeHistory({
    storage: {
      isAvailable: () => true,
      load: () => [null, { id: "bad-1", text: 1 }],
      save() {},
      clear() {},
    },
    preferences: { persist: true },
  });
  assert.equal(invalid.history.size(), 0);

  const unavailable = makeHistory({
    storage: {
      isAvailable: () => false,
      load: () => [{ id: 1, text: "ignored" }],
      save() {},
      clear() {},
    },
  });
  assert.equal(unavailable.history.size(), 0);

  const notArray = makeHistory({
    storage: {
      isAvailable: () => true,
      load: () => ({ rows: [] }),
      save() {},
      clear() {},
    },
  });
  assert.equal(notArray.history.size(), 0);

  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const throwing = makeHistory({
      storage: {
        isAvailable: () => true,
        load() {
          throw new Error("load failed");
        },
        save() {},
        clear() {},
      },
    });
    assert.equal(throwing.history.size(), 0);
  } finally {
    console.warn = originalWarn;
  }
});

test("startMessage：显示名字覆盖、隐藏名字、多行批次与状态无效分支", () => {
  const { game, queue, history } = makeHistory();
  const window = game.SceneManager._scene._messageWindow;
  window.contents = window._choiceWindow.contents;

  queue.add("first");
  queue.add("second");
  assert.equal(history.size(), 2);

  window._textState.text = "Rendered line";
  window._nameBoxWindow = {
    _lastNameText: "Alice",
    isOpen: () => true,
  };
  window._nameWindow = { _name: "Bob", isOpen: () => true };

  game.Window_Message.prototype.startMessage.call(window);

  const rows = history.list();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].text, "Rendered line");
  assert.equal(rows[0].speaker, "Alice");

  // 名字窗口关闭时忽略显示名
  window._nameBoxWindow = null;
  window._nameWindow = { _name: "Bob", isOpen: () => false };
  window._textState.text = "Second render";
  game.Window_Message.prototype.startMessage.call(window);
  assert.equal(history.list()[0].speaker, "Alice");

  // 批次首行被保留条数上限裁剪后不再更新旧行
  const trimmed = makeHistory({ preferences: { retention: 100 } });
  const trimmedWindow = trimmed.game.SceneManager._scene._messageWindow;
  for (let index = 0; index < 105; index += 1) {
    trimmed.queue.add(`line-${index}`);
  }
  trimmedWindow._textState.text = "stale batch";
  trimmed.game.Window_Message.prototype.startMessage.call(trimmedWindow);
  assert.equal(trimmed.history.list().at(-1).text, "line-104");

  // 状态缺失或文本不是字符串时直接返回
  window._textState = null;
  assert.doesNotThrow(() =>
    game.Window_Message.prototype.startMessage.call(window),
  );
  window._textState = { text: 123 };
  assert.doesNotThrow(() =>
    game.Window_Message.prototype.startMessage.call(window),
  );

  // 清理批次后不再捕获
  queue.clear();
  window._textState = { text: "after clear" };
  window._texts = ["after clear"];
  game.Window_Message.prototype.startMessage.call(window);
  assert.equal(history.size(), 1);
});

test("startMessage：渲染元数据异常不影响消息记录", () => {
  const { game, queue, history } = makeHistory();
  const window = game.SceneManager._scene._messageWindow;

  queue.add("line");
  window._textState.text = "Rendered";
  game.$dataActors = {
    forEach() {
      throw new Error("actor database broken");
    },
  };

  assert.doesNotThrow(() =>
    game.Window_Message.prototype.startMessage.call(window),
  );
  assert.equal(history.list()[0].text, "line");
});

test("dispose：取消游戏数据订阅且可重复调用", () => {
  let unsubscribed = 0;
  const { history } = makeHistory({
    subscribeGameData() {
      return () => {
        unsubscribed += 1;
      };
    },
  });

  history.dispose();
  history.dispose();
  assert.equal(unsubscribed, 1);
});
