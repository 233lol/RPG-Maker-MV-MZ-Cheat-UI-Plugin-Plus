<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('saveSlots.title')" icon="mdi-content-save-all">
      <template #actions>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <v-alert v-if="!ready" type="info" variant="tonal" density="compact">
      {{ t("saveSlots.notReady") }}
    </v-alert>

    <v-alert
      v-else-if="!available"
      type="info"
      variant="tonal"
      density="compact"
    >
      {{ t("saveSlots.unavailable") }}
    </v-alert>

    <v-data-table
      v-else
      :no-data-text="t('common.noData')"
      :headers="tableHeaders"
      :items="slots"
      item-value="slot"
      density="compact"
      hide-default-footer
    >
      <template #item.slot="{ item }">
        <div class="d-flex align-center">
          <span class="text-body-small">#{{ item.slot }}</span>
          <v-chip
            v-if="item.isCurrent"
            size="x-small"
            color="success"
            class="ml-1"
          >
            {{ t("saveSlots.current") }}
          </v-chip>
        </div>
      </template>
      <template #item.map="{ item }">
        <span class="text-body-small">{{ item.mapText }}</span>
      </template>
      <template #item.playtime="{ item }">
        <span class="text-body-small">{{ item.playtimeText }}</span>
      </template>
      <template #item.savedAt="{ item }">
        <span class="text-body-small">{{ item.savedAtText }}</span>
      </template>
      <template #item.size="{ item }">
        <span class="text-body-small">{{ item.sizeText }}</span>
      </template>
      <template #item.actions="{ item }">
        <v-btn
          size="x-small"
          variant="tonal"
          color="success"
          :disabled="!item.exists"
          @click="loadSlot(item)"
        >
          {{ t("saveSlots.load") }}
        </v-btn>
        <v-btn
          size="x-small"
          variant="tonal"
          color="warning"
          class="ml-1"
          @click="saveSlot(item)"
        >
          {{ t("saveSlots.save") }}
        </v-btn>
      </template>
    </v-data-table>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import { SceneCheat } from "../js/CheatHelper.js";
