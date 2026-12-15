// 面板通用 mixin：跟踪「每页自动」的行数。
//
// 面板滚动的容器是 .cheat-panel-scroll（窗口拖动 / 缩放时高度会变），
// 所以监听它而不是 window，游戏内嵌窗口和独立窗口都能覆盖到。
import { AUTO_PAGE_MIN_ROWS, measureAutoPageLayout } from "./AutoPageSize.js";

interface AutoPageSizeContext {
  autoItemsPerPage: number;
  // 面板可以覆盖成 false 关闭自动测量（例如全局变量）。
  autoPageSizeEnabled?: boolean;
  $el?: any;
  __autoPageObserver?: ResizeObserver | null;
  __autoPageFrame?: number;
  // 首次测量得到的行高。表格行会随内容换行变化，重复测量会让页大小来回跳。
  __autoPageRowHeight?: number;
  scheduleAutoPageSizeMeasure(): void;
  startAutoPageSizeWatch(): void;
  stopAutoPageSizeWatch(): void;
  measureAutoPageSize(): void;
  autoPageSizeLayoutSignature(): any[];
  __autoPageSizeSignature?: any[];
  filteredTableItems?: any[];
  filteredMaps?: any[];
  totalCount?: number;
  resolvedItemsPerPage?: number;
  pagination?: { page: number; itemsPerPage: number };
  tableHeaders?: any;
  selectedTab?: string;
}

export const autoPageSizeMixin = {
  data() {
    return {
      // 首次渲染先给一个保守值，mounted 后马上按真实高度替换。
      autoItemsPerPage: AUTO_PAGE_MIN_ROWS,
    };
  },

  mounted(this: AutoPageSizeContext) {
    this.startAutoPageSizeWatch();
    this.scheduleAutoPageSizeMeasure();
  },

  // keep-alive 切回时重新量一次：面板隐藏期间窗口可能已经改过大小。
  activated(this: AutoPageSizeContext) {
    this.__autoPageRowHeight = 0;
    this.scheduleAutoPageSizeMeasure();
  },

  // 数据加载 / 表头变化后（例如空表 -> 有数据）也要重新量一次。
  // 行高只在首次测量时缓存，updated 不会重新测量行高，避免「行高变化 ->
  // 页大小变化 -> 行高再变化」的反馈循环。
  updated(this: AutoPageSizeContext) {
    const readSignature = this.autoPageSizeLayoutSignature;
    const signature =
      typeof readSignature === "function" ? readSignature.call(this) : null;

    // 表格结构 / 数据来源没变时（例如只是某个单元格值在定时刷新），
    // 不要每次 updated 都去 querySelectorAll + getComputedStyle 量 DOM。
    if (Array.isArray(signature)) {
      const previous = this.__autoPageSizeSignature;
      let unchanged =
        Array.isArray(previous) && previous.length === signature.length;

      if (unchanged && Array.isArray(previous)) {
        for (let i = 0; i < signature.length; i++) {
          if (!Object.is(previous[i], signature[i])) {
            unchanged = false;
            break;
          }
        }
      }

      if (unchanged) {
        return;
      }

      this.__autoPageSizeSignature = signature;
    }

    this.scheduleAutoPageSizeMeasure();
  },

  beforeUnmount(this: AutoPageSizeContext) {
    this.stopAutoPageSizeWatch();
  },

  methods: {
    autoPageSizeLayoutSignature(this: AutoPageSizeContext): any[] {
      return [
        this.filteredTableItems || this.filteredMaps || null,
        this.totalCount ?? null,
        this.resolvedItemsPerPage ?? this.pagination?.itemsPerPage ?? null,
        this.pagination?.page ?? null,
        this.tableHeaders || null,
        this.selectedTab ?? null,
      ];
    },

    startAutoPageSizeWatch(this: AutoPageSizeContext) {
      this.stopAutoPageSizeWatch();

      if (this.autoPageSizeEnabled === false) {
        return;
      }

      const root = this.$el;
      const pane =
        root && typeof root.closest === "function"
          ? root.closest(".cheat-panel-scroll")
          : null;

      if (!pane || typeof ResizeObserver === "undefined") {
        return;
      }

      this.__autoPageObserver = new ResizeObserver(() => {
        // 面板尺寸变化时行宽 / 换行也会变，重新采样行高。
        this.__autoPageRowHeight = 0;
        this.scheduleAutoPageSizeMeasure();
      });
      this.__autoPageObserver.observe(pane);
    },

    stopAutoPageSizeWatch(this: AutoPageSizeContext) {
      if (this.__autoPageObserver) {
        this.__autoPageObserver.disconnect();
        this.__autoPageObserver = null;
      }

      if (
        this.__autoPageFrame &&
        typeof window !== "undefined" &&
        typeof window.cancelAnimationFrame === "function"
      ) {
        window.cancelAnimationFrame(this.__autoPageFrame);
      }

      this.__autoPageFrame = 0;
    },

    scheduleAutoPageSizeMeasure(this: AutoPageSizeContext) {
      if (this.__autoPageFrame || typeof window === "undefined") {
        return;
      }

      this.__autoPageFrame = window.requestAnimationFrame(() => {
        this.__autoPageFrame = 0;
        this.measureAutoPageSize();
      });
    },

    measureAutoPageSize(this: AutoPageSizeContext) {
      if (this.autoPageSizeEnabled === false) {
        return;
      }

      const layout = measureAutoPageLayout(
        this.$el,
        this.__autoPageRowHeight || 0,
      );

      if (layout.rowHeight > (this.__autoPageRowHeight || 0)) {
        // 只增不减：行高变大时及时减少页大小，避免分页栏被挤出可视区。
        this.__autoPageRowHeight = layout.rowHeight;
      }

      if (layout.rows > 0 && layout.rows !== this.autoItemsPerPage) {
        this.autoItemsPerPage = layout.rows;
      }
    },
  },
};
