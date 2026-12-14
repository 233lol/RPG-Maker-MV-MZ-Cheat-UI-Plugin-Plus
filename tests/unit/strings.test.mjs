import test from "node:test";
import assert from "node:assert/strict";

import {
  formatDateTime,
  formatNumber,
  getAvailableLocales,
  getIntlLocale,
  getLocale,
  hasTranslation,
  loadLocale,
  setLocale,
  subscribeLocaleChange,
  t,
} from "../../cheat-engine/www/cheat/js/strings.js";
import {
  detectLocale,
  loadSavedLocale,
} from "../../cheat-engine/www/cheat/js/LocaleService.js";
import zhCN from "../../cheat-engine/www/cheat/js/locales/zh-CN.js";
import en from "../../cheat-engine/www/cheat/js/locales/en.js";
import ja from "../../cheat-engine/www/cheat/js/locales/ja.js";
import ko from "../../cheat-engine/www/cheat/js/locales/ko.js";
import { effect } from "../../cheat-engine/www/cheat/libs/vue.js";

test("t：读取共享文案", () => {
  assert.equal(t("common.search"), "搜索...");
  assert.equal(t("common.perPage"), "每页");
  assert.equal(t("common.all"), "全部");
  assert.equal(t("common.reloadGameData"), "重新加载游戏数据");
});

test("t：缺失的 key 回显自身，方便发现拼写错误", () => {
  assert.equal(t("common.notExist"), "common.notExist");
  assert.equal(t("nope"), "nope");
});

test("t：支持 {name} 占位符", () => {
  assert.equal(
    t("common.reloadTarget", { target: "存档数据" }),
    "重新加载存档数据",
  );
  assert.equal(t("common.reloadTarget", {}), "重新加载{target}");
});

test("t：无占位符或没有参数时跳过正则替换", () => {
  assert.equal(t("common.search", { unused: "x" }), "搜索...");
  assert.equal(t("common.reloadTarget", null), "重新加载{target}");
});

test("导航文案完整且不重复", () => {
  const names = Object.values(zhCN.nav);

  assert.ok(names.length >= 15);
  assert.equal(new Set(names).size, names.length, "导航文案不应重复");
});

const PLURAL_FORMS = new Set(["zero", "one", "two", "few", "many", "other"]);

function isPluralEntry(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const keys = Object.keys(value);

  return keys.length > 0 && keys.every((key) => PLURAL_FORMS.has(key));
}

function collectKeys(value, prefix = "") {
  const keys = [];

  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (
      child &&
      typeof child === "object" &&
      !Array.isArray(child) &&
      !isPluralEntry(child)
    ) {
      keys.push(...collectKeys(child, path));
    } else {
      keys.push(path);
    }
  }

  return keys.sort();
}

test("各语言文案表的 key 与中文表一致", () => {
  const expected = collectKeys(zhCN);

  assert.deepEqual(collectKeys(en), expected);
  assert.deepEqual(collectKeys(ja), expected);
});

test("getLocale / getAvailableLocales：默认语言与支持列表", () => {
  assert.equal(getLocale(), "zh-CN");

  assert.deepEqual(
    getAvailableLocales().map((item) => item.value),
    ["zh-CN", "en", "ja", "ko"],
  );
  assert.deepEqual(
    getAvailableLocales().map((item) => item.title),
    ["简体中文", "English", "日本語", "한국어"],
  );
});

test("setLocale：切换后 t() 立即变化，并通知订阅者", async () => {
  const seen = [];
  const unsubscribe = subscribeLocaleChange((locale) => seen.push(locale));

  try {
    assert.equal(await setLocale("en"), true);
    assert.equal(getLocale(), "en");
    assert.equal(t("common.search"), "Search...");
    assert.equal(t("common.perPage"), "Per page");

    assert.equal(await setLocale("zh-CN"), true);
    assert.equal(t("common.search"), "搜索...");
    assert.deepEqual(seen, ["en", "zh-CN"]);

    assert.equal(await setLocale("not-a-locale"), false);
    assert.equal(getLocale(), "zh-CN");
  } finally {
    unsubscribe();
    await setLocale("zh-CN");
  }
});

test("loadLocale：按需加载、并发去重、不支持的语言", async () => {
  await assert.doesNotReject(() => loadLocale("zh-CN"));

  // 同一语言的并发请求共享同一个加载 Promise。
  const [first, second] = await Promise.all([
    loadLocale("ko"),
    loadLocale("ko"),
  ]);

  assert.equal(first, undefined);
  assert.equal(second, undefined);

  await assert.rejects(() => loadLocale("not-a-locale"), /不支持的语言/);
});

