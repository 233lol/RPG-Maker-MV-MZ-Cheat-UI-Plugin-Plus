// 共享 UI 文案 + 轻量国际化。
//
// 默认语言是简体中文；`t()` 每次调用都会按当前语言查表。
// `t()` 会读取一个内部响应式版本号，因此 Vue 渲染 / computed 会在 `setLocale()`
// 后自动重新求值（不重载游戏，也不重建整个作弊窗口）。
// 模块级常量仍然不能直接保存 `t()` 的结果，应改成函数 / getter 按需求值。
//
// 用法：
//   import { t } from "../js/strings.js";
//   t("common.search")
//   t("common.reloadTarget", { target: "游戏数据" })
//   t("saveBackup.snapshotCount", { count: 2 })   // 支持复数
//
// 复数条目写成 { one, other }（需要时也可以写 zero / two / few / many），
// `t()` 会按当前语言的 Intl.PluralRules 选择对应形式。
import zhCN from "./locales/zh-CN.js";
import en from "./locales/en.js";
import ja from "./locales/ja.js";
import { loadSavedLocale } from "./LocaleService.js";
import { ref } from "../libs/vue.js";

type PluralForm = "zero" | "one" | "two" | "few" | "many" | "other";

type IsPluralEntry<T> =
  Exclude<keyof T & string, PluralForm> extends never
    ? [keyof T & string] extends [never]
      ? false
      : true
    : false;

/**
 * 把嵌套文案对象展开成 "a.b.c" 形式的 key 联合类型。
 * 复数条目（{ one, other, ... }）只暴露组 key 本身，不暴露 .one/.other。
 */
type TranslationKeys<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : T[K] extends Record<string, any>
      ? IsPluralEntry<T[K]> extends true
        ? `${Prefix}${K}`
        : TranslationKeys<T[K], `${Prefix}${K}.`>
      : never;
}[keyof T & string];

// 以简体中文（默认语言）为基准；三种语言的 key 一致性由单测保证。
export type TranslationKey = TranslationKeys<typeof zhCN>;

const DICTIONARIES: Record<string, any> = {
  "zh-CN": zhCN,
  en,
  ja,
};

const LOCALE_TITLES: Record<string, string> = {
  "zh-CN": "简体中文",
  en: "English",
  ja: "日本語",
};

// Intl 的 BCP 47 语言标签（这里是界面语言，不是文案 key）
const INTL_LOCALES: Record<string, string> = {
  "zh-CN": "zh-CN",
  en: "en-US",
  ja: "ja-JP",
};

// 复数形式条目只允许出现这些键，用来和普通嵌套对象区分开
const PLURAL_FORMS = new Set(["zero", "one", "two", "few", "many", "other"]);

let currentLocale: string = loadSavedLocale();
const localeChangeListeners = new Set<(locale: string) => void>();

// 语言版本号：t() / 数字 / 时间格式化都会读它一次。
// Vue 在渲染或 computed 中执行这些函数时会把它收集成依赖，
// 因此 setLocale() 只需递增版本号，界面就会自动重新求值，不再整窗重建。
const localeVersion = ref(0);

function trackLocale(): void {
  void localeVersion.value;
}

// 同步 <html lang>，让屏幕阅读器 / 拼写检查按当前界面语言工作。
// 单元测试与构建脚本没有 document，静默跳过。
function applyDocumentLanguage(locale: string): void {
  try {
    if (
      typeof document !== "undefined" &&
      document &&
      document.documentElement
    ) {
      document.documentElement.lang = locale;
    }
  } catch (error: any) {
    // 沙箱环境不允许改 documentElement 时忽略
  }
}

applyDocumentLanguage(currentLocale);

export function getLocale(): string {
  trackLocale();
  return currentLocale;
}

/**
 * 切换当前界面语言。
 * 递增 localeVersion 会触发所有读取 t() 的 Vue 渲染 / computed，
 * 同时通知需要执行额外逻辑的订阅者（例如重新加载非响应式数据）。
 * 只接受 DICTIONARIES 里存在的语言；返回是否真的发生了变化。
 */
