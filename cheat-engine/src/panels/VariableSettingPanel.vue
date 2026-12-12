<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.variable')" icon="mdi-variable">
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
            :color="allFilteredLocked ? 'warning' : 'grey'"
            variant="text"
            v-bind="props"
            icon
            size="small"
            @click="toggleAllFilteredLocks"
          >
            <v-icon>{{
              allFilteredLocked ? "mdi-lock-open-variant" : "mdi-lock"
            }}</v-icon>
          </v-btn>
        </template>
        <span>{{
          allFilteredLocked ? t("variable.unlockAll") : t("variable.lockAll")
        }}</span>
      </v-tooltip>
      <lock-filter-button v-model="lockFilter"></lock-filter-button>
      <favorite-filter-button v-model="favoriteFilter"></favorite-filter-button>
    </div>

    <div class="cheat-filter-row">
      <v-checkbox
        v-model="excludeNameless"
        density="compact"
        hide-details
        :label="t('variable.hideNameless')"
      >
      </v-checkbox>
      <v-checkbox
        v-model="watchFilter"
        density="compact"
        hide-details
        :label="t('watch.onlyWatched')"
      >
      </v-checkbox>
      <v-select
        v-model="valueFilter"
        :items="valueFilterOptions"
        item-title="title"
        item-value="value"
        :label="t('variable.valueFilter')"
        hide-details
        class="variable-value-filter"
      >
      </v-select>
    </div>

    <v-data-table
      v-if="tableHeaders"
      density="compact"
      :no-data-text="t('common.noData')"
      :headers="tableHeaders"
      :items="filteredTableItems"
      v-model:page="pagination.page"
      :items-per-page="resolvedItemsPerPage"
      :items-per-page-options="itemsPerPageOptions"
    >
      <template #item.name="{ item }">
        <span :class="{ 'cheat-watch-highlight': item.id === highlightId }">{{
          item.name
        }}</span>
      </template>
      <template #item.value="{ item }">
        <div
          v-if="isComplexValue(item.value)"
          class="d-flex align-center"
          style="gap: 4px"
        >
          <span
            class="text-body-small text-truncate"
            style="max-width: 130px"
            :title="formatValuePreview(item.value)"
          >
            {{ formatValuePreview(item.value) }}
          </span>
          <v-btn
            size="x-small"
            variant="tonal"
            @click.stop="openJsonEditor(item)"
          >
            JSON
          </v-btn>
        </div>
        <v-text-field
          v-else
          class="inline-field"
          style="width: 90px"
          hide-details
          :model-value="item.value"
          @change="onItemChange(item, $event.target.value)"
          @focus="$event.target.select()"
          @keydown.stop
        >
        </v-text-field>
      </template>
      <template #item.lock="{ item }">
        <v-btn
          icon
          size="x-small"
          variant="text"
          :color="item.lockEnabled ? 'warning' : 'grey'"
          @click.stop="toggleItemLock(item)"
        >
          <v-icon>{{
            item.lockEnabled ? "mdi-lock" : "mdi-lock-open-variant"
          }}</v-icon>
        </v-btn>
      </template>
      <template #item.watch="{ item }">
        <watch-toggle-button
          :watched="isWatched('variable', item.id)"
          @toggle="toggleWatch('variable', item.id)"
        />
      </template>
      <template #item.favorite="{ item }">
        <v-btn
          icon
          size="x-small"
          variant="text"
          :color="item.favorite ? 'warning' : 'grey'"
          :title="
            item.favorite ? t('common.favoriteRemove') : t('common.favoriteAdd')
          "
          :aria-label="
            item.favorite ? t('common.favoriteRemove') : t('common.favoriteAdd')
          "
          @click.stop="toggleFavorite(item)"
        >
          <v-icon>{{ item.favorite ? "mdi-star" : "mdi-star-outline" }}</v-icon>
        </v-btn>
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

    <v-dialog v-model="jsonDialog.show" max-width="720" persistent>
      <v-card>
        <v-card-title class="d-flex align-center">
          <span class="text-title-medium">{{
            t("variable.editTitle", { name: jsonDialog.name || jsonDialog.id })
          }}</span>
          <v-spacer></v-spacer>
          <v-btn icon size="small" variant="text" @click="closeJsonEditor">
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-textarea
            v-model="jsonDialog.text"
            auto-grow
            rows="12"
            hide-details
            style="font-family: monospace; font-size: 12px"
            @keydown.stop
          >
          </v-textarea>
          <div v-if="jsonDialog.error" class="text-error text-body-small mt-2">
            {{ jsonDialog.error }}
          </div>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="closeJsonEditor">{{
            t("common.cancel")
          }}</v-btn>
          <v-btn color="primary" @click="saveJsonEditor">{{
            t("common.save")
          }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script lang="ts">
import LockFilterButton from "../components/LockFilterButton.vue";
import FavoriteFilterButton from "../components/FavoriteFilterButton.vue";
import PaginationFooter from "../components/PaginationFooter.vue";
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SearchField from "../components/SearchField.vue";
import WatchToggleButton from "../components/WatchToggleButton.vue";
import { lockTableMixin } from "../js/LockTableMixin.js";
import { matchesFavoriteFilter } from "../js/FavoriteFilter.js";
import { isVariablesReady, requireVariablesReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { matchesLockFilter } from "../js/LockFilter.js";
import { matchesKeyword } from "../js/SearchFilter.js";
import { defineComponent, markRaw } from "../libs/vue.js";
import { t } from "../js/strings.js";
import { watchListMixin } from "../js/WatchListMixin.js";

export default defineComponent({
  name: "VariableSettingPanel",

  mixins: [lockTableMixin, gameDataWatcherMixin, watchListMixin],

  components: {
    FavoriteFilterButton,
    LockFilterButton,
    PaginationFooter,
    PanelHeader,
    RefreshButton,
    SearchField,
    WatchToggleButton,
  },

  props: {
    initialVariableId: {
      type: Number,
      default: 0,
    },
  },

  data() {
    return {
      lockKind: "variable",
      valueFilter: "all",
      watchFilter: false,
      highlightId: 0,
      highlightTimer: null as ReturnType<typeof setTimeout> | null,
      panelStateExtraKeys: [
        "excludeNameless",
        "lockFilter",
        "favoriteFilter",
        "valueFilter",
        "watchFilter",
      ],
      // 变量最多 5000 个，去掉「全部」避免一次渲染全部行。
      allItemsPerPageOption: false,
      jsonDialog: {
        show: false,
        id: 0,
        name: "",
        text: "",
        error: "",
      },
    };
  },

  created() {
    if (typeof this.focusInitialId === "function") {
      this.focusInitialId(this.initialVariableId);
    }
  },

  mounted() {
    if (typeof this.focusInitialId === "function") {
      this.focusInitialId(this.initialVariableId);
    }
  },

  deactivated() {
    this.clearHighlight();
  },

  beforeUnmount() {
    this.clearHighlight();
  },

  watch: {
    initialVariableId(value: number) {
      this.focusInitialId(value);
    },
  },

  computed: {
    panelStateId() {
      return "variables";
    },

    tableHeaders() {
      return [
        {
          title: t("variable.name"),
          key: "name",
        },
        {
          title: t("variable.value"),
          key: "value",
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
          title: t("variable.lock"),
          key: "lock",
          sortable: false,
          width: 72,
        },
      ];
    },

    // e2e / 调试用：引擎里的变量名表
    variableNames() {
      return this.names;
    },

    valueFilterOptions() {
      return [
        { title: t("variable.valueFilterAll"), value: "all" },
        { title: t("variable.valueFilterPositive"), value: "positive" },
        { title: t("variable.valueFilterNegative"), value: "negative" },
        { title: t("variable.valueFilterZero"), value: "zero" },
      ];
    },

    filteredTableItems(): any[] {
      const search = this.search;
      const hasSearch = String(search ?? "").trim().length > 0;

      return this.tableItems.filter((item) => {
        if (!matchesLockFilter(this.lockFilter, item.lockEnabled)) {
          return false;
        }

        if (!matchesFavoriteFilter(this.favoriteFilter, item.favorite)) {
          return false;
        }

        if (this.watchFilter && !this.isWatched("variable", item.id)) {
          return false;
        }

        if (this.excludeNameless && !item.name) {
          return false;
        }

        if (!this.matchesValueFilter(item.value)) {
          return false;
        }

        if (!hasSearch) {
          return true;
        }

        // 复杂变量要 JSON.stringify 才能搜索。没有搜索词时不要为每一行
        // 都序列化一遍，否则面板一刷新就白白遍历所有对象变量。
        return matchesKeyword(
          search,
          item.name,
          this.formatValueForSearch(item.value),
        );
      });
    },
  },

  methods: {
    t,

    /* ------------------------- lockTableMixin 适配 ------------------------- */

    isDataReady() {
      return isVariablesReady();
    },

    requireDataReady(feature) {
      return requireVariablesReady(feature);
    },

    getNames() {
      return Array.isArray($dataSystem?.variables)
        ? $dataSystem.variables.slice()
        : [];
    },

    readValue(id: any) {
      return $gameVariables.value(id);
    },

    writeValue(id: any, value: any) {
      $gameVariables.setValue(id, value);
    },

    normalizeValue(value: any) {
      return this.markValueForDisplay(value);
    },

    focusInitialId(value?: number) {
      const id = Number(value ?? this.initialVariableId);

      if (!Number.isInteger(id) || id <= 0) {
        return;
      }

      this.search = "";
      this.watchFilter = false;
      this.excludeNameless = false;
      this.$nextTick(() => {
        const items: any[] = this.filteredTableItems;
        const index = items.findIndex((item) => item.id === id);
        const perPage =
          this.resolvedItemsPerPage || this.pagination.itemsPerPage;

        if (index >= 0 && perPage > 0) {
          this.pagination.page = Math.floor(index / perPage) + 1;
        }

        this.highlightId = id;
        this.clearHighlightTimer();
        this.highlightTimer = setTimeout(() => {
          this.highlightId = 0;
          this.highlightTimer = null;
        }, 2500);
      });
    },

    clearHighlightTimer() {
      if (this.highlightTimer) {
        clearTimeout(this.highlightTimer);
        this.highlightTimer = null;
      }
    },

    clearHighlight() {
      this.clearHighlightTimer();
      this.highlightId = 0;
    },

    matchesValueFilter(value: any) {
      const filter = this.valueFilter || "all";

      if (filter === "all") {
        return true;
      }

      if (filter === "zero") {
        return value === 0 || value === null || value === undefined;
      }

      if (typeof value !== "number" || !Number.isFinite(value)) {
        return false;
      }

      return filter === "positive" ? value > 0 : value < 0;
    },

    /* ------------------------------ 面板操作 ------------------------------ */

    onItemChange(item: any, newValue: any) {
      if (!requireVariablesReady(t("features.modifyVariable"))) return;

      const currentValue = this.readValue(item.id);

      if (this.isComplexValue(currentValue)) {
        this.openJsonEditor(item);
        return;
      }

      if (typeof currentValue === "number") {
        const num = Number(newValue);
        if (!Number.isFinite(num)) {
          item.value = currentValue;
          return;
        }
        this.writeValue(item.id, num);
      } else {
        this.writeValue(item.id, newValue);
      }

      this.afterValueChange(item);
    },

    isComplexValue(value: any) {
      return value !== null && typeof value === "object";
    },

    // 对象 / 数组变量不要被 Vue 深度代理：游戏逻辑和锁定服务都按原始引用比较。
    markValueForDisplay(value: any) {
      return this.isComplexValue(value) ? markRaw(value) : value;
    },

    formatValuePreview(value: any) {
      try {
        const text = JSON.stringify(value);

        if (typeof text !== "string") {
          return String(value);
        }

        return text.length > 80 ? `${text.slice(0, 77)}...` : text;
      } catch (error: any) {
        return String(value);
      }
    },

    formatValueForSearch(value: any) {
      try {
        return String(
          this.isComplexValue(value) ? JSON.stringify(value) : value,
        ).toLowerCase();
      } catch (error: any) {
        return String(value).toLowerCase();
      }
    },

    openJsonEditor(item: any) {
      if (!item) {
        return;
      }

      let text;

      try {
        text = JSON.stringify(item.value, null, 2);
      } catch (error: any) {
        text = String(item.value);
      }

      this.jsonDialog = {
        show: true,
        id: item.id,
        name: item.name,
        text,
        error: "",
      };
    },

    closeJsonEditor() {
      this.jsonDialog.show = false;
      this.jsonDialog.error = "";
    },

    saveJsonEditor() {
      if (!requireVariablesReady(t("features.modifyVariable"))) return;

      const dialog = this.jsonDialog;
      let parsed;

      try {
        parsed = JSON.parse(dialog.text);
      } catch (error: any) {
        dialog.error = t("variable.jsonError", {
          message: String(error.message || error),
        });
        return;
      }

      this.writeValue(dialog.id, parsed);

      const item = this.tableItems.find((entry) => entry.id === dialog.id);
      if (item) {
        this.afterValueChange(item);
      }

      this.closeJsonEditor();
    },
  },
});
</script>
