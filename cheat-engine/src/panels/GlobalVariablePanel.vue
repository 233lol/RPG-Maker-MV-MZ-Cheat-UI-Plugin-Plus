<template>
  <v-card class="panel-root ma-0 pa-0 d-flex flex-column global-var-panel" flat>
    <panel-header :title="t('nav.globalVariable')" icon="mdi-file-tree">
    </panel-header>

    <div class="cheat-toolbar">
      <search-field
        ref="searchField"
        v-model="search"
        :label="t('globalVariable.searchPlaceholder')"
        clearable
        prepend-icon="mdi-magnify"
      >
        <template #append-inner>
          <v-tooltip location="bottom">
            <template #activator="{ props }">
              <v-btn
                v-bind="props"
                icon
                size="x-small"
                :color="deepSearch ? 'warning' : 'grey'"
                :aria-label="
                  deepSearch
                    ? t('globalVariable.deepSearchOff')
                    : t('globalVariable.deepSearchOn')
                "
                @click="toggleDeepSearch"
              >
                <v-icon size="small">mdi-file-search-outline</v-icon>
              </v-btn>
            </template>
            <span>{{
              deepSearch
                ? t("globalVariable.deepSearchOff")
                : t("globalVariable.deepSearchOn")
            }}</span>
          </v-tooltip>
        </template>
      </search-field>
      <refresh-button btn-class="ml-2" @click="reloadAll"> </refresh-button>
      <v-tooltip location="bottom">
        <template #activator="{ props }">
          <v-badge
            :content="favoritePaths.length"
            :model-value="favoritePaths.length > 0"
            color="warning"
          >
            <v-btn
              v-bind="props"
              :color="showFavoritesOnly ? 'warning' : 'grey'"
              size="small"
              icon
              class="ml-2"
              :aria-label="
                showFavoritesOnly
                  ? t('globalVariable.favoritesShowAll')
                  : t('globalVariable.favoritesOnly')
              "
              @click="toggleFavoritesOnly"
            >
              <v-icon>{{
                showFavoritesOnly ? "mdi-star" : "mdi-star-outline"
              }}</v-icon>
            </v-btn>
          </v-badge>
        </template>
        <span>{{
          showFavoritesOnly
            ? t("globalVariable.favoritesShowAll")
            : t("globalVariable.favoritesOnly")
        }}</span>
      </v-tooltip>
      <v-tooltip location="bottom">
        <template #activator="{ props }">
          <v-btn
            v-bind="props"
            size="small"
            icon
            class="ml-2"
            :disabled="undoStack.length === 0"
            :aria-label="
              undoStack.length > 0
                ? t('globalVariable.undoCount', { count: undoStack.length })
                : t('globalVariable.undoEmpty')
            "
            @click="undoLastChange"
          >
            <v-icon>mdi-undo</v-icon>
          </v-btn>
        </template>
        <span>{{
          undoStack.length > 0
            ? t("globalVariable.undoCount", { count: undoStack.length })
            : t("globalVariable.undoEmpty")
        }}</span>
      </v-tooltip>
      <v-tooltip location="bottom">
        <template #activator="{ props }">
          <v-btn
            v-bind="props"
            color="primary"
            size="small"
            icon
            class="ml-2"
            :aria-label="t('globalVariable.limitsTooltip')"
            @click="openSearchLimits"
          >
            <v-icon>mdi-tune-variant</v-icon>
          </v-btn>
        </template>
        <span>{{ t("globalVariable.limitsTooltip") }}</span>
      </v-tooltip>
    </div>

    <div class="cheat-toolbar cheat-toolbar--flush">
      <v-btn
        icon
        size="x-small"
        variant="text"
        :title="t('globalVariable.goUp')"
        :aria-label="t('globalVariable.goUp')"
        :disabled="path.length === 0"
        @click="goUp"
      >
        <v-icon size="small">mdi-arrow-up-bold</v-icon>
      </v-btn>
      <template v-for="(item, idx) in breadcrumbItems" :key="idx">
        <v-icon v-if="idx > 0" size="x-small" color="grey"
          >mdi-chevron-right</v-icon
        >
        <a
          class="text-body-small global-var-link"
          :class="
            idx === breadcrumbItems.length - 1
              ? 'font-weight-bold text-primary'
              : 'text-medium-emphasis'
          "
          @click="onBreadcrumbClick(item)"
        >
          {{ item.label }}
        </a>
      </template>
    </div>

    <div class="cheat-toolbar cheat-toolbar--flush global-var-toolbar-filters">
      <v-btn-toggle
        v-if="isRoot"
        v-model="rootFilter"
        density="compact"
        variant="tonal"
        color="primary"
        class="global-var-filter"
        mandatory
      >
        <v-btn size="x-small" value="all">{{
          t("globalVariable.filterAll")
        }}</v-btn>
        <v-btn size="x-small" value="rpg">{{
          t("globalVariable.filterRpg")
        }}</v-btn>
        <v-btn size="x-small" value="plugin"
          >{{ t("globalVariable.filterPlugin") }} ({{ pluginCount }})</v-btn
        >
      </v-btn-toggle>
      <v-spacer></v-spacer>
      <v-checkbox
        v-model="autoRefresh"
        density="compact"
        hide-details
        :label="t('globalVariable.autoRefresh')"
      >
      </v-checkbox>
      <v-select
        v-model="refreshIntervalMs"
        :items="refreshIntervalOptions"
        hide-details
        class="global-var-refresh-select"
        :disabled="!autoRefresh"
      >
      </v-select>
      <v-tooltip location="bottom">
        <template #activator="{ props }">
          <v-btn
            v-bind="props"
            size="x-small"
            color="primary"
            variant="text"
            @click="openJsonAdd(null)"
          >
            <v-icon size="small" class="mr-1">mdi-plus</v-icon>
            <span>{{ currentContainerLabel }}</span>
          </v-btn>
        </template>
        <span>{{ t("globalVariable.addInLayer") }}</span>
      </v-tooltip>
    </div>
    <div
      class="d-flex px-1 py-1 text-body-small text-medium-emphasis font-weight-bold global-var-header"
      v-if="!searchActive"
    >
      <div class="global-var-col global-var-col--name">
        {{
          favoritesActive
            ? t("globalVariable.pathHeader")
            : t("globalVariable.nameHeader")
        }}
      </div>
      <div class="global-var-col global-var-col--type">
        {{ t("globalVariable.typeHeader") }}
      </div>
      <div class="global-var-col global-var-col--value">
        {{ t("globalVariable.valueHeader") }}
      </div>
      <div class="global-var-col global-var-col--actions">
        {{ t("globalVariable.actionsHeader") }}
      </div>
    </div>

    <div v-if="!searchActive" class="hide-scrollbar global-var-list">
      <div
        v-for="(item, idx) in pagedEntries"
        :key="rowKey(item, idx)"
        ref="row"
        class="d-flex align-center px-1 py-1 global-var-row"
        :class="{ 'global-var-row-highlight': isHighlighted(item) }"
      >
        <div class="d-flex align-center global-var-col global-var-col--name">
          <v-icon
            size="small"
            class="mr-1"
            :color="item.isContainer ? 'warning' : 'grey'"
          >
            {{ item.icon }}
          </v-icon>
          <span
            class="text-body-medium text-truncate"
            :class="{
              'global-var-name-link': item.isContainer || item.fullPath,
            }"
            :title="item.pathText || item.name"
            @click="onEntryNameClick(item)"
          >
            {{ item.pathText || item.name }}
          </span>
          <v-chip
            v-if="item.isPlugin"
            size="x-small"
            color="primary"
            label
            class="ml-1"
          >
            {{ t("common.plugin") }}
          </v-chip>
        </div>
        <div class="global-var-col global-var-col--type">
          <span class="text-body-small text-medium-emphasis">{{
            item.typeText
          }}</span>
        </div>
        <div class="global-var-col global-var-col--value">
          <template v-if="item.kind === 'boolean' && !item.fullPath">
            <v-checkbox
              :model-value="item.boolValue"
              density="compact"
              hide-details
              @update:model-value="(value) => onBoolInput(item, value)"
              @keydown.stop
            >
            </v-checkbox>
            <span class="text-body-small text-medium-emphasis">{{
              item.preview
            }}</span>
          </template>
          <template v-else-if="item.isEditable && !item.fullPath">
            <v-text-field
              :model-value="item.valueText"
              hide-details
              class="inline-field"
              style="width: 150px"
              @change="onValueInput(item, $event.target.value)"
              @focus="$event.target.select()"
              @keydown.stop
            >
            </v-text-field>
          </template>
          <template v-else>
            <span class="text-body-small text-medium-emphasis text-truncate">{{
              item.preview
            }}</span>
          </template>
        </div>
        <div class="global-var-col global-var-col--actions">
          <v-btn
            v-if="item.fullPath"
            :title="t('globalVariable.jumpToEntry')"
            icon
            size="x-small"
            color="warning"
            @click.stop="jumpToFavorite(item)"
          >
            <v-icon size="small">mdi-target</v-icon>
          </v-btn>
          <v-btn
            v-if="item.isContainer && !item.fullPath"
            :title="t('globalVariable.enter', { name: item.name })"
            icon
            size="x-small"
            color="warning"
            @click.stop="enterEntry(item)"
          >
            <v-icon size="small">mdi-arrow-right-bold</v-icon>
          </v-btn>
          <v-btn
            v-if="item.isContainer && !item.fullPath"
            :title="t('globalVariable.editJson')"
            icon
            size="x-small"
            color="info"
            @click.stop="openJsonEditor(item)"
          >
            <v-icon size="small">mdi-code-json</v-icon>
          </v-btn>
          <v-btn
            v-if="item.isContainer && !item.fullPath"
            :title="t('globalVariable.addChild', { name: item.name })"
            icon
            size="x-small"
            color="primary"
            @click.stop="openJsonAdd(item)"
          >
            <v-icon size="small">mdi-plus</v-icon>
          </v-btn>
          <v-btn
            v-if="!item.isRoot && !item.fullPath"
            :title="t('globalVariable.delete')"
            icon
            size="x-small"
            color="error"
            @click.stop="confirmDeleteEntry(item)"
          >
            <v-icon size="small">mdi-delete</v-icon>
          </v-btn>
          <v-btn
            :title="
              isEntryFavorite(item)
                ? t('globalVariable.favoriteRemove')
                : t('globalVariable.favoriteAdd')
            "
            icon
            size="x-small"
            :color="isEntryFavorite(item) ? 'warning' : 'grey'"
            @click.stop="toggleEntryFavorite(item)"
          >
            <v-icon size="small">{{
              isEntryFavorite(item) ? "mdi-star" : "mdi-star-outline"
            }}</v-icon>
          </v-btn>
          <v-btn
            :title="
              isGlobalWatched(item) ? t('watch.toggleOff') : t('watch.toggleOn')
            "
            icon
            size="x-small"
            :color="isGlobalWatched(item) ? 'warning' : 'grey'"
            @click.stop="toggleGlobalWatch(item)"
          >
            <v-icon size="small">{{
              isGlobalWatched(item) ? "mdi-eye" : "mdi-eye-outline"
            }}</v-icon>
          </v-btn>
        </div>
      </div>

      <div
        v-if="pagedEntries.length === 0"
        class="pa-3 text-body-small text-medium-emphasis"
      >
        <div v-if="favoritesActive">
          <template v-if="search">
            {{ t("globalVariable.noMatchHere", { search: search }) }}
          </template>
          <template v-else>{{ t("globalVariable.noFavorites") }}</template>
        </div>
        <div v-else-if="entriesLoading">
          {{ t("globalVariable.loadingEntries") }}
        </div>
        <div v-else-if="containerError">{{ containerError }}</div>
        <div v-else-if="search">
          {{ t("globalVariable.noMatchHere", { search: search }) }}
          <v-btn
            size="x-small"
            color="warning"
            variant="text"
            @click="toggleDeepSearch"
            >{{ t("globalVariable.deepSearchButton") }}</v-btn
          >
        </div>
        <div v-else>{{ t("globalVariable.emptyContainer") }}</div>
      </div>
    </div>
    <div v-if="searchActive" class="mt-2 global-var-search">
      <div class="text-body-small text-medium-emphasis mb-1">
        {{
          t("globalVariable.deepSearchResults", {
            count: deepSearchResults.length,
          })
        }}
        <span v-if="deepSearchTruncated">{{
          t("globalVariable.truncated", {
            reason: deepSearchLimitReason || t("globalVariable.limitDefault"),
          })
        }}</span>
      </div>
      <div class="hide-scrollbar global-var-list">
        <div
          v-for="(result, idx) in deepSearchResults"
          :key="'deep-' + idx"
          class="d-flex align-center px-1 py-1 global-var-deep-row"
        >
          <v-icon
            size="small"
            class="mr-1"
            :color="result.isContainer ? 'warning' : 'grey'"
          >
            {{ result.icon }}
          </v-icon>
          <div class="flex-grow-1" style="min-width: 0">
            <div class="text-body-small text-truncate" :title="result.pathText">
              {{ result.pathText }}
            </div>
            <div class="text-body-small text-medium-emphasis text-truncate">
              {{ result.typeText }} · {{ result.preview }}
            </div>
          </div>
          <v-btn
            icon
            size="x-small"
            color="warning"
            :title="t('globalVariable.jumpToEntry')"
            @click.stop="jumpToSearchResult(result)"
          >
            <v-icon size="small">mdi-target</v-icon>
          </v-btn>
        </div>
        <div
          v-if="deepSearchResults.length === 0"
          class="pa-3 text-body-small text-medium-emphasis"
        >
          {{
            deepSearching
              ? t("globalVariable.searching")
              : t("globalVariable.noDeepMatch", {
                  depth: searchLimits.maxDepth,
                })
          }}
        </div>
      </div>
    </div>

    <pagination-footer
      v-else
      v-model:page="pagination.page"
      v-model:items-per-page="pagination.itemsPerPage"
      :total="totalCount"
      :page-count="pageCount"
      :items-per-page-options="itemsPerPageOptions"
      :show-pagination="showPagination"
      select-width="96px"
      wrapper-class="mt-1"
      @jump="jumpToPage"
    >
    </pagination-footer>
    <global-variable-json-dialog
      :dialog="jsonDialog"
      @close="closeJsonDialog"
      @submit="submitJsonDialog"
    ></global-variable-json-dialog>
    <global-variable-limits-dialog
      :dialog="limitsDialog"
      @close="limitsDialog.show = false"
      @reset="resetSearchLimits"
      @save="saveSearchLimits"
    ></global-variable-limits-dialog>
  </v-card>
