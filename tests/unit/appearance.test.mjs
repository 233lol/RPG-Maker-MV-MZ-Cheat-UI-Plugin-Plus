import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  ACCENT_COLORS,
  DEFAULT_APPEARANCE,
  MAX_OPACITY,
  MIN_OPACITY,
  applyAppearanceTheme,
  applyGameFontToDom,
  getAppearance,
  getContrastRatio,
  pickContrastTextTriplet,
  resetAppearance,
  setAppearance,
  subscribeAppearance,
} from "../../cheat-engine/www/cheat/js/Appearance.js";
import AppearancePanel from "../../cheat-engine/www/cheat/panels/AppearancePanel.js";

function reset() {
  resetAppearance();
  delete globalThis.document;
}

beforeEach(reset);
afterEach(reset);

test("默认外观：90% 不透明度、深色主题、蓝色强调色", () => {
  assert.deepEqual(getAppearance(), DEFAULT_APPEARANCE);
  assert.equal(DEFAULT_APPEARANCE.opacity, 0.9);
  assert.equal(DEFAULT_APPEARANCE.theme, "dark");
});

test("setAppearance：收敛不透明度 / 主题 / 强调色 / 缩放 / 高对比度并广播", () => {
  const seen = [];
  const unsubscribe = subscribeAppearance((value) => seen.push(value));

  try {
    const result = setAppearance({ opacity: 0.5 });
    assert.equal(result.opacity, 0.5);

    setAppearance({ opacity: 99 });
    assert.equal(getAppearance().opacity, MAX_OPACITY);

    setAppearance({ opacity: -1 });
    assert.equal(getAppearance().opacity, MIN_OPACITY);

    setAppearance({ opacity: "bad" });
    assert.equal(getAppearance().opacity, DEFAULT_APPEARANCE.opacity);

    setAppearance({ theme: "light" });
    assert.equal(getAppearance().theme, "light");
    setAppearance({ theme: "purple" });
    assert.equal(getAppearance().theme, "dark");

    setAppearance({ accent: "#ABCDEF" });
    assert.equal(getAppearance().accent, "#abcdef");
    setAppearance({ accent: "red" });
    assert.equal(getAppearance().accent, DEFAULT_APPEARANCE.accent);

    setAppearance({ themeStyle: "legacy" });
    assert.equal(getAppearance().themeStyle, "legacy");
    setAppearance({ themeStyle: "bad" });
    assert.equal(getAppearance().themeStyle, "current");

    setAppearance({ uiScale: 1.2 });
    assert.equal(getAppearance().uiScale, 1.2);
    setAppearance({ uiScale: 9 });
    assert.equal(getAppearance().uiScale, 1.3);
    setAppearance({ uiScale: 0.1 });
    assert.equal(getAppearance().uiScale, 0.85);
    setAppearance({ uiScale: "bad" });
    assert.equal(getAppearance().uiScale, 1);
    setAppearance({ highContrast: true });
    assert.equal(getAppearance().highContrast, true);
    setAppearance({ highContrast: "yes" });
    assert.equal(getAppearance().highContrast, false);

    assert.ok(seen.length >= 12);
  } finally {
    unsubscribe();
  }
});

test("applyAppearanceToDom：写入不透明度 / 缩放 / 高对比度变量", () => {
  const properties = [];
  const removed = [];

  globalThis.document = {
    documentElement: {
      style: {
        setProperty(name, value) {
          properties.push([name, value]);
        },
        removeProperty(name) {
          removed.push(name);
        },
      },
    },
  };

  setAppearance({ opacity: 0.35, uiScale: 1.15 });

  assert.deepEqual(
    properties.find((entry) => entry[0] === "--cheat-window-opacity"),
    ["--cheat-window-opacity", "0.35"],
  );
  assert.deepEqual(
    properties.find((entry) => entry[0] === "--cheat-ui-scale"),
    ["--cheat-ui-scale", "1.15"],
  );

  setAppearance({ highContrast: true, theme: "light" });
  assert.deepEqual(
    properties.find((entry) => entry[0] === "--cheat-border-strong"),
    ["--cheat-border-strong", "rgba(0, 0, 0, 0.62)"],
  );
  assert.deepEqual(
    properties.find((entry) => entry[0] === "--cheat-text-secondary"),
    ["--cheat-text-secondary", "rgba(0, 0, 0, 0.92)"],
  );

  setAppearance({ highContrast: false });
  assert.ok(removed.includes("--cheat-border"));
});