export function setLocale(locale: string): boolean {
  if (
    typeof locale !== "string" ||
    !Object.hasOwnProperty.call(DICTIONARIES, locale) ||
    locale === currentLocale
  ) {
    return false;
  }

  currentLocale = locale;
  localeVersion.value += 1;
  applyDocumentLanguage(locale);

  for (const listener of localeChangeListeners) {
    try {
      listener(locale);
    } catch (error: any) {
      console.warn("[cheat plugin] 语言变更监听器执行失败", error);
    }
  }

  return true;
}

/**
 * 订阅界面语言变化。返回取消订阅函数。
 */
export function subscribeLocaleChange(
  listener: (locale: string) => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  localeChangeListeners.add(listener);

  return () => {
    localeChangeListeners.delete(listener);
  };
}

export function getAvailableLocales(): Array<{ value: string; title: string }> {
  return Object.keys(DICTIONARIES).map((value) => ({
    value,
    title: LOCALE_TITLES[value] || value,
  }));
}

export function getIntlLocale(): string {
  trackLocale();
  return INTL_LOCALES[currentLocale] || currentLocale;
}

function lookup(dictionary: any, key: string): any {
  return key
    .split(".")
    .reduce(
      (node, part) =>
        node && Object.hasOwnProperty.call(node, part) ? node[part] : undefined,
      dictionary,
    );
}

function isPluralEntry(value: any): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const keys = Object.keys(value);

  return keys.length > 0 && keys.every((key) => PLURAL_FORMS.has(key));
}

function pickPlural(entry: any, count: any): any {
  const value = Number(count);

  if (!Number.isFinite(value)) {
    return entry.other;
  }

  try {
    if (typeof Intl !== "undefined" && typeof Intl.PluralRules === "function") {
      const rules = new Intl.PluralRules(getIntlLocale());
      const form = rules.select(value);

      if (typeof entry[form] === "string") {
        return entry[form];
      }
    }
  } catch (error: any) {
    // Intl 不可用时退回英语式的单复数判断
  }

  if (value === 1 && typeof entry.one === "string") {
    return entry.one;
  }

  return entry.other;
}

function resolveText(key: TranslationKey, params: any): string | null {
  let text = lookup(DICTIONARIES[currentLocale], key);

  if (isPluralEntry(text)) {
    text = pickPlural(text, params.count);
  }

  if (typeof text !== "string") {
    // 当前语言缺这条时回退到简体中文，避免切到一半出现空白。
    text = lookup(DICTIONARIES["zh-CN"], key);

    if (isPluralEntry(text)) {
      text = pickPlural(text, params.count);
    }
  }

  return typeof text === "string" ? text : null;
}

export function hasTranslation(key: TranslationKey): boolean {
  trackLocale();
  return resolveText(key, {}) !== null;
}

export function t(key: TranslationKey, params: any = {}): string {
  trackLocale();
  const text = resolveText(key, params);

  if (text === null) {
    // 缺失的 key 回显自身，方便开发时发现拼写错误，而不是静默显示空字符串。
    return key;
  }

  return text.replace(/\{(\w+)\}/g, (match, name) =>
    Object.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

// 按当前语言格式化数字（千分位、本地数字符号）。
export function formatNumber(value: any, options: any = undefined): string {
  const num = Number(value);

  if (!Number.isFinite(num)) {
    return String(value);
  }

  try {
    if (
      typeof Intl !== "undefined" &&
      typeof Intl.NumberFormat === "function"
    ) {
      return new Intl.NumberFormat(getIntlLocale(), options).format(num);
    }
  } catch (error: any) {
    // Intl 不可用时退回 String()
  }

  return String(num);
}

// 按当前语言格式化时间。默认给出「年-月-日 时:分:秒」的紧凑格式。
export function formatDateTime(value: any, options: any = undefined): string {
  const date = value instanceof Date ? value : new Date(Number(value));

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const resolved = options || {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  };

  try {
    if (
      typeof Intl !== "undefined" &&
      typeof Intl.DateTimeFormat === "function"
    ) {
      return new Intl.DateTimeFormat(getIntlLocale(), resolved).format(date);
    }
  } catch (error: any) {
    // Intl 不可用时退回 ISO 片段
  }

  return date.toISOString();
}
