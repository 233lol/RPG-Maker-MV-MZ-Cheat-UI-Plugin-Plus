// 监视列表面板 / 表格共用的订阅逻辑。
//
// 表格可能有几千行，不能让每一行都订阅 WatchService；面板只订阅一次，
// 把当前监视项的 key 放进 watchKeys，眼睛图标按 key 判断显示状态。
import { WatchService, subscribeWatchList, watchKey } from "./WatchService.js";
import type { WatchEntry, WatchExtra } from "./WatchService.js";

interface WatchListContext {
  watchKeys: string[];
  __unsubscribeWatchList: (() => void) | null;
  __watchKeySet?: Set<string>;
  onWatchListChanged?: () => void;
  refreshWatchKeys(): void;
}

export const watchListMixin = {
  data() {
    return {
      watchKeys: [] as string[],
      __unsubscribeWatchList: null as (() => void) | null,
    };
  },

  created(this: WatchListContext) {
    this.refreshWatchKeys();
    this.__unsubscribeWatchList = subscribeWatchList(() => {
      this.refreshWatchKeys();

      if (typeof this.onWatchListChanged === "function") {
        this.onWatchListChanged();
      }
    });
  },

  beforeUnmount(this: WatchListContext) {
    if (this.__unsubscribeWatchList) {
      this.__unsubscribeWatchList();
      this.__unsubscribeWatchList = null;
    }
  },

  methods: {
    refreshWatchKeys(this: WatchListContext) {
      const entries: WatchEntry[] = WatchService.getEntries();

      this.watchKeys = entries
        .map((entry) => watchKey(entry.type, entry.id, entry))
        .filter(Boolean);
      // 保留 watchKeys 数组供界面 / 测试读取，同时用 Set 做 O(1) 查询，
      // 避免每一行渲染都 Array.includes 扫完整张监视列表。
      this.__watchKeySet = new Set(this.watchKeys);
    },

    isWatched(
      this: WatchListContext,
      type: string,
      id?: unknown,
      extra: WatchExtra = {},
    ) {
      const key = watchKey(type, id, extra);
      const set = this.__watchKeySet;

      if (set instanceof Set) {
        return set.has(key);
      }

      return this.watchKeys.includes(key);
    },

    toggleWatch(type: string, id?: unknown, extra: WatchExtra = {}) {
      const watched = WatchService.toggle(type, id, extra);

      this.refreshWatchKeys();

      return watched;
    },
  },
};
