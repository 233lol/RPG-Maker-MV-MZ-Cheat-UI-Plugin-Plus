/**
 * 全局变量的读取、修改、删除与 JSON 序列化。
 */

import {
  getValueKind,
  isContainerKind,
  isEditableKind,
  getKindText,
  getKindIcon,
  formatValuePreview,
  formatValueText,
} from "./format.js";
import { t } from "../strings.js";

interface ChildValueResult {
  ok: boolean;
  value?: any;
  message?: string;
}

interface EditResult {
  ok: boolean;
  message?: string;
}

interface EntryRow {
  key: any;
  name: string;
  kind: string;
  typeText: string;
  icon: string;
  preview: string;
  valueText: string;
  boolValue: boolean;
  isContainer: boolean;
  isEditable: boolean;
  isIndex: boolean;
  isRoot: boolean;
}

interface JsonTextResult {
  ok: boolean;
  text?: string;
  message?: string;
}

// 单个容器最多枚举多少个键（避免对超大数组 / 对象调用 Object.keys 时撑爆内存）
const MAX_ENUMERATED_KEYS = 10000;

export function getContainerKeys(
  container: any,
  limit = MAX_ENUMERATED_KEYS,
): string[] {
  if (container === null || container === undefined) {
    return [];
  }

  const max =
    Number.isFinite(limit) && limit > 0
      ? Math.floor(limit)
      : MAX_ENUMERATED_KEYS;
  const keys: any[] = [];

  try {
    // 对超大数组直接按下标生成键，避免 Object.keys 为每个元素分配字符串而
    // 耗尽内存（游戏里的 $dataMap.data / tile 数组动辄上百万项）。
    if (Array.isArray(container)) {
      const length = container.length;

      if (length <= max) {
        return Object.keys(container);
      }

      for (let index = 0; index < max; index++) {
        keys.push(String(index));
      }

      return keys;
    }

    for (const key in container) {
      if (!Object.prototype.hasOwnProperty.call(container, key)) {
        continue;
      }

      keys.push(key);
      if (keys.length >= max) {
        break;
      }
    }
  } catch (error: any) {
    return keys;
  }

  return keys;
}

// 判断一个容器是否可以安全地递归进入：
// 原型链上出现「非 Object / Array 的原生构造函数」时（DOM、NW.js、原生扩展
// 对象等）返回 false，避免遍历它们的原生 getter 导致进程崩溃。
const NATIVE_FUNCTION_RE = /\{\s*\[native code\]\s*\}/;
const SAFE_ROOT_CTORS = new Set([Object, Array]);
const SAFE_ROOT_CTOR_NAMES = new Set(["Object", "Array"]);
const protoNativeCache = new WeakMap<object, boolean>();

function isSafeRootConstructor(ctor: any): boolean {
  if (typeof ctor !== "function") {
    return false;
  }

  // 跨 realm 对象（独立窗口里的 $gameParty / $dataSystem）的原型链最终
  // 指向游戏窗口自己的 Object / Array，不能和本窗口的 Object 做身份比较。
  return SAFE_ROOT_CTORS.has(ctor) || SAFE_ROOT_CTOR_NAMES.has(ctor.name);
}

export function isTraversableContainer(value: any): boolean {
  try {
    let proto = Object.getPrototypeOf(value);

    while (proto !== null) {
      let isNative = protoNativeCache.get(proto);

      if (isNative === undefined) {
        let ctor: any = null;
        try {
          ctor = Object.prototype.hasOwnProperty.call(proto, "constructor")
            ? proto.constructor
            : null;
        } catch (error: any) {
          ctor = null;
        }

        isNative =
          typeof ctor === "function" &&
          !isSafeRootConstructor(ctor) &&
          NATIVE_FUNCTION_RE.test(Function.prototype.toString.call(ctor));
        protoNativeCache.set(proto, isNative);
      }

      if (isNative) {
        return false;
      }

      proto = Object.getPrototypeOf(proto);
    }
  } catch (error: any) {
    return false;
  }

  return true;
}

export function getChildValue(container: any, key: any): ChildValueResult {
  try {
    return { ok: true, value: container[key] };
  } catch (error: any) {
    return { ok: false, message: String((error && error.message) || error) };
  }
}

// 写入 / 删除这些键名会改变对象的原型链（而非普通属性），
// 可能直接破坏游戏对象的逻辑，一律拒绝
const PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function checkPrototypeKey(key: any): EditResult | null {
  if (PROTOTYPE_KEYS.has(key)) {
    return {
      ok: false,
      message: t("objectKind.prototypeKey", { key }),
    };
  }
  return null;
}

export function setChildValue(
  container: any,
  key: any,
  value: any,
): EditResult {
  const rejected = checkPrototypeKey(key);
  if (rejected) {
    return rejected;
  }

  try {
    container[key] = value;
    return { ok: true };
  } catch (error: any) {
    return { ok: false, message: String((error && error.message) || error) };
  }
}

export function deleteChildValue(container: any, key: any): EditResult {
  const rejected = checkPrototypeKey(key);
  if (rejected) {
    return rejected;
  }

  try {
    if (Array.isArray(container)) {
      const index = Number(key);
      if (!Number.isInteger(index) || index < 0 || index >= container.length) {
        return { ok: false, message: t("objectKind.indexMissing", { key }) };
      }

      container.splice(index, 1);
      return { ok: true };
    }

    delete container[key];
    return { ok: true };
  } catch (error: any) {
    return { ok: false, message: String((error && error.message) || error) };
  }
}
// 把某个 key 打包成列表里的一行
export function createEntry(
  container: any,
  key: any,
  isRoot = false,
): EntryRow {
  const name = String(key);
  const child = getChildValue(container, key);

  if (!child.ok) {
    return {
      key,
      name,
      kind: "error",
      typeText: getKindText("error"),
      icon: getKindIcon("error"),
      preview: child.message || "",
      valueText: "",
      boolValue: false,
      isContainer: false,
      isEditable: false,
      isIndex: false,
      isRoot,
    };
  }

  const value = child.value;
  const kind = getValueKind(value);
  const isContainer = isContainerKind(kind);

  return {
    key,
    name,
    kind,
    typeText: getKindText(kind),
    icon: getKindIcon(kind),
    preview: formatValuePreview(value, kind),
    valueText: isEditableKind(kind) ? formatValueText(value, kind) : "",
    boolValue: value === true,
    isContainer,
    isEditable: isEditableKind(kind),
    isIndex: Array.isArray(container) && /^\d+$/.test(name),
    isRoot,
  };
}

// 序列化（用于 JSON 编辑），自动跳过函数、转换 BigInt
export function toJsonText(value: any): JsonTextResult {
  try {
    const text = JSON.stringify(
      value,
      (_key, val) => {
        if (typeof val === "bigint") {
          return val.toString();
        }
        if (typeof val === "function") {
          return undefined;
        }
        return val;
      },
      2,
    );

    if (text === undefined) {
      return { ok: false, message: t("objectKind.notJson") };
    }

    return { ok: true, text };
  } catch (error: any) {
    return {
      ok: false,
      message: t("objectKind.notJsonCircular", {
        message: String((error && error.message) || error),
      }),
    };
  }
}

export { MAX_ENUMERATED_KEYS };
