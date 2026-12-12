// 「每页自动」的行数计算。
//
// 分页面板默认选中「自动」：每页行数由表格在面板里实际能占用的高度决定，
// 窗口拉大就多显示几行、窗口缩小就少显示几行。这里拆成纯函数（可单测）
// 和 DOM 测量函数（只在浏览器 / NW.js 里调用）。
import { AUTO_ITEMS_PER_PAGE } from "./PaginationHelper.js";

export const AUTO_PAGE_MIN_ROWS = 3;
export const AUTO_PAGE_MAX_ROWS = 200;
// 没有渲染出行（空表格 / 首次加载）时的兜底行高，和 compact 表格接近。
export const AUTO_PAGE_ROW_HEIGHT = 41;

export function isAutoItemsPerPage(value: unknown): boolean {
  return Number(value) === AUTO_ITEMS_PER_PAGE;
}

/**
 * 把持久化 / 界面上的页大小换成真正传给 v-data-table 的数值。
 * - 自动（-2）：使用测量结果，测量尚未完成时用最小行数兜底；
 * - 其它值（包括 -1 = 全部）原样返回。
 */
export function resolveItemsPerPage(
  value: unknown,
  autoValue: unknown,
): number {
  if (!isAutoItemsPerPage(value)) {
    return Number(value);
  }

  const rows = Math.floor(Number(autoValue));

  return Number.isFinite(rows) && rows > 0 ? rows : AUTO_PAGE_MIN_ROWS;
}

export interface AutoPageMetrics {
  availableHeight: number;
  headerHeight?: number;
  footerHeight?: number;
  rowHeight?: number;
  minRows?: number;
  maxRows?: number;
}

/**
 * 由可用高度算每页行数：先扣掉表头 / 底部分页栏，再按实际行高取整。
 */
export function computeAutoItemsPerPage({
  availableHeight,
  headerHeight = 0,
  footerHeight = 0,
  rowHeight = AUTO_PAGE_ROW_HEIGHT,
  minRows = AUTO_PAGE_MIN_ROWS,
  maxRows = AUTO_PAGE_MAX_ROWS,
}: AutoPageMetrics): number {
  const usable =
    Number(availableHeight) - Number(headerHeight) - Number(footerHeight);
  const row = Number(rowHeight);

  if (!Number.isFinite(usable) || usable <= 0) {
    return minRows;
  }

  if (!Number.isFinite(row) || row <= 0) {
    return minRows;
  }

  return Math.min(maxRows, Math.max(minRows, Math.floor(usable / row)));
}

function elementHeight(element: Element | null): number {
  if (!element) {
    return 0;
  }

  const rect = element.getBoundingClientRect();

  return Number.isFinite(rect.height) && rect.height > 0 ? rect.height : 0;
}

function isVisible(element: Element): boolean {
  if (!element || (element as HTMLElement).offsetParent === null) {
    return false;
  }

  const rect = element.getBoundingClientRect();

  return rect.width > 0 && rect.height > 0;
}

/**
 * 测量面板里第一个可见数据表格的可用高度，算出自动每页行数。
 *
 * 返回 0 表示当前环境无法测量（面板还没渲染 / 没有表格 / Node 单测），
 * 调用方应保留上一次的结果。
 */
export function measureAutoItemsPerPage(root: any): number {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof Element === "undefined" ||
    !root ||
    !(root instanceof Element)
  ) {
    return 0;
  }

  const pane: Element | null =
    root.closest(".cheat-panel-scroll") ||
    root.closest(".cheat-window-content");

  if (!pane) {
    return 0;
  }

  // 物品 / 技能面板用 v-window 分了多个表格，只量当前可见的那个；
  // 弹窗里的表格（例如技能审查）不参与面板分页。
  const table = Array.from(root.querySelectorAll(".v-data-table")).find(
    (candidate) => !candidate.closest(".v-dialog") && isVisible(candidate),
  );

  if (!table) {
    return 0;
  }

  const style = window.getComputedStyle(pane);
  const paddingTop = Number.parseFloat(style.paddingTop) || 0;
  const paddingBottom = Number.parseFloat(style.paddingBottom) || 0;
  const paneRect = pane.getBoundingClientRect();
  const tableRect = table.getBoundingClientRect();
  // 用「相对滚动内容」的位置，面板已经滚动时也不会把可用高度算大。
  const tableTop =
    tableRect.top - paneRect.top - paddingTop + (pane as HTMLElement).scrollTop;
  const availableHeight =
    (pane as HTMLElement).clientHeight - paddingTop - paddingBottom - tableTop;

  return computeAutoItemsPerPage({
    availableHeight,
    headerHeight: elementHeight(table.querySelector("thead")),
    footerHeight: elementHeight(table.querySelector(".pagination-footer")),
    rowHeight: elementHeight(table.querySelector("tbody tr")),
  });
}
