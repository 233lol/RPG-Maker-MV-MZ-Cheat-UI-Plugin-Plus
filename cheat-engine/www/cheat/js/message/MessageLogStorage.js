// @ts-check
import { getCheatSettingsPath } from "../SettingsPath.js";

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
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function text(value) {
  return typeof value === "string" ? value : "";
}

/**
 * @param {unknown} value
 * @returns {number}
 */
function integer(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

/**
 * @param {unknown} value
 * @returns {MessageLogRow | null}
 */
export function normalizePersistedRow(value) {
  if (!isPlainObject(value) || typeof value.text !== "string") {
    return null;
  }

  const id = Number(value.id);

  if (!Number.isFinite(id)) {
    return null;
  }

  return {
    id: Math.trunc(id),
    text: value.text,
    rawText: text(value.rawText),
    type: text(value.type) || "message",
    speaker: text(value.speaker),
    speakerDisplay: text(value.speakerDisplay),
    textStyle: text(value.textStyle),
    faceName: text(value.faceName),
    faceIndex: integer(value.faceIndex),
    actorId: integer(value.actorId),
    speakerIcon: integer(value.speakerIcon),
    pictureName: text(value.pictureName),
    mapId: integer(value.mapId),
    mapName: text(value.mapName),
    timestamp: text(value.timestamp),
  };
}

export class MessageLogStorage {
  /**
   * @param {string} filePath
   * @param {{ getFs?: () => any, getPath?: () => any, now?: () => number }} [dependencies]
   */
  constructor(filePath, dependencies = {}) {
    this.filePath = filePath;
    this.getFs =
      dependencies.getFs ||
      (() => {
        return require("fs");
      });
    this.getPath =
      dependencies.getPath ||
      (() => {
        return require("path");
      });
    this.now = dependencies.now || (() => Date.now());
  }

  /**
   * @returns {{ fs: any, path: any }}
   */
  __dependencies() {
    return { fs: this.getFs(), path: this.getPath() };
  }

  /**
   * @returns {boolean}
   */
  isAvailable() {
    try {
      this.__dependencies();
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * @param {number} limit
   * @returns {MessageLogRow[]}
   */
  load(limit) {
    try {
      const { fs } = this.__dependencies();

      if (!fs.existsSync(this.filePath)) {
        return [];
      }

      const raw = fs.readFileSync(this.filePath, "utf-8");
      const parsed = JSON.parse(raw);

      if (!Array.isArray(parsed)) {
        this.__quarantine();
        return [];
      }

      const rows = parsed
        .map((row) => normalizePersistedRow(row))
        .filter((row) => !!row);

      return rows.slice(-Math.max(1, Math.trunc(limit) || 1));
    } catch (error) {
      console.warn("[cheat plugin] 读取消息记录文件失败，已忽略", error);
      this.__quarantine();
      return [];
    }
  }

  /**
   * @param {MessageLogRow[]} rows
   * @param {number} limit
   */
  save(rows, limit) {
    try {
      const { fs, path } = this.__dependencies();
      const keep = Math.max(1, Math.trunc(limit) || 1);
      const payload = JSON.stringify(rows.slice(-keep), null, 2);
      const dir = path.dirname(this.filePath);

      fs.mkdirSync(dir, { recursive: true });

      const tmpFile = `${this.filePath}.${process.pid}.${this.now()}.tmp`;
      fs.writeFileSync(tmpFile, payload, "utf-8");
      fs.renameSync(tmpFile, this.filePath);
    } catch (error) {
      console.warn("[cheat plugin] 写入消息记录文件失败", error);
    }
  }

  clear() {
    try {
      const { fs } = this.__dependencies();

      if (fs.existsSync(this.filePath)) {
        fs.unlinkSync(this.filePath);
      }
    } catch (error) {
      console.warn("[cheat plugin] 清空消息记录文件失败", error);
    }
  }

  __quarantine() {
    try {
      const { fs } = this.__dependencies();

      if (!fs.existsSync(this.filePath)) {
        return;
      }

      fs.renameSync(this.filePath, `${this.filePath}.corrupt-${this.now()}`);
    } catch (error) {
      // 备份失败不影响主流程
    }
  }
}

export function createMessageLogStorage() {
  return new MessageLogStorage(getCheatSettingsPath("message-log.json"));
}
