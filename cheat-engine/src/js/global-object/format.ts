/**
 * 全局变量值的类型判断、预览与文本解析。
 *
 * 纯函数，不依赖 window / Vue，便于单元测试。
 */

import { t } from "../strings.js";

interface ParseResult {
  ok: boolean;
  value?: any;
  message?: string;
}

type ObjectKindText =
  | "number"
  | "string"
  | "boolean"
  | "function"
  | "array"
  | "object"
  | "date"
  | "regexp"
  | "error";

// 需要翻译的类型名；null / undefined / bigint / symbol / dom 保持原样
const KIND_TEXT_KEYS: Record<string, ObjectKindText> = {
  number: "number",
  string: "string",
  boolean: "boolean",
  function: "function",
  array: "array",
  object: "object",
  date: "date",
  regexp: "regexp",
  error: "error",
};

const KIND_LITERALS: Record<string, string> = {
  null: "null",
  undefined: "undefined",
  bigint: "BigInt",
  symbol: "Symbol",
  map: "Map",
  set: "Set",
  dom: "DOM",
};

const KIND_ICONS: Record<string, string> = {
  number: "mdi-numeric",
  string: "mdi-format-text",
  boolean: "mdi-toggle-switch",
  null: "mdi-cancel",
  undefined: "mdi-help-circle-outline",
  bigint: "mdi-numeric",
  symbol: "mdi-alpha-s-circle-outline",
  function: "mdi-function-variant",
  array: "mdi-folder-multiple",
  object: "mdi-folder",
  date: "mdi-calendar-clock",
  regexp: "mdi-regex",
  map: "mdi-folder-star",
  set: "mdi-folder-star",
  dom: "mdi-xml",
  error: "mdi-alert-circle-outline",
};

// 可进入（点击进入下一层）的类型
const CONTAINER_KINDS = new Set(["object", "array"]);

// 可以直接在输入框里修改的类型
const EDITABLE_KINDS = new Set([
  "number",
  "string",
  "boolean",
  "null",
  "undefined",
  "bigint",
]);

// 不显示 / 不处理的类型（函数是方法，不作为变量处理）
const HIDDEN_KINDS = new Set(["function"]);

// 预览文本的最大长度
const MAX_PREVIEW_LENGTH = 160;

export function getValueKind(value: any): string {
  if (value === null) {
    return "null";
  }

  const type = typeof value;

  if (type !== "object") {
    return type;
  }

  // 某些宿主对象（被 revoke 的 Proxy、跨域 WindowProxy 等）的 instanceof
  // 会抛出异常，这里统一兜底为 object，后续读取都会被保护。
  try {
    if (Array.isArray(value)) {
      return "array";
    }

    if (isDomNode(value)) {
      return "dom";
    }

    if (value instanceof Date) {
      return "date";
    }

    if (value instanceof RegExp) {
      return "regexp";
    }

    if (value instanceof Map) {
      return "map";
    }

    if (value instanceof Set) {
      return "set";
    }
  } catch (error: any) {
    return "object";
  }

  return "object";
}

export function isContainerKind(kind: string): boolean {
  return CONTAINER_KINDS.has(kind);
}

export function isEditableKind(kind: string): boolean {
  return EDITABLE_KINDS.has(kind);
}

export function isHiddenKind(kind: string): boolean {
  return HIDDEN_KINDS.has(kind);
}

export function getKindText(kind: string): string {
  if (Object.hasOwnProperty.call(KIND_TEXT_KEYS, kind)) {
    return t(`objectKind.${KIND_TEXT_KEYS[kind]}`);
  }

  return KIND_LITERALS[kind] || kind;
}

export function getKindIcon(kind: string): string {
  return KIND_ICONS[kind] || "mdi-help";
}
function isDomNode(value: any): boolean {
  if (typeof Node === "undefined") {
    return false;
  }

  try {
    return value instanceof Node;
  } catch (error: any) {
    return false;
  }
}