</template>

<script lang="ts">
import GlobalVariableJsonDialog from "../components/GlobalVariableJsonDialog.vue";
import { PollingTimer, stopPollingTimer } from "../js/PollingTimer.js";
import type { PollingTimerHandle } from "../js/PollingTimer.js";
import GlobalVariableLimitsDialog from "../components/GlobalVariableLimitsDialog.vue";
import PaginationFooter from "../components/PaginationFooter.vue";
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SearchField from "../components/SearchField.vue";
import { Alert } from "../js/AlertHelper.js";
import { KeyValueStorage } from "../js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../js/SettingsPath.js";
import { getItemsPerPageOptions, paginate } from "../js/PaginationHelper.js";
import { t } from "../js/strings.js";
import { tablePanelMixin } from "../js/TablePanelMixin.js";
import { watchListMixin } from "../js/WatchListMixin.js";
import { resolveGameWindow } from "../js/WatchService.js";
import { defineComponent, markRaw } from "../libs/vue.js";
import {
  ROOT_FILTERS,
  SEARCH_LIMITS,
  invalidateRootScanCache,
  resolvePathValue,
  scanRootGlobalsCached,
} from "../js/GlobalObjectHelper.js";
import {
  globalVariableEditMethods,
  globalVariableFavoriteMethods,
} from "../js/global-object/panel-actions.js";
import { globalVariableSearchMethods } from "../js/global-object/search-actions.js";
import {
  buildBreadcrumbItems,
  buildEntries as buildEntryRows,
  buildFavoriteRows,
  entriesShallowEqual,
  filterEntries,
  filterFavoriteRows,
  findPageOfKey as findEntryPage,
  normalizeFavoritePaths,
} from "../js/GlobalVariableRows.js";

