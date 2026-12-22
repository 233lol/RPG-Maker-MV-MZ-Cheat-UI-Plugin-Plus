<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('watch.title')" icon="mdi-eye-outline">
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('watch.refresh')"
          :aria-label="t('watch.refresh')"
          @click="refresh"
        >
          <v-icon size="small">mdi-refresh</v-icon>
        </v-btn>
        <v-btn
          icon
          size="x-small"
          variant="text"
          color="error"
          :title="t('watch.clear')"
          :aria-label="t('watch.clear')"
          :disabled="rows.length === 0"
          @click="clearAll"
        >
          <v-icon size="small">mdi-delete-outline</v-icon>
        </v-btn>
      </template>
    </panel-header>

    <section-card
      :title="t('watch.add')"
      icon="mdi-plus-circle-outline"
      class="watch-compact-section"
    >
      <div class="d-flex flex-wrap align-center ga-2">
        <v-select
          v-model="typeToAdd"
          :items="typeOptions"
          item-title="title"
          item-value="value"
          :label="t('watch.addType')"
          hide-details
          style="max-width: 180px"
        >
        </v-select>

        <template v-if="isSwitchOrVariable">
          <v-text-field
            v-model="idToAdd"
            type="number"
            min="1"
            :label="t('watch.id')"
            hide-details
            style="max-width: 120px"
            @keydown.stop
            @keydown.enter="addWatch"
          >
          </v-text-field>
        </template>

        <template v-else-if="typeToAdd === 'actor'">
          <v-text-field
            v-model="actorIdToAdd"
            type="number"
            min="1"
            :label="t('watch.id')"
            hide-details
            style="max-width: 120px"
            @keydown.stop
            @keydown.enter="addWatch"
          >
          </v-text-field>
          <v-select
            v-model="actorFieldToAdd"
            :items="actorFieldOptions"
            item-title="title"
            item-value="value"
            :label="t('watch.addField')"
            hide-details
            style="max-width: 160px"
          >
          </v-select>
        </template>

        <template v-else-if="isItemType()">
          <v-text-field
            v-model="itemIdToAdd"
            type="number"
            min="1"
            :label="t('watch.id')"
            hide-details
            style="max-width: 120px"
            @keydown.stop
            @keydown.enter="addWatch"
          >
          </v-text-field>
        </template>

        <template v-else-if="typeToAdd === 'global'">
          <v-text-field
            v-model="globalPathToAdd"
            :label="t('watch.addPath')"
            :placeholder="t('watch.addPathPlaceholder')"
            hide-details
            style="min-width: 260px; flex: 1 1 260px"
            @keydown.stop
            @keydown.enter="addWatch"
          >
          </v-text-field>
        </template>

        <template v-else-if="typeToAdd === 'system'">
          <v-select
            v-model="systemFieldToAdd"
            :items="systemFieldOptions"
            item-title="title"
            item-value="value"
            :label="t('watch.addSystemField')"
            hide-details
            style="max-width: 200px"
          >
          </v-select>
        </template>

        <v-btn
          color="primary"
          variant="tonal"
          size="small"
          :disabled="!addCandidate"
          @click="addWatch"
        >
          {{ t("watch.add") }}
        </v-btn>
        <span class="text-caption text-medium-emphasis">{{
          addCandidateName
        }}</span>
      </div>
      <p class="watch-section-hint text-medium-emphasis mt-1 mb-0">
        {{ t("watch.addFromPanels") }}
      </p>
    </section-card>

    <section-card
      :title="t('watch.overlayTitle')"
      icon="mdi-eye-plus-outline"
      class="watch-compact-section"
    >
      <div class="watch-overlay-settings d-flex flex-wrap align-center ga-2">
        <v-checkbox
          v-model="overlay.enabled"
          :label="t('watch.overlayEnabled')"
          density="compact"
          hide-details
          @update:model-value="onOverlayChange('enabled', $event)"
        ></v-checkbox>
        <div class="watch-opacity-control">
          <span class="watch-opacity-label">{{
            t("watch.overlayOpacity")
          }}</span>
          <v-slider
            v-model.number="overlay.opacity"
            :aria-label="t('watch.overlayOpacity')"
            :min="0.2"
            :max="1"
            :step="0.05"
            density="compact"
            hide-details
            @end="onOverlayChange('opacity', overlay.opacity)"
          ></v-slider>
        </div>
        <v-checkbox
          v-model="overlay.interactive"
          :label="t('watch.overlayInteractive')"
          density="compact"
          hide-details
          @update:model-value="onOverlayChange('interactive', $event)"
        ></v-checkbox>
        <v-checkbox
          v-model="overlay.collapsed"
          :label="t('watch.overlayCollapsed')"
          density="compact"
          hide-details
          @update:model-value="onOverlayChange('collapsed', $event)"
        ></v-checkbox>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('watch.overlayResetPosition')"
          :aria-label="t('watch.overlayResetPosition')"
          :disabled="overlay.x === null && overlay.y === null"
          @click="resetOverlayPosition"
        >
          <v-icon size="small">mdi-restore</v-icon>
        </v-btn>
      </div>
      <p class="watch-section-hint text-medium-emphasis mt-1 mb-0">
        {{ t("watch.overlayHint") }} · {{ t("watch.overlayInteractiveHint") }}
      </p>
    </section-card>

    <div class="cheat-toolbar">
      <search-field
        v-model="search"
        :label="t('watch.searchPlaceholder')"
        clearable
        class="flex-grow-1"
      ></search-field>
    </div>

    <v-data-table
      v-if="rows.length > 0"
      density="compact"
      :headers="headers"
      :items="filteredTableItems"
      item-value="key"
      :no-data-text="t('watch.noMatch')"
      v-model:page="pagination.page"
      :items-per-page="resolvedItemsPerPage"
      :items-per-page-options="itemsPerPageOptions"
    >
      <template #item.name="{ item }">
        <div class="watch-name-cell">
          <div class="d-flex align-center ga-1">
            <span
              :class="{
                'cheat-watch-highlight': item.key === highlightKey,
                'cheat-watch-changed': changedKeys.includes(item.key),
              }"
              :title="item.name"
            >
              {{ item.name }}
            </span>
            <v-btn
              icon
              size="x-small"
              variant="text"
              :title="t('watch.alias')"
              :aria-label="t('watch.alias')"
              @click.stop="startAliasEdit(item)"
            >
              <v-icon size="small">mdi-pencil-outline</v-icon>
            </v-btn>
          </div>
          <small
            v-if="item.alias"
            class="text-caption text-medium-emphasis text-truncate"
            :title="item.defaultName"
            >{{ item.defaultName }}</small
          >
          <v-text-field
            v-if="aliasEditingKey === item.key"
            v-model="aliasDraft"
            :placeholder="item.defaultName"
            hide-details
            density="compact"
            class="mt-1"
            autofocus
            @keydown.stop
            @keydown.enter="commitAlias(item)"
            @blur="commitAlias(item)"
          >
          </v-text-field>
        </div>
      </template>
      <template #item.type="{ item }">
        <v-chip size="x-small" variant="tonal">
          {{ typeLabel(item.type) }}
        </v-chip>
      </template>
      <template #item.value="{ item }">
        <v-switch
          v-if="item.type === 'switch'"
          v-model="item.value"
          density="compact"
          hide-details
          @update:model-value="onValueChange(item, $event)"
        >
        </v-switch>
        <v-text-field
          v-else-if="
            item.type === 'variable' && item.editable && !isComplex(item.value)
          "
          v-model="item.value"
          hide-details
          class="inline-field"
          style="max-width: 180px"
          @keydown.stop
          @focus="beginEdit(item)"
          @blur="endEdit(item)"
          @change="onValueChange(item, item.value)"
        >
        </v-text-field>
        <span
          v-else
          class="text-body-small text-truncate"
          style="max-width: 220px; display: inline-block"
          :title="item.valueText"
          >{{ item.valueText || "—" }}</span
        >
      </template>
      <template #item.order="{ item }">
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('watch.moveUp')"
          :aria-label="t('watch.moveUp')"
          :disabled="isFirst(item)"
          @click.stop="moveWatch(item, -1)"
        >
          <v-icon size="small">mdi-arrow-up</v-icon>
        </v-btn>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('watch.moveDown')"
          :aria-label="t('watch.moveDown')"
          :disabled="isLast(item)"
          @click.stop="moveWatch(item, 1)"
        >
          <v-icon size="small">mdi-arrow-down</v-icon>
        </v-btn>
      </template>
      <template #item.actions="{ item }">
        <v-btn
          v-if="item.source"
          icon
          size="x-small"
          variant="text"
          :title="t('watch.openSource')"
          :aria-label="t('watch.openSource')"
          @click.stop="openSource(item)"
        >
          <v-icon size="small">mdi-open-in-new</v-icon>
        </v-btn>
        <v-btn
          icon
          size="x-small"
          variant="text"
          color="error"
          :title="t('watch.remove')"
          :aria-label="t('watch.remove')"
          @click.stop="removeWatch(item)"
        >
          <v-icon size="small">mdi-close</v-icon>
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
    <empty-hint
      v-else
      :text="t('watch.empty')"
      icon="mdi-eye-off-outline"
    ></empty-hint>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { PollingTimer, stopPollingTimer } from "../js/PollingTimer.js";