test("applyAppearanceTheme：切换主题并更新 primary / secondary", () => {
  setAppearance({ theme: "light", accent: "#4caf50" });

  const theme = {
    global: { name: { value: "dark" } },
    themes: {
      dark: { colors: { primary: "#2196f3", secondary: "#2196f3" } },
      light: { colors: { primary: "#2196f3", secondary: "#2196f3" } },
    },
  };

  applyAppearanceTheme(theme);

  assert.equal(theme.global.name.value, "light");
  assert.equal(theme.themes.dark.colors.primary, "#4caf50");
  assert.equal(theme.themes.light.colors.secondary, "#4caf50");

  // 缺少部分结构时安全返回
  assert.doesNotThrow(() => applyAppearanceTheme(null));
  assert.doesNotThrow(() =>
    applyAppearanceTheme({ global: {}, themes: { light: {} } }),
  );
});

test("强调色文字使用 WCAG 对比度更高的黑 / 白，全部色板达到 4.5:1", () => {
  for (const accent of ACCENT_COLORS) {
    const triplet = pickContrastTextTriplet(accent);
    const text = triplet === "0,0,0" ? "#000000" : "#ffffff";
    const ratio = getContrastRatio(text, accent);

    assert.ok(
      ratio >= 4.5,
      `${accent} 搭配 ${text} 的对比度只有 ${ratio.toFixed(2)}:1`,
    );
  }

  // 旧实现用灰度阈值 0.6，会给这些亮色强调色配白字，对比度不足 4.5:1。
  assert.equal(pickContrastTextTriplet("#4caf50"), "0,0,0");
  assert.equal(pickContrastTextTriplet("#2196f3"), "0,0,0");
  assert.equal(pickContrastTextTriplet("#f44336"), "0,0,0");
  assert.equal(pickContrastTextTriplet("#009688"), "0,0,0");
  assert.equal(pickContrastTextTriplet("#9c27b0"), "255,255,255");
  assert.equal(pickContrastTextTriplet("#ff9800"), "0,0,0");

  const whiteOnBlue = getContrastRatio("#ffffff", "#2196f3");
  const blackOnBlue = getContrastRatio("#000000", "#2196f3");
  assert.ok(blackOnBlue > whiteOnBlue);
  assert.equal(Math.round(getContrastRatio("#000000", "#ffffff")), 21);
  assert.equal(getContrastRatio("not-a-color", "#ffffff"), 1);
  assert.equal(pickContrastTextTriplet("not-a-color"), "255,255,255");
});

test("applyAccentToDom：亮色强调色写入黑色 on-primary", () => {
  const styled = [];
  globalThis.document = {
    documentElement: {
      style: { setProperty() {}, removeProperty() {} },
    },
    querySelectorAll: () => [
      { style: { setProperty: (...args) => styled.push(args) } },
    ],
    getElementById: () => null,
    styleSheets: [],
    baseURI: "file:///game/",
  };

  setAppearance({ accent: "#4caf50" });
  applyAppearanceTheme({
    global: { name: { value: "dark" } },
    themes: { dark: { colors: {} } },
  });

  assert.deepEqual(
    styled.find((entry) => entry[0] === "--v-theme-on-primary"),
    ["--v-theme-on-primary", "0,0,0"],
  );
  assert.deepEqual(
    styled.find((entry) => entry[0] === "--v-theme-on-secondary"),
    ["--v-theme-on-secondary", "0,0,0"],
  );

  delete globalThis.document;
});