function nowMs() {
  return typeof performance !== "undefined" &&
    typeof performance.now === "function"
    ? performance.now()
    : 0;
}

// 独立作弊窗口里 window 是子窗口；全局变量面板始终以游戏窗口为根。
function globalRoot() {
  return resolveGameWindow() || (typeof window !== "undefined" ? window : {});
}

// 轻量耗时统计：在 DevTools Performance 面板里能看到对应的 measure，
// 用于对比优化前后的点击耗时构成。
function measureFrom(name: any, startMs: any) {
  if (
    !startMs ||
    typeof performance === "undefined" ||
    typeof performance.measure !== "function"
  ) {
    return;
  }

  try {
    performance.measure(name, startMs);
  } catch (error: any) {
    // 忽略异常，统计不影响功能
  }
}

export default defineComponent({
  name: "GlobalVariablePanel",

  mixins: [tablePanelMixin, watchListMixin],

  components: {
    GlobalVariableJsonDialog,
    GlobalVariableLimitsDialog,
    PaginationFooter,
    PanelHeader,
    RefreshButton,
    SearchField,
  },

  props: {
    initialPath: {
      type: Array,
      default: () => [],
    },
  },

  data() {
    return {
      // 搜索
      deepSearch: false,
      searchTimer: null as any,
      deepSearchResults: [] as any[],
      deepSearchTruncated: false,
      deepSearchLimitReason: "",
      deepSearching: false,

      // 深度搜索上限（可在对话框里修改并持久化）
      searchLimits: { ...SEARCH_LIMITS },
      limitsDialog: { show: false, ...SEARCH_LIMITS },
      limitStorage: null as any,

      // 顶层筛选（取值与 ROOT_FILTERS 相同：all / rpg / plugin）
      rootFilter: ROOT_FILTERS.all,
      rootScan: { rpg: [], plugin: [] },
      pluginNameMap: {},

      // 当前所在层
      path: [] as any[],
      container: null as any,
      containerError: "",
      entries: [] as any[],
      highlightKey: null as any,

      // 全局变量面板用自己的列表高度规则，不参与「每页自动」。
      autoPageSizeEnabled: false,

      // 收藏（完整路径）与「只看收藏」视图
      favoritePaths: [] as any[],
      showFavoritesOnly: false,
      // 收藏视图里的值直接读 window，不在 entries 里；自动刷新时靠它触发重算
      favoritesTick: 0,

      // 编辑历史（仅内存，不落盘）
      undoStack: [] as any[],

      // 初始加载（设置文件读取 / window 扫描 / 构建列表）推迟到首帧之后，
      // 点击「全局变量」时只做状态初始化与骨架渲染
      entriesLoading: true,
      initialLoadPending: false,
      initialLoaded: false,
      initialIdleHandle: null as any,
      initialLoadTimer: null as any,

      // 自动刷新
      autoRefresh: true,
      refreshIntervalMs: 2000,
      refreshTimer: null as PollingTimerHandle,

      // 分页
      pagination: { page: 1, itemsPerPage: 50 },
      // 进入 $dataItems 等大数组时行数可能上万，去掉「全部」避免一次渲染。
      allItemsPerPageOption: false,
      panelStateExtraKeys: [
        "rootFilter",
        "autoRefresh",
        "refreshIntervalMs",
        "favoritePaths",
        "showFavoritesOnly",
      ],

      // JSON 编辑对话框
      jsonDialog: {
        show: false,
        mode: "edit",
        title: "",
        keyText: "",
        requireKey: false,
        text: "",
        error: "",
        targetKey: null as any,
      },
    };
  },

  created() {
    this.limitStorage = new KeyValueStorage(
      getCheatSettingsPath("global-search.json"),
    );
    this.container = markRaw(globalRoot());
    // 注意：设置文件读取 / window 扫描 / 构建列表都不在 created 里做，
    // 见 scheduleInitialLoad —— 重活推迟到首帧之后的空闲任务。
  },

  mounted() {
    // panel-state.json 可能被旧版本 / 手工改成任意结构，先收敛收藏路径。
    this.favoritePaths = normalizeFavoritePaths(this.favoritePaths);

    // 兜底：即使没有被 keep-alive 缓存（activated 不触发）也能完成初始加载
    this.scheduleInitialLoad();
  },

  activated() {
    if (this.initialLoaded) {
      // 切回本面板：同步刷新当前层并恢复自动刷新
      this.refresh(true);
      this.restartAutoRefresh();
    } else {
      // 首次挂载（mounted 已经调度过，这里是幂等兜底）或加载被取消后切回
      this.scheduleInitialLoad();
    }
  },

  deactivated() {
    // 面板被缓存隐藏：暂停自动刷新，取消尚未执行的搜索 / 初始加载
    this.stopAutoRefresh();
    this.clearSearchTimer();
    this.cancelDeepSearch();
    this.cancelInitialLoad();
  },

  beforeUnmount() {
    this.stopAutoRefresh();
    this.clearSearchTimer();
    this.cancelDeepSearch();
    this.cancelInitialLoad();
  },

  watch: {
    search() {
      this.scheduleSearch(!this.__restoringPanelState);
    },

    deepSearch() {
      this.deepSearchResults = [];
      this.deepSearchTruncated = false;
      this.deepSearchLimitReason = "";
      this.scheduleSearch(!this.__restoringPanelState);
    },

    rootFilter() {
      // 恢复面板状态时不要用 navigateTo 清掉刚恢复的搜索词 / 分页
      if (this.isRoot && !this.__restoringPanelState) {
        this.navigateTo([], {});
      }
    },

    showFavoritesOnly() {
      if (!this.__restoringPanelState) {
        this.pagination.page = 1;
      }
    },

    autoRefresh() {
      this.restartAutoRefresh();
    },

    initialPath(value: unknown) {
      this.focusInitialPath(value);
    },

    refreshIntervalMs() {
      this.restartAutoRefresh();
    },
  },

  computed: {
    panelStateId() {
      return "global-variables";
    },

    refreshIntervalOptions() {
      return [
        { title: t("common.seconds", { count: 1 }), value: 1000 },
        { title: t("common.seconds", { count: 2 }), value: 2000 },
        { title: t("common.seconds", { count: 5 }), value: 5000 },
      ];
    },

    itemsPerPageOptions() {
      return getItemsPerPageOptions(false, false);
    },

    isRoot() {
      return this.path.length === 0;
    },

    pluginCount() {
      return this.rootScan.plugin.length;
    },

    currentContainerLabel() {
      return Array.isArray(this.container)
        ? t("globalVariable.addElement")
        : t("globalVariable.addProperty");
    },

    breadcrumbItems() {
      return buildBreadcrumbItems(this.path, t("globalVariable.title"));
    },

    // 深度搜索生效时，用搜索结果替换当前层列表
    searchActive() {
      return this.deepSearch && String(this.search || "").trim() !== "";
    },

    filteredEntries() {
      return filterEntries(this.entries, this.search);
    },

    // 收藏视图与深度搜索结果互斥：搜索生效时优先显示搜索结果。
    favoritesActive() {
      return this.showFavoritesOnly && !this.searchActive;
    },

    favoriteRows() {
      // 显式依赖 favoritesTick，让自动刷新后的当前值进入重算。
      void this.favoritesTick;
      return buildFavoriteRows(this.favoritePaths, globalRoot());
    },

    filteredFavoriteRows() {
      return filterFavoriteRows(this.favoriteRows, this.search);
    },

    // 0 表示「全部」
    effectiveItemsPerPage() {
      const perPage = Number(this.pagination.itemsPerPage);
      return Number.isFinite(perPage) && perPage > 0 ? perPage : 0;
    },

    totalCount() {
      return this.favoritesActive
        ? this.filteredFavoriteRows.length
        : this.filteredEntries.length;
    },

    pagedEntries() {
      const source = this.favoritesActive
        ? this.filteredFavoriteRows
        : this.filteredEntries;

      return paginate(
        source,
        this.pagination.page,
        this.pagination.itemsPerPage,
      );
    },

    showPagination() {
      return this.pageCount > 1;
    },
  },

  methods: {
    ...globalVariableFavoriteMethods,
    ...globalVariableEditMethods,
    ...globalVariableSearchMethods,
    t,

    // ---------- 初始加载（推迟到首帧之后） ----------

    // 用空闲回调把「读设置文件 + 扫描 window + 构建列表」挪出点击关键路径：
    // 点击「全局变量」时只同步渲染骨架，列表在首帧之后填充。
    scheduleInitialLoad() {
      if (this.initialLoadPending || this.initialLoaded) {
        return;
      }

      this.initialLoadPending = true;

      const run = () => {
        this.initialIdleHandle = null;
        this.initialLoadTimer = null;

        if (!this.initialLoadPending) {
          // 面板已切走 / 关闭，加载被取消
          return;
        }

        this.initialLoadPending = false;
        this.runInitialLoad();
      };

      if (typeof window.requestIdleCallback === "function") {
        this.initialIdleHandle = window.requestIdleCallback(run, {
          timeout: 100,
        });
      } else {
        this.initialLoadTimer = window.setTimeout(run, 0);
      }
    },

    cancelInitialLoad() {
      if (
        this.initialIdleHandle !== null &&
        typeof window.cancelIdleCallback === "function"
      ) {
        window.cancelIdleCallback(this.initialIdleHandle);
      }

      if (this.initialLoadTimer !== null) {
        window.clearTimeout(this.initialLoadTimer);
      }

      this.initialIdleHandle = null;
      this.initialLoadTimer = null;
      this.initialLoadPending = false;
    },

    runInitialLoad() {
      const startedAt = nowMs();

      try {
        this.loadSearchLimits();
        this.reloadRootGlobals();
        this.initialLoaded = true;
        this.rebuildEntries();
        this.restartAutoRefresh();

        if (typeof this.focusInitialPath === "function") {
          this.focusInitialPath(this.initialPath);
        }

        // 加载期间用户已经在搜索框输入了内容时补一次深度搜索
        if (this.searchActive) {
          this.scheduleSearch();
        }
      } catch (error: any) {
        this.containerError = t("globalVariable.initFailed", {
          message: String((error && error.message) || error),
        });
      } finally {
        this.entriesLoading = false;
        measureFrom("GlobalVariablePanel.initialLoad", startedAt);
      }
    },

    reloadRootGlobals(force = false) {
      const startedAt = nowMs();

      if (force) {
        invalidateRootScanCache();
      }

      this.rootScan = scanRootGlobalsCached(globalRoot());

      const map: Record<string, boolean> = {};
      this.rootScan.plugin.forEach((name: any) => {
        map[name] = true;
      });
      this.pluginNameMap = map;
      measureFrom("GlobalVariablePanel.rootScan", startedAt);
    },

    reloadAll() {
      this.reloadRootGlobals(true);
      this.rebuildEntries();
      Alert.success(t("globalVariable.reloaded"));
    },

    // 把当前路径解析成真实对象（游戏窗口为根）
    resolveContainer() {
      const result = resolvePathValue(globalRoot(), this.path);

      if (!result.ok) {
        this.containerError = t("globalVariable.pathUnreadable", {
          message: result.message,
        });
        this.container = null;
        return false;
      }

      // 属性可能在游戏运行时被 delete / 置空。markRaw(null/undefined)
      // 会直接抛 TypeError，自动刷新每个周期都会中断，列表静默冻结。
      const value = result.value;

      if (
        value === null ||
        (typeof value !== "object" && typeof value !== "function")
      ) {
        this.containerError = t("globalVariable.pathEmpty");
        this.container = null;
        return false;
      }

      this.containerError = "";
      this.container = markRaw(value);
      return true;
    },

    rebuildEntries() {
      // 收藏视图不经过 entries，也要在每次刷新时重新读取当前值。
      this.favoritesTick += 1;

      if (!this.resolveContainer()) {
        if (this.entries.length > 0) {
          this.entries = [];
        }
        return;
      }

      const next = this.buildEntries();

      // 值没有变化时复用旧数组：自动刷新默认每 2 秒跑一次，
      // 直接整体替换会触发整列表的全量 diff 与重渲染。
      if (entriesShallowEqual(this.entries, next)) {
        return;
      }

      this.entries = next;
    },

    buildEntries() {
      return buildEntryRows({
        container: this.container,
        atRoot: this.path.length === 0,
        rootScan: this.rootScan,
        rootFilter: this.rootFilter,
        pluginNameMap: this.pluginNameMap,
      });
    },

    // ---------- 导航 ----------

    navigateTo(newPath: any, options: { highlightKey?: any } = {}) {
      this.path = Array.isArray(newPath) ? newPath.slice() : [];
      this.rebuildEntries();

      // 先清空搜索，再按「未过滤」的列表算页码。
      // 之前顺序反了：用带搜索词的 filteredEntries 算页，清空后列表变长，
      // 高亮目标经常不在当前页。
      this.search = "";
      this.deepSearchResults = [];
      this.deepSearchTruncated = false;
      this.deepSearchLimitReason = "";

      const highlightKey = options.highlightKey;
      this.highlightKey =
        highlightKey === undefined || highlightKey === null
          ? null
          : String(highlightKey);

      const page =
        this.highlightKey === null ? 1 : this.findPageOfKey(this.highlightKey);

      // 清空搜索会触发 watcher 把分页重置到第 1 页；分页定位放到下一次
      // tick。滚动还要再等一帧，否则 $refs.row 仍是旧页的 DOM。
      this.$nextTick(() => {
        this.pagination.page = page;

        if (this.highlightKey !== null) {
          this.$nextTick(() => this.scrollToHighlight());
        }
      });
    },

    goUp() {
      if (this.path.length === 0) {
        return;
      }

      this.navigateTo(this.path.slice(0, -1));
    },

    onBreadcrumbClick(item: any) {
      this.navigateTo(item.path);
    },

    enterEntry(entry: any) {
      if (!entry || !entry.isContainer) {
        return;
      }

      this.navigateTo([...this.path, entry.key]);
    },

    globalEntryPath(item: any): string[] {
      const full =
        item && Array.isArray(item.fullPath)
          ? item.fullPath
          : [...this.path, item && item.key];

      return full.map((key: any) => String(key));
    },

    isGlobalWatched(item: any): boolean {
      return this.isWatched("global", undefined, {
        path: this.globalEntryPath(item),
      });
    },

    toggleGlobalWatch(item: any) {
      this.toggleWatch("global", undefined, {
        path: this.globalEntryPath(item),
      });
    },

    focusInitialPath(value: unknown) {
      const path = Array.isArray(value)
        ? value.map((key) => String(key)).filter((key) => key.length > 0)
        : [];

      if (path.length === 0) {
        return;
      }

      this.navigateTo(path.slice(0, -1), {
        highlightKey: path[path.length - 1],
      });
    },

    // 重新读取当前层的值（force=true 时忽略输入框焦点保护）
    refresh(force = false) {
      if (!force && this.isEditingInput()) {
        return;
      }

      this.rebuildEntries();
    },

    // ---------- 自动刷新 ----------

    restartAutoRefresh() {
      this.stopAutoRefresh();

      if (!this.autoRefresh) {
        return;
      }

      const interval = Number(this.refreshIntervalMs);
      if (!Number.isFinite(interval) || interval <= 0) {
        return;
      }

      this.refreshTimer = new PollingTimer(() => {
        if (this.jsonDialog.show) {
          return;
        }

        this.refresh(false);
      }, interval);
      this.refreshTimer.start();
    },

    stopAutoRefresh() {
      this.refreshTimer = stopPollingTimer(this.refreshTimer);
    },

    // ---------- 分页 / 列表行辅助 ----------

    findPageOfKey(key: any) {
      return findEntryPage(
        this.filteredEntries,
        key,
        this.effectiveItemsPerPage,
      );
    },

    scrollToHighlight() {
      if (this.highlightKey === null) {
        return;
      }

      const index = this.pagedEntries.findIndex(
        (item: any) => String(item.key) === String(this.highlightKey),
      );

      if (index < 0) {
        return;
      }

      const rowRefs = this.$refs.row;
      const rows = Array.isArray(rowRefs) ? rowRefs : rowRefs ? [rowRefs] : [];
      const row = rows[index];
      const element = row && row.$el ? row.$el : row;

      if (element && typeof element.scrollIntoView === "function") {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    },

    rowKey(item: any, index: any) {
      return `${String(item.key)}-${index}`;
    },

    isHighlighted(item: any) {
      return (
        this.highlightKey !== null && String(item.key) === this.highlightKey
      );
    },
  },
});
</script>
