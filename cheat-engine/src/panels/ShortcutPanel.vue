<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.shortcut')" icon="mdi-keyboard-outline">
      <template #actions>
        <v-tooltip location="bottom">
          <template #activator="{ props }">
            <v-btn
              color="primary"
              variant="text"
              v-bind="props"
              size="x-small"
              icon
              :aria-label="t('shortcut.restoreTooltip')"
              @click="restoreToDefault"
            >
              <v-icon size="small">mdi-restore</v-icon>
            </v-btn>
          </template>
          <span>{{ t("shortcut.restoreTooltip") }}</span>
        </v-tooltip>
      </template>
    </panel-header>

    <div class="cheat-toolbar">
      <search-field
        v-model="search"
        class="flex-grow-1"
        @update:model-value="onSearchChange"
      >
      </search-field>
      <key-input-field
        style="width: 220px"
        v-model="shortcutSearch"
        :label="t('shortcut.label')"
        hide-details
        combining-key-alone
        @change="onShortcutSearchChange"
      >
      </key-input-field>
    </div>

    <div class="cheat-filter-row">
      <v-checkbox
        class="d-inline-flex"
        v-model="hideDesc"
        density="compact"
        hide-details
        :label="t('shortcut.hideDesc')"
      >
      </v-checkbox>
    </div>

    <v-data-table
      class="shortcut-table"
      density="compact"
      :no-data-text="t('common.noData')"
      expand-strategy="single"
      :headers="filteredHeaders"
      v-model:expanded="tableExpanded"
      :items="filteredShortcuts"
      :group-by="[{ key: 'category' }]"
      v-model:page="pagination.page"
      :items-per-page="resolvedItemsPerPage"
      :items-per-page-options="itemsPerPageOptions"
    >
      <template #group-header="{ item, toggleGroup, isGroupOpen }">
        <tr class="shortcut-group-row">
          <td :colspan="filteredHeaders.length">
            <v-btn
              icon
              size="x-small"
              variant="text"
              :title="
                isGroupOpen(item)
                  ? t('shortcut.collapseCategory')
                  : t('shortcut.expandCategory')
              "
              :aria-label="
                isGroupOpen(item)
                  ? t('shortcut.collapseCategory')
                  : t('shortcut.expandCategory')
              "
              @click="toggleGroup(item)"
            >
              <v-icon size="small">{{
                isGroupOpen(item) ? "mdi-chevron-up" : "mdi-chevron-down"
              }}</v-icon>
            </v-btn>
            <span class="font-weight-medium">{{
              categoryLabel(item.value)
            }}</span>
          </td>
        </tr>
      </template>
      <template #item.shortcut="{ item }">
        <div class="shortcut-key-cell">
          <key-input-field
            style="width: 220px"
            class="inline-key-field"
            v-model="item.shortcut"
            :deletable="!item.necessary"
            label=""
            :placeholder="
              item.shortcut.isEmpty() ? t('shortcut.unassigned') : ''
            "
            :combining-key-alone="item.combiningKeyAlone"
            hide-details
            @change="onShortcutChange($event, item)"
          >
          </key-input-field>
        </div>
      </template>
      <template #item.param="{ item }">
        <v-btn
          v-if="Object.keys(item.paramDesc).length > 0"
          color="grey"
          size="x-small"
          variant="text"
          icon
          :title="t('shortcut.params')"
          :aria-label="t('shortcut.params')"
          @click="changeExpanded(item)"
        >
          <v-icon size="small" aria-hidden="true">mdi-cog</v-icon>
        </v-btn>
      </template>
      <template #expanded-row="{ columns, item }">
        <td :colspan="columns.length" class="ma-0 pa-0 pl-0">
          <div
            v-if="Object.keys(item.paramDesc).length > 0"
            class="pa-2"
            style="border-top: 1px solid var(--cheat-divider)"
          >
            <div class="panel-section__title mb-1">
              {{ t("shortcut.params") }}
            </div>
            <div
              v-for="paramKey in Object.keys(item.paramDesc)"
              :key="paramKey"
              class="d-flex align-center mb-1"
              style="gap: 8px"
            >
              <v-text-field
                v-model="item.param[paramKey].value"
                hide-details
                style="max-width: 220px"
                @change="onParameterChange($event, item, paramKey)"
                :label="item.paramDesc[paramKey].name"
                @focus="$event.target.select()"
                @keydown.stop
              >
              </v-text-field>
              <span class="text-body-small text-medium-emphasis">
                : {{ item.paramDesc[paramKey].desc }}
              </span>
            </div>
          </div>
        </td>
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
import { defineComponent } from "../libs/vue.js";
import KeyInputField from "../components/KeyInputField.vue";
import PaginationFooter from "../components/PaginationFooter.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SearchField from "../components/SearchField.vue";
import { GLOBAL_SHORTCUT } from "../js/GlobalShortcut.js";
import { Key } from "../js/KeyCodes.js";
import { Alert } from "../js/AlertHelper.js";
import { filterByKeyword } from "../js/SearchFilter.js";
import {
  SHORTCUT_CATEGORY_ORDER,
  getShortcutCategoryLabelKey,
} from "../js/shortcut-config.js";
import { tablePanelMixin } from "../js/TablePanelMixin.js";
import { subscribeSettingsChanged } from "../js/CrossWindowState.js";
import { subscribeLocaleChange, t } from "../js/strings.js";

