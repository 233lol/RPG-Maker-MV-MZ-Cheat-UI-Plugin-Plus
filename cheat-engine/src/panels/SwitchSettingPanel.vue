<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.switch')" icon="mdi-toggle-switch">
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
            color="primary"
            variant="text"
            v-bind="props"
            icon
            size="small"
            :aria-label="
              allSwitchOn ? t('switch.turnOffAll') : t('switch.turnOnAll')
            "
            @click="toggleAllSwitches"
          >
            <v-icon>{{ allSwitchIcon }}</v-icon>
          </v-btn>
        </template>
        <span>{{
          allSwitchOn ? t("switch.turnOffAll") : t("switch.turnOnAll")
        }}</span>
      </v-tooltip>
      <v-tooltip location="bottom">
        <template #activator="{ props }">
          <v-btn
            :color="allFilteredLocked ? 'warning' : 'grey'"
            variant="text"
            v-bind="props"
            icon
            size="small"
            :aria-label="
              allFilteredLocked ? t('switch.unlockAll') : t('switch.lockAll')
            "
            @click="toggleAllFilteredLocks"
          >
            <v-icon>{{
              allFilteredLocked ? "mdi-lock-open-variant" : "mdi-lock"
            }}</v-icon>
          </v-btn>
        </template>
        <span>{{
          allFilteredLocked ? t("switch.unlockAll") : t("switch.lockAll")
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
        :label="t('switch.hideNameless')"
      >
      </v-checkbox>
      <table-display-toggles
        v-model:hide-ids="hideIds"
        :show-images="false"
      ></table-display-toggles>
      <v-checkbox
        v-model="watchFilter"
        density="compact"
        hide-details
        :label="t('watch.onlyWatched')"
      >
      </v-checkbox>
      <v-select
        v-model="sortMode"
        :items="sortOptions"
        item-title="title"
        item-value="value"
        :label="t('switch.sortBy')"
        hide-details
        class="list-sort-select"
        @keydown.stop
      >
      </v-select>
    </div>

    <v-data-table
      v-if="tableHeaders"
      density="compact"
      :no-data-text="t('common.noData')"
      :headers="tableHeaders"
      :items="pagedTableItems"
      :items-per-page="-1"
      disable-sort
    >
      <template #item.name="{ item }">
        <span :class="{ 'cheat-watch-highlight': item.id === highlightId }">{{
          item.name
        }}</span>
        <span
          v-if="!hideIds && item.id"
          class="text-caption text-medium-emphasis ml-1"
          >#{{ item.id }}</span
        >
      </template>
      <template #item.value="{ item }">
        <v-switch
          v-model="item.value"
          density="compact"
          hide-details
          @click.self.stop
          @change="onItemChange(item)"
        >
        </v-switch>
      </template>
      <template #item.watch="{ item }">
        <watch-toggle-button
          :watched="isWatched('switch', item.id)"
          @toggle="toggleWatch('switch', item.id)"
        />
      </template>
      <template #item.lock="{ item }">
        <v-btn
          icon
          size="x-small"
          variant="text"
          :color="item.lockEnabled ? 'warning' : 'grey'"
          :title="item.lockEnabled ? t('common.unlock') : t('common.lock')"
          :aria-label="item.lockEnabled ? t('common.unlock') : t('common.lock')"
          @click.stop="toggleItemLock(item)"
        >
          <v-icon>{{
            item.lockEnabled ? "mdi-lock" : "mdi-lock-open-variant"
          }}</v-icon>
        </v-btn>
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
          select-width="84px"
          @jump="jumpToPage"
        >
        </pagination-footer>
      </template>
    </v-data-table>
  </v-card>
</template>

<script lang="ts">
import LockFilterButton from "../components/LockFilterButton.vue";
import FavoriteFilterButton from "../components/FavoriteFilterButton.vue";
import PaginationFooter from "../components/PaginationFooter.vue";
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SearchField from "../components/SearchField.vue";
import TableDisplayToggles from "../components/TableDisplayToggles.vue";
import WatchToggleButton from "../components/WatchToggleButton.vue";
import { ConfirmDialog } from "../js/DialogHelper.js";
import { matchesFavoriteFilter } from "../js/FavoriteFilter.js";
import { lockTableMixin } from "../js/LockTableMixin.js";
import { isSwitchesReady, requireSwitchesReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { matchesLockFilter } from "../js/LockFilter.js";
import { createKeywordMatcher } from "../js/SearchFilter.js";
import { t } from "../js/strings.js";
import { watchListMixin } from "../js/WatchListMixin.js";
import { defineComponent } from "../libs/vue.js";

const NAME_COLLATOR = new Intl.Collator();

export default defineComponent({
  name: "SwitchSettingPanel",

  mixins: [lockTableMixin, gameDataWatcherMixin, watchListMixin],

  components: {
    FavoriteFilterButton,
    LockFilterButton,
    PaginationFooter,
    PanelHeader,
    RefreshButton,
    SearchField,
    TableDisplayToggles,
    WatchToggleButton,
  },

  props: {
    initialSwitchId: {
      type: Number,
      default: 0,
    },
  },

  data() {
    return {
      lockKind: "switch",
      // 开关最多 5000 个，去掉「全部」避免一次渲染全部行。
      allItemsPerPageOption: false,
      watchFilter: false,
      sortMode: "id",
      highlightId: 0,
      highlightTimer: null as ReturnType<typeof setTimeout> | null,
      panelStateExtraKeys: [
        "excludeNameless",
        "lockFilter",
        "favoriteFilter",
        "watchFilter",
        "sortMode",
      ],
    };
  },

  created() {
    if (typeof this.focusInitialId === "function") {
      this.focusInitialId(this.initialSwitchId);
    }
  },

  mounted() {
    if (typeof this.focusInitialId === "function") {
      this.focusInitialId(this.initialSwitchId);
    }
  },

  deactivated() {
    this.clearHighlight();
  },

  beforeUnmount() {
    this.clearHighlight();
  },

  watch: {
    initialSwitchId(value: number) {
      this.focusInitialId(value);
    },
  },

  computed: {
    panelStateId() {
      return "switches";
    },

    tableHeaders() {
      return [
        {
          title: t("switch.name"),
          key: "name",
        },
        {
          title: t("switch.value"),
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
          title: t("switch.lock"),
          key: "lock",
          sortable: false,
          width: 72,
        },
      ];
    },

    // e2e / 调试用：引擎里的开关名表
    switchNames() {
      return this.names;
    },

    sortOptions() {
      return [
        { title: t("switch.sortId"), value: "id" },
        { title: t("switch.sortName"), value: "name" },
        { title: t("switch.sortValue"), value: "value" },
      ];
    },

    filteredTableItems(): any[] {
      const matcher = createKeywordMatcher(this.search);
      const items = this.tableItems.filter(
        (item: any) =>
          item.id !== 0 &&
          !(this.excludeNameless && !item.name) &&
          matchesLockFilter(this.lockFilter, item.lockEnabled) &&
          matchesFavoriteFilter(this.favoriteFilter, item.favorite) &&
          (!this.watchFilter || this.isWatched("switch", item.id)) &&
          matcher(item.name),
      );

      if (this.sortMode === "name") {
        return items
          .slice()
          .sort((left: any, right: any) =>
            NAME_COLLATOR.compare(
              String(left.name ?? ""),
              String(right.name ?? ""),
            ),
          );
      }

      if (this.sortMode === "value") {
        return items
          .slice()
          .sort(
            (left: any, right: any) => Number(left.value) - Number(right.value),
          );
      }

      return items;
    },

    allSwitchOn() {
      const items: any[] = this.filteredTableItems;
      const hasTurnOff = items.find((item) => item.value === false);
      return !hasTurnOff;
    },

    allSwitchIcon() {
      return this.allSwitchOn ? "mdi-toggle-switch-off" : "mdi-toggle-switch";
    },
  },

  methods: {
    t,

    /* ------------------------- lockTableMixin 适配 ------------------------- */

    isDataReady() {
      return isSwitchesReady();
    },

    requireDataReady(feature: string) {
      return requireSwitchesReady(feature);
    },

    getNames() {
      return Array.isArray($dataSystem?.switches)
        ? $dataSystem.switches.slice()
        : [];
    },

    readValue(id: number) {
      return $gameSwitches.value(id);
    },

    writeValue(id: number, value: any) {
      $gameSwitches.setValue(id, value);
    },

    normalizeValue(value: any) {
      return !!value;
    },

    focusInitialId(value?: number) {
      const id = Number(value ?? this.initialSwitchId);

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

    /* ------------------------------ 面板操作 ------------------------------ */

    onItemChange(item: any) {
      if (!requireSwitchesReady(t("features.modifySwitch"))) return;

      this.writeValue(item.id, item.value);
      this.afterValueChange(item);
    },

    toggleAllSwitches() {
      const self = this;
      ConfirmDialog.show({
        width: 450,
        message:
          (this.allSwitchOn ? t("switch.confirmOff") : t("switch.confirmOn")) +
          "\n" +
          t("switch.confirmCaution"),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: this.allSwitchIcon,
            color: "green",
            label: this.allSwitchOn ? t("switch.turnOff") : t("switch.turnOn"),
            async action() {
              if (!requireSwitchesReady(t("features.batchModifySwitch")))
                return;

              const value = !self.allSwitchOn;
              self.filteredTableItems.forEach((item: any) => {
                $gameSwitches.setValue(item.id, value);
                item.value = value;
                if (item.lockEnabled) {
                  item.lockValue = value;
                }
              });
              self.writePersistedLocks();
              self.initializeVariables();
              ConfirmDialog.close();
            },
          },
        ],
      });
    },
  },
});
</script>
