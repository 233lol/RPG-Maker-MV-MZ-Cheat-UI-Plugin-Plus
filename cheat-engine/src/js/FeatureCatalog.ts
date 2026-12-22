// 功能搜索目录：把侧栏面板、常用设置项和快捷键动作汇总成可搜索的条目。
//
// 搜索只匹配条目自身的文案 / 关键词 / 目标面板，不执行任何游戏逻辑；选中后
// 只负责打开对应面板。目录在每次打开时重建，语言切换后自动跟随。
import { GLOBAL_SHORTCUT } from "./GlobalShortcut.js";
import type { NavItem } from "./nav-items.js";
import { t } from "./strings.js";
import type { TranslationKey } from "./strings.js";

export type FeatureType = "panel" | "setting" | "shortcut";

export interface FeatureEntry {
  id: string;
  label: string;
  type: FeatureType;
  panel: string;
  keywords: string[];
  shortcut?: string;
}

interface SettingFeatureDefinition {
  id: string;
  labelKey: TranslationKey;
  panel: string;
  keywords: string[];
}

// 常用设置项本身散落在各个面板里，这里给它们一个可搜索的入口。
// 关键词同时包含中英文，中文界面下输入英文也能找到。
const SETTING_FEATURES: SettingFeatureDefinition[] = [
  {
    id: "setting-opacity",
    labelKey: "appearance.opacity",
    panel: "appearance-panel",
    keywords: ["opacity", "transparent", "透明", "不透明度", "窗口"],
  },
  {
    id: "setting-theme",
    labelKey: "appearance.themeStyle",
    panel: "appearance-panel",
    keywords: ["theme", "color", "dark", "light", "配色", "主题", "明暗"],
  },
  {
    id: "setting-accent",
    labelKey: "appearance.accent",
    panel: "appearance-panel",
    keywords: ["accent", "color", "强调色", "颜色"],
  },
  {
    id: "setting-high-contrast",
    labelKey: "appearance.highContrast",
    panel: "appearance-panel",
    keywords: [
      "contrast",
      "accessibility",
      "high contrast",
      "对比度",
      "无障碍",
      "高对比度",
    ],
  },
  {
    id: "setting-ui-scale",
    labelKey: "appearance.uiScale",
    panel: "appearance-panel",
    keywords: ["scale", "zoom", "font", "size", "缩放", "字号", "界面"],
  },
  {
    id: "setting-language",
    labelKey: "appearance.language",
    panel: "appearance-panel",
    keywords: ["language", "locale", "语言", "界面"],
  },
  {
    id: "setting-game-font",
    labelKey: "appearance.gameFont",
    panel: "appearance-panel",
    keywords: ["font", "game font", "字体", "游戏字体"],
  },
  {
    id: "setting-window-size",
    labelKey: "appearance.windowSize",
    panel: "appearance-panel",
    keywords: ["window", "size", "resize", "窗口", "尺寸", "缩放"],
  },
  {
    id: "setting-sidebar",
    labelKey: "appearance.sidebarVisible",
    panel: "appearance-panel",
    keywords: ["sidebar", "nav", "侧栏", "导航"],
  },
  {
    id: "setting-game-speed",
    labelKey: "general.gameSpeed",
    panel: "general-panel",
    keywords: ["speed", "fast", "速度", "加速", "游戏速度"],
  },
  {
    id: "setting-hold-speed",
    labelKey: "general.holdSpeedBoost",
    panel: "general-panel",
    keywords: ["ctrl", "boost", "speed", "按住", "加速"],
  },
  {
    id: "setting-minimap",
    labelKey: "mapEvent.minimapEnabled",
    panel: "map-event-panel",
    keywords: ["minimap", "map", "小地图", "浮动", "地图"],
  },
  {
    id: "setting-map-layers",
    labelKey: "mapEvent.layers",
    panel: "map-event-panel",
    keywords: ["layers", "grid", "shadows", "图层", "网格", "阴影"],
  },
  {
    id: "setting-message-font",
    labelKey: "messageLog.logFont",
    panel: "message-log-panel",
    keywords: ["message", "log", "font", "消息", "记录", "字体"],
  },
  {
    id: "setting-message-size",
    labelKey: "messageLog.textSize",
    panel: "message-log-panel",
    keywords: ["message", "text", "size", "消息", "字号", "大小"],
  },
  {
    id: "setting-watch",
    labelKey: "nav.watch",
    panel: "watcher-panel",
    keywords: [
      "watch",
      "switch",
      "variable",
      "actor",
      "item",
      "global",
      "system",
      "监视",
      "开关",
      "变量",
      "角色",
      "物品",
      "全局",
      "统计",
    ],
  },
  {
    id: "setting-portable",
    labelKey: "portableSettings.title",
    panel: "game-options-panel",
    keywords: [
      "portable",
      "backup",
      "export",
      "import",
      "便携",
      "设置",
      "导出",
      "导入",
    ],
  },
  {
    id: "setting-game-options",
    labelKey: "gameOptions.title",
    panel: "game-options-panel",
    keywords: ["options", "volume", "dash", "选项", "音量", "奔跑"],
  },
];

