import { Alert } from "../AlertHelper.js";
import {
  SEARCH_LIMIT_REASONS,
  SEARCH_LIMITS,
  getChildValue,
  getRootNamesByFilter,
  searchGlobalTree,
} from "../GlobalObjectHelper.js";
import { t } from "../strings.js";

// 搜索上限的模块级缓存：设置文件只在第一次真正需要时同步读一次。
let cachedSearchLimits: any = null;

/**
 * 全局变量面板的深度搜索 / 搜索上限设置方法。
 * MapEventPanel 模式：以对象导出，SFC 在 methods 里展开，测试仍可
 * 通过 GlobalVariablePanel.methods.xxx 访问。
 */
export const globalVariableSearchMethods = {
  toggleDeepSearch() {
    this.deepSearch = !this.deepSearch;
  },

  scheduleSearch(resetPage = true) {
    if (resetPage) {
      this.pagination.page = 1;
    }

    this.clearSearchTimer();

    if (!this.searchActive) {
      this.cancelDeepSearch();
      this.deepSearchResults = [];
      this.deepSearchTruncated = false;
      this.deepSearchLimitReason = "";
      return;
    }

    this.searchTimer = window.setTimeout(() => {
      this.runDeepSearch(this.search);
    }, 300);
  },

  // 取消尚未开始 / 正在等待让出的深度搜索。
  // searchGlobalTree 是同步的，无法中途打断，只能让结果在返回后被丢弃。
  cancelDeepSearch() {
    this.__deepSearchToken = (this.__deepSearchToken || 0) + 1;
    this.deepSearching = false;
  },

  // 深度搜索的起点：在根层只搜索当前筛选出的全局变量，
  // 避免遍历 window 上的浏览器 / NW.js 宿主对象（会直接搞崩进程）。
  buildSearchRoot() {
    if (!this.isRoot) {
      return this.container || window;
    }

    const root: Record<string, any> = {};
    getRootNamesByFilter(this.rootScan, this.rootFilter).forEach((name) => {
      const child = getChildValue(window, name);
      if (child.ok) {
        root[name] = child.value;
      }
    });

    return root;
  },

  async runDeepSearch(keyword: any) {
    if (!this.searchActive) {
      return;
    }

    const token = (this.__deepSearchToken || 0) + 1;
    this.__deepSearchToken = token;
    this.deepSearching = true;

    // 先让出一帧让「搜索中...」渲染出来。searchGlobalTree 是同步的，
    // 对较大的全局对象树最长会阻塞 2 秒，无法在扫描过程中更新 UI。
    await new Promise((resolve) => setTimeout(resolve, 0));

    if (token !== this.__deepSearchToken) {
      // 已有更新的搜索接管，deepSearching 由它负责
      return;
    }

    if (!this.searchActive) {
      this.deepSearching = false;
      return;
    }

    try {
      const { results, truncated, reason } = searchGlobalTree(
        this.buildSearchRoot(),
        keyword,
        { basePath: this.path.slice(), ...this.searchLimits },
      );

      this.deepSearchResults = results;
      this.deepSearchTruncated = truncated;
      this.deepSearchLimitReason = truncated
        ? t(
            (reason && (SEARCH_LIMIT_REASONS as Record<string, any>)[reason]) ||
              "globalVariable.limitDefault",
          )
        : "";
    } catch (error: any) {
      this.deepSearchResults = [];
      this.deepSearchTruncated = false;
      this.deepSearchLimitReason = "";
      Alert.error(t("globalVariable.searchFailed", { message: String(error) }));
    } finally {
      if (token === this.__deepSearchToken) {
        this.deepSearching = false;
      }
    }
  },

  // ---------- 深度搜索上限设置 ----------

  loadSearchLimits() {
    if (cachedSearchLimits) {
      this.searchLimits = { ...cachedSearchLimits };
      return;
    }

    try {
      const raw = this.limitStorage.getItem("limits");

      if (!raw) {
        cachedSearchLimits = { ...SEARCH_LIMITS };
        this.searchLimits = { ...cachedSearchLimits };
        return;
      }

      const saved = JSON.parse(raw);
      const merged: Record<string, number> = { ...SEARCH_LIMITS };

      Object.keys(merged).forEach((key) => {
        const value = Number(saved[key]);
        if (Number.isFinite(value) && value > 0) {
          merged[key] = value;
        }
      });

      cachedSearchLimits = merged;
      this.searchLimits = { ...merged };
    } catch (error: any) {
      cachedSearchLimits = { ...SEARCH_LIMITS };
      this.searchLimits = { ...cachedSearchLimits };
    }
  },

  openSearchLimits() {
    this.limitsDialog = { show: true, ...this.searchLimits };
  },

  resetSearchLimits() {
    this.limitsDialog = { show: true, ...SEARCH_LIMITS };
  },

  saveSearchLimits() {
    const next: Record<string, number> = { ...SEARCH_LIMITS };

    Object.keys(next).forEach((key) => {
      const value = Math.floor(Number(this.limitsDialog[key]));
      if (Number.isFinite(value) && value > 0) {
        next[key] = value;
      }
    });

    this.searchLimits = next;
    this.limitsDialog = { show: false, ...next };
    cachedSearchLimits = { ...next };

    try {
      this.limitStorage.setItem("limits", JSON.stringify(next));
    } catch (error: any) {
      Alert.warn(t("globalVariable.saveLimitsFailed"));
    }

    this.scheduleSearch();
  },

  clearSearchTimer() {
    if (this.searchTimer) {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
  },

  jumpToSearchResult(result: any) {
    if (!result) {
      return;
    }

    // navigateTo 会清空搜索并重新定位分页 / 高亮
    this.navigateTo(result.path.slice(0, -1), {
      highlightKey: result.path[result.path.length - 1],
    });
  },
};
