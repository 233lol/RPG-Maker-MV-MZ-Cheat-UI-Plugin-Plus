// 监视列表面板 / 表格共用的订阅逻辑。
//
// 表格可能有几千行，不能让每一行都订阅 WatchService；面板只订阅一次，
// 把当前监视项的 key 放进 watchKeys，眼睛图标按 key 判断显示状态。
import { WatchService, subscribeWatchList, watchKey } from "./WatchService.js";
import type { WatchEntry, WatchExtra } from "./WatchService.js";

export const watchListMixin = {
  data() {
    return {
      watchKeys: [] as string[],
      __unsubscribeWatchList: null as (() => void) | null,
    };
  },

  created() {
    this.refreshWatchKeys();
    this.__unsubscribeWatchList = subscribeWatchList(() => {
      this.refreshWatchKeys();

      if (typeof this.onWatchListChanged === "function") {
        this.onWatchListChanged();
      }
    });
  },

  beforeUnmount() {
    if (this.__unsubscribeWatchList) {
      this.__unsubscribeWatchList();
      this.__unsubscribeWatchList = null;
    }
  },

  methods: {
    refreshWatchKeys() {
      const entries: WatchEntry[] = WatchService.getEntries();

      this.watchKeys = entries
        .map((entry) => watchKey(entry.type, entry.id, entry))
        .filter(Boolean);
    },

    isWatched(type: string, id?: unknown, extra: WatchExtra = {}) {
      return this.watchKeys.includes(watchKey(type, id, extra));
    },

    toggleWatch(type: string, id?: unknown, extra: WatchExtra = {}) {
      const watched = WatchService.toggle(type, id, extra);

      this.refreshWatchKeys();

      return watched;
    },
  },
};