import { ConfirmDialog } from "../js/DialogHelper.js";
import { isGameReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { SaveBackupCheat } from "../js/SaveBackupHelper.js";
import { subscribeLocaleChange, t } from "../js/strings.js";

// 部分静态方法由 applyStaticMethods 动态挂载，TS 看不到，面板侧统一走 any 别名。
const BackupCheat: any = SaveBackupCheat;

// 存档槽总览：按槽位展示地图 / 时长 / 存档时间 / 大小，并提供读取与覆盖保存。
// 快照 / 回滚仍由「存档时间机器」面板负责。
interface SaveSlotData {
  ready: boolean;
  available: boolean;
  currentSlot: number;
  slots: any[];
}

interface SaveSlotPrivate {
  __unsubscribeLocale: (() => void) | null;
  __localeDirty: boolean;
  __panelActive: boolean;
}

export default defineComponent({
  name: "SaveSlotPanel",

  mixins: [gameDataWatcherMixin],

  components: { PanelHeader, RefreshButton },

  data(): SaveSlotData & Partial<SaveSlotPrivate> {
    return {
      ready: false,
      available: false,
      currentSlot: -1,
      slots: [] as any[],
    };
  },

  created() {
    this.__panelActive = false;
    this.__localeDirty = false;
    this.initializeVariables();
    // 槽位里的「空槽位 / 无记录 / 无时长记录」是缓存字符串，切语言后需要重建。
    // 面板被 keep-alive 隐藏时只标记脏，等 activated 再读盘。
    this.__unsubscribeLocale = subscribeLocaleChange(() => {
      if (this.__panelActive) {
        this.initializeVariables();
      } else {
        this.__localeDirty = true;
      }
    });
  },

  activated() {
    this.__panelActive = true;

    if (this.__localeDirty) {
      this.__localeDirty = false;
      this.initializeVariables();
    }
  },

  deactivated() {
    this.__panelActive = false;
  },

  beforeUnmount() {
    if (this.__unsubscribeLocale) {
      this.__unsubscribeLocale();
      this.__unsubscribeLocale = null;
    }
  },

  computed: {
    tableHeaders(): any[] {
      return [
        { title: t("saveSlots.slotHeader"), key: "slot", width: 92 },
        { title: t("saveSlots.mapHeader"), key: "map", minWidth: 150 },
        { title: t("saveSlots.playtimeHeader"), key: "playtime" },
        { title: t("saveSlots.savedAtHeader"), key: "savedAt" },
        { title: t("saveSlots.sizeHeader"), key: "size", width: 82 },
        {
          title: t("saveSlots.actionsHeader"),
          key: "actions",
          sortable: false,
          align: "center",
          width: 132,
        },
      ];
    },
  },

  methods: {
    t,

    initializeVariables() {
      this.ready = isGameReady();
      this.available = !!BackupCheat.isLocalMode();
      this.currentSlot = -1;
      this.slots = [];

      if (!this.ready || !this.available) {
        return;
      }

      const maxSlots = Math.max(
        0,
        Math.min(999, Math.floor(Number(BackupCheat.maxSavefiles()) || 0)),
      );
      this.currentSlot = Number(BackupCheat.getLoadedSlot()) || -1;

      const rows: any[] = [];

      for (let slot = 1; slot <= maxSlots; slot++) {
        let exists = false;
        let meta: any = null;

        try {
          exists = !!BackupCheat.hasSave(slot);
        } catch (error: any) {
          console.warn("[cheat plugin] 检查存档槽失败", error);
        }

        if (exists) {
          try {
            meta = BackupCheat.parseSaveMeta(slot) || null;
          } catch (error: any) {
            console.warn("[cheat plugin] 读取存档槽元数据失败", error);
          }
        }

        rows.push({
          slot,
          exists,
          isCurrent: slot === this.currentSlot,
          mapText: this.formatMapText(meta, exists),
          playtimeText:
            exists && meta && meta.playtime
              ? meta.playtime
              : exists
                ? t("saveBackup.noPlaytime")
                : "-",
          savedAtText:
            exists && meta && meta.savefileTimeText
              ? meta.savefileTimeText
              : exists
                ? t("saveSlots.noRecord")
                : "-",
          sizeText:
            exists && meta && meta.dataSize
              ? BackupCheat.formatBytes(meta.dataSize)
              : "-",
        });
      }

      this.slots = rows;
    },

    formatMapText(meta: any, exists: any) {
      if (!exists) {
        return t("saveSlots.empty");
      }

      const mapId = Number(meta && meta.mapId) || 0;
      const mapName = String((meta && meta.mapName) || "");

      if (mapId <= 0) {
        return t("saveSlots.noRecord");
      }

      return mapName
        ? `${mapName} (#${mapId})`
        : t("saveBackup.mapWithId", { id: mapId });
    },

    loadSlot(item: any) {
      if (!item || !item.exists) {
        return;
      }

      const slot = Number(item.slot);

      ConfirmDialog.show({
        width: 460,
        message: t("saveSlots.loadConfirm", { slot }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-download",
            label: t("saveSlots.load"),
            color: "green",
            action: () => {
              ConfirmDialog.close();
              this.performLoad(slot);
            },
          },
        ],
      });
    },

    saveSlot(item: any) {
      if (!item) {
        return;
      }

      const slot = Number(item.slot);
      const exists = !!item.exists;

      ConfirmDialog.show({
        width: 460,
        message: exists
          ? t("saveSlots.overwriteConfirm", { slot })
          : t("saveSlots.saveConfirm", { slot }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: exists ? "mdi-content-save" : "mdi-content-save-plus",
            label: t("saveSlots.save"),
            color: exists ? "orange" : "green",
            action: () => {
              ConfirmDialog.close();
              this.performSave(slot);
            },
          },
        ],
      });
    },

    async performLoad(slot: any) {
      try {
        await SceneCheat.quickLoad(slot);
      } finally {
        this.initializeVariables();
      }
    },

    async performSave(slot: any) {
      try {
        await SceneCheat.quickSave(slot);
      } finally {
        this.initializeVariables();
      }
    },
  },
});
</script>
