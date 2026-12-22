<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="panelTitle" :icon="panelIcon">
      <template #actions>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <div class="cheat-toolbar">
      <search-field v-model="search" class="flex-grow-1"></search-field>
      <v-tooltip location="bottom">
        <template #activator="{ props }">
          <v-btn
            v-bind="props"
            :color="allFilteredLocked ? 'warning' : 'grey'"
            icon
            size="small"
            variant="text"
            :aria-label="
              allFilteredLocked ? t('items.unlockAll') : t('items.lockAll')
            "
            @click="toggleAllFilteredLocks"
          >
            <v-icon>{{
              allFilteredLocked ? "mdi-lock-open-variant" : "mdi-lock"
            }}</v-icon>
          </v-btn>
        </template>
        <span>{{
          allFilteredLocked ? t("items.unlockAll") : t("items.lockAll")
        }}</span>
      </v-tooltip>
      <lock-filter-button v-model="lockFilter" size="small">
      </lock-filter-button>
      <favorite-filter-button
        v-model="favoriteFilter"
        size="small"
      ></favorite-filter-button>
      <v-btn
        class="items-filter-toggle"
        size="small"
        variant="text"
        :color="filtersOpen || activeFilterCount > 0 ? 'primary' : undefined"
        prepend-icon="mdi-tune-variant"
        :aria-expanded="filtersOpen ? 'true' : 'false'"
        @click="filtersOpen = !filtersOpen"
      >
        {{ t("common.filters") }}
        <span v-if="activeFilterCount > 0" class="cheat-filter-toggle__count">
          {{ activeFilterCount }}
        </span>
      </v-btn>
      <v-select
        v-model="sortMode"
        :items="sortOptions"
        item-title="title"
        item-value="value"
        :label="t('items.sortBy')"
        hide-details
        class="items-sort-select"
        @keydown.stop
      >
      </v-select>
    </div>

    <div
      class="cheat-filter-row cheat-filter-row--items"
      :class="{ 'is-open': filtersOpen }"
    >
      <v-checkbox
        v-model="excludeNameless"
        density="compact"
        hide-details
        :label="t('items.hideNameless')"
      >
      </v-checkbox>
      <table-display-toggles
        v-model:hide-ids="hideIds"
        :show-images="false"
      ></table-display-toggles>
      <v-checkbox
        v-model="onlyOwnedItems"
        density="compact"
        hide-details
        :label="t('items.onlyOwned')"
      >
      </v-checkbox>
      <v-select
        v-model="typeFilter"
        :items="typeOptions"
        item-title="title"
        item-value="value"
        :label="t('items.filterType')"
        hide-details
        class="items-filter-select"
        @keydown.stop
      >
      </v-select>
      <v-checkbox
        v-model="showPrice"
        density="compact"
        hide-details
        :label="t('items.showPrice')"
      >
      </v-checkbox>
      <v-checkbox
        v-model="showEffects"
        density="compact"
        hide-details
        :label="t('items.showEffects')"
      >
      </v-checkbox>
      <v-checkbox
        v-model="showParams"
        density="compact"
        hide-details
        :label="t('items.showParams')"
      >
      </v-checkbox>
      <v-checkbox
        v-model="showIcons"
        density="compact"
        hide-details
        :label="t('items.showIcons')"
      >
      </v-checkbox>
      <v-checkbox
        v-model="showNumbers"
        density="compact"
        hide-details
        :label="t('items.showNumbers')"
      >
      </v-checkbox>
      <v-checkbox
        v-model="favoriteFirst"
        density="compact"
        hide-details
        :label="t('items.favoriteFirst')"
      >
      </v-checkbox>
    </div>

    <v-data-table
      v-if="tableHeaders && autoItemsPerPage > 0"
      class="items-table"
      density="compact"
      :no-data-text="t('common.noData')"
      :headers="tableHeaders"
      :items="pagedTableItems"
      :items-per-page="-1"
      disable-sort
    >
      <template #item.name="{ item }">
        <tcg-card-tooltip
          :kind="item.kind"
          :record-id="item.id"
          :label="item.name"
          :show-asset="showIcons"
        >
          <span :class="{ 'cheat-watch-highlight': item.id === highlightId }">{{
            item.name
          }}</span>
        </tcg-card-tooltip>
        <span
          v-if="!hideIds && item.id"
          class="text-caption text-medium-emphasis ml-1"
          >#{{ item.id }}</span
        >
      </template>
      <template #item.amount="{ item }">
        <input
          class="inline-field inline-field-input"
          type="text"
          inputmode="numeric"
          :value="item.amount"
          @input="onAmountInput(item, $event)"
          @change="onItemChange(item)"
          @focus="onAmountFocus($event)"
          @keydown.stop
        />
      </template>
      <template #item.lock="{ item }">
        <button
          type="button"
          class="cheat-row-action"
          :class="{ 'is-active': item.lockEnabled }"
          :title="item.lockEnabled ? t('items.unlock') : t('items.lock')"
          :aria-label="item.lockEnabled ? t('items.unlock') : t('items.lock')"
          @click.stop="toggleItemLock(item)"
        >
          <i
            class="mdi cheat-row-action__icon"
            :class="item.lockEnabled ? 'mdi-lock' : 'mdi-lock-open-variant'"
            aria-hidden="true"
          ></i>
        </button>
      </template>
      <template #item.watch="{ item }">
        <button
          type="button"
          class="cheat-row-action"
          :class="{ 'is-active': isWatched(item.kind, item.id) }"
          :title="
            isWatched(item.kind, item.id)
              ? t('watch.toggleOff')
              : t('watch.toggleOn')
          "
          :aria-label="
            isWatched(item.kind, item.id)
              ? t('watch.toggleOff')
              : t('watch.toggleOn')
          "
          @click.stop="toggleWatch(item.kind, item.id)"
        >
          <i
            class="mdi cheat-row-action__icon"
            :class="
              isWatched(item.kind, item.id) ? 'mdi-eye' : 'mdi-eye-outline'
            "
            aria-hidden="true"
          ></i>
        </button>
      </template>
      <template #item.favorite="{ item }">
        <button
          type="button"
          class="cheat-row-action"
          :class="{ 'is-active': item.favorite }"
          :title="
            item.favorite ? t('common.favoriteRemove') : t('common.favoriteAdd')
          "
          :aria-label="
            item.favorite ? t('common.favoriteRemove') : t('common.favoriteAdd')
          "
          @click.stop="toggleFavorite(item)"
        >
          <i
            class="mdi cheat-row-action__icon"
            :class="item.favorite ? 'mdi-star' : 'mdi-star-outline'"
            aria-hidden="true"
          ></i>
        </button>
      </template>
      <template #bottom>
        <pagination-footer
          v-model:page="pagination.page"
          v-model:items-per-page="pagination.itemsPerPage"
          :auto-items-per-page="autoItemsPerPage"
          :total="totalCount"
          :page-count="pageCount"
          :items-per-page-options="itemsPerPageOptions"
          @jump="jumpToPage"
        >
        </pagination-footer>
      </template>
    </v-data-table>
  </v-card>
