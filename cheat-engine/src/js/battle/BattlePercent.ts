// 战斗面板的百分比 HP / 数值工具。纯函数，方便单测。

export function normalizePercent(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return null;
  }

  return Math.max(0, Math.min(100, Math.round(number * 10) / 10));
}

export function percentOfMax(maxValue: unknown, percent: unknown): number {
  const normalized = normalizePercent(percent);

  if (normalized === null) {
    return 0;
  }

  const max = Number(maxValue);

  if (!Number.isFinite(max) || max <= 0) {
    return 0;
  }

  return Math.max(
    0,
    Math.min(Math.round(max), Math.round((max * normalized) / 100)),
  );
}