function truncate(text: any): string {
  const str = String(text);
  if (str.length <= MAX_PREVIEW_LENGTH) {
    return str;
  }

  return `${str.slice(0, MAX_PREVIEW_LENGTH)}…`;
}

function countChildren(value: any): number {
  try {
    if (Array.isArray(value)) {
      return value.length;
    }

    if (ArrayBuffer.isView(value)) {
      const length = (value as { length?: number }).length;

      if (typeof length === "number") {
        return length;
      }
    }

    // 只统计自有可枚举键。用 Object.keys 而不是 for...in + hasOwnProperty：
    // 后者会把整条原型链上的可枚举方法（RPG Maker 的原型方法都是可枚举的）
    // 全部遍历一遍再逐个丢弃，对 $gameXxx / Manager 这类深原型链对象很慢。
    // 超大数组走上面的 length 快路径，不会为百万级元素分配键数组。
    return Object.keys(value).length;
  } catch (error: any) {
    return 0;
  }
}

export function formatValuePreview(value: any, kind: string): string {
  try {
    switch (kind) {
      case "null":
        return "null";
      case "undefined":
        return "undefined";
      case "string": {
        if (value.length > MAX_PREVIEW_LENGTH) {
          return `${JSON.stringify(value.slice(0, MAX_PREVIEW_LENGTH))}…`;
        }

        return truncate(JSON.stringify(value));
      }
      case "number":
      case "boolean":
      case "bigint":
        return String(value);
      case "symbol":
      case "function":
        return truncate(String(value));
      case "array":
        return t("objectKind.arrayItems", { count: countChildren(value) });
      case "object":
        return t("objectKind.objectProps", { count: countChildren(value) });
      case "map":
        return t("objectKind.mapItems", { count: value.size });
      case "set":
        return t("objectKind.setItems", { count: value.size });
      case "date":
        return Number.isNaN(value.getTime())
          ? t("objectKind.invalidDate")
          : value.toISOString();
      case "regexp":
        return String(value);
      case "dom":
        return truncate(`${value.nodeName || "DOM"}`);
      default:
        return truncate(String(value));
    }
  } catch (error: any) {
    return t("objectKind.unreadable");
  }
}

// 输入框里的文本（仅用于可编辑的类型）
export function formatValueText(value: any, kind: string): string {
  switch (kind) {
    case "null":
      return "null";
    case "undefined":
      return "undefined";
    case "string":
      return value;
    case "bigint":
      return value.toString();
    default:
      return String(value);
  }
}
// 宽松解析：null / undefined / 布尔 / 数字 / 字符串
function parseLooseValue(text: any): ParseResult {
  const trimmed = String(text).trim();

  if (trimmed === "") {
    return { ok: false, message: t("objectKind.valueRequired") };
  }

  if (trimmed === "null") {
    return { ok: true, value: null };
  }

  if (trimmed === "undefined") {
    return { ok: true, value: undefined };
  }

  if (trimmed === "true") {
    return { ok: true, value: true };
  }

  if (trimmed === "false") {
    return { ok: true, value: false };
  }

  const num = Number(trimmed);
  if (!Number.isNaN(num)) {
    return { ok: true, value: num };
  }

  return { ok: true, value: String(text) };
}

// 按当前类型解析输入框文本
export function parseValueByKind(text: any, kind: string): ParseResult {
  switch (kind) {
    case "number": {
      const trimmed = String(text).trim();
      if (trimmed === "") {
        return { ok: false, message: t("objectKind.numberRequired") };
      }

      const num = Number(trimmed);
      if (Number.isNaN(num)) {
        return { ok: false, message: t("objectKind.invalidNumber", { text }) };
      }

      return { ok: true, value: num };
    }
    case "string":
      return { ok: true, value: String(text) };
    case "boolean":
      return { ok: true, value: String(text).trim() === "true" };
    case "bigint":
      try {
        return { ok: true, value: BigInt(String(text).trim()) };
      } catch (error: any) {
        return { ok: false, message: t("objectKind.invalidBigInt", { text }) };
      }
    default:
      return parseLooseValue(text);
  }
}
