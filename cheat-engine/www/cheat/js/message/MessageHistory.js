// @ts-check
import { decodeMessage, messageMetadata } from "./MessageText.js";
import { createMessageChoices } from "./MessageChoices.js";
import { captureMessageStyle } from "./MessagePresentation.js";
import {
  MESSAGE_LOG_DEFAULTS,
  normalizeMessageLogPreferences,
} from "./MessageLogPreferences.js";

export const MAX_MESSAGE_LOG_ENTRIES = 1000;
const PERSIST_DELAY_MS = 800;

/**
 * @typedef {object} MessageLogRow
 * @property {number} id
 * @property {string} text
 * @property {string} rawText
 * @property {string} type
 * @property {string} speaker
 * @property {string} speakerDisplay
 * @property {string} textStyle
 * @property {string} faceName
 * @property {number} faceIndex
 * @property {number} actorId
 * @property {number} speakerIcon
 * @property {string} pictureName
 * @property {number} mapId
 * @property {string} mapName
 * @property {string} timestamp
 */

/**
 * @param {any} game
 * @param {{ storage?: any, preferences?: any, subscribeGameData?: any, now?: () => Date, setTimeout?: any, clearTimeout?: any }} [options]
 * @returns {any}
 */
export function createMessageHistory(game, options = {}) {
  /** @type {MessageLogRow[]} */
  const entries = [];
  let nextId = 1;
  let installed = false;
  let rendererInstalled = false;
  let lastQueue = null;
  let lastId = null;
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
  let writeTimer = null;
  let loadedPersisted = false;
  let unsubscribeGameData = null;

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
    return Math.max(MAX_MESSAGE_LOG_ENTRIES, preferences.retention);
  }

  /**
   * @param {MessageLogRow} row
   */
  function insert(row) {
    const index = entries.findIndex((entry) => entry.id > row.id);

    if (index < 0) {
      entries.push(row);
    } else {
      entries.splice(index, 0, row);
    }

    enforceMemoryLimit();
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

  function persistNow() {
    cancelPersistTimer();

    if (!preferences.persist || !storage) {
      return;
    }

    storage.save(entries, preferences.retention);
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
    } catch (error) {
      console.warn("[cheat plugin] 恢复消息记录失败", error);
    }
  }

  /**
   * @param {any} queue
   * @param {unknown} raw
   * @param {string} type
   * @param {any} [selected]
   * @returns {MessageLogRow | null}
   */
  function append(queue, raw, type, selected) {
    let mapId = 0;
    let mapName = "";
    /** @type {any} */
    let decoded = { text: String(raw), speaker: "", face: null };
    /** @type {any} */
    let metadata = { speaker: "", faceName: "", faceIndex: 0 };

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
    } catch (error) {
      // Metadata must never interrupt message delivery.
    }

    if (decoded.isHeading && !decoded.text.trim()) {
      return null;
    }

    /** @type {MessageLogRow} */
    const row = {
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
      proto.add = function (text) {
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

          delivered.forEach((line) =>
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
          schedulePersist();
        }

        return result;
      };
    }

    choiceCapture.install(proto);
    installRenderer();

    if (typeof options.subscribeGameData === "function") {
      unsubscribeGameData = options.subscribeGameData((reason) => {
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
        game.addEventListener("beforeunload", persistNow);
      }
    } catch (error) {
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

  /**
   * @param {any} messageWindow
   */
  function captureDisplayed(messageWindow) {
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
      schedulePersist();
    } catch (error) {
      // Observe the normal rendering pipeline; never rerun plugin evaluators.
    }
  }

  /**
   * @param {string} [query]
   * @returns {MessageLogRow[]}
   */
  function list(query) {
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

  /**
   * @param {Partial<import("./MessageLogPreferences.js").MessageLogPreferences>} next
   */
  function configure(next) {
    preferences = normalizeMessageLogPreferences(next);

    if (preferences.persist) {
      loadPersisted();
      schedulePersist();
    } else {
      cancelPersistTimer();
    }

    enforceMemoryLimit();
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
    flush: persistNow,
    size: () => entries.length,
    getPreferences: () => Object.assign({}, preferences),
    dispose() {
      if (unsubscribeGameData) {
        unsubscribeGameData();
        unsubscribeGameData = null;
      }

      cancelPersistTimer();
    },
  };
}