test("setLocale：并发切换只有最后一次生效", async () => {
  const originalLocale = getLocale();

  try {
    const [enChanged, jaChanged] = await Promise.all([
      setLocale("en"),
      setLocale("ja"),
    ]);

    assert.equal(enChanged, false, "过期请求不应生效");
    assert.equal(jaChanged, true);
    assert.equal(getLocale(), "ja");
  } finally {
    await setLocale(originalLocale);
  }
});

test("setLocale：读取 t() 的 Vue effect 会自动重新求值", async () => {
  const texts = [];
  const stop = effect(() => {
    texts.push(t("common.search"));
  });

  try {
    assert.deepEqual(texts, ["搜索..."]);

    assert.equal(await setLocale("en"), true);
    assert.deepEqual(texts, ["搜索...", "Search..."]);

    assert.equal(await setLocale("ja"), true);
    assert.deepEqual(texts, ["搜索...", "Search...", "検索..."]);
  } finally {
    await setLocale("zh-CN");
    stop();
  }
});

test("setLocale：同步 <html lang>，没有 document 时不报错", async () => {
  const originalDocument = globalThis.document;
  const documentElement = { lang: "" };

  globalThis.document = { documentElement };

  try {
    assert.equal(await setLocale("en"), true);
    assert.equal(documentElement.lang, "en");

    assert.equal(await setLocale("ja"), true);
    assert.equal(documentElement.lang, "ja");
  } finally {
    await setLocale("zh-CN");

    if (originalDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = originalDocument;
    }
  }

  assert.equal(documentElement.lang, "zh-CN");
});

test("LocaleService：没有窗口环境时回退到默认中文", () => {
  assert.equal(detectLocale(), "zh-CN");
  assert.equal(loadSavedLocale(), "zh-CN");
});

test("t：支持 {count} 复数条目", () => {
  assert.equal(t("saveBackup.snapshotCount", { count: 1 }), "快照 1 份");
  assert.equal(t("saveBackup.snapshotCount", { count: 3 }), "快照 3 份");
  assert.equal(t("time.minutesAgo", { count: 2 }), "2 分钟前");
  assert.equal(t("common.seconds", { count: 5 }), "5 秒");
});

test("formatNumber / formatDateTime：按当前语言输出", () => {
  assert.equal(formatNumber(1234567), "1,234,567");
});

test("formatNumber：options 无法序列化时不缓存，但仍正常格式化", () => {
  const options = {};

  options.self = options;

  assert.equal(formatNumber(1234, options), "1,234");
});

test("复数与格式化在 Intl 不可用 / 非有限值时的回退", () => {
  const originalPluralRules = Intl.PluralRules;
  const originalNumberFormat = Intl.NumberFormat;
  const originalDateTimeFormat = Intl.DateTimeFormat;

  try {
    Intl.PluralRules = class {
      constructor() {
        throw new Error("no plural rules");
      }
    };
    assert.equal(t("common.seconds", { count: 5 }), "5 秒");
    assert.equal(t("common.seconds", { count: 1 }), "1 秒");
    assert.equal(typeof t("time.minutesAgo", { count: Number.NaN }), "string");

    Intl.NumberFormat = class {
      constructor() {
        throw new Error("no number format");
      }
    };
    assert.equal(formatNumber(1234), "1234");

    Intl.DateTimeFormat = class {
      constructor() {
        throw new Error("no date format");
      }
    };
    assert.equal(formatDateTime(0), new Date(0).toISOString());
  } finally {
    Intl.PluralRules = originalPluralRules;
    Intl.NumberFormat = originalNumberFormat;
    Intl.DateTimeFormat = originalDateTimeFormat;
  }
});

test("formatNumber / formatDateTime 数值与日期", () => {
  assert.equal(formatNumber(1234567), "1,234,567");
  assert.equal(
    formatDateTime(new Date(2026, 0, 2, 3, 4, 5).getTime()),
    "2026/01/02 03:04:05",
  );
  assert.equal(formatNumber("abc"), "abc");
  assert.equal(formatDateTime("bad"), "");
});