test("resetAppearance：恢复默认并忽略异常监听器", () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  const unsubscribeBad = subscribeAppearance(() => {
    throw new Error("boom");
  });

  try {
    setAppearance({ opacity: 0.2, theme: "light", accent: "#f44336" });
    assert.notDeepEqual(getAppearance(), DEFAULT_APPEARANCE);

    resetAppearance();
    assert.deepEqual(getAppearance(), DEFAULT_APPEARANCE);
    assert.ok(warnings.length >= 1);
  } finally {
    unsubscribeBad();
    console.warn = originalWarn;
  }
});

test("setAppearance：非法字体 / 侧栏 / 主题样式回退默认值", () => {
  setAppearance({
    gameFont: "yes",
    sidebarVisible: "no",
    fadeWhenIdle: "no",
    themeStyle: "unknown",
    opacity: Number.NaN,
  });

  assert.equal(getAppearance().gameFont, DEFAULT_APPEARANCE.gameFont);
  assert.equal(
    getAppearance().sidebarVisible,
    DEFAULT_APPEARANCE.sidebarVisible,
  );
  assert.equal(getAppearance().fadeWhenIdle, DEFAULT_APPEARANCE.fadeWhenIdle);
  assert.equal(getAppearance().themeStyle, "current");
  assert.equal(getAppearance().opacity, DEFAULT_APPEARANCE.opacity);

  assert.doesNotThrow(() => subscribeAppearance(null));
});

test("applyAppearanceTheme：缺少 colors / 未知主题名时安全返回", () => {
  setAppearance({ themeStyle: "legacy" });

  assert.doesNotThrow(() =>
    applyAppearanceTheme({
      global: { name: { value: "dark" } },
      themes: {
        dark: {},
        light: { colors: {} },
        custom: { colors: { background: "#123456" } },
      },
    }),
  );
});

test("applyAppearanceTheme：主题访问抛错时记录警告并继续应用强调色", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  const styled = [];
  globalThis.document = {
    documentElement: {
      style: {
        setProperty() {},
        removeProperty() {},
      },
    },
    querySelectorAll(selector) {
      assert.equal(selector, ".v-application");
      return [
        null,
        {},
        { style: { setProperty: (...args) => styled.push(args) } },
      ];
    },
    getElementById: () => null,
    styleSheets: [],
    baseURI: "file:///game/",
  };

  try {
    setAppearance({ accent: "#000000" });

    assert.doesNotThrow(() =>
      applyAppearanceTheme({
        get global() {
          throw new Error("global boom");
        },
        get themes() {
          throw new Error("themes boom");
        },
      }),
    );

    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("切换界面主题失败")),
    );
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("应用强调色失败")),
    );
    assert.deepEqual(
      styled.find((entry) => entry[0] === "--v-theme-primary"),
      ["--v-theme-primary", "0,0,0"],
    );
    assert.deepEqual(
      styled.find((entry) => entry[0] === "--v-theme-on-primary"),
      ["--v-theme-on-primary", "255,255,255"],
    );
  } finally {
    console.warn = originalWarn;
    delete globalThis.document;
  }
});

