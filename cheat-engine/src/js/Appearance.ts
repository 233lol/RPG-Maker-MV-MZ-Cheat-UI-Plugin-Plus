// 外观设置：窗口不透明度、明暗主题和强调色。
//
// 与游戏数据无关，保存在 cheat-settings/appearance.json。主题应用由
// init/setup.js 里的根组件调用 applyAppearanceTheme(useTheme()) 完成，
// 这里只负责读写和广播变化。
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";

interface Appearance {
  opacity: number;
  theme: string;
  accent: string;
  gameFont: boolean;
  sidebarVisible: boolean;
  navCollapsed: boolean;
  fadeWhenIdle: boolean;
  themeStyle: "current" | "legacy";
}

const STORAGE_KEY = "data";
const MIN_OPACITY = 0.1;
const MAX_OPACITY = 1;
const DEFAULT_APPEARANCE: Appearance = {
  opacity: 0.9,
  theme: "dark",
  accent: "#2196f3",
  gameFont: false,
  sidebarVisible: true,
  navCollapsed: false,
  fadeWhenIdle: true,
  themeStyle: "current",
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

let storage: KeyValueStorage | null = null;
let cache: Appearance | null = null;

function getStorage(): KeyValueStorage {
  if (!storage) {
    storage = new KeyValueStorage(getCheatSettingsPath("appearance.json"));
  }

  return storage;
}

function normalizeOpacity(value: any, fallback: number): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.min(MAX_OPACITY, Math.max(MIN_OPACITY, number));
}

function normalizeAppearance(source: any): Appearance {
  const value =
    source && typeof source === "object" && !Array.isArray(source)
      ? source
      : {};

  return {
    opacity: normalizeOpacity(value.opacity, DEFAULT_APPEARANCE.opacity),
    theme: value.theme === "light" ? "light" : "dark",
    accent:
      typeof value.accent === "string" && HEX_COLOR.test(value.accent)
        ? value.accent.toLowerCase()
        : DEFAULT_APPEARANCE.accent,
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
  };
}

function readStoredAppearance(): Appearance {
  try {
    const raw = getStorage().getItem(STORAGE_KEY);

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

function hexToRgbTriplet(hex: string): string | null {
  const value = String(hex || "").replace("#", "");

  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    return null;
  }

  return [0, 2, 4]
    .map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16))
    .join(",");
}

function contrastTriplet(hex: string): string {
  const value = String(hex || "").replace("#", "");

  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    return "255,255,255";
  }

  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((offset) =>
    Number.parseInt(value.slice(offset, offset + 2), 16),
  );
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  return luminance > 0.6 ? "0,0,0" : "255,255,255";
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
    const onPrimary = contrastTriplet(accent);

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

    document.documentElement.style.setProperty(
      "--cheat-window-opacity",
      String(getAppearance().opacity),
    );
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

        Object.assign(
          palette.colors,
          appearance.themeStyle === "legacy"
            ? LEGACY_THEME_COLORS[name] || {}
            : CURRENT_THEME_COLORS[name] || {},
        );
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
    getStorage().setItem(STORAGE_KEY, JSON.stringify(next));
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

export { DEFAULT_APPEARANCE, MAX_OPACITY, MIN_OPACITY };
