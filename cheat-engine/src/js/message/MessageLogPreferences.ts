import { KEY_VALUE_STORAGE } from "../KeyValueStorage.js";
import { notifySettingsChanged } from "../CrossWindowState.js";
import { messageTextStyle } from "./MessagePresentation.js";

export const PLUGIN_LOG_FONT = '"Roboto", sans-serif';

export interface MessageLogPreferences {
  fontMode: "game" | "plugin";
  sizeMode: "default" | "custom";
  fontSize: number;
  persist: boolean;
  retention: number;
  clearOnLoad: boolean;
}

export const MESSAGE_LOG_DEFAULTS: MessageLogPreferences = Object.freeze({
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

function clampInteger(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.round(Math.min(max, Math.max(min, number)));
}

export function normalizeMessageLogPreferences(
  value: unknown,
): MessageLogPreferences {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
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

export function readMessageLogPreferences(
  store: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  } = KEY_VALUE_STORAGE,
): MessageLogPreferences {
  try {
    const raw = store.getItem(MESSAGE_LOG_STORAGE_KEY);

    if (!raw) {
      return normalizeMessageLogPreferences(null);
    }

    return normalizeMessageLogPreferences(JSON.parse(raw));
  } catch (error: any) {
    console.warn("[cheat plugin] 读取消息记录设置失败，使用默认值", error);
    return normalizeMessageLogPreferences(null);
  }
}

// 另一个窗口刚写入时绕过 KeyValueStorage 的模块缓存重新读盘。
export function readMessageLogPreferencesFresh(): MessageLogPreferences {
  try {
    const store: any = KEY_VALUE_STORAGE;
    const raw =
      typeof store.getItemFresh === "function"
        ? store.getItemFresh(MESSAGE_LOG_STORAGE_KEY)
        : store.getItem(MESSAGE_LOG_STORAGE_KEY);

    if (!raw) {
      return normalizeMessageLogPreferences(null);
    }

    return normalizeMessageLogPreferences(JSON.parse(raw));
  } catch (error: any) {
    console.warn("[cheat plugin] 重新读取消息记录设置失败", error);
    return normalizeMessageLogPreferences(null);
  }
}

export function writeMessageLogPreferences(
  patch: Partial<MessageLogPreferences> = {},
  store = KEY_VALUE_STORAGE,
): MessageLogPreferences {
  const next = normalizeMessageLogPreferences({
    ...readMessageLogPreferences(store),
    ...patch,
  });

  try {
    store.setItem(MESSAGE_LOG_STORAGE_KEY, JSON.stringify(next));
  } catch (error: any) {
    console.warn("[cheat plugin] 保存消息记录设置失败", error);
  }

  notifySettingsChanged("message-log");

  return next;
}

export function resetMessageLogPreferences(
  store = KEY_VALUE_STORAGE,
): MessageLogPreferences {
  return writeMessageLogPreferences(MESSAGE_LOG_DEFAULTS, store);
}

/**
 * 行内样式：字号由日志设置决定，字体来源可以跟随游戏或强制使用界面字体。
 */
export function messageLogStyle(
  serialized: string,
  preferences: Partial<MessageLogPreferences>,
): Record<string, string> {
  const prefs = normalizeMessageLogPreferences(preferences);
  const style: Record<string, string> = messageTextStyle(serialized);

  style.fontSize = (prefs.sizeMode === "custom" ? prefs.fontSize : 16) + "px";

  if (prefs.fontMode === "plugin") {
    style.fontFamily = PLUGIN_LOG_FONT;
  }

  return style;
}
