import type { TranslationKey } from "../strings.js";

/**
 * 消息记录时间：较新的记录显示「刚刚 / 3 分钟前」，超过一周交给
 * formatDateTime 显示绝对时间。纯函数，便于单测和跨窗口复用。
 */

export interface RelativeTimeText {
  key: TranslationKey;
  params: Record<string, number>;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MAX_RELATIVE_DAYS = 7;

export function getRelativeTimeText(
  timestamp: unknown,
  now: number = Date.now(),
): RelativeTimeText | null {
  const value =
    typeof timestamp === "number"
      ? timestamp
      : typeof timestamp === "string" && timestamp.trim()
        ? Date.parse(timestamp)
        : NaN;

  if (!Number.isFinite(value) || !Number.isFinite(now)) {
    return null;
  }

  const diff = Math.max(0, Number(now) - Number(value));

  if (diff < 10 * SECOND) {
    return { key: "messageLog.relativeJustNow", params: {} };
  }

  if (diff < MINUTE) {
    return {
      key: "messageLog.relativeSeconds",
      params: { count: Math.floor(diff / SECOND) },
    };
  }

  if (diff < HOUR) {
    return {
      key: "messageLog.relativeMinutes",
      params: { count: Math.floor(diff / MINUTE) },
    };
  }

  if (diff < DAY) {
    return {
      key: "messageLog.relativeHours",
      params: { count: Math.floor(diff / HOUR) },
    };
  }

  if (diff < MAX_RELATIVE_DAYS * DAY) {
    return {
      key: "messageLog.relativeDays",
      params: { count: Math.floor(diff / DAY) },
    };
  }

  return null;
}
