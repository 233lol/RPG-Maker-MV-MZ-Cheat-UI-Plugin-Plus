// 表格类面板的公共状态：搜索词、分页、以及面板状态的默认持久化实现。
//
// 之前 8 个面板各写一份 search / pagination / totalCount / pageCount /
// getPanelStateSnapshot / applyPanelState / jumpToPage。这里统一收口，
// 面板只需要：
//   - 提供 `filteredTableItems`（或自己覆盖 `totalCount`）；
//   - 用 `panelStateExtraKeys` 声明除 search / pagination 外要记住的字段。
import {
  getItemsPerPageOptions,
  getPageCount,
  normalizeItemsPerPage,
  paginationWatcherMixin,
} from "./PaginationHelper.js";
import { panelStateMixin } from "./PanelState.js";

interface TablePanelContext {
  search: string;
  pagination: { page: number; itemsPerPage: number };
  panelStateExtraKeys: string[];
  // false：不提供「全部」页大小，避免大表格一次渲染上千行。
  allItemsPerPageOption?: boolean;
  filteredTableItems?: any[];
  totalCount: number;
  pageCount: number;
  itemsPerPageOptions: any;
  jumpToPage(page: any): void;
  getPanelStateSnapshot(): any;
  applyPanelState(state: any): void;
}

export const tablePanelMixin = {
  mixins: [panelStateMixin, paginationWatcherMixin],

  data() {
    return {
      search: "",
      pagination: { page: 1, itemsPerPage: 5 },
      // 大表格在面板 data() 里覆盖成 false，去掉「全部」页大小。
      allItemsPerPageOption: true,
      // 除 search / pagination 之外，还需要写进 panel-state.json 的字段名
      panelStateExtraKeys: [],
    };
  },

  computed: {
    // 每次语言变化后重新生成，「全部」选项不会停留在旧语言。
    itemsPerPageOptions(): Array<number | { title: string; value: number }> {
      return getItemsPerPageOptions(this.allItemsPerPageOption !== false);
    },

    // 默认取 filteredTableItems 的长度；过滤结果叫别的名字的面板
    // （filteredMaps / filteredShortcuts / filteredEntries）自行覆盖。
    totalCount(this: TablePanelContext): number {
      return Array.isArray(this.filteredTableItems)
        ? this.filteredTableItems.length
        : 0;
    },

    pageCount(this: TablePanelContext): number {
      return getPageCount(this.totalCount, this.pagination.itemsPerPage);
    },
  },

  methods: {
    jumpToPage(this: TablePanelContext, page: any) {
      this.pagination.page = page;
    },

    getPanelStateSnapshot(this: TablePanelContext) {
      const snapshot = {
        search: this.search,
        pagination: this.pagination,
      };

      for (const key of this.panelStateExtraKeys) {
        snapshot[key] = this[key];
      }

      return snapshot;
    },

    applyPanelState(this: TablePanelContext, state: any) {
      if (typeof state.search === "string") {
        this.search = state.search;
      }

      if (state.pagination && typeof state.pagination === "object") {
        this.pagination = { ...this.pagination, ...state.pagination };

        // 旧版本可能把「全部」(-1) 存进了 panel-state.json。去掉该选项的大
        // 表格在恢复状态时必须回退到普通页大小，否则 Vuetify 仍会渲染全部行。
        if (
          this.allItemsPerPageOption === false &&
          normalizeItemsPerPage(this.pagination.itemsPerPage) <= 0
        ) {
          this.pagination.itemsPerPage = 20;
        }
      }

      for (const key of this.panelStateExtraKeys) {
        if (Object.hasOwnProperty.call(state, key)) {
          this[key] = state[key];
        }
      }
    },
  },
};