interface ShortcutData {
  shortcuts: any[];
  tableExpanded: any[];
  hideDesc: boolean;
  shortcutSearch: any;
  panelStateExtraKeys: string[];
}

interface ShortcutPrivate {
  __unsubscribeLocale: (() => void) | null;
  __unsubscribeSettings: (() => void) | null;
}

export default defineComponent({
  name: "ShortcutPanel",

  mixins: [tablePanelMixin],

  components: {
    KeyInputField,
    PaginationFooter,
    PanelHeader,
    SearchField,
  },

  data(): ShortcutData & Partial<ShortcutPrivate> {
    return {
      shortcuts: [] as any[],

      tableExpanded: [] as any[],

      hideDesc: true,
      shortcutSearch: Key.createEmpty(),
      panelStateExtraKeys: ["hideDesc"],
    };
  },

  created() {
    this.initializeVariables();
    // 快捷键名称 / 描述来自 GLOBAL_SHORTCUT 的 getter，initializeVariables 会把
    // 它们读成普通字符串；语言变化后重建一次即可，不需要重挂面板。
    this.__unsubscribeLocale = subscribeLocaleChange(() => {
      this.initializeVariables();
    });
    // 另一个窗口改了快捷键时重建列表（本地修改由面板自己更新）。
    this.__unsubscribeSettings = subscribeSettingsChanged((kind) => {
      if (kind === "shortcuts") {
        this.initializeVariables();
      }
    });
  },

  beforeUnmount() {
    if (this.__unsubscribeLocale) {
      this.__unsubscribeLocale();
      this.__unsubscribeLocale = null;
    }

    if (this.__unsubscribeSettings) {
      this.__unsubscribeSettings();
      this.__unsubscribeSettings = null;
    }
  },

  computed: {
    panelStateId() {
      return "shortcuts";
    },

    tableHeaders() {
      return [
        {
          title: t("shortcut.nameHeader"),
          key: "name",
        },
        {
          title: t("shortcut.descHeader"),
          key: "desc",
        },
        {
          title: t("shortcut.shortcutHeader"),
          key: "shortcut",
          align: "center",
          headerProps: { class: "text-center" },
        },
        {
          title: t("shortcut.paramHeader"),
          key: "param",
          align: "center",
          headerProps: { class: "text-center" },
          cellProps: { class: "text-center" },
        },
      ];
    },

    filteredHeaders(): any[] {
      const headers = this.tableHeaders as any;
      return headers.filter(
        (header: any) => !this.hideDesc || header.key !== "desc",
      );
    },

    filteredShortcuts(): any[] {
      const items: any[] = this.shortcuts.filter(
        (item: any) =>
          this.shortcutSearch.isEmpty() ||
          item.shortcut.contains(this.shortcutSearch),
      );

      const filtered = filterByKeyword(items, this.search, (item: any) => [
        item.name,
        item.desc,
        item.shortcut.asDisplayString(),
      ]);
      const order = new Map(
        SHORTCUT_CATEGORY_ORDER.map((category, index) => [category, index]),
      );

      return filtered.slice().sort((left: any, right: any) => {
        const leftOrder = order.has(left.category)
          ? order.get(left.category)
          : SHORTCUT_CATEGORY_ORDER.length;
        const rightOrder = order.has(right.category)
          ? order.get(right.category)
          : SHORTCUT_CATEGORY_ORDER.length;

        return Number(leftOrder) - Number(rightOrder);
      });
    },

    totalCount() {
      return this.filteredShortcuts.length;
    },
  },

  methods: {
    t,

    categoryLabel(category: unknown): string {
      return t(getShortcutCategoryLabelKey(category));
    },

    restoreToDefault() {
      GLOBAL_SHORTCUT.restoreDefaultSettings();
      this.initializeVariables();
    },

    onSearchChange(_search: any) {
      this.shortcutSearch = Key.createEmpty();
    },

    onShortcutSearchChange(_key: any) {
      this.search = "";
    },

    changeExpanded(item: any) {
      // v-data-table 的 v-model:expanded 存的是「行的 item-value」，不是行对象本身。
      // Vuetify 的 useExpanded 里 isExpanded 是这样比的：
      //     [...expanded].some(c => toRaw(c) === toRaw(item.value))
      // 而 item.value 由 itemValue 决定，本表未设置 itemValue，默认取 item.id。
      //
      // 之前这里塞的是 [item]（整个对象），toRaw(对象) 永远 !== "quickSave"
      // 这种 id 字符串，于是没有任何行能匹配上 —— 表现就是点设置按钮没反应。
      const id = item.id;

      if (this.tableExpanded.length === 1 && this.tableExpanded[0] === id) {
        this.tableExpanded = [];
      } else {
        this.tableExpanded = [id];
      }
    },

    onShortcutChange(key: any, item: any) {
      try {
        GLOBAL_SHORTCUT.setShortcut(item.id, key);
      } catch (err: any) {
        Alert.error(err.message);
      }

      item.shortcut = GLOBAL_SHORTCUT.getShortcut(item.id);
    },

    onParameterChange(value: any, item: any, paramId: any) {
      try {
        GLOBAL_SHORTCUT.setParam(item.id, paramId, value);
      } catch (err: any) {
        Alert.error(err.message);
      }

      item.param[paramId].value = GLOBAL_SHORTCUT.getParam(item.id, paramId);
    },

    convertToInternalData(settings: any, config: any) {
      const param: Record<string, any> = {};

      if (settings.param) {
        for (const paramName of Object.keys(settings.param)) {
          param[paramName] = {
            id: paramName,
            value: settings.param[paramName],
          };
        }
      }

      return {
        id: config.id,
        name: config.name,
        desc: config.desc,
        category: config.category,
        necessary: config.necessary,
        combiningKeyAlone: config.combiningKeyAlone,
        paramDesc: config.param,

        // use deep copy of settings
        shortcut: Key.fromKey(settings.shortcut),
        param: param,
      };
    },

    initializeVariables() {
      this.shortcuts = Object.keys(GLOBAL_SHORTCUT.shortcutConfig).map(
        (key) => {
          return this.convertToInternalData(
            GLOBAL_SHORTCUT.shortcutSettings[key],
            GLOBAL_SHORTCUT.shortcutConfig[key],
          );
        },
      );
    },
  },
});
</script>