test("外观写入失败 / 缺少 document / 字体复制边界都安全返回", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  try {
    delete globalThis.document;
    setAppearance({ gameFont: true });
    assert.doesNotThrow(() => applyGameFontToDom());

    globalThis.window = {};
    globalThis.localStorage = {
      getItem() {
        return null;
      },
      setItem() {
        throw new Error("write failed");
      },
    };

    setAppearance({ opacity: 0.5 });
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("保存外观设置失败")),
    );

    globalThis.document = {
      documentElement: {
        style: {
          setProperty() {},
          removeProperty() {},
        },
      },
      querySelectorAll() {
        throw new Error("dom query failed");
      },
      getElementById: () => null,
      styleSheets: [],
      baseURI: "file:///game/",
    };
    globalThis.window = {};

    assert.doesNotThrow(() =>
      applyAppearanceTheme({
        global: { name: { value: "dark" } },
        themes: { dark: { colors: {} } },
      }),
    );
    assert.doesNotThrow(() => applyGameFontToDom());

    // 字体规则存在但插入 style 失败
    globalThis.document = {
      documentElement: {
        style: {
          setProperty() {},
          removeProperty() {},
        },
      },
      querySelectorAll: () => [],
      getElementById: () => null,
      styleSheets: [
        { cssRules: [{ type: 3, cssText: "@charset" }] },
        { cssRules: [{ type: 5, cssText: "@font-face{}" }] },
      ],
      createElement: () => ({ id: "", textContent: "" }),
      head: {
        appendChild() {
          throw new Error("append failed");
        },
      },
      baseURI: "file:///game/",
    };

    assert.doesNotThrow(() => applyGameFontToDom());
  } finally {
    console.warn = originalWarn;
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.localStorage;
  }
});

test("applyGameFontToDom：读取游戏字体并在关闭时清理", () => {
  const properties = [];
  const removed = [];
  const fontStyle = { id: "", textContent: "" };
  const documentMock = {
    documentElement: {
      style: {
        setProperty(name, value) {
          properties.push([name, value]);
        },
        removeProperty(name) {
          removed.push(name);
        },
      },
    },
    styleSheets: [],
    getElementById: () => null,
    createElement: () => fontStyle,
    head: { appendChild() {} },
    baseURI: "file:///game/",
  };
  globalThis.document = documentMock;
  globalThis.$gameSystem = { mainFontFace: () => "GameFont" };
  globalThis.window = {
    FontManager: { _urls: { GameFont: "fonts/GameFont.woff" } },
    location: { href: "file:///game/" },
  };

  try {
    setAppearance({ gameFont: true });
    applyGameFontToDom();

    assert.equal(properties.at(-1)[0], "--cheat-game-font");
    assert.match(String(properties.at(-1)[1]), /GameFont/);
    assert.equal(fontStyle.id, "cheat-game-fonts");
    assert.match(fontStyle.textContent, /@font-face/);

    setAppearance({ gameFont: false });
    applyGameFontToDom();
    assert.equal(removed.at(-1), "--cheat-game-font");
  } finally {
    delete globalThis.$gameSystem;
    delete globalThis.window;
  }
});

test("applyGameFontToDom：Window_Base 回退、字体规则复制与异常样式表", () => {
  const properties = [];
  const removed = [];
  const appended = [];
  const style = {
    id: "",
    textContent: "",
    removed: 0,
    remove() {
      this.removed += 1;
    },
  };

  globalThis.document = {
    documentElement: {
      style: {
        setProperty(name, value) {
          properties.push([name, value]);
        },
        removeProperty(name) {
          removed.push(name);
        },
      },
    },
    styleSheets: [
      {
        cssRules: [{ type: 5, cssText: "@font-face{font-family:GameFont;}" }],
      },
      {
        get cssRules() {
          throw new Error("cross-origin");
        },
      },
    ],
    getElementById: (id) =>
      appended.length > 0 && appended[0].id === id ? appended[0] : null,
    createElement: () => style,
    head: {
      appendChild(node) {
        appended.push(node);
      },
    },
    baseURI: "file:///game/",
  };
  globalThis.window = {
    Window_Base: {
      prototype: {
        standardFontFace: () => "GameFont2",
      },
    },
    FontManager: {
      _urls: { "bad name!": "x.woff", GoodFont: "fonts/GoodFont.woff" },
    },
    location: { href: "file:///game/" },
  };
  delete globalThis.$gameSystem;

  try {
    setAppearance({ gameFont: true });
    applyGameFontToDom();

    assert.match(String(properties.at(-1)[1]), /GameFont2/);
    assert.equal(appended.length, 1);
    assert.match(style.textContent, /font-face/);
    assert.match(style.textContent, /GoodFont/);

    // 已经复制过时不重复插入
    applyGameFontToDom();
    assert.equal(appended.length, 1);

    setAppearance({ gameFont: false });
    applyGameFontToDom();
    assert.equal(removed.at(-1), "--cheat-game-font");
  } finally {
    delete globalThis.window;
  }
});

