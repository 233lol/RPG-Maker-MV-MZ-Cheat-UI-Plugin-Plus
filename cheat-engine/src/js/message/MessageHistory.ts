import { decodeMessage, messageMetadata } from "./MessageText.js";
import { createMessageChoices } from "./MessageChoices.js";
import { captureMessageStyle } from "./MessagePresentation.js";
import {
  MESSAGE_LOG_DEFAULTS,
  normalizeMessageLogPreferences,
} from "./MessageLogPreferences.js";

export const MAX_MESSAGE_LOG_ENTRIES = 1000;
const PERSIST_DELAY_MS = 800;

export interface MessageLogRow {
  id: number;
  text: string;
  rawText: string;
  type: string;
  speaker: string;
  speakerDisplay: string;
  textStyle: string;
  faceName: string;
  faceIndex: number;
  actorId: number;
  speakerIcon: number;
  pictureName: string;
  mapId: number;
  mapName: string;
  timestamp: string;
}

export function createMessageHistory(
  game: any,
  options: {
    storage?: any;
    preferences?: any;
    subscribeGameData?: any;
    now?: () => Date;
    setTimeout?: any;
    clearTimeout?: any;
  } = {},
): any {
  const entries: MessageLogRow[] = [];
  let nextId = 1;
  // 条目内容版本：面板每秒轮询时用它判断「有没有新消息 / 文本变化」，
  // 避免每次都克隆整份列表并触发 v-data-table 重渲染。
  let version = 0;
  let installed = false;
  let rendererInstalled = false;
  let lastQueue: any = null;
  let lastId: any = null;
  let session = 0;
  const speakers = new WeakMap();
  const batches = new WeakMap();
  const storage = options.storage || null;
  const now = options.now || (() => new Date());
  const setTimeoutFn = options.setTimeout || setTimeout;
  const clearTimeoutFn = options.clearTimeout || clearTimeout;
  let preferences = normalizeMessageLogPreferences(
    options.preferences || MESSAGE_LOG_DEFAULTS,
  );
  let writeTimer: any = null;
  let loadedPersisted = false;
  let unsubscribeGameData: any = null;

  const choiceCapture = createMessageChoices(game, (queue, selected) => {
    const capturedSession = session;
    const row = append(queue, selected.raw, "choice", selected);

    // Reserve order and metadata before the callback; commit only if it succeeds.
    return () => {
      if (row && capturedSession === session) {
        insert(row);
      }
    };
  });

  function memoryLimit() {
    // 内存与磁盘使用同一个「保留条数」：否则用户把保留条数改成 100
    // 后，界面仍显示最多 1000 条，重启却只剩 100 条，看起来像丢消息。
    return preferences.retention;
  }

  function bumpVersion() {
    version += 1;
  }

  function insert(row: MessageLogRow) {
    const last = entries[entries.length - 1];

    // 正常消息按 id 递增追加；先看末尾，避免每条消息都 findIndex 扫描
    // 最多 1000 条历史。
    if (!last || last.id < row.id) {
      entries.push(row);
    } else {
      const index = entries.findIndex((entry) => entry.id > row.id);

      if (index < 0) {
        entries.push(row);
      } else {
        entries.splice(index, 0, row);
      }
    }

    enforceMemoryLimit();
    bumpVersion();
    schedulePersist();
  }

  function enforceMemoryLimit() {
    const limit = memoryLimit();

    if (entries.length > limit) {
      entries.splice(0, entries.length - limit);
    }
  }

  function cancelPersistTimer() {
    if (writeTimer) {
      clearTimeoutFn(writeTimer);
      writeTimer = null;
    }
  }

  function schedulePersist() {
    if (!preferences.persist || !storage) {
      return;
    }

    cancelPersistTimer();
    writeTimer = setTimeoutFn(() => {
      writeTimer = null;
      persistNow();
    }, PERSIST_DELAY_MS);
  }

  function persistNow(sync = false) {
    cancelPersistTimer();

    if (!preferences.persist || !storage) {
      return;
    }

    storage.save(entries, preferences.retention, { async: !sync });
  }

  function loadPersisted() {
    if (loadedPersisted || !storage) {
      return;
    }

    loadedPersisted = true;

    try {
      if (typeof storage.isAvailable === "function" && !storage.isAvailable()) {
        return;
      }

      const rows = storage.load(preferences.retention);

      if (!Array.isArray(rows) || rows.length === 0) {
        return;
      }

      const valid = rows.filter(
        (row) =>
          row &&
          Number.isFinite(Number(row.id)) &&
          typeof row.text === "string",
      );

      if (valid.length === 0) {
        return;
      }

      if (entries.length > 0) {
        // 会话中已经捕获过消息：把磁盘历史放到最前面，并分配不冲突的
        // 负 id，避免和当前会话的 id 重复（Vue 列表 key 必须唯一）。
        const firstId = Math.min(...entries.map((row) => row.id));
        const base = firstId - valid.length;

        valid.forEach((row, index) => {
          row.id = base + index;
        });
      } else {
        for (const row of valid) {
          nextId = Math.max(nextId, Number(row.id) + 1);
        }
      }

      entries.unshift(...valid);
      enforceMemoryLimit();
      bumpVersion();
    } catch (error: any) {
      console.warn("[cheat plugin] 恢复消息记录失败", error);
    }
  }

  function append(
    queue: any,
    raw: unknown,
    type: string,
    selected?: any,
  ): MessageLogRow | null {
    let mapId = 0;
    let mapName = "";
    let decoded: any = { text: String(raw), speaker: "", face: null };
    let metadata: any = { speaker: "", faceName: "", faceIndex: 0 };

    try {
      mapId = game.$gameMap && game.$gameMap.mapId ? game.$gameMap.mapId() : 0;
      mapName =
        game.$gameMap && game.$gameMap.displayName
          ? game.$gameMap.displayName()
          : "";

      if (!mapName) {
        mapName =
          game.$dataMapInfos && game.$dataMapInfos[mapId]
            ? game.$dataMapInfos[mapId].name
            : "";
      }

      decoded = selected ? selected.decoded : decodeMessage(game, raw);
      metadata = selected
        ? selected.metadata
        : messageMetadata(game, queue, decoded, speakers.get(queue));

      if (!selected) {
        speakers.set(queue, metadata);
      }
    } catch (error: any) {
      // Metadata must never interrupt message delivery.
    }

    if (decoded.isHeading && !decoded.text.trim()) {
      return null;
    }

    const row: MessageLogRow = {
      id: nextId++,
      text: decoded.text,
      rawText: String(raw),
      type: type || "message",
      speaker: metadata.speaker,
      speakerDisplay: metadata.speakerDisplay || "",
      textStyle: (selected && selected.textStyle) || "",
      faceName: metadata.faceName,
      faceIndex: metadata.faceIndex,
      actorId: metadata.actorId || 0,
      speakerIcon: metadata.speakerIcon || 0,
      pictureName: metadata.pictureName || "",
      mapId: Number(mapId) || 0,
      mapName: String(mapName || ""),
      timestamp: now().toISOString(),
    };

    if (selected) {
      return row;
    }

    insert(row);

    if (!batches.has(queue)) {
      batches.set(queue, []);
    }

    batches.get(queue).push(row);
    lastQueue = queue;
    lastId = row.id;

    return row;
  }

  function install() {
    if (installed || !game.Game_Message) {
      return false;
    }

    installed = true;
    loadPersisted();

    const proto = game.Game_Message.prototype;
    const clearQueue = proto.clear;

    if (typeof clearQueue === "function") {
      proto.clear = function () {
        const result = clearQueue.apply(this, arguments);

        speakers.delete(this);
        batches.delete(this);
        choiceCapture.clear(this);

        if (lastQueue === this) {
          lastQueue = null;
          lastId = null;
        }

        return result;
      };
    }

    const add = proto.add;

    if (typeof add === "function") {
      proto.add = function (text: any) {
        installRenderer();

        const before = this._texts ? this._texts.length : 0;
        const result = add.apply(this, arguments);

        if (before === 0) {
          speakers.delete(this);
          batches.delete(this);
          lastQueue = null;
          lastId = null;
        }

        if (!game.$gameMessage || this === game.$gameMessage) {
          const delivered = this._texts ? this._texts.slice(before) : [text];

          delivered.forEach((line: any) =>
            append(
              this,
              line,
              (this.scrollMode ? this.scrollMode() : this._scrollMode)
                ? "scroll"
                : "message",
            ),
          );
        }

        return result;
      };
    }

    const newPage = proto.newPage;

    if (typeof newPage === "function") {
      proto.newPage = function () {
        const result = newPage.apply(this, arguments);
        const row = entries.length ? entries[entries.length - 1] : null;

        if (
          lastQueue === this &&
          row &&
          row.id === lastId &&
          this._texts &&
          this._texts.length
        ) {
          const last = String(this._texts[this._texts.length - 1]);
          const joined = this._texts.join("\n");
          const raw = joined.indexOf(row.rawText) === 0 ? joined : last;

          // newPage appends a separator; do not re-resolve historical variables.
          if (raw.indexOf(row.rawText) === 0) {
            row.text += raw.slice(row.rawText.length);
          }

          row.rawText = raw;
          bumpVersion();
          schedulePersist();
        }

        return result;
      };
    }

    choiceCapture.install(proto);
    installRenderer();

    if (typeof options.subscribeGameData === "function") {
      unsubscribeGameData = options.subscribeGameData((reason: any) => {
        if (
          (reason === "new-game" || reason === "load-game") &&
          preferences.clearOnLoad
        ) {
          clear();
        }
      });
    }

    try {
      if (game && typeof game.addEventListener === "function") {
        game.addEventListener("beforeunload", () => persistNow(true));
      }
    } catch (error: any) {
      // 非浏览器环境忽略
    }

    return true;
  }

  function installRenderer() {
    if (rendererInstalled) {
      return;
    }

    const windowProto = game.Window_Message && game.Window_Message.prototype;
    const start = windowProto && windowProto.startMessage;

    if (typeof start === "function") {
      rendererInstalled = true;
      windowProto.startMessage = function () {
        const result = start.apply(this, arguments);
        captureDisplayed(this);
        return result;
      };
    }
  }

  function captureDisplayed(messageWindow: any) {
    const queue = game.$gameMessage;
    const batch = queue && batches.get(queue);
    const state = messageWindow && messageWindow._textState;

    if (!batch || !batch.length || !state || typeof state.text !== "string") {
      return;
    }

    try {
      const decoded = decodeMessage(game, state.text, true);
      const metadata = messageMetadata(
        game,
        queue,
        decoded,
        speakers.get(queue),
      );
      const nameWindow =
        messageWindow._nameBoxWindow || messageWindow._nameWindow;
      const shownName =
        nameWindow && (nameWindow._name || nameWindow._lastNameText);
      const nameVisible =
        !nameWindow ||
        typeof nameWindow.isOpen !== "function" ||
        nameWindow.isOpen();

      if (
        !decoded.isHeading &&
        nameVisible &&
        typeof shownName === "string" &&
        shownName.trim()
      ) {
        Object.assign(
          metadata,
          messageMetadata(
            game,
            queue,
            decoded,
            metadata,
            decodeMessage(game, shownName),
          ),
        );
      }

      const first = batch[0];

      if (entries.indexOf(first) < 0) {
        return;
      }

      first.text = decoded.text;
      first.rawText = (queue._texts || []).join("\n");
      first.textStyle = captureMessageStyle(messageWindow);
      Object.assign(first, metadata);
      speakers.set(queue, metadata);

      for (let i = entries.length - 1; i >= 0; i--) {
        if (entries[i] !== first && batch.indexOf(entries[i]) >= 0) {
          entries.splice(i, 1);
        }
      }

      batches.set(queue, [first]);
      lastQueue = queue;
      lastId = first.id;
      bumpVersion();
      schedulePersist();
    } catch (error: any) {
      // Observe the normal rendering pipeline; never rerun plugin evaluators.
    }
  }

  function list(query?: string): MessageLogRow[] {
    const words = String(query || "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return entries
      .filter((row) => {
        const haystack = [row.text, row.speaker, row.mapName, row.mapId]
          .join(" ")
          .toLowerCase();

        return words.every((word) => haystack.includes(word));
      })
      .map((row) => Object.assign({}, row));
  }

  function clear() {
    session++;
    entries.length = 0;
    bumpVersion();
    lastQueue = null;
    lastId = null;
    cancelPersistTimer();

    if (game.$gameMessage) {
      speakers.delete(game.$gameMessage);
      batches.delete(game.$gameMessage);
    }

    choiceCapture.clear(game.$gameMessage);

    if (storage) {
      storage.clear();
    }
  }

  function configure(
    next: Partial<import("./MessageLogPreferences.js").MessageLogPreferences>,
  ) {
    preferences = normalizeMessageLogPreferences(next);

    if (preferences.persist) {
      loadPersisted();
      schedulePersist();
    } else {
      cancelPersistTimer();
    }

    enforceMemoryLimit();
    bumpVersion();
  }

  function exportText() {
    return entries
      .map(
        (row) =>
          "[" +
          row.timestamp +
          "] " +
          row.mapName +
          " (#" +
          row.mapId +
          ")" +
          (row.speaker
            ? " - " +
              (row.speakerIcon ? "[icon " + row.speakerIcon + "]" : "") +
              row.speaker
            : "") +
          "\n" +
          (row.type === "choice" ? "[Chosen response] " : "") +
          row.text.replace(/\f/g, "\n--- page ---\n"),
      )
      .join("\n\n");
  }

  return {
    install,
    list,
    clear,
    configure,
    exportText,
    flush: () => persistNow(true),
    size: () => entries.length,
    version: () => version,
    getPreferences: () => Object.assign({}, preferences),
    dispose() {
      if (unsubscribeGameData) {
        unsubscribeGameData();
        unsubscribeGameData = null;
      }

      cancelPersistTimer();
      // 销毁前同步落一次盘：如果有异步写正在进行，persistNow(true) 会递增
      // writeToken，让旧的异步 rename 自行放弃，同时保证最后一份内容在磁盘上。
      persistNow(true);
    },
  };
}
