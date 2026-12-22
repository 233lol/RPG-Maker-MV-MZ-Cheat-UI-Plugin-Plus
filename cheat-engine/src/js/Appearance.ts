// 外观设置：窗口不透明度、明暗主题和强调色。
//
// 与游戏数据无关，保存在 cheat-settings/appearance.json。主题应用由
// init/setup.js 里的根组件调用 applyAppearanceTheme(useTheme()) 完成，
// 这里只负责读写和广播变化。
import { getSettingsStorage } from "./SettingsStorage.js";

export interface Appearance {
  opacity: number;
  theme: string;
  accent: string;
  gameFont: boolean;
  sidebarVisible: boolean;
  navCollapsed: boolean;
  fadeWhenIdle: boolean;
  themeStyle: "current" | "legacy";
  uiScale: number;
  highContrast: boolean;
}

const STORAGE_KEY = "data";
const MIN_OPACITY = 0.1;
const MAX_OPACITY = 1;
const MIN_UI_SCALE = 0.85;
const MAX_UI_SCALE = 1.3;
const DEFAULT_APPEARANCE: Appearance = {
  opacity: 0.9,
  theme: "dark",
  accent: "#2196f3",
  gameFont: false,
  sidebarVisible: true,
  navCollapsed: false,
  fadeWhenIdle: true,
  themeStyle: "current",
  uiScale: 1,
  highContrast: false,
};

export const LEGACY_THEME_COLORS: Record<string, Record<string, string>> = {
  dark: {
    background: "#1e1e1e",
    surface: "#2d2d2d",
    "surface-bright": "#383838",
    "surface-variant": "#424242",
    "on-surface": "#e0e0e0",
    "on-surface-variant": "#bdbdbd",
  },
  light: {
    background: "#e0e0e0",
    surface: "#f5f5f5",
    "surface-bright": "#fafafa",
    "surface-variant": "#eeeeee",
    "on-surface": "#212121",
    "on-surface-variant": "#616161",
  },
};

export const CURRENT_THEME_COLORS: Record<string, Record<string, string>> = {
  dark: {
    background: "#0b1016",
    surface: "#131a23",
    "surface-bright": "#19222d",
    "surface-variant": "#1e2835",
    "on-surface": "#e6edf5",
    "on-surface-variant": "#94a3b8",
  },
  light: {
    background: "#eef2f7",
    surface: "#ffffff",
    "surface-bright": "#f7f9fc",
    "surface-variant": "#e8eef5",
    "on-surface": "#1c2633",
    "on-surface-variant": "#5a6675",
  },
};

// 高对比度配色：纯黑 / 纯白表面配高对比文字，主要给弱视 / 低亮度屏幕使用。
export const HIGH_CONTRAST_THEME_COLORS: Record<
  string,
  Record<string, string>
> = {
  dark: {
    background: "#000000",
    surface: "#0a0a0a",
    "surface-bright": "#171717",
    "surface-variant": "#242424",
    "on-surface": "#ffffff",
    "on-surface-variant": "#e6e6e6",
  },
  light: {
    background: "#ffffff",
    surface: "#ffffff",
    "surface-bright": "#ffffff",
    "surface-variant": "#f1f1f1",
    "on-surface": "#000000",
    "on-surface-variant": "#1c1c1c",
  },
};

export const ACCENT_COLORS = [
  "#2196f3",
  "#4caf50",
  "#9c27b0",
  "#f44336",
  "#009688",
  "#ff9800",
];

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const listeners = new Set<(appearance: Appearance) => void>();

let cache: Appearance | null = null;

function normalizeOpacity(value: any, fallback: number): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.min(MAX_OPACITY, Math.max(MIN_OPACITY, number));
}

function normalizeUiScale(value: any, fallback: number): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  const clamped = Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, number));

  return Math.round(clamped * 20) / 20;
}

export function normalizeAccentColor(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  return HEX_COLOR.test(trimmed) ? trimmed.toLowerCase() : null;
}

function normalizeAppearance(source: any): Appearance {
  const value =
    source && typeof source === "object" && !Array.isArray(source)
      ? source
      : {};

  return {
    opacity: normalizeOpacity(value.opacity, DEFAULT_APPEARANCE.opacity),
    theme: value.theme === "light" ? "light" : "dark",
    accent: normalizeAccentColor(value.accent) || DEFAULT_APPEARANCE.accent,
    gameFont:
      typeof value.gameFont === "boolean"
        ? value.gameFont
        : DEFAULT_APPEARANCE.gameFont,
    sidebarVisible:
      typeof value.sidebarVisible === "boolean"
        ? value.sidebarVisible
        : DEFAULT_APPEARANCE.sidebarVisible,
    navCollapsed:
      typeof value.navCollapsed === "boolean"
        ? value.navCollapsed
        : DEFAULT_APPEARANCE.navCollapsed,
    fadeWhenIdle:
      typeof value.fadeWhenIdle === "boolean"
        ? value.fadeWhenIdle
        : DEFAULT_APPEARANCE.fadeWhenIdle,
    themeStyle: value.themeStyle === "legacy" ? "legacy" : "current",
    uiScale: normalizeUiScale(value.uiScale, DEFAULT_APPEARANCE.uiScale),
    highContrast:
      typeof value.highContrast === "boolean"
        ? value.highContrast
        : DEFAULT_APPEARANCE.highContrast,
  };
}

