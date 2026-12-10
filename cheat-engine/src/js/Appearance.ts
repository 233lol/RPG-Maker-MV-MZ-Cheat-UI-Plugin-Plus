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
}

const STORAGE_KEY = "data";
const MIN_OPACITY = 0.1;
const MAX_OPACITY = 1;
const DEFAULT_APPEARANCE: Appearance = {
  opacity: 0.9,
  theme: "dark",
  accent: "#2196f3",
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