import type { PollingTimerHandle } from "../js/PollingTimer.js";
import EmptyHint from "../components/EmptyHint.vue";
import PaginationFooter from "../components/PaginationFooter.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SearchField from "../components/SearchField.vue";
import SectionCard from "../components/SectionCard.vue";
import { Alert } from "../js/AlertHelper.js";
import { GeneralCheat } from "../js/CheatHelper.js";
import { matchesKeyword } from "../js/SearchFilter.js";
import { t } from "../js/strings.js";
import { tablePanelMixin } from "../js/TablePanelMixin.js";
import {
  WatchService,
  readWatchRows,
  resolveGameWindow,
  subscribeWatchList,
  subscribeWatchOverlay,
  watchKey,
} from "../js/WatchService.js";
import type {
  WatchEntry,
  WatchOverlaySettings,
  WatchRow,
  WatchType,
} from "../js/WatchService.js";
import {
  ACTOR_WATCH_FIELDS,
  SYSTEM_WATCH_FIELDS,
  WATCH_TYPES,
  actorFieldLabel,
  actorWatchName,
  isItemWatchType,
  itemWatchName,
  normalizeActorField,
  normalizeSystemField,
  parseGlobalPathText,
  systemFieldLabel,
  watchTypeLabel,
} from "../js/watch/WatchSources.js";

