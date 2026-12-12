// 分页面板的统一计算。
//
// v-data-table 的 "All" 选项值是 -1，直接把 itemsPerPage 代入
// (page - 1) * itemsPerPage + 1 会得到 0 / 负数，导致页码标签和
// pageCount 全错。这里统一把它当成「全部」。
//
// 另有一个「自动」哨兵 -2：表示按面板可用高度实时计算每页行数，真正的
// 行数由 AutoPageSize 根据 DOM 测量得出，不会直接传给 v-data-table。
import { t } from "./strings.js";

export const AUTO_ITEMS_PER_PAGE = -2;

interface PageBounds {
  pageCount: number;
  page: number;
  start: number;
  stop: number;
  startIndex: number;
  endIndex: number;
}

// 分页选项在每次调用时按当前语言生成，避免切换语言后「全部」仍是旧文案。
//
// `includeAll = false` 供行数可能上千的表格使用（开关 / 变量 / 物品 / 地图）。
// 这些表格选「全部」时 Vuetify 会一次性渲染所有行，5000 个开关会生成数万个
// DOM 节点并卡住界面；改为提供 50 / 100 的中等页大小。
//
// `includeAuto = false` 供全局变量这类自己测量高度代价太高 / 布局特殊的面板
// 使用，保留固定的每页条数。
export function getItemsPerPageOptions(
  includeAll = true,
  includeAuto = true,
): Array<number | { title: string; value: number }> {
  const options: Array<number | { title: string; value: number }> = [];

  if (includeAuto) {
    options.push({ title: t("common.auto"), value: AUTO_ITEMS_PER_PAGE });
  }

  options.push(5, 10, 15, 20, 50, 100);

  if (includeAll) {
    options.push({ title: t("common.all"), value: -1 });
  }

  return options;
}

// 返回 0 表示「全部」
export function normalizeItemsPerPage(value: any): number {
  const num = Number(value);

  if (!Number.isFinite(num) || num <= 0) {
    return 0;
  }

  return Math.floor(num);
}

export function getPageCount(total: any, itemsPerPage: any): number {
  const count = Math.max(0, Number(total) || 0);
  const perPage = normalizeItemsPerPage(itemsPerPage);

  if (perPage <= 0) {
    return 1;
  }

  return Math.max(1, Math.ceil(count / perPage));
}

export function clampPage(page: any, pageCount: any): number {
  const count = Math.max(1, Number(pageCount) || 1);
  const value = Number(page);

  if (!Number.isFinite(value) || value < 1) {
    return 1;
  }

  return Math.min(Math.floor(value), count);
}

// start / stop 是给界面显示的 1-based 范围；startIndex / endIndex 用于 slice。
export function getPageBounds(
  total: any,
  page: any,
  itemsPerPage: any,
): PageBounds {
  const count = Math.max(0, Number(total) || 0);
  const perPage = normalizeItemsPerPage(itemsPerPage);
  const pageCount = getPageCount(count, perPage);
  const currentPage = clampPage(page, pageCount);

  if (count === 0) {
    return {
      pageCount,
      page: 1,
      start: 0,
      stop: 0,
      startIndex: 0,
      endIndex: 0,
    };
  }

  if (perPage <= 0) {
    return {
      pageCount: 1,
      page: 1,
      start: 1,
      stop: count,
      startIndex: 0,
      endIndex: count,
    };
  }

  const startIndex = (currentPage - 1) * perPage;
  const endIndex = Math.min(startIndex + perPage, count);

  return {
    pageCount,
    page: currentPage,
    start: startIndex + 1,
    stop: endIndex,
    startIndex,
    endIndex,
  };
}

export function paginate(items: any, page: any, itemsPerPage: any): any[] {
  const list = Array.isArray(items) ? items : [];
  const bounds = getPageBounds(list.length, page, itemsPerPage);

  return list.slice(bounds.startIndex, bounds.endIndex);
}

interface PaginationWatcherContext {
  pagination?: { page: number };
  pageCount: number;
}

// 过滤后条目变少时把页码收回范围内（例如搜索只剩 1 页但当前在第 5 页）。
export const paginationWatcherMixin = {
  watch: {
    pageCount(this: PaginationWatcherContext, value: number) {
      if (
        this.pagination &&
        Number.isFinite(value) &&
        value > 0 &&
        this.pagination.page > value
      ) {
        this.pagination.page = value;
      }
    },
  },
};
