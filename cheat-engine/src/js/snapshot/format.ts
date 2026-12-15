// 快照展示文案与格式化辅助。
import { t } from "../strings.js";
import type { Snapshot } from "./types.js";

export function displayValue(value: unknown): string {
  if (value === undefined) {
    return "—";
  }

  if (value === null) {
    return "null";
  }

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch (error: any) {
      return String(value);
    }
  }

  return String(value);
}

export function formatSeconds(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  const total = Math.max(0, Math.floor(value));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function weatherText(type: number): string {
  const keys = ["none", "rain", "storm", "snow"];
  const key = keys[type];

  return key ? t(`snapshot.weather_${key}` as any) : String(type);
}

export function vehicleText(type: string): string {
  if (!type) {
    return t("snapshot.vehicleWalk");
  }

  const suffix = type.charAt(0).toUpperCase() + type.slice(1);
  const key = `snapshot.vehicle${suffix}` as any;
  const text = t(key);

  return text === key ? type : text;
}

export function onOffText(value: unknown): string {
  return value ? t("snapshot.valueOn") : t("snapshot.valueOff");
}

export function yesNoText(value: unknown): string {
  return value ? t("snapshot.valueYes") : t("snapshot.valueNo");
}

export function goldText(snapshot: Snapshot): string {
  const unit = String(snapshot.currencyUnit || "");

  return unit ? `${snapshot.gold} ${unit}` : String(snapshot.gold);
}

export function formatSnapshotTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString();
  } catch (error: any) {
    return String(timestamp);
  }
}
