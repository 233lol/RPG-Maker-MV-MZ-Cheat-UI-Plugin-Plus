/**
 * 解析文本框里的数字输入。
 *
 * `Number("")` / `Number("   ")` 都等于 0，直接写回游戏会把「清空输入框」
 * 当成「设为 0」。空串和纯空白一律返回 null，让调用方保持原值。
 */
export function parseNumberInput(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "string" && value.trim() === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function finiteNumber(value: unknown, fallback: number): number {
  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
}

export function cloneObject(obj: any): any {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }

  const clone: any = Array.isArray(obj) ? [] : {};

  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val !== null && typeof val === "object") {
      clone[key] = cloneObject(val);
    } else {
      clone[key] = val;
    }
  }

  return clone;
}
