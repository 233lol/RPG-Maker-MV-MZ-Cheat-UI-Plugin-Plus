// @ts-check
import { KEY_VALUE_STORAGE } from "../KeyValueStorage.js";
import { messageTextStyle } from "./MessagePresentation.js";

export const PLUGIN_LOG_FONT = '"Roboto", sans-serif';

/**
 * @typedef {object} MessageLogPreferences
 * @property {"game" | "plugin"} fontMode
 * @property {"default" | "custom"} sizeMode
 * @property {number} fontSize
 * @property {boolean} persist
 * @property {number} retention
 * @property {boolean} clearOnLoad
 */

/** @type {MessageLogPreferences} */
export const MESSAGE_LOG_DEFAULTS = Object.freeze({
  fontMode: "game",
  sizeMode: "default",
  fontSize: 16,
  persist: false,
  retention: 1000,
  clearOnLoad: true,
});

export const MESSAGE_LOG_RETENTION_MIN = 100;
export const MESSAGE_LOG_RETENTION_MAX = 5000;
export const MESSAGE_LOG_STORAGE_KEY = "messageLog.preferences";

/**
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
function clampInteger(value, min, max, fallback) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.round(Math.min(max, Math.max(min, number)));
}

/**
 * @param {unknown} value
 * @returns {MessageLogPreferences}
 */
export function normalizeMessageLogPreferences(value) {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? /** @type {Record<string, unknown>} */ (value)
      : {};

  return {
    fontMode: source.fontMode === "plugin" ? "plugin" : "game",
    sizeMode: source.sizeMode === "custom" ? "custom" : "default",
    fontSize: clampInteger(
      source.fontSize,
      12,
      40,
      MESSAGE_LOG_DEFAULTS.fontSize,
    ),
    persist: source.persist === true,
    retention: clampInteger(
      source.retention,
      MESSAGE_LOG_RETENTION_MIN,
      MESSAGE_LOG_RETENTION_MAX,
      MESSAGE_LOG_DEFAULTS.retention,
    ),
    clearOnLoad: source.clearOnLoad !== false,
  };
}

/**
 * @param {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} [store]
 * @returns {MessageLogPreferences}
 */
export function readMessageLogPreferences(store = KEY_VALUE_STORAGE) {
  try {
    const raw = store.getItem(MESSAGE_LOG_STORAGE_KEY);

    if (!raw) {
      return normalizeMessageLogPreferences(null);
    }

    return normalizeMessageLogPreferences(JSON.parse(raw));
  } catch (error) {
    console.warn("[cheat plugin] 读取消息记录设置失败，使用默认值", error);
    return normalizeMessageLogPreferences(null);
  }
}

/**
 * @param {Partial<MessageLogPreferences>} patch
 * @param {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} [store]
 * @returns {MessageLogPreferences}
 */
export function writeMessageLogPreferences(
  patch = {},
  store = KEY_VALUE_STORAGE,
) {
  const next = normalizeMessageLogPreferences({
    ...readMessageLogPreferences(store),
    ...patch,
  });

  try {
    store.setItem(MESSAGE_LOG_STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    console.warn("[cheat plugin] 保存消息记录设置失败", error);
  }

  return next;
}

/**
 * @param {{ getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} [store]
 * @returns {MessageLogPreferences}
 */
export function resetMessageLogPreferences(store = KEY_VALUE_STORAGE) {
  return writeMessageLogPreferences(MESSAGE_LOG_DEFAULTS, store);
}

/**
 * 行内样式：字号由日志设置决定，字体来源可以跟随游戏或强制使用界面字体。
 *
 * @param {string} serialized
 * @param {Partial<MessageLogPreferences>} preferences
 * @returns {Record<string, string>}
 */
export function messageLogStyle(serialized, preferences) {
  const prefs = normalizeMessageLogPreferences(preferences);
  /** @type {Record<string, string>} */
  const style = messageTextStyle(serialized);

  style.fontSize = (prefs.sizeMode === "custom" ? prefs.fontSize : 16) + "px";

  if (prefs.fontMode === "plugin") {
    style.fontFamily = PLUGIN_LOG_FONT;
  }

  return style;
}
