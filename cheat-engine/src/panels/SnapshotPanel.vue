<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.snapshots')" icon="mdi-camera-outline">
      <template #actions>
        <v-btn
          color="primary"
          size="small"
          variant="tonal"
          prepend-icon="mdi-camera-plus-outline"
          :disabled="!available"
          @click="takeSnapshot"
        >
          {{ t("snapshot.take") }}
        </v-btn>
        <refresh-button variant="text" @click="refresh"> </refresh-button>
      </template>
    </panel-header>

    <v-alert
      v-if="!available"
      type="info"
      variant="tonal"
      density="compact"
      class="mb-2"
    >
      {{ t("snapshot.unavailable") }}
    </v-alert>

    <v-alert
      v-if="readFailed"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-2"
    >
      {{ t("snapshot.loadFailed") }}
    </v-alert>

    <div class="cheat-toolbar">
      <v-select
        v-model="baseId"
        :items="baseOptions"
        item-title="title"
        item-value="value"
        :label="t('snapshot.compareBefore')"
        hide-details
        class="flex-grow-1"
        @update:model-value="compare"
      >
      </v-select>
      <v-select
        v-model="targetId"
        :items="targetOptions"
        item-title="title"
        item-value="value"
        :label="t('snapshot.compareAfter')"
        hide-details
        class="flex-grow-1"
        @update:model-value="compare"
      >
      </v-select>
      <v-btn
        size="small"
        variant="tonal"
        prepend-icon="mdi-compare"
        @click="compare"
      >
        {{ t("snapshot.compare") }}
      </v-btn>
      <v-btn
        size="small"
        variant="tonal"
        prepend-icon="mdi-swap-horizontal"
        :disabled="!canSwap"
        @click="swapCompare"
      >
        {{ t("snapshot.swap") }}
      </v-btn>
    </div>

    <v-alert
      v-for="(note, index) in diffNotes"
      :key="index"
      type="info"
      variant="tonal"
      density="compact"
      class="mb-2"
    >
      {{ note }}
    </v-alert>

    <empty-hint
      v-if="snapshots.length === 0"
      :text="t('snapshot.empty')"
      icon="mdi-camera-off-outline"
    >
    </empty-hint>

    <v-row v-else dense class="mt-1">
      <v-col cols="12" md="4">
        <v-list density="compact" class="snapshot-list py-0">
          <v-list-item
            v-for="snapshot in snapshots"
            :key="snapshot.id"
            :active="snapshot.id === baseId"
            active-color="primary"
            @click="selectBase(snapshot.id)"
          >
            <v-list-item-title class="text-body-small">
              {{ snapshot.name }}
            </v-list-item-title>
            <v-list-item-subtitle class="text-caption">
              {{ formatTime(snapshot.createdAt) }} ·
              {{ snapshot.mapName || `#${snapshot.mapId}` }} ·
              {{ playtimeText(snapshot.playtime) }}
            </v-list-item-subtitle>
            <v-list-item-subtitle
              v-if="snapshot.description"
              class="text-caption text-truncate"
            >
              {{ snapshot.description }}
            </v-list-item-subtitle>
            <template #append>
              <v-btn
                icon
                size="x-small"
                variant="text"
                :title="t('snapshot.rename')"
                :aria-label="t('snapshot.rename')"
                @click.stop="renameSnapshot(snapshot)"
              >
                <v-icon size="small">mdi-pencil-outline</v-icon>
              </v-btn>
              <v-btn
                v-if="available"
                icon
                size="x-small"
                variant="text"
                :title="t('snapshot.compareWithCurrent')"
                :aria-label="t('snapshot.compareWithCurrent')"
                @click.stop="compareWithCurrent(snapshot)"
              >
                <v-icon size="small">mdi-compare</v-icon>
              </v-btn>
              <v-btn
                icon
                size="x-small"
                variant="text"
                :title="t('snapshot.delete')"
                :aria-label="t('snapshot.delete')"
                @click.stop="removeSnapshot(snapshot)"
              >
                <v-icon size="small">mdi-delete-outline</v-icon>
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
      </v-col>

      <v-col cols="12" md="8">
        <div class="d-flex flex-wrap align-center ga-2 mb-2">
          <span class="text-body-small text-medium-emphasis">
            {{ t("snapshot.summary", { count: diff ? diff.total : 0 }) }}
            <template v-if="breakdownText"> · {{ breakdownText }}</template>
          </span>
          <v-chip
            v-for="group in summaryChips"
            :key="group.key"
            size="x-small"
            variant="tonal"
            :color="group.count > 0 ? 'primary' : undefined"
          >
            {{ group.label }} {{ group.count }}
          </v-chip>
        </div>

        <v-tabs v-model="tab" density="compact" color="primary" show-arrows>
          <v-tab v-for="group in tabItems" :key="group.key" :value="group.key">
            {{ group.label }}
            <span v-if="group.count > 0" class="ml-1">({{ group.count }})</span>
          </v-tab>
        </v-tabs>

        <template v-if="tab === 'home'">
          <v-row dense class="mt-1">
            <v-col
              v-for="group in homeGroups"
              :key="group.key"
              cols="12"
              sm="6"
              md="4"
            >
              <v-card
                variant="tonal"
                :color="group.count > 0 ? 'primary' : undefined"
                class="pa-2 h-100 snapshot-group-card"
                @click="openGroup(group.key)"
              >
                <div class="d-flex align-center justify-space-between mb-1">
                  <span class="text-body-small font-weight-medium">
                    {{ group.label }}
                  </span>
                  <v-chip
                    size="x-small"
                    variant="tonal"
                    :color="group.count > 0 ? 'primary' : undefined"
                  >
                    {{ group.count }}
                  </v-chip>
                </div>
                <div
                  v-for="row in previewRows(group.key)"
                  :key="row.key"
                  class="text-caption text-truncate"
                >
                  <span class="text-medium-emphasis">{{ row.label }}</span>
                  : {{ row.before }} → {{ row.after }}
                </div>
                <div
                  v-if="group.count === 0"
                  class="text-caption text-medium-emphasis"
                >
                  —
                </div>
              </v-card>
            </v-col>
          </v-row>

          <empty-hint
            v-if="diff && diff.total === 0"
            :text="t('snapshot.noChanges')"
            icon="mdi-check-circle-outline"
            class="mt-2"
          >
          </empty-hint>
        </template>

        <template v-else>
          <v-alert
            v-if="omittedCount > 0"
            type="info"
            variant="tonal"
            density="compact"
            class="mt-1"
          >
            {{ t("snapshot.omittedChanges", { count: omittedCount }) }}
          </v-alert>

          <v-data-table
            density="compact"
            :headers="headers"
            :items="pagedRows"
            :items-per-page="-1"
            hide-default-footer
            :no-data-text="t('snapshot.noChanges')"
            class="mt-1"
          >
            <template #item.kind="{ item }">
              <v-chip
                size="x-small"
                variant="tonal"
                :color="kindColor(item.kind)"
              >
                {{ kindLabel(item.kind) }}
              </v-chip>
            </template>
            <template #item.before="{ item }">
              <span class="text-body-small">{{ item.before }}</span>
            </template>
            <template #item.after="{ item }">
              <span class="text-body-small">{{ item.after }}</span>
            </template>
            <template #bottom>
              <pagination-footer
                v-model:page="pagination.page"
                :items-per-page="pagination.itemsPerPage"
                :total="rows.length"
                :page-count="pageCount"
                :items-per-page-options="itemsPerPageOptions"
                select-width="84px"
                wrapper-class="pt-1"
                @update:items-per-page="setItemsPerPage"
                @jump="jumpToPage"
              >
              </pagination-footer>
            </template>
          </v-data-table>
        </template>
      </v-col>
    </v-row>

    <v-dialog v-model="renameOpen" max-width="460">
      <v-card>
        <v-card-title class="d-flex align-center">
          <span class="text-title-medium">{{ dialogTitle }}</span>
          <v-spacer></v-spacer>
          <v-btn
            icon
            size="small"
            variant="text"
            :title="t('common.close')"
            :aria-label="t('common.close')"
            @click="renameOpen = false"
          >
            <v-icon size="small" aria-hidden="true">mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-text-field
            v-model="editName"
            :label="t('snapshot.nameLabel')"
            hide-details
            class="mb-2"
          >
          </v-text-field>
          <v-textarea
            v-model="editDescription"
            :label="t('snapshot.descriptionLabel')"
            :placeholder="t('snapshot.descriptionPlaceholder')"
            rows="2"
            hide-details
          >
          </v-textarea>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="renameOpen = false">
            {{ t("common.cancel") }}
          </v-btn>
          <v-btn color="primary" variant="tonal" @click="saveSnapshotSummary">
            {{ editingId ? t("snapshot.saveSummary") : t("snapshot.take") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import PanelHeader from "../components/PanelHeader.vue";
import RefreshButton from "../components/RefreshButton.vue";
import EmptyHint from "../components/EmptyHint.vue";
import PaginationFooter from "../components/PaginationFooter.vue";
import { Alert } from "../js/AlertHelper.js";
import { ConfirmDialog } from "../js/DialogHelper.js";
import {
  buildSnapshot,
  compareSnapshots,
  deleteSnapshot,
  didSnapshotReadFail,
  formatSnapshotTime,
  isSnapshotAvailable,
  readSnapshots,
  saveSnapshot,
  updateSnapshotSummary,
} from "../js/snapshot/SnapshotService.js";
import type {
  DiffGroupKey,
  DiffKind,
  DiffRow,
  Snapshot,
  SnapshotDiff,
} from "../js/snapshot/SnapshotService.js";
import { t } from "../js/strings.js";
import { clampPage, getPageCount, paginate } from "../js/PaginationHelper.js";

type TabKey = "home" | DiffGroupKey;

interface SnapshotPanelData {
  available: boolean;
  readFailed: boolean;
  snapshots: Snapshot[];
  baseId: string;
  targetId: string;
  currentSnapshot: Snapshot | null;
  diff: SnapshotDiff | null;
  tab: TabKey;
  pagination: { page: number; itemsPerPage: number };
  renameOpen: boolean;
  editingId: string;
  editName: string;
  editDescription: string;
  __snapshotCompareTimer?: number | null;
  __snapshotCompareCancelled?: boolean;
  __snapshotCompareFrame?: number;
}

const TABS: TabKey[] = [
  "home",
  "variables",
  "switches",
  "events",
  "actors",
  "enemies",
  "party",
  "location",
  "screen",
  "plugins",
  "items",
];

export default defineComponent({
  name: "SnapshotPanel",

  components: { PanelHeader, RefreshButton, EmptyHint, PaginationFooter },

  data(): SnapshotPanelData {
    return {
      available: false,
      readFailed: false,
      snapshots: [] as Snapshot[],
      baseId: "",
      targetId: "current",
      currentSnapshot: null as Snapshot | null,
      diff: null as SnapshotDiff | null,
      tab: "home" as TabKey,
      pagination: { page: 1, itemsPerPage: 25 },
      renameOpen: false,
      editingId: "",
      editName: "",
      editDescription: "",
    };
  },

  created() {
    this.refresh(true);
  },

  activated() {
    // keep-alive 切回时游戏可能已经加载 / 换档，需要重新判断可用状态并读取快照。
    this.refresh(true);
  },

  deactivated() {
    this.cancelScheduledCompare();
  },

  beforeUnmount() {
    this.cancelScheduledCompare();
  },

  watch: {
    tab() {
      this.pagination.page = 1;
    },

    pageCount(value: number) {
      if (this.pagination.page > value) {
        this.pagination.page = value;
      }
    },
  },

  computed: {
    baseOptions() {
      return this.snapshots.map((snapshot: any) => ({
        value: snapshot.id,
        title: `${snapshot.name} · ${formatSnapshotTime(snapshot.createdAt)}`,
      }));
    },

    targetOptions() {
      return [
        ...(this.available
          ? [{ value: "current", title: t("snapshot.currentGame") }]
          : []),
        ...this.snapshots
          .filter((snapshot: any) => snapshot.id !== this.baseId)
          .map((snapshot: any) => ({
            value: snapshot.id,
            title: `${snapshot.name} · ${formatSnapshotTime(snapshot.createdAt)}`,
          })),
      ];
    },

    tabItems() {
      return TABS.map((key) => {
        if (key === "home") {
          return {
            key,
            label: t("snapshot.tab_home"),
            count: this.diff ? this.diff.total : 0,
          };
        }

        const visible = this.diff ? this.diff[key].length : 0;
        const omitted = this.diff ? this.diff.omitted[key] : 0;

        return {
          key,
          label: t(`snapshot.tab_${key}` as any),
          count: visible + omitted,
        };
      });
    },

    summaryChips() {
      return this.tabItems.filter((item: any) => item.key !== this.tab);
    },

    homeGroups() {
      return this.tabItems.filter((item: any) => item.key !== "home");
    },

    diffNotes() {
      return this.diff ? this.diff.notes : [];
    },

    omittedCount() {
      return this.diff && this.tab !== "home" ? this.diff.omitted[this.tab] : 0;
    },

    breakdownText() {
      if (!this.diff || this.diff.total === 0) {
        return "";
      }

      return t("snapshot.breakdown", {
        added: this.diff.breakdown.added,
        removed: this.diff.breakdown.removed,
        changed: this.diff.breakdown.changed,
      });
    },

    canSwap() {
      return (
        this.targetId !== "current" &&
        this.snapshots.some((snapshot: any) => snapshot.id === this.targetId)
      );
    },

    rows(): DiffRow[] {
      if (!this.diff || this.tab === "home") {
        return [];
      }

      return this.diff[this.tab];
    },

    itemsPerPageOptions(): number[] {
      return [10, 25, 50, 100];
    },

    pageCount(): number {
      return getPageCount(this.rows.length, this.pagination.itemsPerPage);
    },

    pagedRows(): DiffRow[] {
      return paginate(
        this.rows,
        this.pagination.page,
        this.pagination.itemsPerPage,
      );
    },

    headers() {
      return [
        { title: t("snapshot.kind"), key: "kind", width: 90 },
        { title: t("snapshot.target"), key: "label" },
        { title: t("snapshot.before"), key: "before" },
        { title: t("snapshot.after"), key: "after" },
      ];
    },

    dialogTitle() {
      return this.editingId ? t("snapshot.rename") : t("snapshot.take");
    },
  },

  methods: {
    t,

    jumpToPage(page: number) {
      this.pagination.page = clampPage(page, this.pageCount);
    },

    setItemsPerPage(itemsPerPage: number) {
      const value = Number(itemsPerPage);

      this.pagination.itemsPerPage =
        Number.isFinite(value) && value > 0 ? Math.floor(value) : 25;
      this.pagination.page = 1;
    },

    refresh(deferCompare = false) {
      this.available = isSnapshotAvailable();
      this.snapshots = readSnapshots();
      this.readFailed = didSnapshotReadFail();

      if (!this.snapshots.some((item: any) => item.id === this.baseId)) {
        this.baseId = this.snapshots[0]?.id || "";
      }

      if (!this.available) {
        const other = this.snapshots.find(
          (item: any) => item.id !== this.baseId,
        );

        if (this.targetId === "current") {
          this.targetId = other?.id || "";
        }
      } else if (this.targetId !== "current") {
        const exists = this.snapshots.some(
          (item: any) => item.id === this.targetId,
        );

        if (!exists) {
          this.targetId = "current";
        }
      }

      // 先清空上一轮抓取的当前快照；只有真的需要和「当前游戏」对比时
      // compare() 才重新 buildSnapshot()。没有历史快照时完全跳过构建，
      // 打开面板也不会因为几千个变量 / 开关同步抓取而卡住。
      this.currentSnapshot = null;

      if (deferCompare) {
        this.scheduleCompare();
      } else {
        this.compare();
      }
    },

    scheduleCompare() {
      this.cancelScheduledCompare();

      const run = () => {
        this.__snapshotCompareTimer = 0;

        if (!this.__snapshotCompareCancelled) {
          this.compare();
        }
      };
      const hasRaf =
        typeof window !== "undefined" &&
        typeof window.requestAnimationFrame === "function";

      this.__snapshotCompareCancelled = false;

      if (hasRaf) {
        // 等面板先渲染出一帧，再把整局快照的抓取和 diff 放到下一轮任务，
        // 保证点击面板后的首帧不被同步的 buildSnapshot() 阻塞。
        this.__snapshotCompareFrame = window.requestAnimationFrame(() => {
          this.__snapshotCompareFrame = 0;
          this.__snapshotCompareTimer = window.setTimeout(run, 0);
        });
      } else {
        this.__snapshotCompareTimer = setTimeout(run, 0);
      }
    },

    cancelScheduledCompare() {
      this.__snapshotCompareCancelled = true;

      if (
        this.__snapshotCompareFrame &&
        typeof window !== "undefined" &&
        typeof window.cancelAnimationFrame === "function"
      ) {
        window.cancelAnimationFrame(this.__snapshotCompareFrame);
      }

      this.__snapshotCompareFrame = 0;

      if (this.__snapshotCompareTimer) {
        clearTimeout(this.__snapshotCompareTimer);
      }

      this.__snapshotCompareTimer = 0;
    },

    refreshCurrent() {
      this.currentSnapshot = this.available ? buildSnapshot() : null;
    },

    selectBase(id: string) {
      this.baseId = id;

      if (this.targetId === id) {
        this.targetId = "current";
      }

      this.compare();
    },

    renameSnapshot(snapshot: Snapshot) {
      this.editingId = snapshot.id;
      this.editName = snapshot.name;
      this.editDescription = snapshot.description || "";
      this.renameOpen = true;
    },

    saveSnapshotSummary() {
      if (!this.editingId) {
        this.createSnapshot();
        return;
      }

      this.snapshots = updateSnapshotSummary(this.editingId, {
        name: this.editName,
        description: this.editDescription,
      });
      this.readFailed = false;
      this.renameOpen = false;
    },

    createSnapshot() {
      if (!this.available) {
        this.renameOpen = false;
        return;
      }

      const fallback = `${t("snapshot.defaultName")} ${new Date().toLocaleString()}`;
      const name = String(this.editName || "").trim() || fallback;

      try {
        const snapshot = buildSnapshot(name);

        snapshot.description = String(this.editDescription || "").trim();
        this.snapshots = saveSnapshot(snapshot);
        this.readFailed = false;
        this.baseId = snapshot.id;
        this.renameOpen = false;
        this.refreshCurrent();
        this.compare();
        Alert.success(t("snapshot.taken", { name: snapshot.name }));
      } catch (error: any) {
        console.warn("[cheat plugin] 创建快照失败", error);
        Alert.error(t("common.unexpectedError"), error);
      }
    },

    compareWithCurrent(snapshot: Snapshot) {
      this.baseId = snapshot.id;
      this.targetId = "current";
      this.compare();
    },

    swapCompare() {
      if (!this.canSwap) {
        return;
      }

      const previousBase = this.baseId;

      this.baseId = this.targetId;
      this.targetId = previousBase;
      this.compare();
    },

    takeSnapshot() {
      if (!this.available) {
        return;
      }

      const now = new Date();

      this.editingId = "";
      this.editName = `${t("snapshot.defaultName")} ${now.toLocaleString()}`;
      this.editDescription = "";
      this.renameOpen = true;
    },

    removeSnapshot(snapshot: Snapshot) {
      const self = this;

      ConfirmDialog.show({
        width: 460,
        message: t("snapshot.deleteConfirm", { name: snapshot.name }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-delete-outline",
            color: "deep-orange",
            label: t("common.delete"),
            action() {
              self.snapshots = deleteSnapshot(snapshot.id);
              self.readFailed = false;

              if (self.baseId === snapshot.id) {
                self.baseId = self.snapshots[0]?.id || "";
              }

              self.compare();
              ConfirmDialog.close();
            },
          },
        ],
      });
    },

    compare() {
      this.cancelScheduledCompare();

      const base = this.snapshots.find((item: any) => item.id === this.baseId);

      if (!base) {
        this.diff = null;
        return;
      }

      let target: Snapshot | null = null;

      if (this.targetId === "current") {
        if (!this.currentSnapshot) {
          this.refreshCurrent();
        }

        target = this.currentSnapshot;
      } else {
        target =
          this.snapshots.find((item: any) => item.id === this.targetId) || null;
      }

      this.diff = target ? compareSnapshots(base, target) : null;
    },

    formatTime(timestamp: number) {
      return formatSnapshotTime(timestamp);
    },

    previewRows(key: string) {
      if (!this.diff || key === "home") {
        return [];
      }

      return this.diff[key as DiffGroupKey].slice(0, 3);
    },

    openGroup(key: string) {
      this.tab = key as TabKey;
    },

    playtimeText(seconds: number) {
      const total = Math.max(0, Math.floor(Number(seconds) || 0));
      const hours = Math.floor(total / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const rest = total % 60;

      return hours > 0
        ? `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`
        : `${minutes}:${String(rest).padStart(2, "0")}`;
    },

    kindLabel(kind: DiffKind) {
      return t(`snapshot.kind_${kind}` as any);
    },

    kindColor(kind: DiffKind) {
      return kind === "added"
        ? "success"
        : kind === "removed"
          ? "error"
          : "primary";
    },
  },
});
</script>