function readStoredAppearance(): Appearance {
  try {
    const raw = getSettingsStorage("appearance.json").getItem(STORAGE_KEY);

    if (!raw) {
      return { ...DEFAULT_APPEARANCE };
    }

    return normalizeAppearance(JSON.parse(raw));
  } catch (error: any) {
    console.warn("[cheat plugin] 读取外观设置失败，使用默认值", error);
    return { ...DEFAULT_APPEARANCE };
  }
}

export function getAppearance(): Appearance {
  if (!cache) {
    cache = readStoredAppearance();
  }

  return { ...cache };
}

export function subscribeAppearance(
  listener: (appearance: Appearance) => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const value = String(hex || "")
    .trim()
    .replace(/^#/, "");

  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    return null;
  }

  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function hexToRgbTriplet(hex: string): string | null {
  const rgb = parseHexRgb(hex);

  return rgb ? rgb.join(",") : null;
}

// WCAG 2.x 相对亮度：先把 sRGB 分量线性化，再按人眼敏感度加权。
function relativeLuminance(hex: string): number | null {
  const rgb = parseHexRgb(hex);

  if (!rgb) {
    return null;
  }

  const [r, g, b] = rgb.map((value) => {
    const channel = value / 255;

    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  }) as [number, number, number];

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG 对比度（1 ~ 21）。任一颜色不是 6 位 HEX 时返回最低对比度 1，
 * 让调用方 / 测试不会把它误当成达标颜色。
 */
export function getContrastRatio(
  foreground: string,
  background: string,
): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);

  if (first === null || second === null) {
    return 1;
  }

  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * 在纯黑与纯白中选择和背景对比度更高的文字颜色，返回 CSS 变量需要的
 * "r,g,b" 三元组。旧实现用未线性化的灰度阈值 0.6，会给绿色 / 红色 / 青色
 * 强调色配白字，12px 小字对比度低于 WCAG AA 的 4.5:1。
 */
export function pickContrastTextTriplet(hex: string): "0,0,0" | "255,255,255" {
  const black = getContrastRatio("#000000", hex);
  const white = getContrastRatio("#ffffff", hex);

  if (black <= 1 && white <= 1) {
    return "255,255,255";
  }

  return black >= white ? "0,0,0" : "255,255,255";
}

/**
 * 把强调色写成 .v-application 上的 CSS 变量。
 * Vuetify 预生成的主题样式表不会因为直接改 themes.colors 而更新，内联变量
 * 优先级更高，切换明暗主题时也会继续生效。
 */
function applyAccentToDom(accent: string): void {
  const primary = hexToRgbTriplet(accent);

  if (!primary) {
    return;
  }

  try {
    if (typeof document === "undefined" || !document) {
      return;
    }

    const elements = document.querySelectorAll(".v-application");
    const onPrimary = pickContrastTextTriplet(accent);

    for (const element of elements) {
      if (!element) {
        continue;
      }

      const styled = element as HTMLElement;

      if (!styled.style) {
        continue;
      }

      styled.style.setProperty("--v-theme-primary", primary);
      styled.style.setProperty("--v-theme-secondary", primary);
      styled.style.setProperty("--v-theme-on-primary", onPrimary);
      styled.style.setProperty("--v-theme-on-secondary", onPrimary);
    }
  } catch (error: any) {
    // 非浏览器环境忽略
  }
}

/**
 * 读取游戏当前字体，写入 --cheat-game-font。游戏字体可能由插件通过
 * FontManager / @font-face 注册，因此同时复制这些规则到作弊界面。
 */
export function applyGameFontToDom(): void {
  if (
    typeof document === "undefined" ||
    !document ||
    !document.documentElement
  ) {
    return;
  }

  const root = document.documentElement;
  const styleId = "cheat-game-fonts";

  if (!getAppearance().gameFont) {
    root.style.removeProperty("--cheat-game-font");
    document.getElementById(styleId)?.remove();
    return;
  }

  let family = "GameFont";

  try {
    if (typeof $gameSystem !== "undefined" && $gameSystem) {
      if (typeof $gameSystem.mainFontFace === "function") {
        family = $gameSystem.mainFontFace();
      }
    }

    const windowBase =
      typeof window !== "undefined" ? (window as any).Window_Base : null;

    if (
      family === "GameFont" &&
      windowBase &&
      windowBase.prototype &&
      typeof windowBase.prototype.standardFontFace === "function"
    ) {
      family = windowBase.prototype.standardFontFace.call({});
    }
  } catch (error: any) {
    // 游戏尚未初始化时保留默认字体
  }

  root.style.setProperty(
    "--cheat-game-font",
    `${String(family || "GameFont")}, "Trebuchet MS", sans-serif`,
  );

  copyGameFontFaces(styleId);
}

function copyGameFontFaces(styleId: string): void {
  if (document.getElementById(styleId)) {
    return;
  }

  const rules: string[] = [];
  const source = typeof window !== "undefined" ? (window as any) : null;

  try {
    const sheets = Array.from(document.styleSheets || []);

    for (const sheet of sheets) {
      const sheetRules = Array.from(sheet.cssRules || []);

      for (const rule of sheetRules) {
        if (rule.type !== 5 || rules.length >= 32) {
          continue;
        }

        rules.push(rule.cssText);
      }
    }
  } catch (error: any) {
    // 跨域样式表无法读取，忽略
  }

  try {
    const urls = source?.FontManager?._urls;

    for (const name of Object.keys(urls || {})) {
      if (!/^[\w -]+$/.test(name)) {
        continue;
      }

      rules.push(
        `@font-face{font-family:"${name}";src:url("${
          new URL(String(urls[name]), source.location?.href || document.baseURI)
            .href
        }");}`,
      );
    }
  } catch (error: any) {
    // FontManager 不可用时忽略
  }

  if (rules.length === 0) {
    return;
  }

  try {
    const style = document.createElement("style");

    style.id = styleId;
    style.textContent = rules.join("\n");
    document.head?.appendChild(style);
  } catch (error: any) {
    // 非浏览器环境忽略
  }
}

export function applyAppearanceToDom(): void {
  try {
    if (
      typeof document === "undefined" ||
      !document ||
      !document.documentElement
    ) {
      return;
    }

    const appearance = getAppearance();
    const style = document.documentElement.style;

    style.setProperty("--cheat-window-opacity", String(appearance.opacity));
    style.setProperty("--cheat-ui-scale", String(appearance.uiScale));

    const highContrastLine =
      appearance.theme === "light"
        ? "rgba(0, 0, 0, 0.62)"
        : "rgba(255, 255, 255, 0.72)";
    const highContrastText =
      appearance.theme === "light"
        ? "rgba(0, 0, 0, 0.92)"
        : "rgba(255, 255, 255, 0.92)";
    const highContrastTextMuted =
      appearance.theme === "light"
        ? "rgba(0, 0, 0, 0.8)"
        : "rgba(255, 255, 255, 0.8)";
    const tokenOverrides: Record<string, string> = appearance.highContrast
      ? {
          "--cheat-border": highContrastLine,
          "--cheat-border-strong": highContrastLine,
          "--cheat-divider": highContrastLine,
          "--cheat-divider-strong": highContrastLine,
          "--cheat-text-secondary": highContrastText,
          "--cheat-text-tertiary": highContrastTextMuted,
        }
      : {};

    for (const [name, value] of Object.entries(tokenOverrides)) {
      style.setProperty(name, value);
    }

    if (
      !appearance.highContrast &&
      typeof style.removeProperty === "function"
    ) {
      for (const name of [
        "--cheat-border",
        "--cheat-border-strong",
        "--cheat-divider",
        "--cheat-divider-strong",
        "--cheat-text-secondary",
        "--cheat-text-tertiary",
      ]) {
        style.removeProperty(name);
      }
    }

    applyGameFontToDom();
  } catch (error: any) {
    // 非浏览器环境忽略
  }
}

export function applyAppearanceTheme(theme: any): void {
  if (!theme) {
    return;
  }

  const appearance = getAppearance();

  try {
    if (theme.global && theme.global.name) {
      theme.global.name.value = appearance.theme;
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 切换界面主题失败", error);
  }

  try {
    if (theme.themes && typeof theme.themes === "object") {
      for (const name of Object.keys(theme.themes)) {
        const palette = theme.themes[name];

        if (!palette || !palette.colors) {
          continue;
        }

        const paletteColors = appearance.highContrast
          ? HIGH_CONTRAST_THEME_COLORS[name] || {}
          : appearance.themeStyle === "legacy"
            ? LEGACY_THEME_COLORS[name] || {}
            : CURRENT_THEME_COLORS[name] || {};

        Object.assign(palette.colors, paletteColors);
        palette.colors.primary = appearance.accent;
        palette.colors.secondary = appearance.accent;
      }
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 应用强调色失败", error);
  }

  applyAccentToDom(appearance.accent);
}

export function setAppearance(patch: Partial<Appearance> = {}): Appearance {
  const current = getAppearance();
  const next = normalizeAppearance({ ...current, ...patch });
  cache = next;

  try {
    getSettingsStorage("appearance.json").setItem(
      STORAGE_KEY,
      JSON.stringify(next),
    );
  } catch (error: any) {
    console.warn("[cheat plugin] 保存外观设置失败", error);
  }

  applyAppearanceToDom();

  for (const listener of listeners) {
    try {
      listener(next);
    } catch (error: any) {
      console.warn("[cheat plugin] 外观设置监听器执行失败", error);
    }
  }

  return next;
}

export function resetAppearance(): Appearance {
  return setAppearance(DEFAULT_APPEARANCE);
}

export {
  DEFAULT_APPEARANCE,
  MAX_OPACITY,
  MAX_UI_SCALE,
  MIN_OPACITY,
  MIN_UI_SCALE,
};