</template>

<script lang="ts">
import LockFilterButton from "../components/LockFilterButton.vue";
import { PollingTimer, stopPollingTimer } from "../js/PollingTimer.js";
import type { PollingTimerHandle } from "../js/PollingTimer.js";
import FavoriteFilterButton from "../components/FavoriteFilterButton.vue";
import PaginationFooter from "../components/PaginationFooter.vue";
import { t } from "../js/strings.js";
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SearchField from "../components/SearchField.vue";
import TableDisplayToggles from "../components/TableDisplayToggles.vue";
import TcgCardTooltip from "../components/TcgCardTooltip.vue";
import { defineComponent, markRaw, toRaw } from "../libs/vue.js";
import { isPartyReady, requirePartyReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { watchListMixin } from "../js/WatchListMixin.js";
import {
  buildItemLocksPayload,
  itemLockKey,
  normalizeItemAmount,
} from "../js/ItemLockHelper.js";
import {
  ITEM_TYPE_ALL,
  buildItemTypeOptions,
  matchesItemType,
} from "../js/ItemTypeFilter.js";
import {
  AUTO_PAGE_MIN_ROWS,
  computeAutoItemsPerPage,
} from "../js/AutoPageSize.js";
import { LOCK_FILTER_ALL, matchesLockFilter } from "../js/LockFilter.js";
import {
  FAVORITE_FILTER_ALL,
  matchesFavoriteFilter,
} from "../js/FavoriteFilter.js";
import { FavoriteService } from "../js/FavoriteService.js";
import { LockService } from "../js/LockService.js";
import { subscribeSettingsChanged } from "../js/CrossWindowState.js";
import { createKeywordMatcher } from "../js/SearchFilter.js";
import { tablePanelMixin } from "../js/TablePanelMixin.js";

const NAME_COLLATOR = new Intl.Collator();

function readDataSystem() {
  try {
    return typeof $dataSystem === "undefined" ? null : $dataSystem;
  } catch (error: any) {
    return null;
  }
}

type ItemKind = "item" | "weapon" | "armor";

type ItemTableData = {
  excludeNameless: boolean;
  onlyOwnedItems: boolean;
  showPrice: boolean;
  showEffects: boolean;
  showParams: boolean;
  showIcons: boolean;
  showNumbers: boolean;
  favoriteFirst: boolean;
  filtersOpen: boolean;
  sortMode: string;
  lockFilter: string;
  favoriteFilter: string;
  typeFilter: string;
  tableItems: any[];
  allItemsPerPageOption: boolean;
  autoItemsPerPage: number;
  panelStateExtraKeys: string[];
  highlightId: number;
  highlightTimer: ReturnType<typeof setTimeout> | null;
  // 由 startLockSync / stopLockSync 在运行时挂到组件实例上，不属于 data。
  __itemLockSyncTimer?: PollingTimerHandle;
  __unsubscribeLockSettings?: (() => void) | null;
  // gameDataWatcherMixin 的运行时状态：父面板被 keep-alive 隐藏时由它转发。
  __gameDataActive?: boolean;
  __gameDataDirty?: boolean;
  __gameDataRefreshTimer?: ReturnType<typeof setTimeout> | null;
  __clearGameDataRefreshTimer?: () => void;
  __scheduleGameDataRefresh?: () => void;
  __lockedSyncTable?: any[] | null;
  __lockedSyncItems?: any[] | null;
};

export default defineComponent({
  name: "ItemTableTab",

  mixins: [tablePanelMixin, gameDataWatcherMixin, watchListMixin],

  components: {
    LockFilterButton,
    FavoriteFilterButton,
    PaginationFooter,
    PanelHeader,
    RefreshButton,
    SearchField,
    TableDisplayToggles,
    TcgCardTooltip,
  },

  data(): ItemTableData {
    return {
      excludeNameless: true,
      onlyOwnedItems: false,
      showPrice: false,
      showEffects: false,
      showParams: false,
      showIcons: true,
      showNumbers: true,
      favoriteFirst: false,
      filtersOpen: false,
      sortMode: "id",
      lockFilter: LOCK_FILTER_ALL,
      favoriteFilter: FAVORITE_FILTER_ALL,
      typeFilter: ITEM_TYPE_ALL,
      tableItems: [] as any[],
      // 首屏先只渲染工具栏，挂载时按面板高度估算行数后再渲染表格，
      // 避免先按最小行数建一次表格、下一帧再整表重渲染。
      autoItemsPerPage: 0,
      highlightId: 0,
      highlightTimer: null as ReturnType<typeof setTimeout> | null,
      // 物品数据库可以有上千条，去掉「全部」避免一次渲染全部行。
      allItemsPerPageOption: false,
      panelStateExtraKeys: [
        "excludeNameless",
        "onlyOwnedItems",
        "showPrice",
        "showEffects",
        "showParams",
        "showIcons",
        "showNumbers",
        "favoriteFirst",
        "sortMode",
        "lockFilter",
        "favoriteFilter",
        "typeFilter",
      ],
    };
  },

  props: {
    stateKey: {
      type: String,
      default: "item",
    },
    panelTitle: {
      type: String,
      default: "",
    },
    panelIcon: {
      type: String,
      default: "mdi-bag-personal-outline",
    },
    items: {
      type: Array,
      default: () => [],
    },
    headers: {
      type: Array,
      default: () => [],
    },
    asTableData: {
      type: Function,
    },
    searchableAttrs: {
      type: Array,
      default: () => [],
    },
    initialItemId: {
      type: Number,
      default: 0,
    },
  },

  watch: {
    items: {
      immediate: true,
      handler() {
        this.initializeVariables();
      },
    },
    initialItemId(value: number) {
      this.focusInitialItem(value);
    },
  },

  mounted() {
    this.primeAutoPageSize();
    this.startLockSync();
    // 面板状态在 mixin 的 mounted 里恢复；这里再校验一次类型筛选是否还存在于
    // 当前数据（例如换了游戏 / 数据被插件改写）。
    this.ensureTypeFilter();

    if (typeof this.focusInitialItem === "function") {
      this.focusInitialItem(this.initialItemId);
    }
  },

  created() {
    // 另一个窗口改了物品锁定表或收藏：重建行 / 刷新星标。
    this.__unsubscribeLockSettings = subscribeSettingsChanged((kind) => {
      if (kind === "favorites") {
        FavoriteService.reload();
        this.syncFavoriteFlags();
        return;
      }

      if (kind === "locks") {
        this.initializeVariables();
      }
    });

    if (typeof this.focusInitialItem === "function") {
      this.focusInitialItem(this.initialItemId);
    }
  },

  // ItemTableTab 是 keep-alive 面板的子组件，不会收到 activated / deactivated；
  // 父面板 ItemDatabasePanel 会在自己的生命周期里转发 startLockSync / stopLockSync。
  beforeUnmount() {
    this.stopLockSync();
    this.clearInitialHighlight();

    if (this.__unsubscribeLockSettings) {
      this.__unsubscribeLockSettings();
      this.__unsubscribeLockSettings = null;
    }
  },

  computed: {
    tableHeaders() {
      const hidden = new Set<string>();

      if (!this.showPrice || !this.showNumbers) hidden.add("price");
      if (!this.showEffects) hidden.add("effects");
      if (!this.showParams || !this.showNumbers) hidden.add("params");

      return [
        ...this.headers.filter((header: any) => !hidden.has(header.key)),
        {
          title: t("items.amount"),
          key: "amount",
        },
        {
          title: "",
          key: "watch",
          sortable: false,
          width: 44,
        },
        {
          title: t("common.favorite"),
          key: "favorite",
          sortable: false,
          width: 44,
        },
        {
          title: t("items.lock"),
          key: "lock",
          sortable: false,
          width: 72,
        },
      ];
    },

    panelStateId() {
      return `item-table-${this.stateKey}`;
    },

    itemKind(): ItemKind {
      const kind = this.stateKey as ItemKind;

      return ["item", "weapon", "armor"].includes(kind) ? kind : "item";
    },

    allFilteredLocked() {
      return this.areAllFilteredLocked();
    },

    // 窄窗口下筛选区会被收进按钮，用角标提示有多少项偏离默认值，
    // 避免用户忘了还有隐藏的筛选 / 显示选项在生效。
    activeFilterCount() {
      let count = 0;

      if (!this.excludeNameless) count += 1;
      if (this.onlyOwnedItems) count += 1;
      if (this.typeFilter !== ITEM_TYPE_ALL) count += 1;
      if (this.showPrice) count += 1;
      if (this.showEffects) count += 1;
      if (this.showParams) count += 1;
      if (!this.showIcons) count += 1;
      if (!this.showNumbers) count += 1;
      if (this.favoriteFirst) count += 1;
      if (this.hideIds) count += 1;

      return count;
    },

    typeOptions() {
      return this.buildTypeOptions();
    },

    sortOptions() {
      return [
        { title: t("items.sortId"), value: "id" },
        { title: t("items.sortName"), value: "name" },
        { title: t("items.sortAmount"), value: "amount" },
        { title: t("items.sortPrice"), value: "price" },
      ];
    },

    filteredTableItems(): any[] {
      const haystack = String(this.search ?? "").trim();
      const matcher = createKeywordMatcher(this.search);
      const items = this.tableItems.filter((item: any) => {
        if (this.excludeNameless && !item.name) {
          return false;
        }

        if (this.onlyOwnedItems && item.amount === 0) {
          return false;
        }

        if (!matchesLockFilter(this.lockFilter, item.lockEnabled)) {
          return false;
        }

        if (!matchesFavoriteFilter(this.favoriteFilter, item.favorite)) {
          return false;
        }

        if (!matchesItemType(this.itemKind, item._item, this.typeFilter)) {
          return false;
        }

        if (haystack) {
          // 行初始化时已经生成小写搜索文本；手工构造的行退回按字段拼接。
          const text =
            typeof item._searchText === "string"
              ? item._searchText
              : this.searchableAttrs
                  .map((attr: string) => String(item[attr] ?? ""))
                  .join(" ");

          if (!matcher(text)) {
            return false;
          }
        }

        return true;
      });

      return this.sortTableItems(items);
    },
  },

  methods: {
    t,

    // 首次挂载时表格还没渲染，无法用 measureAutoPageLayout 量 tbody 行高。
    // 用紧凑表格的固定行高估算每页行数，让首帧直接渲染最终行数的一页；
    // 之后 autoPageSizeMixin 的 rAF 测量仍会用真实行高校正（例如换主题 / 字体）。
    primeAutoPageSize() {
      const root = this.$el;
      const pane =
        root && typeof root.closest === "function"
          ? root.closest(".cheat-panel-scroll")
          : null;

      if (
        !pane ||
        typeof window === "undefined" ||
        typeof Element === "undefined"
      ) {
        this.autoItemsPerPage = AUTO_PAGE_MIN_ROWS;
        return;
      }

      const style = window.getComputedStyle(pane);
      const paddingTop = Number.parseFloat(style.paddingTop) || 0;
      const paddingBottom = Number.parseFloat(style.paddingBottom) || 0;
      const paneRect = pane.getBoundingClientRect();
      let lastBottom = paneRect.top + paddingTop;

      for (const child of Array.from(root.children || [])) {
        if (!(child instanceof Element)) {
          continue;
        }

        const childStyle = window.getComputedStyle(child);

        if (
          childStyle.display === "none" ||
          childStyle.visibility === "hidden"
        ) {
          continue;
        }

        const rect = child.getBoundingClientRect();

        if (!rect || rect.height <= 0) {
          continue;
        }

        const marginBottom = Number.parseFloat(childStyle.marginBottom) || 0;

        lastBottom = Math.max(lastBottom, rect.bottom + marginBottom);
      }

      const tableTop =
        lastBottom - paneRect.top - paddingTop + (pane.scrollTop || 0);
      const availableHeight =
        pane.clientHeight - paddingTop - paddingBottom - tableTop;
      const rows = computeAutoItemsPerPage({
        availableHeight,
        headerHeight: 30,
        footerHeight: 48,
        rowHeight: 30,
      });

      this.autoItemsPerPage = rows > 0 ? rows : AUTO_PAGE_MIN_ROWS;
    },

    sortTableItems(items: any[]): any[] {
      const mode = this.sortMode || "id";
      const favoriteFirst = !!this.favoriteFirst;
      const numberValue = (item: any, key: string) =>
        Number(item && item[key]) || 0;
      const textValue = (item: any, key: string) =>
        String((item && item[key]) ?? "");

      return items.slice().sort((left, right) => {
        if (favoriteFirst && !!left.favorite !== !!right.favorite) {
          return left.favorite ? -1 : 1;
        }

        if (mode === "name") {
          return NAME_COLLATOR.compare(
            textValue(left, "name"),
            textValue(right, "name"),
          );
        }

        if (mode === "amount") {
          return numberValue(left, "amount") - numberValue(right, "amount");
        }

        if (mode === "price") {
          return numberValue(left, "price") - numberValue(right, "price");
        }

        return numberValue(left, "id") - numberValue(right, "id");
      });
    },

    focusInitialItem(value?: number) {
      const id = Number(value ?? this.initialItemId);

      if (!Number.isInteger(id) || id <= 0) {
        return;
      }

      this.search = "";
      this.onlyOwnedItems = false;
      this.excludeNameless = false;
      this.typeFilter = ITEM_TYPE_ALL;
      this.$nextTick(() => {
        const items: any[] = this.filteredTableItems;
        const index = items.findIndex((item) => item.id === id);
        const perPage =
          this.resolvedItemsPerPage || this.pagination.itemsPerPage;

        if (index >= 0 && perPage > 0) {
          this.pagination.page = Math.floor(index / perPage) + 1;
        }

        this.clearInitialHighlight();
        this.highlightId = id;
        this.highlightTimer = setTimeout(() => {
          this.highlightId = 0;
          this.highlightTimer = null;
        }, 2500);
      });
    },

    clearInitialHighlight() {
      if (this.highlightTimer) {
        clearTimeout(this.highlightTimer);
        this.highlightTimer = null;
      }

      this.highlightId = 0;
    },

    // 子组件不会收到 keep-alive 的 activated / deactivated，由
    // ItemDatabasePanel 转发：隐藏时暂停游戏数据订阅，切回时补一次刷新。
    pauseGameDataRefresh() {
      this.__gameDataActive = false;

      if (this.__gameDataRefreshTimer) {
        this.__gameDataDirty = true;
      }

      this.__clearGameDataRefreshTimer?.();
    },

    resumeGameDataRefresh() {
      this.__gameDataActive = true;

      if (this.__gameDataDirty) {
        this.__gameDataDirty = false;
        this.__scheduleGameDataRefresh?.();
      }
    },

    startLockSync() {
      if (this.__itemLockSyncTimer) {
        return;
      }

      // LockService 每秒会把锁定数量写回游戏，但不会通知面板。
      // 只同步已锁定行，避免覆盖用户正在编辑的未锁定行。
      this.__itemLockSyncTimer = new PollingTimer(() => {
        this.syncLockedRows();
      }, 1000);
      this.__itemLockSyncTimer.start();
    },

    stopLockSync() {
      this.__itemLockSyncTimer = stopPollingTimer(this.__itemLockSyncTimer);
    },

    initializeVariables() {
      if (!isPartyReady()) {
        this.tableItems = [];
        return;
      }

      const kind = this.itemKind;
      const locks = LockService.getItemLocks();

      this.tableItems = this.items
        .filter((item: any) => !!item)
        .map((item: any) => {
          const rawItem = toRaw(item);
          const tableItem = this.asTableData(rawItem);
          const id = Number(rawItem.id);
          const key = itemLockKey(kind, id);
          const saved = key ? locks[key] : null;
          const current = this.readItemAmountOf(rawItem);

          tableItem._item = markRaw(rawItem);
          tableItem.kind = kind;
          tableItem.id = id;
          tableItem.amount = current;
          tableItem.lockEnabled = !!(saved && saved.lockEnabled);
          tableItem.lockValue = saved
            ? normalizeItemAmount(saved.lockValue, current)
            : current;
          tableItem.favorite = FavoriteService.has(kind, id);
          tableItem._searchText = this.searchableAttrs
            .map((attr: string) => String(tableItem[attr] ?? ""))
            .join(" ")
            .toLowerCase();

          return tableItem;
        });

      this.invalidateLockedSyncCache();
      this.ensureTypeFilter();
    },

    buildTypeOptions() {
      const options = buildItemTypeOptions(
        this.itemKind,
        this.items,
        readDataSystem(),
      ).map((option) => ({
        value: option.value,
        title:
          option.name ||
          (option.titleKey ? t(option.titleKey) : `#${option.value}`),
      }));

      return [{ value: ITEM_TYPE_ALL, title: t("items.typeAll") }, ...options];
    },

    ensureTypeFilter() {
      if (this.typeFilter === ITEM_TYPE_ALL) {
        return;
      }

      const exists = this.buildTypeOptions().some(
        (option: any) => option.value === this.typeFilter,
      );

      if (!exists) {
        this.typeFilter = ITEM_TYPE_ALL;
      }
    },

    areAllFilteredLocked() {
      let found = false;

      for (const item of this.filteredTableItems || []) {
        if (!itemLockKey(this.itemKind, item.id)) {
          continue;
        }

        found = true;

        if (!item.lockEnabled) {
          return false;
        }
      }

      return found;
    },

    invalidateLockedSyncCache() {
      this.__lockedSyncTable = null;
      this.__lockedSyncItems = null;
    },

    getLockedSyncItems() {
      if (
        this.__lockedSyncTable !== this.tableItems ||
        !Array.isArray(this.__lockedSyncItems)
      ) {
        const locked: any[] = [];

        for (const item of this.tableItems || []) {
          if (item && item.lockEnabled) {
            locked.push(item);
          }
        }

        this.__lockedSyncTable = this.tableItems;
        this.__lockedSyncItems = locked;
      }

      return this.__lockedSyncItems as any[];
    },

    readItemAmountOf(rawItem: any) {
      try {
        return normalizeItemAmount($gameParty.numItems(rawItem), 0);
      } catch (error: any) {
        return 0;
      }
    },

    readItemAmount(item: any) {
      return this.readItemAmountOf(toRaw(item._item));
    },

    writePersistedItemLocks() {
      LockService.setItemLocks(
        buildItemLocksPayload(this.getLockedSyncItems()),
      );
    },

    toggleFavorite(item: any) {
      if (!item || !Number.isInteger(item.id) || item.id <= 0) {
        return;
      }

      item.favorite = FavoriteService.toggle(this.itemKind, item.id);
    },

    syncFavoriteFlags() {
      if (!Array.isArray(this.tableItems)) {
        return;
      }

      for (const item of this.tableItems) {
        item.favorite = FavoriteService.has(this.itemKind, item.id);
      }
    },

    toggleItemLock(item: any) {
      const kind: ItemKind = this.itemKind;

      if (
        !requirePartyReady(t("features.lockItem", { kind: t(`nav.${kind}`) }))
      ) {
        return;
      }

      if (!item || !itemLockKey(kind, item.id)) {
        return;
      }

      item.lockEnabled = !item.lockEnabled;
      if (item.lockEnabled) {
        item.lockValue = this.readItemAmount(item);
      }

      this.invalidateLockedSyncCache();
      this.writePersistedItemLocks();
      item.amount = this.readItemAmount(item);
    },

    toggleAllFilteredLocks() {
      const kind: ItemKind = this.itemKind;

      if (
        !requirePartyReady(
          t("features.lockAllItems", { kind: t(`nav.${kind}`) }),
        )
      ) {
        return;
      }

      const targetLockEnabled = !this.areAllFilteredLocked();

      this.filteredTableItems.forEach((item: any) => {
        if (!itemLockKey(kind, item.id)) {
          return;
        }

        item.lockEnabled = targetLockEnabled;
        if (targetLockEnabled) {
          item.lockValue = this.readItemAmount(item);
        }
      });

      this.invalidateLockedSyncCache();
      this.writePersistedItemLocks();
    },

    syncLockedRows() {
      if (!isPartyReady() || !Array.isArray(this.tableItems)) {
        return;
      }

      // 没有物品锁时完全跳过遍历；LockService 每秒已经会写回一次，
      // 面板只在有锁时才需要把游戏值同步回显示行。
      if (!LockService.hasItemLocks()) {
        return;
      }

      for (const item of this.getLockedSyncItems()) {
        const amount = this.readItemAmount(item);

        if (item.amount !== amount) {
          item.amount = amount;
        }
      }
    },

    onAmountInput(item: any, event: Event) {
      const target = event && event.target;

      if (target && "value" in target) {
        item.amount = (target as HTMLInputElement).value;
      }
    },

    onAmountFocus(event: Event) {
      const target = event && event.target;

      if (target && "select" in target) {
        (target as HTMLInputElement).select();
      }
    },

    onItemChange(item: any) {
      if (!requirePartyReady(t("features.modifyItemAmount"))) return;

      const amount = Number(item.amount);
      if (!Number.isFinite(amount)) {
        item.amount = this.readItemAmount(item);
        return;
      }

      const rawItem = toRaw(item._item);
      const diff = Math.floor(amount) - $gameParty.numItems(rawItem);
      $gameParty.gainItem(rawItem, diff);

      item.amount = $gameParty.numItems(rawItem);

      if (item.lockEnabled) {
        item.lockValue = item.amount;
        this.invalidateLockedSyncCache();
        this.writePersistedItemLocks();
      }
    },
  },
});
</script>
