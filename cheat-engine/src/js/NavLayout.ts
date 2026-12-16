// 主窗口导航的响应式布局计算。
//
// 依据是作弊窗口自身的宽度（不是游戏视口宽度）：默认 775px 窗口保留完整
// 侧栏，中等宽度收成图标栏，再窄则把导航收成覆盖式抽屉，把宽度让给面板。
// 纯函数，便于单测和 CheatModal 复用。

export type NavLayoutMode = "full" | "rail" | "drawer";

export const NAV_RAIL_MIN_WIDTH = 560;
export const NAV_FULL_MIN_WIDTH = 720;
// 中文等短标签语言的默认展开宽度；英文 / 日文按最长导航项加宽。
export const NAV_EXPANDED_WIDTH = 160;
export const NAV_RAIL_WIDTH = 56;

// 各语言完整侧栏的展开宽度。按最长一级 / 分组子项实测（含图标与缩进）
// 留出余量：中文 160、英文 180、日文 200、韩文 176。
export const NAV_EXPANDED_WIDTHS: Record<string, number> = {
  "zh-CN": 160,
  en: 180,
  ja: 200,
  ko: 176,
};

export function getNavExpandedWidth(locale: string): number {
  const width = NAV_EXPANDED_WIDTHS[String(locale || "").trim()];

  return typeof width === "number" && Number.isFinite(width) && width > 0
    ? width
    : NAV_EXPANDED_WIDTH;
}

export interface NavLayoutInput {
  windowWidth: number;
  sidebarVisible: boolean;
  navCollapsed: boolean;
  drawerOpen: boolean;
  expandedWidth?: number;
}

export interface NavLayoutState {
  mode: NavLayoutMode;
  inline: boolean;
  overlay: boolean;
  visible: boolean;
  collapsed: boolean;
  width: number;
}

export function getNavLayoutMode(windowWidth: number): NavLayoutMode {
  const width = Number(windowWidth);

  if (!Number.isFinite(width) || width >= NAV_FULL_MIN_WIDTH) {
    return "full";
  }

  return width >= NAV_RAIL_MIN_WIDTH ? "rail" : "drawer";
}

export function resolveNavLayout(input: NavLayoutInput): NavLayoutState {
  const mode = getNavLayoutMode(input.windowWidth);

  // 窄窗口下导航不占布局宽度：由顶栏按钮临时打开覆盖式抽屉。
  if (mode === "drawer") {
    const visible = !!input.drawerOpen;

    return {
      mode,
      inline: false,
      overlay: visible,
      visible,
      collapsed: false,
      width: 0,
    };
  }

  const inline = !!input.sidebarVisible;
  const collapsed =
    mode === "rail" || (mode === "full" && !!input.navCollapsed);
  const requestedWidth = Number(input.expandedWidth);
  const expandedWidth =
    Number.isFinite(requestedWidth) && requestedWidth > 0
      ? requestedWidth
      : NAV_EXPANDED_WIDTH;

  return {
    mode,
    inline,
    overlay: false,
    visible: inline,
    collapsed,
    width: inline ? (collapsed ? NAV_RAIL_WIDTH : expandedWidth) : 0,
  };
}
