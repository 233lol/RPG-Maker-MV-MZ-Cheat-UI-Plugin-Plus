// 面板通用 mixin：跟踪「每页自动」的行数。
//
// 面板滚动的容器是 .cheat-panel-scroll（窗口拖动 / 缩放时高度会变），
// 所以监听它而不是 window，游戏内嵌窗口和独立窗口都能覆盖到。
import { AUTO_PAGE_MIN_ROWS, measureAutoItemsPerPage } from "./AutoPageSize.js";

interface AutoPageSizeContext {
  autoItemsPerPage: number;
  // 面板可以覆盖成 false 关闭自动测量（例如全局变量）。
  autoPageSizeEnabled?: boolean;
  $el?: any;
  __autoPageObserver?: ResizeObserver | null;
  __autoPageFrame?: number;
  scheduleAutoPageSizeMeasure(): void;
  startAutoPageSizeWatch(): void;
  stopAutoPageSizeWatch(): void;
  measureAutoPageSize(): void;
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
    this.scheduleAutoPageSizeMeasure();
  },

  // 数据加载 / 行高变化后（例如空表 -> 有数据）也要重新量一次。
  // 去重由 schedule 里的 rAF 和「值没变就不写」共同保证，不会来回触发。
  updated(this: AutoPageSizeContext) {
    this.scheduleAutoPageSizeMeasure();
  },

  beforeUnmount(this: AutoPageSizeContext) {
    this.stopAutoPageSizeWatch();
  },

  methods: {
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

      const rows = measureAutoItemsPerPage(this.$el);

      if (rows > 0 && rows !== this.autoItemsPerPage) {
        this.autoItemsPerPage = rows;
      }
    },
  },
};
