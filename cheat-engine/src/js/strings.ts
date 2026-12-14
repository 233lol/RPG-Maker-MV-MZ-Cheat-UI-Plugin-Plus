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
import { loadSavedLocale } from "./LocaleService.js";
import { ref } from "../libs/vue.js";

// 各语言的复数条目结构可能不同（中文可能是普通字符串，英文是 { one, other }），
// 加载器只要求「模块默认导出一个文案对象」；key 的类型仍以 zhCN 为准。
type LocaleDictionary = Record<string, any>;
type LocaleModule = { default: LocaleDictionary };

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

// 以简体中文（默认语言）为基准；四种语言的 key 一致性由单测保证。
export type TranslationKey = TranslationKeys<typeof zhCN>;

// 默认语言同步保留（t() 必须能立即工作）；其余语言在启动 / 切换时按需
// 动态 import，避免英文 / 日文 / 韩文用户在首屏解析四份文案。
const DEFAULT_LOCALE = "zh-CN";
const SUPPORTED_LOCALES = ["zh-CN", "en", "ja", "ko"] as const;
const LOCALE_LOADERS: Record<string, () => Promise<LocaleModule>> = {
  en: () => import("./locales/en.js"),
  ja: () => import("./locales/ja.js"),
  ko: () => import("./locales/ko.js"),
};

function isSupportedLocale(locale: string): boolean {
  return (SUPPORTED_LOCALES as readonly string[]).includes(locale);
}

const LOCALE_TITLES: Record<string, string> = {
  "zh-CN": "简体中文",
  en: "English",
  ja: "日本語",
  ko: "한국어",
};

// Intl 的 BCP 47 语言标签（这里是界面语言，不是文案 key）
const INTL_LOCALES: Record<string, string> = {
  "zh-CN": "zh-CN",
  en: "en-US",
  ja: "ja-JP",
  ko: "ko-KR",
};

// 复数形式条目只允许出现这些键，用来和普通嵌套对象区分开
const PLURAL_FORMS = new Set(["zero", "one", "two", "few", "many", "other"]);

// 把嵌套词典摊平成 "a.b.c" -> 文案 / 复数条目。
// t() 在表格渲染里会被大量调用，避免每次 split + 逐层 hasOwnProperty。
function flattenDictionary(
  value: Record<string, any>,
  prefix = "",
  result = new Map<string, any>(),
): Map<string, any> {
  for (const [key, child] of Object.entries(value)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;

    if (
      child &&
      typeof child === "object" &&
      !Array.isArray(child) &&
      !isPluralEntry(child)
    ) {
      flattenDictionary(child, fullKey, result);
    } else {
      result.set(fullKey, child);
    }
  }

  return result;
}

const FLAT_DICTIONARIES = new Map<string, Map<string, any>>([
  [DEFAULT_LOCALE, flattenDictionary(zhCN)],
]);

// 同一语言的并发加载只 import 一次。
const localeLoadPromises = new Map<string, Promise<void>>();

/**
 * 确保指定语言的文案已经加载。t() 是同步的，所以调用方（启动流程 /
 * 语言切换）必须先 await 这个函数，再依赖新语言的文案。
 */
export function loadLocale(locale: string): Promise<void> {
  if (locale === DEFAULT_LOCALE || FLAT_DICTIONARIES.has(locale)) {
    return Promise.resolve();
  }

  const loader = LOCALE_LOADERS[locale];

  if (!loader) {
    return Promise.reject(new Error(`[cheat plugin] 不支持的语言: ${locale}`));
  }

  const pending = localeLoadPromises.get(locale);

  if (pending) {
    return pending;
  }

  const promise = loader()
    .then((module) => {
      FLAT_DICTIONARIES.set(locale, flattenDictionary(module.default));
    })
    .finally(() => {
      localeLoadPromises.delete(locale);
    });

  localeLoadPromises.set(locale, promise);

  return promise;
}

let currentLocale: string = loadSavedLocale();
// 语言切换请求序号：快速连续切换时，只有最后一次请求能真正生效。
let localeRequestId = 0;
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
 * 切换当前界面语言。非默认语言会先按需加载文案；加载失败时保持原语言。
 * 递增 localeVersion 会触发所有读取 t() 的 Vue 渲染 / computed，
 * 同时通知需要执行额外逻辑的订阅者（例如重新加载非响应式数据）。
 * 只接受 SUPPORTED_LOCALES 里的语言；返回是否真的发生了变化。
 */