test("AppearancePanel：透明度 / 强调色 / 重置 / 无 DOM 时安全返回", () => {
  const panel = {
    ...AppearancePanel.methods,
    ...AppearancePanel.data.call({}),
  };

  assert.doesNotThrow(() => panel.onOpacityInput(50));
  panel.onOpacityEnd(50);
  assert.equal(getAppearance().opacity, 0.5);

  panel.setAccent("#4caf50");
  assert.equal(getAppearance().accent, "#4caf50");

  panel.reset();
  assert.equal(getAppearance().opacity, DEFAULT_APPEARANCE.opacity);
  assert.equal(getAppearance().accent, DEFAULT_APPEARANCE.accent);

  panel.onFadeChange(false);
  assert.equal(getAppearance().fadeWhenIdle, false);
  panel.onFadeChange(true);
  assert.equal(getAppearance().fadeWhenIdle, true);

  assert.doesNotThrow(() => panel.syncSize());
  assert.doesNotThrow(() => panel.applySize());

  const properties = [];
  globalThis.document = {
    documentElement: {
      style: {
        setProperty(name, value) {
          properties.push([name, value]);
        },
      },
    },
    querySelector: () => ({
      getBoundingClientRect: () => ({ width: 0, height: 0 }),
    }),
  };

  try {
    panel.onOpacityInput(50);
    assert.deepEqual(properties.at(-1), ["--cheat-window-opacity", "0.5"]);
    panel.syncSize();
  } finally {
    delete globalThis.document;
  }
});

test("applyAppearanceTheme：高对比度配色优先于主题样式", () => {
  const theme = {
    global: { name: { value: "dark" } },
    themes: {
      dark: { colors: {} },
      light: { colors: {} },
    },
  };

  setAppearance({ highContrast: true, themeStyle: "legacy" });
  applyAppearanceTheme(theme);
  assert.equal(theme.themes.dark.colors.background, "#000000");
  assert.equal(theme.themes.light.colors.background, "#ffffff");

  setAppearance({ highContrast: false });
  applyAppearanceTheme(theme);
  assert.equal(theme.themes.dark.colors.background, "#1e1e1e");
});

test("AppearancePanel：界面缩放 / 高对比度 / 自定义强调色 / 分组重置", () => {
  const panel = {
    ...AppearancePanel.methods,
    ...AppearancePanel.data.call({}),
  };

  panel.onScaleEnd(125);
  assert.equal(getAppearance().uiScale, 1.25);
  panel.onHighContrastChange(true);
  assert.equal(getAppearance().highContrast, true);

  assert.equal(panel.setAccent("#AbCdEf"), true);
  assert.equal(getAppearance().accent, "#abcdef");
  panel.customAccent = "not-a-color";
  panel.applyCustomAccent();
  assert.equal(getAppearance().accent, "#abcdef");
  assert.equal(panel.customAccent, "#abcdef");

  panel.onNativeColorChange({ target: { value: "#123456" } });
  assert.equal(getAppearance().accent, "#123456");

  panel.resetSection("accent");
  assert.equal(getAppearance().accent, DEFAULT_APPEARANCE.accent);
  panel.resetSection("scale");
  assert.equal(getAppearance().uiScale, DEFAULT_APPEARANCE.uiScale);
  panel.resetSection("display");
  assert.equal(getAppearance().highContrast, false);
  panel.onOpacityEnd(40);
  panel.resetSection("opacity");
  assert.equal(getAppearance().opacity, DEFAULT_APPEARANCE.opacity);
  assert.doesNotThrow(() => panel.resetSection("unknown"));

  const properties = [];
  globalThis.document = {
    documentElement: {
      style: {
        setProperty(name, value) {
          properties.push([name, value]);
        },
      },
    },
  };

  try {
    panel.onScaleInput(110);
    assert.deepEqual(properties.at(-1), ["--cheat-ui-scale", "1.1"]);
  } finally {
    delete globalThis.document;
  }
});

