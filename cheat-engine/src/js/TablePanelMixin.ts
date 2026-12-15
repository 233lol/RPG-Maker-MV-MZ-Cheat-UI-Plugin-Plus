// 表格类面板的公共状态：搜索词、分页、以及面板状态的默认持久化实现。
//
// 之前 8 个面板各写一份 search / pagination / totalCount / pageCount /
// getPanelStateSnapshot / applyPanelState / jumpToPage。这里统一收口，
// 面板只需要：
//   - 提供 `filteredTableItems`（或自己覆盖 `totalCount`）；
//   - 用 `panelStateExtraKeys` 声明除 search / pagination 外要记住的字段。
import { autoPageSizeMixin } from "./AutoPageSizeMixin.js";
import {
  AUTO_ITEMS_PER_PAGE,
  getItemsPerPageOptions,
  getPageCount,
  normalizeItemsPerPage,
  paginate,
  paginationWatcherMixin,
} from "./PaginationHelper.js";
import { panelStateMixin } from "./PanelState.js";
import { resolveItemsPerPage } from "./AutoPageSize.js";

// panel-state.json 里分页配置的版本号。
// 1（旧版）没有这个字段，且默认页大小是 5；升级后把「5」迁移成「自动」，
// 用户显式选过 10 / 20 / 全部等其它值则保持不变。
const PAGINATION_STATE_VERSION = 2;

interface TablePanelContext {
  search: string;
  pagination: { page: number; itemsPerPage: number };
  panelStateExtraKeys: string[];
  // false：不提供「全部」页大小，避免大表格一次渲染上千行。
  allItemsPerPageOption?: boolean;
  // false：不提供「自动」页大小（例如全局变量面板）。
  autoPageSizeEnabled?: boolean;
  autoItemsPerPage: number;
  resolvedItemsPerPage: number;
  filteredTableItems?: any[];
  totalCount: number;
  pageCount: number;
  itemsPerPageOptions: any;
  hideIds: boolean;
  hideImages: boolean;
  jumpToPage(page: any): void;
  getPanelStateSnapshot(): any;
  applyPanelState(state: any): void;
  [key: string]: any;
}

export const tablePanelMixin = {
  mixins: [panelStateMixin, paginationWatcherMixin, autoPageSizeMixin],

  data() {
    return {
      search: "",
      pagination: { page: 1, itemsPerPage: AUTO_ITEMS_PER_PAGE },
      // 大表格在面板 data() 里覆盖成 false，去掉「全部」页大小。
      allItemsPerPageOption: true,
      // 布局特殊、自己管理高度的面板覆盖成 false。
      autoPageSizeEnabled: true,
      // 除 search / pagination 之外，还需要写进 panel-state.json 的字段名
      panelStateExtraKeys: [],
      // 表格通用显示选项：隐藏编号 / 图标，默认显示。
      hideIds: false,
      hideImages: false,
    };
  },

  computed: {
    // 每次语言变化后重新生成，「全部」/「自动」选项不会停留在旧语言。
    itemsPerPageOptions(
      this: TablePanelContext,
    ): Array<number | { title: string; value: number }> {
      return getItemsPerPageOptions(
        this.allItemsPerPageOption !== false,
        this.autoPageSizeEnabled !== false,
      );
    },

    // 「自动」由面板高度实时算出；其它值（含 -1 = 全部）原样使用。
    resolvedItemsPerPage(this: TablePanelContext): number {
      return resolveItemsPerPage(
        this.pagination.itemsPerPage,
        this.autoItemsPerPage,
      );
    },

    // 默认取 filteredTableItems 的长度；过滤结果叫别的名字的面板
    // （filteredMaps / filteredShortcuts / filteredEntries）自行覆盖。
    totalCount(this: TablePanelContext): number {
      return Array.isArray(this.filteredTableItems)
        ? this.filteredTableItems.length
        : 0;
    },

    pageCount(this: TablePanelContext): number {
      const perPage = this.resolvedItemsPerPage ?? this.pagination.itemsPerPage;

      return getPageCount(this.totalCount, perPage);
    },

    // 大表格只把当前页交给 v-data-table：Vuetify 会为传入的每个 item ×
    // 每一列执行 transformItems，5000 行全量传入即使只显示 20 行也很贵。
    pagedTableItems(this: TablePanelContext): any[] {
      return paginate(
        this.filteredTableItems || [],
        this.pagination.page,
        this.resolvedItemsPerPage ?? this.pagination.itemsPerPage,
      );
    },
  },

  methods: {
    jumpToPage(this: TablePanelContext, page: any) {
      this.pagination.page = page;
    },

    getPanelStateSnapshot(this: TablePanelContext) {
      const snapshot: Record<string, any> = {
        search: this.search,
        pagination: this.pagination,
        paginationVersion: PAGINATION_STATE_VERSION,
        hideIds: !!this.hideIds,
        hideImages: !!this.hideImages,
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

        const rawPage = Number(this.pagination.page);
        this.pagination.page =
          Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

        // panel-state.json 可能被旧版本 / 手工改成任意值。页大小按界面选项
        // 收敛，避免 99999 让表格一次渲染全部行；「全部」(-1) 只在不提供
        // 该选项的大表格里回退到 20，正常表格回退到 5。
        const rawPerPage = Number(this.pagination.itemsPerPage);
        const perPage = normalizeItemsPerPage(rawPerPage);
        // 旧版默认页大小是 5；升级到「自动」后，未改动过的状态迁移成自动。
        const legacyDefaultPageSize =
          Number(state.paginationVersion) !== PAGINATION_STATE_VERSION &&
          rawPerPage === 5 &&
          this.autoPageSizeEnabled !== false;

        if (legacyDefaultPageSize) {
          this.pagination.itemsPerPage = AUTO_ITEMS_PER_PAGE;
        } else if (
          rawPerPage === AUTO_ITEMS_PER_PAGE &&
          this.autoPageSizeEnabled !== false
        ) {
          this.pagination.itemsPerPage = AUTO_ITEMS_PER_PAGE;
        } else if (rawPerPage === -1 && this.allItemsPerPageOption !== false) {
          this.pagination.itemsPerPage = -1;
        } else if (perPage <= 0) {
          this.pagination.itemsPerPage =
            this.allItemsPerPageOption === false ? 20 : 5;
        } else {
          this.pagination.itemsPerPage = Math.min(perPage, 100);
        }
      }

      for (const key of this.panelStateExtraKeys) {
        if (Object.hasOwnProperty.call(state, key)) {
          this[key] = state[key];
        }
      }

      if (typeof state.hideIds === "boolean") {
        this.hideIds = state.hideIds;
      }

      if (typeof state.hideImages === "boolean") {
        this.hideImages = state.hideImages;
      }
    },
  },
};
