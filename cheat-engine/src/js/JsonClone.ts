// JSON / structuredClone 深拷贝辅助。
//
// 多处面板和存储层各自复制了一份 `JSON.parse(JSON.stringify(...))`，
// 这里按是否需要保留特殊类型、失败时回退哪一类行为收敛成三个函数。

/** JSON 往返深拷贝；undefined 原样返回（JSON.stringify(undefined) 是 undefined）。 */
export function cloneJson<T>(value: T): T {
  if (value === undefined) {
    return value;
  }

  return JSON.parse(JSON.stringify(value));
}

/** 同 cloneJson，但克隆失败（循环引用 / 抛错）时返回原值。 */
export function cloneJsonSafe<T>(value: T): T {
  try {
    return cloneJson(value);
  } catch (error: any) {
    return value;
  }
}

/**
 * 优先 structuredClone 保留 Date / Map / Set / undefined，
 * 不可用或克隆失败时退回 JSON，仍失败则返回原值。
 */
export function cloneValueDeep<T>(value: T): T {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (typeof structuredClone === "function") {
    try {
      return structuredClone(value);
    } catch (error: any) {
      // 含函数 / DOM / 原生对象时无法克隆，退回 JSON
    }
  }

  try {
    return cloneJson(value);
  } catch (error: any) {
    return value;
  }
}

/** structuredClone 优先；JSON 也失败时把值转成字符串，保证结果仍可序列化。 */
export function cloneValueForJson<T>(value: T): T | string {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (typeof structuredClone === "function") {
    try {
      return structuredClone(value);
    } catch (error: any) {
      // 含函数 / DOM / 原生对象时无法克隆，退回 JSON
    }
  }

  try {
    return cloneJson(value);
  } catch (error: any) {
    return String(value);
  }
}
