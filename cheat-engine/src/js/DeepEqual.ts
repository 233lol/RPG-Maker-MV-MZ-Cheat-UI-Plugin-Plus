// 深比较：数据库草稿 / 锁定值等场景共用。
//
// 普通对象和数组按内容递归比较；Date 按时间、Map / Set 按内容比较。
// ignoreUndefinedKeys 用于数据库记录：草稿里被删掉的字段可能还是 undefined，
// 不应该和「字段不存在」算成不同。

export interface DeepEqualOptions {
  ignoreUndefinedKeys?: boolean;
}

export function valuesEqual(
  a: any,
  b: any,
  options: DeepEqualOptions = {},
): boolean {
  if (Object.is(a, b)) {
    return true;
  }

  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  ) {
    return false;
  }

  if (a instanceof Date || b instanceof Date) {
    return (
      a instanceof Date && b instanceof Date && a.getTime() === b.getTime()
    );
  }

  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map) || !(b instanceof Map) || a.size !== b.size) {
      return false;
    }

    for (const [key, value] of a) {
      if (!b.has(key) || !valuesEqual(value, b.get(key), options)) {
        return false;
      }
    }

    return true;
  }

  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set) || !(b instanceof Set) || a.size !== b.size) {
      return false;
    }

    for (const value of a) {
      if (!b.has(value)) {
        return false;
      }
    }

    return true;
  }

  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }

  if (Array.isArray(a)) {
    if (a.length !== b.length) {
      return false;
    }

    for (let i = 0; i < a.length; i++) {
      if (!valuesEqual(a[i], b[i], options)) {
        return false;
      }
    }

    return true;
  }

  const aKeys = Object.keys(a).filter(
    (key) => !options.ignoreUndefinedKeys || a[key] !== undefined,
  );
  const bKeys = Object.keys(b).filter(
    (key) => !options.ignoreUndefinedKeys || b[key] !== undefined,
  );

  if (aKeys.length !== bKeys.length) {
    return false;
  }

  for (const key of aKeys) {
    if (
      !Object.prototype.hasOwnProperty.call(b, key) ||
      !valuesEqual(a[key], b[key], options)
    ) {
      return false;
    }
  }

  return true;
}