test("英文文案不应残留中文标点或汉字", () => {
  const texts = [];

  const walk = (value, prefix) => {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;

      if (child && typeof child === "object") {
        walk(child, path);
        continue;
      }

      if (typeof child === "string") {
        texts.push([path, child]);
      }
    }
  };

  walk(en, "");

  for (const [key, text] of texts) {
    assert.doesNotMatch(text, /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/, key);
  }
});

test("所有文案都不为空，且占位符在其余三种语言里保持一致", () => {
  const PLURAL_FORMS = new Set(["zero", "one", "two", "few", "many", "other"]);

  const flatten = (value, prefix = "", result = {}) => {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      const isPlural =
        child &&
        typeof child === "object" &&
        !Array.isArray(child) &&
        Object.keys(child).every((form) => PLURAL_FORMS.has(form));

      if (child && typeof child === "object" && !isPlural) {
        flatten(child, path, result);
      } else {
        result[path] = child;
      }
    }

    return result;
  };

  const textOf = (entry) => {
    if (entry && typeof entry === "object") {
      return `${entry.one ?? ""} ${entry.other ?? ""}`;
    }

    return String(entry ?? "");
  };

  const placeholders = (entry) =>
    [...new Set(textOf(entry).match(/\{(\w+)\}/g) || [])].sort().join(",");

  const zhTexts = flatten(zhCN);
  const dictionaries = [
    ["英文", flatten(en)],
    ["日文", flatten(ja)],
    ["韩文", flatten(ko)],
  ];

  for (const [key, entry] of Object.entries(zhTexts)) {
    assert.notEqual(textOf(entry).trim(), "", key);

    for (const [name, texts] of dictionaries) {
      assert.equal(
        placeholders(texts[key]),
        placeholders(entry),
        `${name} ${key}`,
      );
    }
  }
});

test("hasTranslation / getIntlLocale：判断文案并映射 Intl 语言标签", async () => {
  assert.equal(hasTranslation("common.search"), true);
  assert.equal(hasTranslation("common.notExist"), false);
  assert.equal(hasTranslation("nope"), false);

  try {
    assert.equal(getIntlLocale(), "zh-CN");
    await setLocale("en");
    assert.equal(getIntlLocale(), "en-US");
    await setLocale("ja");
    assert.equal(getIntlLocale(), "ja-JP");
  } finally {
    await setLocale("zh-CN");
  }
});

test("subscribeLocaleChange：忽略非函数监听器，取消订阅后不再通知", async () => {
  assert.doesNotThrow(() => subscribeLocaleChange(null));

  const seen = [];
  const unsubscribe = subscribeLocaleChange((locale) => seen.push(locale));

  try {
    await setLocale("en");
    assert.deepEqual(seen, ["en"]);

    unsubscribe();
    await setLocale("zh-CN");
    assert.deepEqual(seen, ["en"]);
  } finally {
    unsubscribe();
    await setLocale("zh-CN");
  }
});

test("setLocale：异常监听器不影响其他监听器与语言切换", async () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  const seen = [];
  const unsubscribeBad = subscribeLocaleChange(() => {
    throw new Error("listener boom");
  });
  const unsubscribeGood = subscribeLocaleChange((locale) => seen.push(locale));

  try {
    assert.equal(await setLocale("en"), true);
    assert.deepEqual(seen, ["en"]);
    assert.equal(warnings.length, 1);
    assert.equal(getLocale(), "en");
  } finally {
    unsubscribeBad();
    unsubscribeGood();
    console.warn = originalWarn;
    await setLocale("zh-CN");
  }
});

test("formatNumber / formatDateTime：非有限值与 Date 实例", () => {
  assert.equal(formatNumber(Number.NaN), "NaN");
  assert.equal(formatNumber(Number.POSITIVE_INFINITY), "Infinity");
  assert.equal(formatNumber(undefined), "undefined");

  assert.equal(formatDateTime("bad"), "");
  assert.equal(formatDateTime(Number.NaN), "");
  assert.equal(
    formatDateTime(new Date(2026, 0, 2, 3, 4, 5).getTime(), {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }),
    "2026/01/02",
  );
});

test("setLocale：<html lang> 写入失败时静默忽略", async () => {
  const originalDocument = globalThis.document;
  const originalLocale = getLocale();

  try {
    globalThis.document = {
      documentElement: {
        set lang(_value) {
          throw new Error("locked");
        },
      },
    };

    await assert.doesNotReject(() => setLocale("en"));
  } finally {
    globalThis.document = originalDocument;

    if (getLocale() !== originalLocale) {
      await setLocale(originalLocale);
    }
  }
});
