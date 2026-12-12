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
import { ConfirmDialog } from "../js/DialogHelper.js";
import { matchesFavoriteFilter } from "../js/FavoriteFilter.js";
import { lockTableMixin } from "../js/LockTableMixin.js";
import { isSwitchesReady, requireSwitchesReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { matchesLockFilter } from "../js/LockFilter.js";
import { matchesKeyword } from "../js/SearchFilter.js";
import { t } from "../js/strings.js";
import { defineComponent } from "../libs/vue.js";

export default defineComponent({
  name: "SwitchSettingPanel",

  mixins: [lockTableMixin, gameDataWatcherMixin],

  components: {
    FavoriteFilterButton,
    LockFilterButton,
    PaginationFooter,
    PanelHeader,
    RefreshButton,
    SearchField,
  },

  data() {
    return {
      lockKind: "switch",
      // 开关最多 5000 个，去掉「全部」避免一次渲染全部行。
      allItemsPerPageOption: false,
    };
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

    filteredTableItems(): any[] {
      return this.tableItems.filter(
        (item) =>
          item.id !== 0 &&
          !(this.excludeNameless && !item.name) &&
          matchesLockFilter(this.lockFilter, item.lockEnabled) &&
          matchesFavoriteFilter(this.favoriteFilter, item.favorite) &&
          matchesKeyword(this.search, item.name),
      );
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