function typeLabel(type: FeatureType): string {
  if (type === "setting") {
    return t("featureFinder.typeSetting");
  }

  if (type === "shortcut") {
    return t("featureFinder.typeShortcut");
  }

  return t("featureFinder.typePanel");
}

export function collectPanelFeatures(items: NavItem[]): FeatureEntry[] {
  const result: FeatureEntry[] = [];

  const walk = (list: NavItem[], parents: string[] = []) => {
    for (const item of list || []) {
      if (Array.isArray(item.children)) {
        walk(item.children, [...parents, item.name]);
        continue;
      }

      if (!item.component) {
        continue;
      }

      result.push({
        id: `panel:${item.component}`,
        label: item.name,
        type: "panel",
        panel: item.component,
        keywords: [...parents, item.component, "panel", "面板"],
      });
    }
  };

  walk(items);

  return result;
}

export function buildSettingFeatures(): FeatureEntry[] {
  return SETTING_FEATURES.map((entry) => ({
    id: entry.id,
    label: t(entry.labelKey),
    type: "setting" as const,
    panel: entry.panel,
    keywords: entry.keywords,
  }));
}

export function buildShortcutFeatures(): FeatureEntry[] {
  const result: FeatureEntry[] = [];

  for (const id of Object.keys(GLOBAL_SHORTCUT.shortcutConfig || {})) {
    const config = GLOBAL_SHORTCUT.getConfig(id);

    if (!config) {
      continue;
    }

    const key = GLOBAL_SHORTCUT.getShortcut(id);
    const shortcut =
      key && typeof key.asDisplayString === "function"
        ? key.asDisplayString()
        : "";

    result.push({
      id: `shortcut:${id}`,
      label: config.name,
      type: "shortcut",
      panel: "shortcut-panel",
      keywords: [id, "shortcut", "hotkey", "快捷键", "按键", config.desc || ""],
      shortcut,
    });
  }

  return result;
}

export function buildFeatureCatalog(items: NavItem[]): FeatureEntry[] {
  const seen = new Set<string>();
  const result: FeatureEntry[] = [];

  for (const entry of [
    ...collectPanelFeatures(items),
    ...buildSettingFeatures(),
    ...buildShortcutFeatures(),
  ]) {
    if (seen.has(entry.id)) {
      continue;
    }

    seen.add(entry.id);
    result.push(entry);
  }

  return result;
}

function normalized(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .trim();
}

function matchScore(
  entry: FeatureEntry,
  query: string,
  terms: string[],
): number {
  const label = normalized(entry.label);
  const haystack = [
    label,
    ...entry.keywords.map(normalized),
    normalized(entry.panel),
    normalized(typeLabel(entry.type)),
    normalized(entry.shortcut),
  ].join(" ");

  if (!terms.every((term) => haystack.includes(term))) {
    return -1;
  }

  if (!query) {
    return 0;
  }

  if (label === query) {
    return 0;
  }

  if (label.startsWith(query)) {
    return 1;
  }

  if (label.includes(query)) {
    return 2;
  }

  return 3;
}

export function searchFeatures(
  query: string,
  entries: FeatureEntry[],
  limit = 60,
): FeatureEntry[] {
  const text = normalized(query);
  const terms = text.split(/\s+/).filter(Boolean);
  const scored: Array<{ entry: FeatureEntry; score: number; index: number }> =
    [];

  (entries || []).forEach((entry, index) => {
    const score = matchScore(entry, text, terms);

    if (score >= 0) {
      scored.push({ entry, score, index });
    }
  });

  scored.sort((left, right) => {
    if (left.score !== right.score) {
      return left.score - right.score;
    }

    return left.index - right.index;
  });

  return scored.slice(0, Math.max(1, limit)).map((item) => item.entry);
}