const MAX_ENTRIES = 100;

function positiveInteger(value: unknown): number {
  const number = Number(value);

  return Number.isInteger(number) && number > 0 ? number : 0;
}

export default defineComponent({
  name: "WatcherPanel",

  mixins: [tablePanelMixin],

  components: {
    EmptyHint,
    PaginationFooter,
    PanelHeader,
    SearchField,
    SectionCard,
  },

  props: {
    focusKey: {
      type: String,
      default: "",
    },
  },

  data() {
    return {
      rows: [] as WatchRow[],
      typeToAdd: "switch" as WatchType,
      idToAdd: "",
      actorIdToAdd: "",
      actorFieldToAdd: "hp",
      itemIdToAdd: "",
      globalPathToAdd: "",
      systemFieldToAdd: "gold",
      aliasEditingKey: "",
      aliasDraft: "",
      editingKey: "",
      changedKeys: [] as string[],
      changedTimer: null as ReturnType<typeof setTimeout> | null,
      highlightKey: "",
      highlightTimer: null as ReturnType<typeof setTimeout> | null,
      timer: null as PollingTimerHandle,
      overlay: WatchService.readOverlaySettings(),
      unsubscribeOverlay: null as (() => void) | null,
      unsubscribeWatchList: null as (() => void) | null,
      panelStateExtraKeys: ["typeToAdd"],
    };
  },

  computed: {
    panelStateId() {
      return "watcher";
    },

    headers() {
      return [
        { title: t("watch.name"), key: "name" },
        { title: t("watch.type"), key: "type", width: 110 },
        { title: t("watch.value"), key: "value" },
        { title: "", key: "order", sortable: false, width: 80 },
        { title: "", key: "actions", sortable: false, width: 84 },
      ];
    },

    typeOptions() {
      return WATCH_TYPES.map((type) => ({
        title: watchTypeLabel(type),
        value: type,
      }));
    },

    actorFieldOptions() {
      return ACTOR_WATCH_FIELDS.map((field) => ({
        title: actorFieldLabel(field),
        value: field,
      }));
    },

    systemFieldOptions() {
      return SYSTEM_WATCH_FIELDS.map((field) => ({
        title: systemFieldLabel(field),
        value: field,
      }));
    },

    isSwitchOrVariable(): boolean {
      return this.typeToAdd === "switch" || this.typeToAdd === "variable";
    },

    addCandidate(): boolean {
      return !!this.buildAddEntry();
    },

    addCandidateName(): string {
      const entry = this.buildAddEntry();

      if (!entry) {
        return "";
      }

      if (entry.type === "global") {
        return (entry.path || []).join(".");
      }

      if (entry.type === "system") {
        return systemFieldLabel(entry.field || "");
      }

      const game = resolveGameWindow();
      const id = Number(entry.id) || 0;

      if (!game) {
        return "";
      }

      if (entry.type === "switch" || entry.type === "variable") {
        const table =
          entry.type === "variable"
            ? game.$dataSystem && game.$dataSystem.variables
            : game.$dataSystem && game.$dataSystem.switches;

        return (table && table[id]) || "";
      }

      if (entry.type === "actor") {
        return `${actorWatchName(game, id)} · ${actorFieldLabel(
          entry.field || "",
        )}`;
      }

      if (isItemWatchType(entry.type)) {
        return itemWatchName(game, entry.type, id);
      }

      return "";
    },

    filteredTableItems(): WatchRow[] {
      return this.rows.filter((row: any) =>
        matchesKeyword(
          this.search,
          row.name,
          row.defaultName,
          row.alias,
          row.type,
          watchTypeLabel(row.type),
          row.id,
          row.path.join("."),
          row.valueText,
          row.field,
        ),
      );
    },
  },

  watch: {
    focusKey(value: string) {
      this.focusRow(value);
    },
  },

  created() {
    this.refresh();
    this.unsubscribeOverlay = subscribeWatchOverlay((settings) => {
      this.overlay = settings;
    });
    this.unsubscribeWatchList = subscribeWatchList(() => {
      this.refresh();
    });
    this.focusRow(this.focusKey);
  },

  mounted() {
    this.startTimer();
    this.focusRow(this.focusKey);
  },

  activated() {
    this.refresh();
    this.startTimer();
  },

  deactivated() {
    this.stopTimer();
    this.clearHighlight();
    this.clearAliasEdit();
    this.editingKey = "";
  },

  beforeUnmount() {
    this.stopTimer();
    this.clearHighlight();
    this.clearChanged();
    this.clearAliasEdit();

    if (this.unsubscribeOverlay) {
      this.unsubscribeOverlay();
      this.unsubscribeOverlay = null;
    }

    if (this.unsubscribeWatchList) {
      this.unsubscribeWatchList();
      this.unsubscribeWatchList = null;
    }
  },

  methods: {
    t,

    startTimer() {
      if (this.timer) {
        return;
      }

      this.timer = new PollingTimer(() => this.refresh(), 500);
      this.timer.start();
    },

    stopTimer() {
      this.timer = stopPollingTimer(this.timer);
    },

    isItemType(): boolean {
      return isItemWatchType(this.typeToAdd);
    },

    typeLabel(type: string): string {
      return watchTypeLabel(type);
    },

    buildAddEntry(): WatchEntry | null {
      const type = this.typeToAdd;

      if (type === "switch" || type === "variable") {
        const id = positiveInteger(this.idToAdd);

        return id ? { type, id } : null;
      }

      if (type === "actor") {
        const id = positiveInteger(this.actorIdToAdd);
        const field = normalizeActorField(this.actorFieldToAdd);

        return id && field ? { type: "actor", id, field } : null;
      }

      if (isItemWatchType(type)) {
        const id = positiveInteger(this.itemIdToAdd);

        return id ? { type, id } : null;
      }

      if (type === "global") {
        const path = parseGlobalPathText(this.globalPathToAdd);

        return path.length ? { type: "global", path } : null;
      }

      if (type === "system") {
        const field = normalizeSystemField(this.systemFieldToAdd);

        return field ? { type: "system", field } : null;
      }

      return null;
    },

    addWatch() {
      const entry = this.buildAddEntry();

      if (!entry) {
        return;
      }

      if (WatchService.getEntries().length >= MAX_ENTRIES) {
        Alert.error(t("watch.addFull", { count: MAX_ENTRIES }));
        return;
      }

      const key = watchKey(entry.type, entry.id, entry);

      if (
        key &&
        WatchService.getEntries().some((item) => {
          return watchKey(item.type, item.id, item) === key;
        })
      ) {
        Alert.info(t("watch.addDuplicate"));
        return;
      }

      if (!WatchService.add(entry)) {
        Alert.error(t("watch.addFailed"));
        return;
      }

      this.resetAddInputs();
      this.refresh();
    },

    resetAddInputs() {
      this.idToAdd = "";
      this.actorIdToAdd = "";
      this.itemIdToAdd = "";
      this.globalPathToAdd = "";
    },

    refresh() {
      const next = readWatchRows(resolveGameWindow());
      const previous = new Map<string, WatchRow>(
        this.rows.map((row: any) => [row.key, row] as [string, WatchRow]),
      );

      const changed: string[] = [];
      const merged: WatchRow[] = next.map((row) => {
        const target = previous.get(row.key);

        if (!target) {
          return row;
        }

        const previousText = target.valueText;

        target.type = row.type;
        target.id = row.id;
        target.field = row.field;
        target.path = row.path;
        target.defaultName = row.defaultName;
        target.editable = row.editable;
        target.source = row.source;

        if (this.aliasEditingKey !== row.key) {
          target.alias = row.alias;
          target.name = row.name;
        }

        if (this.editingKey !== row.key) {
          target.value = row.value;
          target.valueText = row.valueText;

          if (previousText !== row.valueText) {
            changed.push(row.key);
          }
        }

        return target;
      });

      this.rows = merged;
      this.markChanged(changed);
    },

    markChanged(keys: string[]) {
      if (keys.length === 0) {
        return;
      }

      this.changedKeys = Array.from(new Set([...this.changedKeys, ...keys]));
      this.clearChangedTimer();
      this.changedTimer = setTimeout(() => {
        this.changedKeys = [];
        this.changedTimer = null;
      }, 1200);
    },

    clearChangedTimer() {
      if (this.changedTimer) {
        clearTimeout(this.changedTimer);
        this.changedTimer = null;
      }
    },

    clearChanged() {
      this.clearChangedTimer();
      this.changedKeys = [];
    },

    clearHighlightTimer() {
      if (this.highlightTimer) {
        clearTimeout(this.highlightTimer);
        this.highlightTimer = null;
      }
    },

    clearHighlight() {
      this.clearHighlightTimer();
      this.highlightKey = "";
    },

    focusRow(key?: string) {
      const target = String(key || "").trim();

      if (!target) {
        return;
      }

      this.search = "";
      this.$nextTick(() => {
        const index = this.filteredTableItems.findIndex(
          (row: any) => row.key === target,
        );
        const perPage =
          this.resolvedItemsPerPage || this.pagination.itemsPerPage;

        if (index >= 0 && perPage > 0) {
          this.pagination.page = Math.floor(index / perPage) + 1;
        }

        this.highlightKey = target;
        this.clearHighlightTimer();
        this.highlightTimer = setTimeout(() => {
          this.highlightKey = "";
          this.highlightTimer = null;
        }, 2500);
      });
    },

    isFirst(item: WatchRow): boolean {
      return this.rows.findIndex((row: any) => row.key === item.key) <= 0;
    },

    isLast(item: WatchRow): boolean {
      const index = this.rows.findIndex((row: any) => row.key === item.key);

      return index < 0 || index >= this.rows.length - 1;
    },

    moveWatch(item: WatchRow, offset: number) {
      WatchService.move(item.key, offset);
      this.refresh();
    },

    isComplex(value: any): boolean {
      return value !== null && typeof value === "object";
    },

    beginEdit(item: WatchRow) {
      this.editingKey = item.key;
    },

    endEdit(item: WatchRow) {
      if (this.editingKey === item.key) {
        this.editingKey = "";
      }

      this.refresh();
    },

    startAliasEdit(item: WatchRow) {
      this.aliasEditingKey = item.key;
      this.aliasDraft = item.alias;
    },

    commitAlias(item: WatchRow) {
      if (this.aliasEditingKey !== item.key) {
        return;
      }

      WatchService.setAlias(item.key, this.aliasDraft);
      this.aliasEditingKey = "";
      this.aliasDraft = "";
      this.refresh();
    },

    clearAliasEdit() {
      this.aliasEditingKey = "";
      this.aliasDraft = "";
    },

    onOverlayChange(key: keyof WatchOverlaySettings, value: any) {
      this.overlay = WatchService.writeOverlaySettings({ [key]: value });
    },

    resetOverlayPosition() {
      this.overlay = WatchService.writeOverlaySettings({ x: null, y: null });
    },

    onValueChange(item: WatchRow, value: any) {
      const game = resolveGameWindow();

      if (!game || !item) {
        return;
      }

      try {
        if (item.type === "variable") {
          const current = game.$gameVariables.value(item.id);
          const number = Number(value);

          game.$gameVariables.setValue(
            item.id,
            typeof current === "number" && Number.isFinite(number)
              ? number
              : value,
          );
        } else if (item.type === "switch") {
          game.$gameSwitches.setValue(item.id, !!value);
        }
      } catch (error: any) {
        // 游戏数据未就绪时保持显示值
      }

      this.refresh();
    },

    openSource(item: WatchRow) {
      if (!item || !item.source) {
        return;
      }

      GeneralCheat.openCheatModal(item.source.panel, item.source.props);
    },

    removeWatch(item: WatchRow) {
      if (!item) {
        return;
      }

      if (item.key) {
        WatchService.removeByKey(item.key);
      } else {
        WatchService.remove(item.type, item.id, item);
      }

      this.refresh();
    },

    clearAll() {
      WatchService.clear();
      this.refresh();
    },
  },
});
</script>