test("applyAppearanceTheme：Legacy 配色可切换并恢复", () => {
  const theme = {
    global: { name: { value: "dark" } },
    themes: {
      dark: {
        colors: {
          background: "#0b1016",
          surface: "#131a23",
          primary: "#2196f3",
          secondary: "#2196f3",
        },
      },
      light: {
        colors: {
          background: "#eef2f7",
          surface: "#ffffff",
          primary: "#2196f3",
          secondary: "#2196f3",
        },
      },
    },
  };

  setAppearance({ themeStyle: "legacy" });
  applyAppearanceTheme(theme);
  assert.equal(theme.themes.dark.colors.background, "#1e1e1e");
  assert.equal(theme.themes.light.colors.background, "#e0e0e0");

  setAppearance({ themeStyle: "current" });
  applyAppearanceTheme(theme);
  assert.equal(theme.themes.dark.colors.background, "#0b1016");
  assert.equal(theme.themes.light.colors.background, "#eef2f7");
});

test("AppearancePanel：游戏字体 / 侧栏 / 窗口尺寸", () => {
  const panel = {
    ...AppearancePanel.methods,
    ...AppearancePanel.data.call({}),
  };
  const events = [];

  globalThis.document = {
    querySelector: () => ({
      getBoundingClientRect: () => ({ width: 800.4, height: 600.6 }),
    }),
  };
  globalThis.window = {
    dispatchEvent(event) {
      events.push(event);
    },
  };
  globalThis.CustomEvent = class {
    constructor(type, init) {
      this.type = type;
      this.detail = init && init.detail;
    }
  };

  try {
    panel.onGameFontChange(true);
    assert.equal(getAppearance().gameFont, true);

    panel.onSidebarChange(false);
    assert.equal(getAppearance().sidebarVisible, false);

    panel.syncSize();
    assert.equal(panel.windowWidth, 800);
    assert.equal(panel.windowHeight, 601);

    panel.windowWidth = 0;
    panel.windowHeight = 0;
    panel.applySize();
    assert.equal(panel.windowWidth, 480);
    assert.equal(panel.windowHeight, 320);
    assert.deepEqual(events.at(-1).detail, { width: 480, height: 320 });

    panel.syncFromAppearance();
    assert.equal(panel.gameFont, true);
    assert.equal(panel.sidebarVisible, false);
  } finally {
    delete globalThis.CustomEvent;
    delete globalThis.window;
  }
});

test("AppearancePanel.onLocaleChange：空值 / 相同语言直接返回", () => {
  const panel = {
    ...AppearancePanel.methods,
    ...AppearancePanel.data.call({}),
  };

  assert.doesNotThrow(() => panel.onLocaleChange(""));
  assert.doesNotThrow(() => panel.onLocaleChange(null));
});

test("AppearancePanel.localeTitle：找不到选项时回退到语言代码", () => {
  const makePanel = (overrides) => ({
    ...AppearancePanel.methods,
    ...AppearancePanel.data.call({}),
    ...overrides,
  });

  const panel = makePanel({
    locale: "xx-YY",
    localeOptions: [{ title: "English", value: "en" }],
  });

  assert.equal(AppearancePanel.computed.localeTitle.call(panel), "xx-YY");

  panel.locale = "en";
  assert.equal(AppearancePanel.computed.localeTitle.call(panel), "English");
});
