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
            :aria-label="
              allFilteredLocked
                ? t('variable.unlockAll')
                : t('variable.lockAll')
            "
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
        v-model="valueFilter"
        :items="valueFilterOptions"
        item-title="title"
        item-value="value"
        :label="t('variable.valueFilter')"
        hide-details
        class="variable-value-filter"
      >
      </v-select>
      <v-select
        v-model="sortMode"
        :items="sortOptions"
        item-title="title"
        item-value="value"
        :label="t('variable.sortBy')"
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
      <template #item.kind="{ item }">
        <span class="text-body-small text-medium-emphasis">{{
          kindLabel(item.value)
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
        <v-checkbox
          v-else-if="isBooleanValue(item.value)"
          class="variable-boolean-field"
          density="compact"
          hide-details
          :model-value="item.value"
          @update:model-value="onBooleanChange(item, $event)"
        ></v-checkbox>
        <v-text-field
          v-else-if="isDateValue(item.value)"
          class="inline-field"
          style="width: 190px"
          type="datetime-local"
          hide-details
          :model-value="toDateTimeLocal(item.value)"
          @change="onDateChange(item, $event.target.value)"
          @focus="$event.target.select()"
          @keydown.stop
        >
        </v-text-field>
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
          :title="item.lockEnabled ? t('common.unlock') : t('common.lock')"
          :aria-label="item.lockEnabled ? t('common.unlock') : t('common.lock')"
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
          <v-btn
            icon
            size="small"
            variant="text"
            :title="t('common.close')"
            :aria-label="t('common.close')"
            @click="closeJsonEditor"
          >
            <v-icon aria-hidden="true">mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-btn-toggle
            v-model="jsonDialog.mode"
            density="compact"
            mandatory
            variant="tonal"
            class="mb-2"
          >
            <v-btn size="small" value="fields">{{
              t("variable.fields")
            }}</v-btn>
            <v-btn size="small" value="json">JSON</v-btn>
          </v-btn-toggle>
          <div v-if="jsonDialog.mode === 'fields'" class="variable-field-list">
            <div
              v-for="row in jsonTreeRows"
              :key="row.path.join('.')"
              class="variable-field-row"
            >
              <span
                class="variable-field-row__label"
                :title="row.path.join('.')"
                >{{ row.label }}</span
              >
              <v-checkbox
                v-if="row.kind === 'boolean'"
                density="compact"
                hide-details
                :model-value="row.value"
                @update:model-value="onTreeFieldChange(row, $event)"
              ></v-checkbox>
              <v-text-field
                v-else
                class="inline-field"
                style="width: 220px"
                hide-details
                :model-value="row.value"
                @change="onTreeFieldChange(row, $event.target.value)"
                @focus="$event.target.select()"
                @keydown.stop
              ></v-text-field>
            </div>
            <div
              v-if="jsonTreeRows.length === 0"
              class="text-body-small text-medium-emphasis"
            >
              {{ t("variable.noFields") }}
            </div>
          </div>
          <v-textarea
            v-else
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
import TableDisplayToggles from "../components/TableDisplayToggles.vue";
import WatchToggleButton from "../components/WatchToggleButton.vue";
import { lockTableMixin } from "../js/LockTableMixin.js";
import { matchesFavoriteFilter } from "../js/FavoriteFilter.js";
import { isVariablesReady, requireVariablesReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { matchesLockFilter } from "../js/LockFilter.js";
import { createKeywordMatcher } from "../js/SearchFilter.js";
import { defineComponent, markRaw } from "../libs/vue.js";
import { t } from "../js/strings.js";
import { cloneJsonSafe } from "../js/JsonClone.js";
import type { TranslationKey } from "../js/strings.js";
import { watchListMixin } from "../js/WatchListMixin.js";

const NAME_COLLATOR = new Intl.Collator();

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
    TableDisplayToggles,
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
      sortMode: "id",
      highlightId: 0,
      highlightTimer: null as ReturnType<typeof setTimeout> | null,
      panelStateExtraKeys: [
        "excludeNameless",
        "lockFilter",
        "favoriteFilter",
        "valueFilter",
        "watchFilter",
        "sortMode",
      ],
      // 变量最多 5000 个，去掉「全部」避免一次渲染全部行。
      allItemsPerPageOption: false,
      jsonDialog: {
        show: false,
        id: 0,
        name: "",
        mode: "fields" as "fields" | "json",
        text: "",
        draft: null as any,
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

    "jsonDialog.mode"(mode: "fields" | "json") {
      if (!this.jsonDialog.show) {
        return;
      }

      if (mode === "json") {
        this.jsonDialog.text = this.serializeDraft(this.jsonDialog.draft);
        this.jsonDialog.error = "";
        return;
      }

      try {
        this.jsonDialog.draft = JSON.parse(this.jsonDialog.text);
        this.jsonDialog.error = "";
      } catch (error: any) {
        this.jsonDialog.error = t("variable.jsonError", {
          message: String(error.message || error),
        });
        this.jsonDialog.mode = "json";
      }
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
          title: t("variable.kind"),
          key: "kind",
          sortable: false,
          width: 92,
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

    sortOptions() {
      return [
        { title: t("variable.sortId"), value: "id" },
        { title: t("variable.sortName"), value: "name" },
        { title: t("variable.sortValue"), value: "value" },
        { title: t("variable.sortKind"), value: "kind" },
      ];
    },

    filteredTableItems(): any[] {
      const search = this.search;
      const hasSearch = String(search ?? "").trim().length > 0;
      const matcher = hasSearch ? createKeywordMatcher(search) : null;
      const valueFilter = this.valueFilter || "all";

      const items = this.tableItems.filter((item: any) => {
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

        // valueFilter 为 all 时不要读取 item.value：锁定同步每秒会更新被锁
        // 变量的值，读取它会让整张 5000 行表格跟着重新过滤 / 排序。
        if (valueFilter !== "all" && !this.matchesValueFilter(item.value)) {
          return false;
        }

        if (!hasSearch) {
          return true;
        }

        // 复杂变量要 JSON.stringify 才能搜索。没有搜索词时不要为每一行
        // 都序列化一遍，否则面板一刷新就白白遍历所有对象变量。
        return (matcher as (...values: unknown[]) => boolean)(
          item.name,
          this.formatValueForSearch(item.value),
        );
      });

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
        const keyed = items.map((item: any) => ({
          item,
          value: item.value,
          text: this.formatValueForSearch(item.value),
        }));

        return keyed
          .sort((left: any, right: any) => {
            if (
              typeof left.value === "number" &&
              typeof right.value === "number"
            ) {
              return left.value - right.value;
            }

            return NAME_COLLATOR.compare(left.text, right.text);
          })
          .map((row: any) => row.item);
      }

      if (this.sortMode === "kind") {
        const keyed = items.map((item: any) => ({
          item,
          kind: this.valueKind(item.value),
        }));

        return keyed
          .sort((left: any, right: any) =>
            NAME_COLLATOR.compare(left.kind, right.kind),
          )
          .map((row: any) => row.item);
      }

      return items;
    },

    jsonTreeRows(): Array<{
      path: string[];
      label: string;
      kind: string;
      value: any;
    }> {
      const rows: Array<{
        path: string[];
        label: string;
        kind: string;
        value: any;
      }> = [];

      this.collectTreeRows(this.jsonDialog.draft, [], rows, 0, new WeakSet());

      return rows.slice(0, 300);
    },
  },

  methods: {
    t,

    /* ------------------------- lockTableMixin 适配 ------------------------- */

    isDataReady() {
      return isVariablesReady();
    },

    requireDataReady(feature: any) {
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

    valueKind(value: any): string {
      if (value === null || value === undefined) {
        return "empty";
      }

      if (this.isDateValue(value)) {
        return "date";
      }

      if (Array.isArray(value)) {
        return "array";
      }

      const type = typeof value;

      if (
        type === "number" ||
        type === "string" ||
        type === "boolean" ||
        type === "function" ||
        type === "object"
      ) {
        return type === "object" ? "object" : type;
      }

      return "object";
    },

    kindLabel(value: any): string {
      return t(`objectKind.${this.valueKind(value)}` as TranslationKey);
    },

    isBooleanValue(value: any): boolean {
      return typeof value === "boolean";
    },

    isDateValue(value: any): boolean {
      return Object.prototype.toString.call(value) === "[object Date]";
    },

    toDateTimeLocal(value: any): string {
      if (!this.isDateValue(value) || Number.isNaN(value.getTime())) {
        return "";
      }

      const pad = (number: number) => String(number).padStart(2, "0");

      return (
        `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}` +
        `T${pad(value.getHours())}:${pad(value.getMinutes())}`
      );
    },

    onBooleanChange(item: any, checked: any) {
      this.writeValue(item.id, !!checked);
      this.afterValueChange(item);
    },

    onDateChange(item: any, text: string) {
      if (!requireVariablesReady(t("features.modifyVariable"))) return;

      const parsed = new Date(String(text || ""));

      if (Number.isNaN(parsed.getTime())) {
        item.value = this.readValue(item.id);
        return;
      }

      this.writeValue(item.id, parsed);
      this.afterValueChange(item);
    },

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

    cloneComplexValue(value: any) {
      return cloneJsonSafe(value);
    },

    serializeDraft(value: any) {
      try {
        return JSON.stringify(value, null, 2);
      } catch (error: any) {
        return String(value);
      }
    },

    collectTreeRows(
      value: any,
      path: string[],
      rows: Array<{
        path: string[];
        label: string;
        kind: string;
        value: any;
      }>,
      depth: number,
      seen: WeakSet<any>,
    ) {
      if (rows.length >= 300 || depth > 12) {
        return;
      }

      if (value && typeof value === "object") {
        if (seen.has(value)) {
          return;
        }

        seen.add(value);

        if (Array.isArray(value)) {
          value.forEach((child, index) => {
            this.collectTreeRows(
              child,
              [...path, String(index)],
              rows,
              depth + 1,
              seen,
            );
          });
          return;
        }

        if (this.isDateValue(value)) {
          rows.push({
            path,
            label: path.join(".") || "Date",
            kind: "string",
            value: this.toDateTimeLocal(value),
          });
          return;
        }

        for (const key of Object.keys(value)) {
          this.collectTreeRows(
            value[key],
            [...path, key],
            rows,
            depth + 1,
            seen,
          );
        }
        return;
      }

      const kind = this.valueKind(value);

      rows.push({
        path,
        label: path.join(".") || t("variable.rootValue"),
        kind,
        value: value === null || value === undefined ? "" : value,
      });
    },

    setAtPath(target: any, path: string[], value: any) {
      let current = target;

      for (let index = 0; index < path.length - 1; index++) {
        const key = path[index] as string;
        if (!current || typeof current !== "object") {
          return;
        }
        current = current[key];
      }

      const last = path[path.length - 1] as string;
      if (current && typeof current === "object" && last !== undefined) {
        current[last] = value;
      }
    },

    onTreeFieldChange(row: any, raw: any) {
      let value = raw;

      if (row.kind === "boolean") {
        value = !!raw;
      } else if (row.kind === "number") {
        value = Number(raw);
        if (!Number.isFinite(value)) {
          return;
        }
      } else if (row.kind === "empty") {
        value = String(raw).trim() === "" ? null : raw;
      } else {
        value = String(raw);
      }

      row.value = value;
      this.setAtPath(this.jsonDialog.draft, row.path, value);
      this.jsonDialog.text = this.serializeDraft(this.jsonDialog.draft);
    },

    openJsonEditor(item: any) {
      if (!item) {
        return;
      }

      const draft = this.cloneComplexValue(item.value);

      this.jsonDialog = {
        show: true,
        id: item.id,
        name: item.name,
        mode: "fields",
        text: this.serializeDraft(draft),
        draft,
        error: "",
      };
    },

    closeJsonEditor() {
      this.jsonDialog.show = false;
      this.jsonDialog.error = "";
      this.jsonDialog.draft = null;
    },

    saveJsonEditor() {
      if (!requireVariablesReady(t("features.modifyVariable"))) return;

      const dialog = this.jsonDialog;
      let parsed;

      if (dialog.mode === "fields") {
        parsed = dialog.draft;
      } else {
        try {
          parsed = JSON.parse(dialog.text);
        } catch (error: any) {
          dialog.error = t("variable.jsonError", {
            message: String(error.message || error),
          });
          return;
        }
      }

      this.writeValue(dialog.id, parsed);

      const item = this.tableItems.find((entry: any) => entry.id === dialog.id);
      if (item) {
        this.afterValueChange(item);
      }

      this.closeJsonEditor();
    },
  },
});
</script>