export async function setLocale(locale: string): Promise<boolean> {
  if (
    typeof locale !== "string" ||
    !isSupportedLocale(locale) ||
    locale === currentLocale
  ) {
    return false;
  }

  const requestId = ++localeRequestId;

  try {
    await loadLocale(locale);
  } catch (error) {
    console.warn(`[cheat plugin] 加载语言文案失败: ${locale}`, error);
    return false;
  }

  // 加载期间用户又切换了别的语言：放弃这次过期请求。
  if (requestId !== localeRequestId) {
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
  return SUPPORTED_LOCALES.map((value) => ({
    value,
    title: LOCALE_TITLES[value] || value,
  }));
}

export function getIntlLocale(): string {
  trackLocale();
  return INTL_LOCALES[currentLocale] || currentLocale;
}

// Intl 格式化器构造开销较大；语言 / 参数不变时复用同一实例。
// ctor 也一起缓存：测试会临时替换 Intl.* 模拟不可用环境，构造函数变了就重建。
type FormatCacheEntry<T> = { formatter: T; ctor: any };

const pluralRulesByLocale = new Map<
  string,
  FormatCacheEntry<Intl.PluralRules>
>();
const numberFormatByKey = new Map<
  string,
  FormatCacheEntry<Intl.NumberFormat>
>();
const dateTimeFormatByKey = new Map<
  string,
  FormatCacheEntry<Intl.DateTimeFormat>
>();

function getPluralRules(locale: string): Intl.PluralRules | null {
  const ctor = Intl.PluralRules;
  const cached = pluralRulesByLocale.get(locale);

  if (cached && cached.ctor === ctor) {
    return cached.formatter;
  }

  try {
    const formatter = new ctor(locale);
    pluralRulesByLocale.set(locale, { formatter, ctor });
    return formatter;
  } catch (error: any) {
    return null;
  }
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
      const rules = getPluralRules(getIntlLocale());
      const form = rules ? rules.select(value) : "";

      if (form && typeof entry[form] === "string") {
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
  const dictionary = FLAT_DICTIONARIES.get(currentLocale);
  let text = dictionary ? dictionary.get(key) : undefined;

  if (isPluralEntry(text)) {
    text = pickPlural(text, params.count);
  }

  if (typeof text !== "string") {
    // 当前语言缺这条时回退到简体中文，避免切到一半出现空白。
    const fallback = FLAT_DICTIONARIES.get(DEFAULT_LOCALE);
    text = fallback ? fallback.get(key) : undefined;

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

  // 表格渲染会大量调用 t()，绝大多数文案没有占位符。先跳过正则替换，
  // 避免每次渲染都跑一遍 /\{(\w+)\}/g。
  if (!text.includes("{") || !params || Object.keys(params).length === 0) {
    return text;
  }

  return text.replace(/\{(\w+)\}/g, (match, name) =>
    Object.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

// options 是普通对象；序列化失败时返回 null，调用方退化为每次新建格式化器。
function formatCacheKey(locale: string, options: any): string | null {
  try {
    return `${locale}|${JSON.stringify(options || {})}`;
  } catch (error: any) {
    return null;
  }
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
      const locale = getIntlLocale();
      const cacheKey = formatCacheKey(locale, options);
      const ctor = Intl.NumberFormat;
      const cached = cacheKey ? numberFormatByKey.get(cacheKey) : undefined;
      let formatter = cached && cached.ctor === ctor ? cached.formatter : null;

      if (!formatter) {
        formatter = new ctor(locale, options);

        if (cacheKey) {
          numberFormatByKey.set(cacheKey, { formatter, ctor });
        }
      }

      return formatter.format(num);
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
      const locale = getIntlLocale();
      const cacheKey = formatCacheKey(locale, resolved);
      const ctor = Intl.DateTimeFormat;
      const cached = cacheKey ? dateTimeFormatByKey.get(cacheKey) : undefined;
      let formatter = cached && cached.ctor === ctor ? cached.formatter : null;

      if (!formatter) {
        formatter = new ctor(locale, resolved);

        if (cacheKey) {
          dateTimeFormatByKey.set(cacheKey, { formatter, ctor });
        }
      }

      return formatter.format(date);
    }
  } catch (error: any) {
    // Intl 不可用时退回 ISO 片段
  }

  return date.toISOString();
}
